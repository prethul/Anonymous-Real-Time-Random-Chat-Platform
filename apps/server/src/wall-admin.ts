import { Router } from "express";
import { z } from "@ochena/shared";
import { db } from "./config";
import { day } from "./storage";
export const wallAdmin = Router();
wallAdmin.get("/", async (req, res) => {
  const page = z.coerce
    .number()
    .int()
    .min(1)
    .max(10000)
    .default(1)
    .parse(req.query.page);
  const pagination = { skip: (page - 1) * 20, take: 20 };
  const active = { deleted: false, removed: false };
  const [
    posts,
    comments,
    users,
    today,
    removed,
    pending,
    reports,
    categories,
    history,
    activity,
  ] = await Promise.all([
    db.wallEntry.count({ where: { ...active, post: null } }),
    db.wallEntry.count({ where: { ...active, post: { not: null } } }),
    db.wallUser.count({
      where: { seen: { gt: new Date(Date.now() - 86400000) } },
    }),
    db.wallEntry.count({
      where: { post: null, created: { gte: new Date(+day() - 21600000) } },
    }),
    db.wallEntry.count({ where: { removed: true, deleted: false } }),
    db.wallReport.count({ where: { resolved: false } }),
    db.wallReport.findMany({
      ...pagination,
      orderBy: [{ resolved: "asc" }, { created: "desc" }],
      select: {
        id: true,
        reason: true,
        evidence: true,
        resolved: true,
        target: {
          select: { post: true, body: true, removed: true, deleted: true },
        },
      },
    }),
    db.wallCategory.findMany({
      orderBy: { name: "asc" },
      include: { _count: { select: { entries: { where: active } } } },
    }),
    db.wallAction.findMany({ ...pagination, orderBy: { created: "desc" } }),
    db.$queryRaw`SELECT to_char(created+interval '6 hours','YYYY-MM-DD') AS date,count(*)::int AS posts FROM "WallEntry"
 WHERE post IS NULL AND created >= ${new Date(+day() - 21600000 - 6 * 86400000)}
 GROUP BY 1 ORDER BY 1 DESC`,
  ]);
  res.json({
    stats: { posts, comments, users24h: users, today, removed, pending },
    reports,
    categories,
    history,
    activity,
  });
});
wallAdmin.post("/", async (req, res) => {
  const q = z
    .discriminatedUnion("action", [
      z.strictObject({
        action: z.literal("category"),
        name: z
          .string()
          .trim()
          .min(1)
          .max(48)
          .refine((n) => n !== "All"),
        enabled: z.boolean(),
      }),
      z.strictObject({
        action: z.enum(["remove", "restore", "suspend", "resolve"]),
        id: z.uuid(),
      }),
    ])
    .parse(req.body);
  const admin = res.locals.email;
  const ok = await db.$transaction(async (tx) => {
    if (q.action === "category") {
      const { name, enabled } = q;
      await tx.wallCategory.upsert({
        where: { name },
        create: { name, enabled, icon: "✨" },
        update: { enabled },
      });
      await tx.wallAction.create({
        data: { admin, action: (enabled ? "Enabled " : "Disabled ") + name },
      });
      return true;
    }
    const report = await tx.wallReport.findUnique({
      where: { id: q.id },
      include: { target: true, chat: true },
    });
    if (!report) return false;
    const { target, chat } = report;
    const owner =
      target?.author ??
      (chat?.sender === report.author ? chat.recipient : chat?.sender);
    if (!owner) return false;
    if (q.action === "suspend") {
      await tx.wallUser.update({
        where: { id: owner },
        data: { suspended: true },
      });
      await tx.wallRoom.updateMany({
        where: { OR: [{ sender: owner }, { recipient: owner }] },
        data: { state: "closed", pair: null },
      });
    }
    if (q.action === "remove" || q.action === "restore") {
      if (
        !target ||
        target.deleted ||
        target.removed === (q.action === "remove")
      )
        return false;
      await tx.wallEntry.update({
        where: { id: target.id, deleted: false },
        data: { removed: !target.removed },
      });
      await tx.wallNotice.create({
        data: {
          owner,
          text:
            "Moderation · Your " +
            (target.post ? "comment" : "post") +
            " was " +
            (target.removed ? "restored" : "removed") +
            ".",
        },
      });
    }
    await tx.wallReport.update({
      where: { id: q.id },
      data: { resolved: true },
    });
    await tx.wallAction.create({
      data: { admin, report: q.id, action: q.action },
    });
    return true;
  });
  if (ok) {
    const io = req.app.get("wallIO");
    io.to("wall").emit(
      "wall:update",
      q.action === "category" ? "categories" : "feed",
    );
    if (q.action !== "category") {
      const r = await db.wallReport.findUnique({
        where: { id: q.id },
        include: { target: true },
      });
      if (r?.target)
        io.to("guest:" + r.target.author).emit("wall:update", "inbox");
    }
  }
  res.sendStatus(ok ? 204 : 409);
});
