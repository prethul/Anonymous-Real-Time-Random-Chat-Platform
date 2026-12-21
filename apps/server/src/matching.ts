import type {
  ClientEvents,
  ServerEvents,
  Selection,
  Message,
} from "@ochena/shared";
import type { Socket } from "socket.io";
import { randomUUID, randomInt } from "node:crypto";
import { env, db } from "./config";
import { count, duration } from "./storage";
import { Limits } from "./safety";
export type Peer = Socket<ClientEvents, ServerEvents>;
export class Visitor {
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
  id = randomUUID();
  since = Date.now();
  history: (Message & { author: string })[] = [];
  constructor(
    readonly a: Visitor,
    readonly b: Visitor,
    readonly common: string[],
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
    const room = new Room(v, u, common(u));
    this.waiting.delete(v);
    this.waiting.delete(u);
    v.room = u.room = room;
    this.rooms.add(room);
    room.notify(v);
    room.notify(u);
    count("totalMatches");
  }
  end(room: Room, departed?: Visitor, block = false) {
    if (!this.rooms.delete(room)) return;
    for (const v of [room.a, room.b]) {
      const id = room.other(v).id;
      if (block) v.blocked.add(id);
      v.recent.set(id, Date.now() + 60000);
      v.room = undefined;
      v.socket?.emit(
        "chat:ended",
        room.id,
        departed === room.other(v) ? "stranger-left" : "ended",
      );
    }
    room.history = [];
    duration((Date.now() - room.since) / 1000);
  }
  drop(v: Visitor) {
    if (!this.sessions.delete(v.hash)) return;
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
      this.waiting.delete(v);
      if (v.room) this.end(v.room, v);
      v.socket?.emit("queue:cancelled");
      v.socket?.emit("error:message", "blocked");
    }
  }
  tick() {
    const now = Date.now();
    for (const v of this.sessions.values()) {
      if (
        v.expires <= now ||
        (!v.socket && now - v.away >= env.RECONNECT_GRACE_SECONDS * 1000)
      ) {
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
