import { randomBytes, randomInt, randomUUID } from "node:crypto";
import type { Socket } from "socket.io";
import {
  groupAction,
  type ClientEvents,
  type ServerEvents,
  type GroupEvents,
  type GroupMember,
  type GroupLine,
  type GroupAction,
  type GroupError,
} from "@ochena/shared";
import { db, env } from "./config";
import type { Visitor } from "./matching";
import { Limits, moderate } from "./safety";
import { saveReport } from "./storage";

type Peer = Socket<ClientEvents, ServerEvents>;
type Member = {
  profile: GroupMember;
  lines: GroupLine[];
  receipts: Set<string>;
  disconnectedAt?: number;
};
type Room = {
  id: string;
  name: string;
  code: string;
  members: Map<Visitor, Member>;
};
const animals = [
  "Otter",
  "Panda",
  "Robin",
  "Myna",
  "Koala",
  "Sparrow",
  "Tiger",
  "Dolphin",
  "Finch",
  "Deer",
  "Fox",
  "Owl",
];
function eligible(v: Visitor) {
  return v.banned <= Date.now() && v.expires > Date.now();
}
function compatible(room: Room, v: Visitor) {
  for (const other of room.members.keys())
    if (other.blocked.has(v.id) || v.blocked.has(other.id)) return false;
  return true;
}

