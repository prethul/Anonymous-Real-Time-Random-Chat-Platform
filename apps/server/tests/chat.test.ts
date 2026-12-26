import test, { before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { io, Socket } from "socket.io-client";
import argon2 from "argon2";
import { createApp } from "../src/app";
import { db, env } from "../src/config";
import { cleanup } from "../src/storage";
import { moderate } from "../src/safety";
import { Ending, Match } from "@ochena/shared";

assert.ok(
  ["localhost", "127.0.0.1"].includes(new URL(env.DATABASE_URL).hostname) &&
    env.NODE_ENV !== "production",
  "Use a disposable local database",
);
env.RECONNECT_GRACE_SECONDS = 1;
env.MATCH_FALLBACK_SECONDS = 1;
env.MESSAGES_PER_MINUTE = 4;
// Model separate visitors behind the test reverse proxy.
env.TRUST_PROXY_HOPS = 1;
let visitorNumber = 0;
const app = createApp(),
  clients: Socket[] = [];
let url = "";
before(async () => {
  await new Promise<void>((resolve) =>
    app.server.listen(0, "127.0.0.1", resolve),
  );
  const a = app.server.address();
  if (a && typeof a !== "string") url = "http://127.0.0.1:" + a.port;
});
afterEach(async () => {
  for (const c of clients.splice(0)) c.disconnect();
  for (const v of app.m.sessions.values()) app.m.drop(v);
  await wait(35);
});
after(() => app.close());
function once<T = unknown>(s: Socket, event: string) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("Timeout " + event)), 4000);
    s.once(event, (value) => {
      clearTimeout(timer);
      resolve(value);
    });
  });
}
async function client(token?: string) {
  const s = io(url, {
    transports: ["websocket"],
    extraHeaders: {
      Origin: env.CLIENT_URL,
      "X-Forwarded-For": "192.0.2." + ++visitorNumber,
    },
    reconnection: false,
  });
  clients.push(s);
  await once(s, "connect");
  const ready = once<{ token: string; ended?: boolean }>(s, "session:ready");
  if (token) s.emit("session:resume", { token });
  else s.emit("session:create", {});
  return { s, ...(await ready) };
}
async function join(s: Socket, interests: string[] = []) {
  const done = once<number>(s, "queue:joined");
  s.emit("queue:join", { adult: true, rules: true, interests });
  return await done;
}
async function pair() {
  const a = await client(),
    b = await client();
  const ma = once<Match>(a.s, "match:found"),
    mb = once<Match>(b.s, "match:found");
  await Promise.all([join(a.s), join(b.s)]);
  const { room } = await ma;
  assert.equal((await mb).room, room);
  return { a: a.s, b: b.s, token: a.token, room };
}
test("anonymous creation, consent, duplicate prevention, no self match and cancellation", async () => {
  const { s, token } = await client();
  assert.match(token, /^[a-f0-9]{64}$/);
  s.emit("queue:join", { rules: true, adult: false, interests: [] });
  assert.equal(await once(s, "error:message"), "invalid");
  const since = await join(s);
  s.emit("queue:join", { rules: true, adult: true, interests: [] });
  assert.equal(await once(s, "error:message"), "stale");
  assert.deepEqual(app.m.stats(), { online: 1, rooms: 0, waiting: 1 });
  s.emit("queue:leave", { since });
  await once(s, "queue:cancelled");
  assert.equal(app.m.waiting.size, 0);
  await join(s);
  s.disconnect();
  await wait(60);
  assert.equal(app.m.waiting.size, 0);
});
test("interest priority and timed random fallback", async () => {
  const [{ s: a }, { s: b }, { s: c }, { s: d }] = await Promise.all([
    client(),
    client(),
    client(),
    client(),
  ]);
  await join(a, ["Music"]);
  await join(b, ["Food"]);
  const match = once<Match>(b, "match:found");
  await join(c, ["Food"]);
  assert.deepEqual((await match).common, ["Food"]);
  const fallback = once(a, "queue:searching"),
    other = once<Match>(a, "match:found");
  await join(d);
  await fallback;
  assert.deepEqual((await other).common, []);
});
test("four users, simultaneous pairs, private delivery, deduplication, typing, stale room, limits and Next", async () => {
  const { a, b, room } = await pair(),
    second = await pair();
  assert.notEqual(room, second.room);
  const leaks: string[] = [];
  for (const c of [second.a, second.b])
    c.on("chat:message", () => leaks.push("leak"));
  second.a.emit("chat:send", { room, text: "hello", nonce: randomUUID() });
  assert.equal(await once(second.a, "error:message"), "stale");
  a.emit("chat:typing", { room });
  assert.equal(await once(b, "stranger:typing"), room);
  a.emit("chat:stop-typing", { room });
  await once(b, "stranger:stop-typing");
  const text = "হ্যালো",
    data = { text, room, nonce: randomUUID() };
  let delivered = 0;
  b.on("chat:message", () => delivered++);
  const message = once<{ text: string }>(b, "chat:message");
  a.emit("chat:send", data);
  const ack = await once<{ id: string }>(a, "chat:ack");
  assert.equal((await message).text, text);
  a.emit("chat:send", data);
  assert.equal((await once<{ id: string }>(a, "chat:ack")).id, ack.id);
  a.emit("chat:send", { ...data, text: "x".repeat(1001) });
  assert.equal(await once(a, "error:message"), "invalid");
  assert.deepEqual(leaks, []);
  assert.equal(delivered, 1);
  for (let i = 0; i < 4; i++)
    a.emit("chat:send", { room, text: "test" + i, nonce: randomUUID() });
  assert.equal(await once(a, "error:message"), "limit");
  const c = await client();
  await join(c.s);
  const next = once<Match>(a, "match:found");
  a.emit("chat:next", { room });
  assert.notEqual((await next).room, room);
  a.emit("chat:send", data);
  assert.equal(await once(a, "error:message"), "stale");
  assert.deepEqual(leaks, []);
});
test("rate-limited Next keeps the current conversation usable", async () => {
  const { a, b, room } = await pair();
  const limit = env.MATCHES_PER_MINUTE;
  try {
    env.MATCHES_PER_MINUTE = 1;
    a.emit("chat:next", { room });
    assert.equal(await once(a, "error:message"), "limit");
    assert.equal(app.m.rooms.size, 1);
    a.emit("chat:typing", { room });
    assert.equal(await once(b, "stranger:typing"), room);
  } finally {
    env.MATCHES_PER_MINUTE = limit;
  }
});
for (const action of ["chat:leave", "chat:next"] as const) {
  test(
    action + " tells only the other participant that the stranger left",
    async () => {
      const { a, b, room } = await pair();
      const reasons = [a, b].map(
        (s) =>
          new Promise<string | undefined>((resolve) =>
            s.once("chat:ended", (_, reason) => resolve(reason)),
          ),
      );
      a.emit(action, { room });
      assert.deepEqual(await Promise.all(reasons), ["ended", "stranger-left"]);
    },
  );
}
test("resume within grace then expiry ends room", async () => {
  const { a, b, room, token } = await pair();
  a.disconnect();
  await once(b, "stranger:disconnected");
  const back = once(b, "stranger:reconnected");
  const resumed = await client(token);
  assert.equal(await back, room);
  let reason;
  b.once("chat:ended", (_, value) => {
    reason = value;
  });
  resumed.s.disconnect();
  assert.equal(await once(b, "chat:ended"), room);
  assert.equal(reason, "stranger-left");
  assert.equal(app.m.rooms.size, 0);
});
test("block prevents rematch even after cooldown", async () => {
  const { a, b, room } = await pair();
  const post = once<Ending>(a, "meet:state");
  a.emit("chat:block", { room });
  await once(b, "chat:ended");
  assert.equal((await post).token, undefined);
  for (const v of app.m.sessions.values()) v.recent.clear();
  await Promise.all([join(a), join(b)]);
  assert.equal(app.m.waiting.size, 2);
});
test("report evidence, admin authorization, ban, review, logout and retention", async (t) => {
  const { a, b, room } = await pair();
  b.emit("chat:send", { text: "report fixture", room, nonce: randomUUID() });
  await once(a, "chat:message");
  const description = randomUUID();
  const end = once<Ending>(b, "meet:state");
  a.emit("chat:report", { room, reason: "Spam", description });
  await once(a, "report:success");
  assert.equal((await end).token, undefined);
  const row = await db.report.findFirstOrThrow({
    where: { optionalDescription: description },
  });
  const email = randomUUID() + "@example.com",
    password = randomUUID();
  await db.admin.create({
    data: { email, passwordHash: await argon2.hash(password) },
  });
  t.after(async () => {
    await db.admin.delete({ where: { email } });
  });
  let token = "";
  function api(path: string, method = "GET", data?: object) {
    return fetch(url + "/api/admin/" + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        "x-proxy-key": env.ADMIN_PROXY_SECRET,
        "x-admin-token": token,
      },
      body: JSON.stringify(data),
    });
  }
  assert.equal((await fetch(url + "/api/admin/stats")).status, 403);
  assert.equal((await api("reports")).status, 401);
  token = (await (await api("login", "POST", { email, password })).json())
    .token;
  const detail = await (await api("reports/" + row.id)).json();
  assert.equal(
    detail.evidence.limitedMessageEvidence[0].text,
    "report fixture",
  );
  const ban = await (
    await api("bans", "POST", { reportId: row.id, hours: 1 })
  ).json();
  b.emit("queue:join", { adult: true, rules: true, interests: [] });
  assert.equal(await once(b, "error:message"), "blocked");
  assert.equal((await api("bans/" + ban.id, "DELETE")).status, 204);
  assert.equal(
    (await api("reports/" + row.id, "PATCH", { status: "RESOLVED" })).status,
    204,
  );
  assert.equal((await api("logout", "POST")).status, 204);
  assert.equal((await api("stats")).status, 401);
  await db.report.update({
    where: { id: row.id },
    data: { expiresAt: new Date(0) },
  });
  await cleanup();
  assert.equal(
    await db.reportEvidence.count({ where: { reportId: row.id } }),
    0,
  );
});
test("safety patterns", () => {
  for (const text of ["০১৭০০০০০০০০", "www.example.com", "test@example.org"])
    assert.equal(moderate(text), "private");
  for (const text of ["asshole", "হারামজাদা"])
    assert.equal(moderate(text), "abuse");
});

