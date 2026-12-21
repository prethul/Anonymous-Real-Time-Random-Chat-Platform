import { createApp } from "./app";
import { env, db } from "./config";
try {
  await db.$connect();
  const app = createApp();
  app.server.listen(env.PORT, "0.0.0.0", () =>
    console.log("Listening on port", env.PORT),
  );
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, () => void app.close());
} catch {
  console.error("Startup failed. Check database connection and configuration.");
  process.exitCode = 1;
}
