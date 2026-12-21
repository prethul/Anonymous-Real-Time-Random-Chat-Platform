import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
const secret = () => randomBytes(32).toString("hex");
const proxy = secret();
const paths = ["apps/server/.env", "apps/web/.env"];
if (paths.some((f) => existsSync(f)))
  throw Error(
    "Existing .env detected. Keep your files and configure missing values manually.",
  );
for (const f of paths) {
  const config = readFileSync(f + ".example", "utf8")
    .replace(/^ADMIN_PROXY_SECRET=$/m, "ADMIN_PROXY_SECRET=" + proxy)
    .replace(/^(ADMIN_SESSION_SECRET|SESSION_SECRET)=$/gm, (key) => key + secret());
  writeFileSync(f, config, { flag: "wx", mode: 0o600 });
}
