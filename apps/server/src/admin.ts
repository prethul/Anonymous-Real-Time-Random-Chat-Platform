import { wallAdmin } from "./wall-admin";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { createHmac, randomBytes } from "node:crypto";
import argon2 from "argon2";
import { z } from "@ochena/shared";
import { env, db } from "./config";
import { day } from "./storage";
import { Matcher } from "./matching";

const login = z.strictObject({
  email: z.email(),
  password: z.string().min(1).max(128),
});
const digest = (s: string) =>
  createHmac("sha256", env.ADMIN_SESSION_SECRET).update(s).digest("hex");
export function admin(m: Matcher) {
  const api = Router();
  const sessions = new Map<string, { email: string; expires: number }>();
  api.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (req.get("x-proxy-key") !== env.ADMIN_PROXY_SECRET)
      return res.sendStatus(403);
    next();
  });
  api.post(
    "/login",
    rateLimit({
      limit: env.LOGIN_ATTEMPTS,
      windowMs: 600000,
      skipSuccessfulRequests: true,
    }),
    async (req, res) => {
      const data = login.parse(req.body);
      const row = await db.admin.findUnique({
        where: { email: data.email.toLowerCase() },
      });
      if (!row || !(await argon2.verify(row.passwordHash, data.password)))
        return res.sendStatus(401);
      await db.admin.update({
        where: { id: row.id },
        data: { lastLoginAt: new Date() },
      });
      for (const [key, s] of sessions)
        if (s.expires <= Date.now()) sessions.delete(key);
      const token = randomBytes(32).toString("hex");
      sessions.set(digest(token), {
        email: row.email,
        expires: Date.now() + 3600000,
      });
      res.json({ token });
    },
  );
  api.use((req, res, next) => {
    const key = digest(req.get("x-admin-token") || "");
    const session = sessions.get(key);
    if (!session || session.expires <= Date.now()) {
      sessions.delete(key);
      return res.sendStatus(401);
    }
    res.locals = { key, email: session.email };
    next();
  });
  api.use("/wall", wallAdmin);
  api.post("/logout", (_, res) => {
    sessions.delete(res.locals.key);
    res.sendStatus(204);
  });
  api.get("/me", (_, res) => res.json({ email: res.locals.email }));
  api.get("/stats", async (_, res) => {
    const today = await db.dailyAnalytics.findUnique({
      where: { date: day() },
    });
    const pending = await db.report.count({
      where: { status: "PENDING", expiresAt: { gt: new Date() } },
    });
    res.json({
      ...m.stats(),
      matches: today?.totalMatches || 0,
      messages: today?.totalMessages || 0,
      pending,
    });
  });
  const page = z.coerce.number().int().min(1).max(100000).default(1);
  api.get("/reports", async (req, res) => {
    const skip = (page.parse(req.query.page) - 1) * 20;
    res.json(
      await db.report.findMany({
        where: { expiresAt: { gt: new Date() } },
        select: { id: true, createdAt: true, reason: true, status: true },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take: 20,
      }),
    );
  });
  api.get("/reports/:id", async (req, res) => {
    const report = await db.report.findFirst({
      where: {
        id: z.uuid().parse(req.params.id),
        expiresAt: { gt: new Date() },
      },
      include: { evidence: true },
    });
    if (!report) return res.sendStatus(404);
    if (report.evidence && report.evidence.expiresAt <= new Date())
      report.evidence = null;
    res.json(report);
  });
  api.patch("/reports/:id", async (req, res) => {
    const data = z
      .strictObject({ status: z.enum(["RESOLVED", "DISMISSED"]) })
      .parse(req.body);
    const result = await db.report.updateMany({
      where: {
        id: z.uuid().parse(req.params.id),
        status: "PENDING",
        expiresAt: { gt: new Date() },
      },
      data: { ...data, reviewedAt: new Date() },
    });
    res.sendStatus(result.count ? 204 : 409);
  });
  api.get("/bans", async (req, res) => {
    res.json(
      await db.ban.findMany({
        where: { isActive: true, expiresAt: { gt: new Date() } },
        select: { id: true, reason: true, expiresAt: true },
        orderBy: { expiresAt: "asc" },
        take: 20,
        skip: (page.parse(req.query.page) - 1) * 20,
      }),
    );
  });
  api.post("/bans", async (req, res) => {
    const data = z
      .strictObject({
        reportId: z.uuid(),
        hours: z.number().int().min(1).max(24),
      })
      .parse(req.body);
    const r = await db.report.findFirst({
      where: { id: data.reportId, expiresAt: { gt: new Date() } },
      include: { reported: true },
    });
    const hash = r?.reported?.hashedSessionIdentifier;
    if (!hash || !m.sessions.has(hash)) return res.sendStatus(410);
    const expiresAt = new Date(Date.now() + 3600000 * data.hours);
    const ban = { expiresAt, isActive: true, reason: r!.reason };
    const row = await db.ban.upsert({
      where: { hashedSessionIdentifier: hash },
      create: { ...ban, hashedSessionIdentifier: hash },
      update: ban,
    });
    m.ban(hash, +expiresAt);
    res.status(201).json({ id: row.id });
  });
  api.delete("/bans/:id", async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const ban = await db.ban.findUnique({ where: { id } });
    if (!ban) return res.sendStatus(404);
    await db.ban.update({ where: { id }, data: { isActive: false } });
    m.ban(ban.hashedSessionIdentifier, 0);
    res.sendStatus(204);
  });
  return api;
}