async function finish() {
  const { a, b, room, token } = await pair();
  const first = once<Ending>(a, "meet:state"),
    second = once<Ending>(b, "meet:state");
  a.emit("chat:leave", { room });
  const x = await first,
    y = await second;
  assert.ok(x.token && y.token && x.token !== y.token);
  assert.ok(x.remainingMs > 118000 && x.remainingMs <= 120000);
  return {
    a,
    b,
    room,
    token,
    one: { room, token: x.token },
    two: { room, token: y.token },
  };
}
test("Mutual consent is session-bound, single-use and starts a clean generation", async () => {
  const { a, b, room, one, two } = await finish();
  const outsider = await client();
  for (const stranger of [b, outsider.s]) {
    stranger.emit("meet:accept", one);
    assert.equal(await once(stranger, "error:message"), "stale");
  }
  a.emit("meet:accept", one);
  assert.equal((await once<Ending>(a, "meet:state")).waiting, true);
  a.emit("meet:accept", one);
  assert.equal(await once(a, "error:message"), "stale");
  assert.equal(app.m.rooms.size, 0);
  const ma = once<Match>(a, "match:found"),
    mb = once<Match>(b, "match:found");
  b.emit("meet:accept", two);
  const m = await ma;
  assert.deepEqual(m.history, []);
  assert.equal(m.reunited, true);
  assert.notEqual(m.room, room);
  assert.equal((await mb).room, m.room);
  b.emit("meet:accept", two);
  assert.equal(await once(b, "error:message"), "stale");
  assert.equal(app.m.rooms.size, 1);
});
test("simultaneous accept creates exactly one room", async () => {
  const { a, b, one, two } = await finish();
  const done = once<Match>(a, "match:found");
  a.emit("meet:accept", one);
  b.emit("meet:accept", two);
  assert.ok((await done).reunited);
  assert.equal(app.m.rooms.size, 1);
});
for (const action of ["cancel", "timeout", "new search"]) {
  test(action + " invalidates both offers", async () => {
    const { a, b, one, two } = await finish();
    a.emit("meet:accept", one);
    await once(a, "meet:state");
    const cancelled = once<Ending>(a, "meet:state");
    if (action === "cancel") a.emit("meet:cancel", one);
    if (action === "new search") await join(b);
    if (action === "timeout") {
      for (const v of app.m.sessions.values()) v.ending!.until = Date.now() - 1;
      app.m.tick();
    }
    assert.equal((await cancelled).token, undefined);
    b.emit("meet:accept", two);
    assert.equal(await once(b, "error:message"), "stale");
    assert.equal(app.m.rooms.size, 0);
  });
}
test("recovery after network grace resumes only the offer", async () => {
  const { a, b, token } = await pair();
  a.disconnect();
  const end = await once<Ending>(b, "meet:state");
  assert.ok(end.token);
  const resumed = await client(token);
  assert.equal(resumed.ended, true);
  assert.equal(app.m.rooms.size, 0);
  const visitors = [...app.m.sessions.values()];
  assert.ok(visitors.every((v) => v.ending?.offer && !v.room));
});
test("only receipts and active hearts count, even beyond the history buffer", async () => {
  const { a, b, room } = await pair();
  const current = [...app.m.rooms][0];
  const nonce = randomUUID();
  a.emit("chat:send", { room, text: "private", nonce });
  const msg = await once<{ id: string }>(b, "chat:message");
  a.emit("chat:received", { room, ids: [msg.id] });
  a.emit("chat:react", { room, id: msg.id, active: true });
  assert.equal(await once(a, "error:message"), "invalid");
  assert.equal(current.delivered, 0);
  b.emit("chat:received", { room, ids: [msg.id, msg.id] });
  await once(a, "chat:delivered");
  b.emit("chat:received", { room, ids: [msg.id] });
  for (const active of [true, false, true]) {
    b.emit("chat:react", { room, id: msg.id, active });
    await once(a, "chat:reaction");
    assert.equal(current.reactions, active ? 1 : 0);
  }
  current.history.shift();
  a.emit("chat:send", { room, text: "unconfirmed", nonce: randomUUID() });
  await once(a, "chat:ack");
  current.since = Date.now() - 47000;
  const one = once<Ending>(a, "meet:state"),
    two = once<Ending>(b, "meet:state");
  a.emit("chat:leave", { room });
  const { memory } = await one;
  assert.deepEqual(memory, (await two).memory);
  assert.deepEqual(Object.keys(memory).sort(), [
    "delivered",
    "quote",
    "reactions",
    "seconds",
    "start",
  ]);
  assert.equal(memory.delivered, 1);
  assert.equal(memory.reactions, 1);
  assert.equal(memory.seconds, 47);
  assert.equal(current.history.length, 0);
});

