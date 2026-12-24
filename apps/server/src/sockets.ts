import { createHmac, randomBytes } from "node:crypto";
import { Server } from "socket.io";
import { ClientEvents, ServerEvents, schemas, z } from "@ochena/shared";
import { env, db } from "./config";
import { Matcher, Visitor } from "./matching";
import { Limits, moderate } from "./safety";
import { Groups } from './groups';
import { attachWall } from "./wall";
import { count, saveReport } from "./storage";
export function attach(
  io: Server<ClientEvents, ServerEvents>,
  match: Matcher,
  ipLimits: Limits,
) {
  const groups = new Groups(ipLimits);
  const online = () => io.emit("users:online", match.stats().online);
  io.on("connection", (socket) => {
    let user: Visitor | undefined;
    groups.attach(socket, () => user);
    attachWall(
      io,
      socket,
      ipLimits,
      () =>
        !!user &&
        user.socket === socket &&
        user.expires > Date.now() &&
        user.banned <= Date.now(),
    );
    let starting = false,
      joining = false;
    const limits = new Limits();
    const timeout = setTimeout(() => {
      if (!user) socket.disconnect();
    }, 12000);
    const error = (e: Parameters<ServerEvents["error:message"]>[0]) =>
      socket.emit("error:message", e);
    socket.on("disconnect", () => {
      clearTimeout(timeout);
      if (!user || user.socket !== socket) return;
      match.waiting.delete(user);
      user.socket = undefined;
      user.away = Date.now();
      user.room
        ?.other(user)
        .socket?.emit("stranger:disconnected", user.room.id);
      online();
    });
    function on<K extends keyof ClientEvents>(
      event: K,
      fn: (d: z.infer<(typeof schemas)[K]>) => unknown,
    ) {
      socket.on(event, (async (payload: unknown, ...rest: unknown[]) => {
        try {
          const parsed = schemas[event].safeParse(payload);
          if (!parsed.success || rest.length) return error("invalid");
          if (user && user.expires <= Date.now()) return match.drop(user);
          if (user && user.banned > Date.now()) return error("blocked");
          await fn(parsed.data as z.infer<(typeof schemas)[K]>);
        } catch {
          error("unavailable");
        }
      }) as never);
    }
    socket.use((_, next) => {
      if (limits.take("events", 60, 5000)) next();
      else socket.disconnect();
    });
    async function start(resume?: string) {
      if (user || starting) return error("busy");
      starting = true;
      try {
        const token = resume || randomBytes(32).toString("hex");
        const hash = createHmac("sha256", env.SESSION_SECRET)
          .update(token)
          .digest("hex");
        let v = match.sessions.get(hash);
        if (resume) {
          if (!v || !match.recoverable(v))
            return socket.emit("session:expired");
          if (v.socket) return error("busy");
        } else {
          const ip = socket.data.ip;
          if (!ipLimits.take("create" + ip, 30)) return error("limit");
          const expiresAt = new Date(Date.now() + env.SESSION_HOURS * 3600000);
          const row = await db.anonymousSession.create({
            data: { hashedSessionIdentifier: hash, expiresAt },
          });
          if (!socket.connected) return;
          v = new Visitor(row.id, hash, +expiresAt);
          match.sessions.set(hash, v);
          count("totalSessions");
        }
        user = v;
        v.socket = socket;
        socket.emit("session:ready", {
          token,
          selection: v.selection,
          retention: env.REPORT_RETENTION_DAYS,
          active: !!v.room,
          ended: !!v.ending,
        });
        online();
        if (v.banned > Date.now()) error("blocked");
        if (v.room) {
          v.room.notify(v);
          v.room.other(v).socket?.emit("stranger:reconnected", v.room.id);
        } else if (v.ending) {
          match.notifyEnding(v);
          match.tryMeet(v);
        }
      } finally {
        starting = false;
      }
    }
    on("session:create", () => start());
    on("session:resume", ({ token }) => start(token));
    on("meet:dismiss", ({ room }) => {
      if (!user || user.ending?.room !== room) return;
      match.cancel(user);
      user.ending = undefined;
    });
    for (const event of ["meet:accept", "meet:cancel"] as const) {
      on(event, ({ room, token }) => {
        if (
          !user ||
          user.socket !== socket ||
          !match.respond(user, room, token, event === "meet:accept")
        )
          return error("stale");
      });
    }
    on("queue:join", async (data) => {
      const v = user;
      if (!v || joining || v.room || match.waiting.has(v) || v.reporting)
        return error("stale");
      if (!v.limits.take("match", env.MATCHES_PER_MINUTE))
        return error("limit");
      joining = true;
      try {
        if (!v.selection)
          await db.anonymousSession.update({
            where: { id: v.id },
            data: { rulesAcceptedAt: new Date() },
          });
        if (joining && v.socket === socket) {
          v.selection = data;
          match.enqueue(v);
        }
      } finally {
        joining = false;
      }
    });
    on("queue:leave", ({ since }) => {
      if (
        !user ||
        since !== user.since ||
        (!user.room && !match.waiting.has(user))
      )
        return error("stale");
      joining = false;
      match.waiting.delete(user);
      if (user.room) match.end(user.room, user, false, true);
      socket.emit("queue:cancelled");
    });
    function current(id: string) {
      if (!user?.room || user.room.id !== id) {
        error("stale");
        return;
      }
      return { v: user, room: user.room, other: user.room.other(user) };
    }
    on("chat:received", ({ room: id, ids }) => {
      const c = current(id);
      if (!c) return;
      const fresh: string[] = [];
      for (const m of c.room.history) {
        if (m.author !== c.v.id && !m.delivered && ids.includes(m.id)) {
          m.delivered = true;
          c.room.delivered++;
          fresh.push(m.id);
        }
      }
      if (fresh.length)
        c.other.socket?.emit("chat:delivered", { room: id, ids: fresh });
    });
    on("chat:react", ({ room: id, id: messageId, active }) => {
      const c = current(id);
      if (!c) return;
      const m = c.room.history.find((x) => x.id === messageId);
      if (!m || m.author === c.v.id) return error("invalid");
      if (!!m.reacted === active) return;
      if (!c.v.limits.take("react", 12, 5000)) return error("limit");
      m.reacted = active;
      c.room.reactions += active ? 1 : -1;
      for (const participant of [c.v, c.other])
        participant.socket?.emit("chat:reaction", {
          room: id,
          id: messageId,
          active,
        });
    });
    on("chat:send", ({ room: id, text, nonce }) => {
      const c = current(id);
      if (!c) return;
      const { room, v, other } = c;
      const old = room.view(v).find((m) => m.nonce === nonce);
      if (old) return socket.emit("chat:ack", old);
      if (!other.socket) return error("unavailable");
      if (
        !v.limits.take("send", env.MESSAGES_PER_MINUTE) ||
        !v.limits.take("burst", 5, 3000)
      )
        return error("limit");
      const warning = moderate(text);
      if (warning) return error(warning);
      if (
        room.history.filter((m) => m.author === v.id && m.text === text)
          .length >= 2
      )
        return error("repeat");
      const message = {
        id: randomBytes(16).toString("hex"),
        room: id,
        time: Date.now(),
        text,
        mine: false,
      };
      room.history.push({ ...message, author: v.id, nonce });
      if (room.history.length > 50) room.history.shift();
      other.socket.emit("chat:message", message);
      other.socket.emit("stranger:stop-typing", id);
      socket.emit("chat:ack", { ...message, mine: true, nonce });
      count("totalMessages");
    });
    for (const event of ["chat:typing", "chat:stop-typing"] as const)
      on(event, ({ room }) => {
        const c = current(room);
        if (c && limits.take(event, 2, 1000))
          c.other.socket?.emit(
            event === "chat:typing"
              ? "stranger:typing"
              : "stranger:stop-typing",
            room,
          );
      });
    for (const event of ["chat:next", "chat:leave", "chat:block"] as const)
      on(event, ({ room }) => {
        const c = current(room);
        if (!c) return;
        match.end(c.room, c.v, event === "chat:block", event === "chat:next");
        if (event === "chat:next") {
          if (!c.v.limits.take("match", env.MATCHES_PER_MINUTE))
            return error("limit");
          match.enqueue(c.v);
        }
      });
    on("chat:report", async (data) => {
      const c = current(data.room);
      if (!c) return;
      const { v, other, room } = c;
      if (
        v.reporting ||
        !v.limits.take("report", env.REPORTS_PER_HOUR, 3600000)
      )
        return error("limit");
      v.reporting = true;
      try {
        await saveReport(v.id, other.id, data, room.view(v));
        v.blocked.add(other.id);
        other.blocked.add(v.id);
        match.end(room, v, true);
        socket.emit("report:success", room.id);
      } finally {
        v.reporting = false;
      }
    });
  });
  return groups;
}
