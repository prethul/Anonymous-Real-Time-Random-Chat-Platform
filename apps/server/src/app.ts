import express, { ErrorRequestHandler } from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { interests, z, ClientEvents, ServerEvents } from "@ochena/shared";
import { db, env } from "./config";
import { admin } from "./admin";
import { Matcher } from "./matching";
import { attach } from "./sockets";
import { sweepWall } from "./wall-social";
import { cleanup } from "./storage";
import { Limits } from "./safety";
import proxyaddr from "proxy-addr";

export function createApp() {
  const app = express();
  const server = createServer(app);
  const m = new Matcher();
  const ips = new Limits();
  const io = new Server<ClientEvents, ServerEvents>(server, {
    cors: { origin: env.CLIENT_URL },
    maxHttpBufferSize: 8192,
    connectTimeout: 10000,
    pingInterval: 10000,
    pingTimeout: 8000,
    allowRequest(req, done) {
      const ip = proxyaddr(req, (_, i) => i < env.TRUST_PROXY_HOPS);
      done(
        null,
        req.headers.origin === env.CLIENT_URL && ips.take("connect" + ip, 100),
      );
    },
  });
  io.use((s, next) => {
    s.data.ip = proxyaddr(s.request, (_, i) => i < env.TRUST_PROXY_HOPS);
    next();
  });
  const groups = attach(io, m, ips);
  app.set("trust proxy", env.TRUST_PROXY_HOPS);
  app.use(
    helmet(),
    cors({ origin: env.CLIENT_URL }),
    express.json({ limit: "8kb" }),
  );
  app.get("/health", async (_, res) => {
    await db.$queryRaw`SELECT 1`;
    res.json({ ok: true });
  });
  app.use(rateLimit({ windowMs: 60000, limit: 240 }));
  app.get("/api/stats", (_, res) => res.json({ online: m.stats().online }));
  app.get("/api/interests", (_, res) => res.json(interests));
  app.set("wallIO", io);
  app.use("/api/admin", admin(m));
  const handler: ErrorRequestHandler = (err, _req, res, _next) => {
    const status =
      err instanceof z.ZodError || err.status === 400
        ? 400
        : err.status === 413
          ? 413
          : 503;
    if (status === 503) console.warn("Request unavailable");
    res
      .status(status)
      .json({ error: status === 503 ? "Unavailable" : "Invalid request" });
  };
  app.use(handler);
  const sweep = () => {
    ips.sweep();
    void sweepWall().catch(() => console.warn("Wall sweep failed"));
    void cleanup().catch(() => console.warn("Retention sweep failed"));
  };
  sweep();
  const timer = setInterval(() => {
    m.tick();
    groups.tick();
  }, 500);
  const expiry = setInterval(sweep, 60000);
  async function close() {
    clearInterval(timer);
    clearInterval(expiry);
    for (const room of m.rooms) m.end(room);
    await io.close();
    await db.$disconnect();
  }
  return { server, m, close };
}
