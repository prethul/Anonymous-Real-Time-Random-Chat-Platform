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
import { Match } from "@ochena/shared";

assert.ok(
  ["localhost", "127.0.0.1"].includes(new URL(env.DATABASE_URL).hostname) &&
    env.NODE_ENV !== "production",
  "Use a disposable local database",
);
env.RECONNECT_GRACE_SECONDS = 1;
env.MATCH_FALLBACK_SECONDS = 1;
env.MESSAGES_PER_MINUTE = 4;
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
    extraHeaders: { Origin: env.CLIENT_URL },
    reconnection: false,
  });
  clients.push(s);
  await once(s, "connect");
  const ready = once<{ token: string }>(s, "session:ready");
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
  a.emit("chat:block", { room });
  await once(b, "chat:ended");
  for (const v of app.m.sessions.values()) v.recent.clear();
  await Promise.all([join(a), join(b)]);
  assert.equal(app.m.waiting.size, 2);
});
test("report evidence, admin authorization, ban, review, logout and retention", async (t) => {
  const { a, b, room } = await pair();
  b.emit("chat:send", { text: "report fixture", room, nonce: randomUUID() });
  await once(a, "chat:message");
  const description = randomUUID();
  a.emit("chat:report", { room, reason: "Spam", description });
  await once(a, "report:success");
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
