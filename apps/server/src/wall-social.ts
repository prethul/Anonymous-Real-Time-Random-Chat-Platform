import { Prisma, WallUser } from "@prisma/client";
import { z } from "@ochena/shared";
import { db, env } from "./config";
import { Limits } from "./safety";
import { clean, fail, quota, visible } from "./wall-rules";
const id = z.uuid();
export const socialSchema = z.discriminatedUnion("op", [
  z.strictObject({ op: z.enum(["inbox", "read", "leave"]) }),
  z.strictObject({ op: z.literal("settings"), incoming: z.boolean() }),
  z.strictObject({
    op: z.enum([
      "request",
      "accept",
      "decline",
      "end",
      "room",
      "blockRoom",
      "reportRoom",
    ]),
    id,
  }),
  z.strictObject({ op: z.literal("message"), id, body: z.string() }),
]);
type Social = z.infer<typeof socialSchema>;
export type Notify = (owner: string, area?: "inbox" | "room") => void;
export async function notify(
  tx: Prisma.TransactionClient,
  owner: string,
  text: string,
  post?: string,
) {
  await tx.wallNotice.create({ data: { owner, text, post } });
}
export async function block(
  tx: Prisma.TransactionClient,
  author: string,
  other: string,
) {
  await tx.wallBlock.upsert({
    where: { author_other: { author, other } },
    create: { author, other },
    update: {},
  });
  await tx.wallRoom.updateMany({
    where: { pair: [author, other].sort().join(":") },
    data: { pair: null, state: "closed" },
  });
}
export async function social(
  user: WallUser,
  q: Social,
  limits: Limits,
  ip: string,
  emit: Notify,
) {
  const author = user.id,
    now = new Date();
  const membership = { OR: [{ sender: author }, { recipient: author }] };
  if (q.op === "inbox") {
    const [unread, notices, rooms] = await Promise.all([
      db.wallNotice.count({ where: { owner: author, read: false } }),
      db.wallNotice.findMany({
        where: { owner: author },
        select: { id: true, text: true, post: true, read: true, created: true },
        orderBy: { created: "desc" },
        take: 40,
      }),
      db.wallRoom.findMany({
        where: {
          ...membership,
          expires: { gt: now },
          state: { in: ["active", "pending"] },
        },
        include: {
          fromUser: { select: { name: true } },
          toUser: { select: { name: true } },
        },
        orderBy: { updated: "desc" },
        take: 100,
      }),
    ]);
    return {
      unread,
      notices,
      incoming: user.incoming,
      rooms: rooms.map((r) => ({
        id: r.id,
        name: r.sender === author ? r.toUser.name : r.fromUser.name,
        incoming: r.recipient === author,
        state: r.state,
        expires: r.expires,
        post: r.post,
      })),
    };
  }
  if (q.op === "read") {
    await db.wallNotice.updateMany({
      where: { owner: author, read: false },
      data: { read: true },
    });
    emit(author);
    return;
  }
  if (q.op === "settings") {
    quota(limits, author, ip, "settings", 10);
    const pending = !q.incoming
      ? await db.wallRoom.findMany({
          where: { recipient: author, state: "pending" },
          select: { sender: true },
        })
      : [];
    await db.$transaction(async (tx) => {
      await tx.wallUser.update({
        where: { id: author },
        data: { incoming: q.incoming },
      });
      if (!q.incoming)
        await tx.wallRoom.updateMany({
          where: { recipient: author, state: "pending" },
          data: { state: "closed", pair: null },
        });
    });
    for (const r of pending) emit(r.sender);
    emit(author);
    return;
  }
  if (!("id" in q)) fail();
  if (q.op !== "room")
    quota(
      limits,
      author,
      ip,
      q.op,
      q.op === "request" || q.op === "reportRoom" ? 5 : 35,
      q.op === "request" || q.op === "reportRoom" ? 3600000 : 60000,
    );
  const result = await db.$transaction(
    async (tx) => {
      if (q.op === "request") {
        const target = await tx.wallEntry.findFirst({
          where: { ...visible(author), id: q.id, post: null },
          include: { user: true },
        });
        if (
          !target ||
          target.author === author ||
          !target.user.incoming ||
          target.user.suspended
        )
          fail("Requests unavailable.");
        const other = target.author,
          pair = [other, author].sort().join(":");
        await tx.wallRoom.updateMany({
          where: { pair, expires: { lte: now } },
          data: { pair: null, state: "closed" },
        });
        if (
          await tx.wallRoom.findFirst({
            where: {
              sender: author,
              recipient: other,
              created: { gt: new Date(+now - 3600000) },
            },
          })
        )
          fail("Please wait before requesting again.");
        await tx.wallRoom.create({
          data: {
            pair,
            sender: author,
            recipient: other,
            post: q.id,
            expires: new Date(+now + 86400000),
          },
        });
        await notify(tx, other, user.name + " requested a private chat.", q.id);
        return { other };
      }
      const room = await tx.wallRoom.findFirst({
        where: {
          ...membership,
          id: q.id,
          expires: { gt: now },
          state: { not: "closed" },
        },
      });
      if (!room) fail("This conversation is unavailable or expired.");
      const other = room.sender === author ? room.recipient : room.sender;
      if (q.op === "blockRoom") {
        await block(tx, author, other);
        return { other };
      }
      if (q.op === "reportRoom") {
        const messages = await tx.wallMessage.findMany({
          where: { room: q.id },
          orderBy: { created: "desc" },
          take: 10,
        });
        await tx.wallReport.create({
          data: {
            author,
            room: q.id,
            reason: "Chat abuse",
            evidence:
              messages
                .reverse()
                .map(
                  (m) =>
                    (m.author === author ? "Reporter" : "Reported") +
                    " · " +
                    m.body,
                )
                .join("\n") || "Invitation from " + room.state + " room",
          },
        });
      }
      if (q.op === "end" || q.op === "decline" || q.op === "reportRoom") {
        if (
          q.op === "decline" &&
          (room.state !== "pending" || room.recipient !== author)
        )
          fail();
        await tx.wallRoom.update({
          where: { id: q.id },
          data: { state: "closed", pair: null },
        });
        return { other };
      }
      if (q.op === "accept") {
        if (
          room.recipient !== author ||
          room.state !== "pending" ||
          !user.incoming
        )
          fail();
        await tx.wallRoom.update({
          where: { id: q.id },
          data: { state: "active", expires: new Date(+now + 86400000) },
        });
        await notify(tx, other, user.name + " accepted your chat request.");
        return { other };
      }
      if (room.state !== "active") fail();
      if (q.op === "room") {
        const messages = await tx.wallMessage.findMany({
          where: { room: q.id },
          orderBy: { created: "desc" },
          take: 60,
        });
        return {
          messages: messages
            .reverse()
            .map((m) => ({
              id: m.id,
              mine: m.author === author,
              body: m.body,
            })),
        };
      }
      if (q.op !== "message") fail();
      const body = clean(q.body, 500);
      if (
        await tx.wallMessage.findFirst({
          where: {
            room: q.id,
            author,
            body,
            created: { gt: new Date(+now - 60000) },
          },
        })
      )
        fail("Repeated message.");
      await tx.wallMessage.create({ data: { author, room: q.id, body } });
      return { other };
    },
    { isolationLevel: "Serializable" },
  );
  if (result.messages) return result.messages;
  for (const member of [author, result.other]) {
    if (q.op !== "message") emit(member);
    if (q.op !== "request") emit(member, "room");
  }
}
export async function sweepWall() {
  const now = new Date();
  await db.$transaction([
    db.wallRoom.updateMany({
      where: { state: { not: "closed" }, expires: { lte: now } },
      data: { state: "closed", pair: null },
    }),
    db.wallMessage.deleteMany({ where: { chat: { state: "closed" } } }),
    db.wallNotice.deleteMany({
      where: { created: { lt: new Date(+now - 30 * 86400000) } },
    }),
    db.wallReport.updateMany({
      where: {
        created: { lt: new Date(+now - env.REPORT_RETENTION_DAYS * 86400000) },
        evidence: { not: "[expired]" },
      },
      data: { evidence: "[expired]" },
    }),
  ]);
}