type GroupState = import("@ochena/shared").GroupState;
type GroupSummary = import("@ochena/shared").GroupSummary;
const consentGroup = { adult: true, rules: true };
async function groupGuest(token?: string) {
  const guest = await client(token);
  const state = {
    ...guest,
    room: null as GroupState | null,
    rooms: [] as GroupSummary[],
    lines: [] as string[],
    typing: [] as string[],
    call: (payload: object): Promise<string | null> =>
      guest.s.timeout(3000).emitWithAck("group", payload),
  };
  guest.s.on("group:state", (r) => (state.room = r));
  guest.s.on("group:list", (r) => (state.rooms = r));
  guest.s.on("group:line", (_, l) => state.lines.push(l.text));
  guest.s.on("group:typing", (_, id) => state.typing.push(id));
  assert.equal(await state.call({ op: "sync" }), null);
  return state;
}
test("group capacity is atomic, chat is isolated, duplicates are safe and a dropped seat resumes", async () => {
  const [owner, ...guests] = await Promise.all(
    Array.from({ length: 8 }, () => groupGuest()),
  );
  assert.equal(
    await owner.call({
      op: "create",
      name: "Friends",
      private: false,
      ...consentGroup,
    }),
    null,
  );
  const room = owner.room!.id;
  const enter = { op: "join", code: room, ...consentGroup };
  const results = await Promise.all(guests.map((g) => g.call(enter)));
  assert.equal(results.filter((x) => x === "full").length, 2);
  const members = [owner, ...guests.filter((g) => g.room)];
  const outsiders = guests.filter((g) => !g.room);
  assert.equal(members.length, 6);
  assert.equal(new Set(members.map((g) => g.room!.me)).size, 6);
  assert.equal(await owner.call(enter), "busy");
  assert.equal(
    await outsiders[0].call({ op: "random", ...consentGroup }),
    "empty",
  );
  assert.equal(
    await outsiders[1].call({
      op: "create",
      name: "Elsewhere",
      private: false,
      ...consentGroup,
    }),
    null,
  );
  const send = { op: "send", room, nonce: randomUUID(), text: "hello" };
  for (const o of outsiders) {
    assert.equal(await o.call(send), "stale");
    assert.equal(await o.call({ op: "typing", room, active: true }), "stale");
  }
  await Promise.all(
    members.map(async (g, i) =>
      assert.equal(await g.call({ ...send, text: "hello " + i }), null),
    ),
  );
  assert.equal(await owner.call({ ...send, text: "hello 0" }), null);
  assert.equal(await owner.call({ op: "typing", room, active: true }), null);
  await wait(60);
  for (const g of members) {
    assert.equal(g.room!.members.length, 6);
    assert.equal(g.lines.length, 6);
    assert.equal(new Set(g.lines).size, 6);
    if (g !== owner) assert.deepEqual(g.typing, [owner.room!.me]);
  }
  for (const g of outsiders) {
    assert.deepEqual(g.lines, []);
    assert.deepEqual(g.typing, []);
  }
  const id = owner.room!.me;
  owner.s.disconnect();
  await wait(65);
  assert.equal(await outsiders[0].call(enter), "full");
  const resumed = await groupGuest(owner.token);
  assert.equal(resumed.room!.me, id);
  assert.equal(
    resumed.room!.lines.filter((x) => x.kind === "message").length,
    6,
  );
  resumed.s.disconnect();
  await wait(1650);
  assert.equal(await outsiders[0].call(enter), null);
  assert.equal(outsiders[0].room!.lines.length, 1);
  assert.equal(outsiders[0].room!.members.length, 6);
  await Promise.all(guests.map((g) => g.call({ op: "close" })));
});
test("private group invite, safety, block, report evidence, random public join and grace expiry", async () => {
  const [a, b, c] = await Promise.all([
    groupGuest(),
    groupGuest(),
    groupGuest(),
  ]);
  const create = {
    op: "create",
    name: "Tea club",
    private: true,
    ...consentGroup,
  };
  assert.equal(await a.call({ ...create, adult: false }), "invalid");
  assert.equal(await a.call({ ...create, name: "example.com" }), "private");
  assert.equal(await a.call(create), null);
  const { id: room, code, me } = a.room!;
  assert.match(code, /^[a-f0-9]{64}$/);
  assert.deepEqual(b.rooms, []);
  assert.equal(await b.call({ op: "random", ...consentGroup }), "empty");
  const enter = { op: "join", code, ...consentGroup };
  assert.equal(await b.call({ ...enter, code: room }), "closed");
  assert.equal(await b.call(enter), null);
  assert.equal(await c.call(enter), null);
  const send = (text: string) => ({
    op: "send",
    text,
    room,
    nonce: randomUUID(),
  });
  assert.equal(await a.call(send("example.com")), "private");
  assert.equal(await c.call(send("unrelated")), null);
  assert.equal(await a.call(send("test evidence")), null);
  assert.equal(await a.call(send("test evidence")), null);
  assert.equal(await a.call(send("test evidence")), "repeat");
  assert.equal(await a.call(send("burst")), "limit");
  const description = randomUUID();
  assert.equal(
    await b.call({
      op: "report",
      room,
      target: me,
      reason: "Spam",
      description,
    }),
    null,
  );
  assert.equal(b.room, null);
  assert.equal(await b.call(enter), "closed");
  const report = await db.report.findFirstOrThrow({
    where: { optionalDescription: description },
    include: { evidence: true },
  });
  assert.match(JSON.stringify(report.evidence), /test evidence/);
  assert.doesNotMatch(JSON.stringify(report.evidence), /unrelated/);
  await db.report.delete({ where: { id: report.id } });
  assert.equal(await c.call({ op: "block", room, target: me }), null);
  assert.equal(await c.call(enter), "closed");
  assert.equal(await a.call({ op: "leave", room }), null);
  assert.equal(await a.call(enter), "closed");
  assert.equal(await b.call({ ...create, private: false }), null);
  assert.equal(await c.call({ op: "random", ...consentGroup }), null);
  assert.equal(c.room!.id, b.room!.id);
  b.s.disconnect();
  c.s.disconnect();
  await wait(1650);
  assert.deepEqual(a.rooms, []);
  const d = await groupGuest();
  assert.deepEqual(d.rooms, []);
});
