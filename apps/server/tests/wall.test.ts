import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { io, Socket } from "socket.io-client";
import { db, env } from "../src/config";
import { createApp } from "../src/app";
import { WallResult } from "@ochena/shared";
import argon2 from "argon2";
assert.ok(
  ["127.0.0.1", "localhost"].includes(new URL(env.DATABASE_URL).hostname) &&
    env.NODE_ENV !== "production",
);
test("Wall permissions, feed and moderation", async (t) => {
  const app = createApp();
  const clients: Socket[] = [];
  t.after(async () => {
    for (const s of clients) s.disconnect();
    await app.close();
  });
  await new Promise<void>((resolve) =>
    app.server.listen(0, "127.0.0.1", resolve),
  );
  const address = app.server.address();
  assert.ok(address && typeof address !== "string");
  const url = "http://127.0.0.1:" + address.port;
  async function guest(token?: string) {
    const s = io(url, {
      extraHeaders: { Origin: env.CLIENT_URL },
      transports: ["websocket"],
    });
    clients.push(s);
    await new Promise<void>((resolve, reject) => {
      s.once("session:ready", () => resolve());
      s.once("connect_error", reject);
      s.emit("session:create", {});
    });
    async function run<T = boolean>(op: string, data: object = {}): Promise<T> {
      const r: WallResult = await s
        .timeout(5000)
        .emitWithAck("wall", { op, ...data });
      if (r.error) throw Error(r.error);
      return r.data as T;
    }
    const profile = await run<{
      token: string;
      name: string;
      categories: unknown[];
    }>("open", { token });
    return { run, s, profile };
  }
  const a = await guest(),
    b = await guest();
  assert.ok(a.profile.categories.length >= 10);
  const category = "Test " + randomUUID(),
    body = "বাংলা গল্প today";
  await db.wallCategory.create({ data: { name: category, icon: "🌙" } });
  const write = { body, category };
  await assert.rejects(
    a.run("write", { category, body: "a".repeat(env.WALL_POST_LIMIT + 1) }),
  );
  await a.run("write", write);
  await assert.rejects(a.run("write", write), /already/);
  await assert.rejects(a.run("write", { category, body: "01234567890" }));
  type Page = {
    items: {
      id: string;
      body: string;
      mine: boolean;
      kind: string;
      reactions: number;
      comments: number;
    }[];
  };
  const mine = await a.run<Page>("feed", { mode: "My Posts" });
  const { id } = mine.items[0];
  assert.equal(mine.items[0].body, body.normalize("NFC"));
  assert.doesNotMatch(JSON.stringify(mine), /author|token|hash/);
  await assert.rejects(b.run("write", { ...write, id }));
  await assert.rejects(b.run("delete", { id }));
  await a.run("write", { id, category, body: body + "!" });
  const c = await guest(a.profile.token);
  assert.equal(c.profile.name, a.profile.name);
  assert.ok(
    (await c.run<Page>("feed", { mode: "My Posts", post: id })).items[0].mine,
  );
  for (const kind of ["Like", "Like", "Love"])
    await b.run("react", { id, kind });
  const trend = await b.run<Page>("feed", {
    mode: "Trending",
    category,
    post: id,
  });
  assert.equal(trend.items[0].reactions, 1);
  assert.equal(trend.items[0].kind, "Love");
  assert.equal(
    (
      await b.run<Page>("feed", {
        mode: "Latest",
        category: "Confessions",
        post: id,
      })
    ).items.length,
    0,
  );
  await b.run("react", { id, kind: null });
  await assert.rejects(
    b.run("write", { post: id, body: "a".repeat(env.WALL_COMMENT_LIMIT + 1) }),
  );
  await b.run("write", { body: "A comment", post: id });
  const thread = { mode: "Latest", thread: id };
  const comment = (await a.run<Page>("feed", thread)).items[0].id;
  await a.run("write", { body: "A reply", post: id, reply: comment });
  const reply = (await b.run<Page>("feed", thread)).items[0].id;
  await assert.rejects(b.run("write", { body: "too deep", post: id, reply }));
  await b.run("react", { id: reply, kind: "Love" });
  await b.run("write", { id: comment, body: "Changed comment" });
  await a.run("report", { id: comment, reason: "Spam" });
  const email = randomUUID() + "@example.org",
    password = randomUUID();
  await db.admin.create({
    data: { email, passwordHash: await argon2.hash(password) },
  });
  const api = (path: string, token = "", data?: object) =>
    fetch(url + "/api/admin/" + path, {
      method: data ? "POST" : "GET",
      headers: {
        "content-type": "application/json",
        "x-proxy-key": env.ADMIN_PROXY_SECRET,
        "x-admin-token": token,
      },
      body: JSON.stringify(data),
    });
  assert.equal((await api("wall")).status, 401);
  const { token } = await (await api("login", "", { email, password })).json();
  const report = await db.wallReport.findFirstOrThrow({
    where: { entry: comment },
  });
  for (const action of ["remove", "restore"]) {
    assert.equal(
      (await api("wall", token, { action, id: report.id })).status,
      204,
    );
    assert.equal(
      (await a.run<Page>("feed", thread)).items.length,
      action === "remove" ? 1 : 2,
    );
  }
  const remove = { action: "post", id, removed: true };
  assert.equal((await api("wall", "", remove)).status, 401);
  assert.equal(
    (await api("wall", token, { ...remove, id: comment })).status,
    409,
  );
  const review = await (await api("wall", token)).json();
  const entry = review.entries.find((item: { id: string }) => item.id === id);
  assert.equal(entry.removed, false);
  assert.ok(!("author" in entry));
  for (const removed of [true, false]) {
    const action = { ...remove, removed };
    assert.equal((await api("wall", token, action)).status, 204);
    assert.equal((await api("wall", token, action)).status, 409);
    const feed = await b.run<Page>("feed", { mode: "Latest", post: id });
    assert.equal(feed.items.length, removed ? 0 : 1);
  }
  assert.equal(
    await db.wallAction.count({
      where: { admin: email, action: { contains: id } },
    }),
    2,
  );
  await b.run("delete", { id: comment });
  type Inbox = { unread: number; rooms: { id: string; state: string }[] };
  const d = await guest();
  await a.run("settings", { incoming: false });
  await assert.rejects(b.run("request", { id }));
  await a.run("settings", { incoming: true });
  await d.run("request", { id });
  const invitation = (await a.run<Inbox>("inbox")).rooms[0];
  await a.run("decline", { id: invitation.id });
  await assert.rejects(d.run("room", { id: invitation.id }));
  const temporary = await guest();
  await temporary.run("request", { id });
  const expired = (await temporary.run<Inbox>("inbox")).rooms[0];
  await db.wallRoom.update({
    where: { id: expired.id },
    data: { expires: new Date(Date.now() - 1000) },
  });
  await assert.rejects(a.run("accept", { id: expired.id }));
  await b.run("request", { id });
  await assert.rejects(b.run("request", { id }));
  const inbox = await a.run<Inbox>("inbox");
  assert.ok(inbox.unread > 0);
  await a.run("read");
  assert.equal((await a.run<Inbox>("inbox")).unread, 0);
  const room = { id: inbox.rooms[0].id };
  await assert.rejects(b.run("accept", room));
  await assert.rejects(b.run("message", { ...room, body: "before consent" }));
  await a.run("accept", room);
  await assert.rejects(d.run("room", room));
  await assert.rejects(d.run("message", { ...room, body: "intrusion" }));
  const signal = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("No update")), 3000);
    a.s.on("wall:update", (area) => {
      if (area === "room") {
        clearTimeout(timer);
        resolve();
      }
    });
  });
  await b.run("message", { ...room, body: "hello" });
  await signal;
  assert.equal(
    (await a.run<{ body: string }[]>("room", room))[0].body,
    "hello",
  );
  await b.run("block", { id });
  await assert.rejects(a.run("room", room));
  assert.equal(
    (await b.run<Page>("feed", { mode: "Latest", post: id })).items.length,
    0,
  );
  const author = (await db.wallEntry.findUniqueOrThrow({ where: { id } }))
    .author;
  await db.wallEntry.createMany({
    data: Array.from({ length: 14 }, (_, n) => ({
      author,
      category,
      body: "Page " + n,
      fingerprint: "p" + n,
      created: new Date(Date.now() - 3600000),
    })),
  });
  type Batch = Page & { cursor: { id: string; score: number } };
  for (const mode of ["My Posts", "Trending"]) {
    const first = await a.run<Batch>("feed", { mode, category });
    assert.equal(first.items.length, 12);
    assert.equal(first.items[0].id, id);
    const second = await a.run<Batch>("feed", {
      mode,
      category,
      cursor: first.cursor,
    });
    assert.equal(second.items.length, 3, mode);
    assert.equal(
      new Set([...first.items, ...second.items].map((i) => i.id)).size,
      15,
    );
  }
  await db.wallEntry.deleteMany({
    where: { author, id: { not: id }, post: null },
  });
  await a.run("delete", { id });
  assert.equal((await api("wall", token, remove)).status, 409);
  await db.wallCategory.update({
    where: { name: category },
    data: { enabled: false },
  });
  await assert.rejects(a.run("feed", thread));
  assert.equal(
    (await api("wall", token, { action: "suspend", id: report.id })).status,
    204,
  );
  await assert.rejects(b.run("feed", { mode: "Latest" }), /suspended/);
});
