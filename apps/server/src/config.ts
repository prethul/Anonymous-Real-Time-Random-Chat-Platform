import "dotenv/config";
import { z } from "@ochena/shared";
import { PrismaClient } from "@prisma/client";
const num = (n: number) =>
  z.coerce.number().int().positive().max(100000).default(n);
const secret = z.string().min(32);
const dbUrl = z.string().regex(/^postgres(ql)?:\/\//);
const config = z
  .object({
    NODE_ENV: z
      .enum(["test", "development", "production"])
      .default("development"),
    PORT: num(4000),
    CLIENT_URL: z.url().refine((s) => new URL(s).origin === s),
    DATABASE_URL: dbUrl,
    DIRECT_URL: dbUrl,
    SESSION_SECRET: secret,
    ADMIN_SESSION_SECRET: secret,
    ADMIN_PROXY_SECRET: secret,
    REPORT_RETENTION_DAYS: num(7),
    RECONNECT_GRACE_SECONDS: num(15).transform((n) => Math.min(n, 15)),
    MATCH_FALLBACK_SECONDS: num(15),
    SESSION_HOURS: num(24),
    WALL_POST_LIMIT: num(2000).pipe(z.number().max(2000)),
    WALL_COMMENT_LIMIT: num(500).pipe(z.number().max(1000)),
    MESSAGES_PER_MINUTE: num(40),
    MATCHES_PER_MINUTE: num(10),
    REPORTS_PER_HOUR: num(5),
    LOGIN_ATTEMPTS: num(10),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
  })
  .refine(
    (e) =>
      new Set([e.SESSION_SECRET, e.ADMIN_SESSION_SECRET, e.ADMIN_PROXY_SECRET])
        .size === 3 &&
      (e.NODE_ENV !== "production" || e.CLIENT_URL.startsWith("https://")),
  )
  .safeParse(process.env);
if (!config.success)
  throw Error(
    "Check environment variables and distinct secrets in apps/server/.env",
  );
export const env = config.data;
export const db = new PrismaClient();
