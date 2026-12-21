import type {
  ClientEvents,
  ServerEvents,
  Selection,
  Message,
  Memory,
} from "@ochena/shared";
import type { Socket } from "socket.io";
import { randomUUID, randomInt, randomBytes } from "node:crypto";
import { summarize } from "./memory";
import { env, db } from "./config";
import { count, duration } from "./storage";
import { Limits } from "./safety";
export type Peer = Socket<ClientEvents, ServerEvents>;
export class Visitor {
  ending?: {
    room: string;
    memory: Memory;
    until: number;
    strangerLeft: boolean;
    offer?: { peer: Visitor; token: string; accepted: boolean };
  };
  socket?: Peer;
  room?: Room;
  selection?: Selection;
  blocked = new Set<string>();
  recent = new Map<string, number>();
  limits = new Limits();
  since = 0;
  random = false;
  away = 0;
  banned = 0;
  reporting = false;
  constructor(
    readonly id: string,
    readonly hash: string,
    readonly expires: number,
  ) {}
}
export class Room {
  delivered = 0;
  reactions = 0;
  id = randomUUID();
  since = Date.now();
  history: (Message & { author: string })[] = [];
  constructor(
    readonly a: Visitor,
    readonly b: Visitor,
    readonly common: string[],
    readonly reunited = false,
  ) {}
  other(v: Visitor) {
    return v === this.a ? this.b : this.a;
  }
  view(v: Visitor) {
    return this.history.map(({ author, nonce, ...m }) => ({
      ...m,
      mine: author === v.id,
      ...(author === v.id ? { nonce } : {}),
    }));
  }
  notify(v: Visitor) {
    v.socket?.emit("match:found", {
      room: this.id,
      reunited: this.reunited,
      since: this.since,
      common: this.common,
      history: this.view(v),
      away: !this.other(v).socket,
    });
  }
}
export class Matcher {
  sessions = new Map<string, Visitor>();
  waiting = new Set<Visitor>();
  rooms = new Set<Room>();
  stats() {
    return {
      online: [...this.sessions.values()].filter((v) => v.socket).length,
      waiting: this.waiting.size,
      rooms: this.rooms.size,
    };
  }
  enqueue(v: Visitor) {
    if (
      !v.socket ||
      !v.selection ||
      v.room ||
      this.waiting.has(v) ||
      v.banned > Date.now() ||
      v.reporting
    )
      return;
    this.cancel(v);
    v.ending = undefined;
    v.since = Math.max(v.since + 1, Date.now());
    v.random = !v.selection.interests.length;
    this.waiting.add(v);
    v.socket.emit("queue:joined", v.since);
    this.find(v);
  }
  find(v: Visitor) {
    const candidates: Visitor[] = [];
    let best = -1;
    const common = (u: Visitor) =>
      v.selection!.interests.filter((i) => u.selection!.interests.includes(i));
    for (const u of this.waiting) {
      if (
        u === v ||
        !u.socket ||
        u.blocked.has(v.id) ||
        v.blocked.has(u.id) ||
        (v.recent.get(u.id) ?? 0) > Date.now()
      )
        continue;
      const score = common(u).length;
      if (!score && !(u.random && v.random)) continue;
      if (score > best) {
        best = score;
        candidates.length = 0;
      }
      if (score === best) candidates.push(u);
    }
    if (!candidates.length) return;
    const u = candidates[randomInt(candidates.length)];
    this.connect(v, u, common(u));
  }
  private connect(v: Visitor, u: Visitor, common: string[], reunited = false) {
    const room = new Room(v, u, common, reunited);
    v.ending = u.ending = undefined;
    if (reunited) v.since = u.since = 0;
    this.waiting.delete(v);
    this.waiting.delete(u);
    v.room = u.room = room;
    this.rooms.add(room);
    room.notify(v);
    room.notify(u);
    count("totalMatches");
  }
  notifyEnding(v: Visitor) {
    if (!v.ending) return;
    const { room, memory, strangerLeft, until, offer } = v.ending;
    v.socket?.emit("meet:state", {
      room,
      memory,
      strangerLeft,
      remainingMs: Math.max(0, until - Date.now()),
      token: offer?.token,
      waiting: !!offer?.accepted,
    });
  }
  cancel(v: Visitor) {
    const end = v.ending;
    if (!end?.offer) return;
    const other = end.offer.peer;
    end.offer = undefined;
    if (other.ending?.room === end.room) {
      other.ending.offer = undefined;
      this.notifyEnding(other);
    }
    this.notifyEnding(v);
  }
  private eligible(v: Visitor, u: Visitor) {
    const now = Date.now();
    return (
      this.sessions.get(v.hash) === v &&
      !v.room &&
      !this.waiting.has(v) &&
      v.expires > now &&
      v.banned <= now &&
      !v.reporting &&
      !!v.selection &&
      !v.blocked.has(u.id)
    );
  }
  respond(v: Visitor, id: string, token: string, accept: boolean) {
    const end = v.ending;
    if (!end?.offer || end.room !== id || end.offer.token !== token)
      return false;
    if (!accept || end.until <= Date.now()) {
      this.cancel(v);
      return true;
    }
    if (end.offer.accepted) return false;
    end.offer.accepted = true;
    this.notifyEnding(v);
    this.tryMeet(v);
    return true;
  }
  tryMeet(v: Visitor) {
    const end = v.ending;
    if (!end?.offer) return;
    const u = end.offer.peer;
    if (
      end.until <= Date.now() ||
      u.ending?.room !== end.room ||
      u.ending.offer?.peer !== v ||
      !this.eligible(v, u) ||
      !this.eligible(u, v)
    ) {
      this.cancel(v);
      return;
    }
    if (
      !v.socket ||
      !u.socket ||
      !end.offer.accepted ||
      !u.ending.offer.accepted
    )
      return;
    // Consume both single-use offers before emitting either match.
    this.connect(
      v,
      u,
      v.selection!.interests.filter((i) => u.selection!.interests.includes(i)),
      true,
    );
  }
  end(room: Room, departed?: Visitor, block = false, skip = false) {
    if (!this.rooms.delete(room)) return;
    const now = Date.now();
    const memory = summarize(room, now);
    room.a.room = room.b.room = undefined;
    const allow =
      !!departed &&
      !block &&
      !skip &&
      this.eligible(room.a, room.b) &&
      this.eligible(room.b, room.a);
    for (const v of [room.a, room.b]) {
      const id = room.other(v).id;
      if (block) v.blocked.add(id);
      v.recent.set(id, now + 120000);
      v.ending = {
        room: room.id,
        memory,
        until: now + 120000,
        strangerLeft: departed === room.other(v),
        offer: allow
          ? {
              peer: room.other(v),
              token: randomBytes(32).toString("hex"),
              accepted: false,
            }
          : undefined,
      };
      v.socket?.emit(
        "chat:ended",
        room.id,
        departed === room.other(v) ? "stranger-left" : "ended",
      );
      this.notifyEnding(v);
    }
    room.history = [];
    duration((Date.now() - room.since) / 1000);
  }
  drop(v: Visitor) {
    if (!this.sessions.delete(v.hash)) return;
    this.cancel(v);
    this.waiting.delete(v);
    if (v.room) this.end(v.room, v);
    v.socket?.emit("session:expired");
    v.socket?.disconnect();
    void db.anonymousSession
      .updateMany({ where: { id: v.id }, data: { status: "CLOSED" } })
      .catch(() => console.warn("Session cleanup failed"));
  }
  ban(hash: string, until: number) {
    const v = this.sessions.get(hash);
    if (!v) return;
    v.banned = until;
    if (until) {
      this.cancel(v);
      this.waiting.delete(v);
      if (v.room) this.end(v.room, v);
      v.socket?.emit("queue:cancelled");
      v.socket?.emit("error:message", "blocked");
    }
  }
  recoverable(v: Visitor, now = Date.now()) {
    if (v.expires <= now) return false;
    if (v.ending && v.ending.until <= now) {
      this.cancel(v);
      v.ending = undefined;
    }
    if (v.socket || now - v.away < env.RECONNECT_GRACE_SECONDS * 1000)
      return true;
    // After grace, retain only the summary and session for the mutual window.
    if (v.room) this.end(v.room, v);
    return !!v.ending;
  }
  tick() {
    const now = Date.now();
    for (const v of this.sessions.values()) {
      if (!this.recoverable(v, now)) {
        this.drop(v);
        continue;
      }
      for (const [id, time] of v.recent) if (time <= now) v.recent.delete(id);
    }
    for (const v of this.waiting) {
      if (!v.random && now - v.since >= env.MATCH_FALLBACK_SECONDS * 1000) {
        v.random = true;
        v.socket?.emit("queue:searching");
      }
      if (v.random) this.find(v);
    }
  }
}