// One instance per Socket.IO server, just like Matcher. Only invite codes index
// private rooms. Their public-facing room IDs cannot be used for admission.
export class Groups {
  private rooms = new Map<string, Room>();
  private current = new Map<Visitor, Room>();
  private watchers = new Map<Peer, Visitor>();
  private accepted = new WeakSet<Visitor>();
  constructor(private limits: Limits) {}
  private list(socket: Peer, v: Visitor) {
    if (!eligible(v) || v.socket !== socket) return;
    socket.emit(
      "group:list",
      Array.from(this.rooms.values())
        .filter((r) => r.id === r.code && compatible(r, v))
        .map((r) => ({ id: r.id, name: r.name, count: r.members.size })),
    );
  }
  private updateLobby() {
    for (const [socket, v] of this.watchers)
      if (!this.current.has(v)) this.list(socket, v);
  }
  private sync(v: Visitor) {
    if (!eligible(v) || !v.socket || !this.watchers.has(v.socket)) return;
    const r = this.current.get(v),
      m = r?.members.get(v);
    v.socket?.emit(
      "group:state",
      r && m
        ? {
            id: r.id,
            name: r.name,
            code: r.code,
            me: m.profile.id,
            members: Array.from(r.members.values(), (x) => x.profile),
            lines: m.lines,
          }
        : null,
    );
  }
  private publish(
    r: Room,
    sender: GroupMember,
    kind: GroupLine["kind"],
    text = "",
  ) {
    const line: GroupLine = {
      id: randomUUID(),
      time: Date.now(),
      sender,
      kind,
      text,
    };
    for (const [v, m] of r.members) {
      // Each participant only gets history from their own membership interval.
      m.lines.push(line);
      if (m.lines.length > 50) m.lines.shift();
      if (kind !== "message") this.sync(v);
      else if (eligible(v) && !m.disconnectedAt)
        v.socket?.emit("group:line", r.id, line);
    }
  }
  private leave(v: Visitor, r: Room) {
    const m = r.members.get(v);
    if (!m) return;
    r.members.delete(v);
    this.current.delete(v);
    if (!r.members.size) this.rooms.delete(r.code);
    else this.publish(r, m.profile, "left");
    this.sync(v);
    if (r.code === r.id) this.updateLobby();
    else if (v.socket && this.watchers.has(v.socket)) this.list(v.socket, v);
  }
  tick() {
    for (const [v, r] of this.current) {
      const away = r.members.get(v)?.disconnectedAt;
      if (
        !eligible(v) ||
        (away && Date.now() - away >= env.RECONNECT_GRACE_SECONDS * 1000)
      ) {
        v.socket?.emit("group:state", null);
        this.leave(v, r);
      }
    }
  }
  private enter(
    v: Visitor,
    q: Extract<GroupAction, { op: "create" | "join" | "random" }>,
  ): GroupError | null {
    // No awaits between checking membership/capacity and reserving the seat.
    if (this.current.has(v)) return "busy";
    let r: Room | undefined;
    if (q.op === "create") {
      const warning = moderate(q.name);
      if (warning) return warning;
      if (!v.limits.take("createGroup", 6)) return "limit";
      const id = randomUUID();
      r = {
        id,
        name: q.name,
        code: q.private ? randomBytes(32).toString("hex") : id,
        members: new Map(),
      };
      this.rooms.set(r.code, r);
    } else if (q.op === "random") {
      const options = [...this.rooms.values()].filter(
        (x) => x.id === x.code && x.members.size < 6 && compatible(x, v),
      );
      if (!options.length) return "empty";
      r = options[randomInt(options.length)];
    } else r = this.rooms.get(q.code);
    if (!r || !compatible(r, v)) return "closed";
    if (r.members.size >= 6) return "full";
    const peers = Array.from(r.members.values(), (m) => m.profile);
    const names = animals.filter((name) => !peers.some((p) => p.name === name));
    const colors = [0, 1, 2, 3, 4, 5].filter(
      (color) => !peers.some((p) => p.color === color),
    );
    const profile = {
      id: randomUUID(),
      name: names[randomInt(names.length)],
      color: colors[randomInt(colors.length)],
    };
    r.members.set(v, { profile, lines: [], receipts: new Set() });
    this.current.set(v, r);
    this.publish(r, profile, "joined");
    if (r.code === r.id) this.updateLobby();
    return null;
  }
  private async handle(
    socket: Peer,
    v: Visitor,
    q: GroupAction,
  ): Promise<GroupError | null> {
    const r = this.current.get(v);
    if (q.op === "sync") {
      if (!v.limits.take("groupSync", 30)) return "limit";
      this.watchers.set(socket, v);
      const member = r?.members.get(v);
      if (member) member.disconnectedAt = undefined;
      else this.list(socket, v);
      this.sync(v);
      return null;
    }
    if (this.watchers.get(socket) !== v) return "stale";
    if (q.op === "close") {
      this.watchers.delete(socket);
      if (r) this.leave(v, r);
      return null;
    }
    if (q.op === "create" || q.op === "join" || q.op === "random") {
      if (
        !v.limits.take("groupJoin", env.MATCHES_PER_MINUTE) ||
        !this.limits.take("groupJoin" + socket.data.ip, 100)
      )
        return "limit";
      if (!this.accepted.has(v)) {
        await db.anonymousSession.update({
          where: { id: v.id },
          data: { rulesAcceptedAt: new Date() },
        });
        this.accepted.add(v);
      }
      if (
        !eligible(v) ||
        v.socket !== socket ||
        this.watchers.get(socket) !== v
      )
        return "stale";
      return this.enter(v, q);
    }
    const m = r?.members.get(v);
    if (!r || !m || q.room !== r.id) return "stale";
    if (q.op === "leave") {
      this.leave(v, r);
      return null;
    }
    if (q.op === "typing") {
      if (v.limits.take("groupTyping", 5, 1000))
        for (const peer of r.members.keys())
          if (
            peer !== v &&
            eligible(peer) &&
            peer.socket &&
            this.watchers.has(peer.socket)
          )
            peer.socket?.emit("group:typing", r.id, m.profile.id, q.active);
      return null;
    }
    if (q.op === "send") {
      if (m.receipts.has(q.nonce)) {
        this.sync(v);
        return null;
      }
      if (
        !v.limits.take("groupSend", env.MESSAGES_PER_MINUTE) ||
        !v.limits.take("groupBurst", 5, 3000)
      )
        return "limit";
      const warning = moderate(q.text);
      if (warning) return warning;
      if (
        m.lines.filter((l) => l.sender.id === m.profile.id && l.text === q.text)
          .length >= 2
      )
        return "repeat";
      m.receipts.add(q.nonce);
      this.publish(r, m.profile, "message", q.text);
      return null;
    }
    const target = [...r.members].find(
      ([, member]) => member.profile.id === q.target,
    )?.[0];
    if (!target || target === v) return "stale";
    if (q.op === "report") {
      if (
        v.reporting ||
        !v.limits.take("report", env.REPORTS_PER_HOUR, 3600000)
      )
        return "limit";
      v.reporting = true;
      try {
        const evidence = m.lines
          .filter(
            (l) =>
              l.kind === "message" &&
              (l.sender.id === q.target || l.sender.id === m.profile.id),
          )
          .map((l) => ({
            room: r.id,
            id: l.id,
            time: l.time,
            text: l.text,
            mine: l.sender.id === m.profile.id,
          }));
        await saveReport(v.id, target.id, q, evidence);
      } finally {
        v.reporting = false;
      }
    }
    v.blocked.add(target.id);
    target.blocked.add(v.id);
    if (r.members.get(v) === m) this.leave(v, r);
    return null;
  }
  attach(base: Peer, user: () => Visitor | undefined) {
    const socket = base as Socket<ClientEvents & GroupEvents, ServerEvents>;
    base.on("disconnect", () => {
      // Resuming the site on another page must not keep a group seat forever.
      const v = this.watchers.get(base);
      this.watchers.delete(base);
      if (!v) return;
      const member = this.current.get(v)?.members.get(v);
      if (member) member.disconnectedAt = Date.now();
    });
    socket.on("group", async (payload, ack) => {
      if (typeof ack !== "function") return;
      const v = user();
      if (!v || v.socket !== base || !eligible(v)) return ack("blocked");
      const q = groupAction.safeParse(payload);
      if (!q.success) return ack("invalid");
      try {
        ack(await this.handle(base, v, q.data));
      } catch {
        ack("unavailable");
      }
    });
  }
}
