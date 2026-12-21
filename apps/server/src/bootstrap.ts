import { db } from "./config";
import { z } from "@ochena/shared";
import argon2 from "argon2";
try {
  const email = z.email().parse(process.env.ADMIN_EMAIL).toLowerCase();
  const passwordHash = await argon2.hash(
    z.string().min(14).max(128).parse(process.env.ADMIN_PASSWORD),
    { type: argon2.argon2id },
  );
  await db.admin.create({ data: { email, passwordHash } });
  console.log("Created administrator");
} catch {
  console.error("Check database, unique email and 14–128 character password");
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
