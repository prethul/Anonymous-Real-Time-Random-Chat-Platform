import { db, env } from "./config";
import { randomUUID } from "node:crypto";
import { report, z, Message } from "@ochena/shared";
export const day = () =>
  new Date(new Date(Date.now() + 21600000).toISOString().slice(0, 10));
export function count(
  field: "totalMatches" | "totalMessages" | "totalSessions" | "totalReports",
) {
  const date = day();
  void db.dailyAnalytics
    .upsert({
      where: { date },
      create: { date, [field]: 1 },
      update: { [field]: { increment: 1 } },
    })
    .catch(() => console.warn("Counter unavailable"));
}
export function duration(seconds: number) {
  void db.$executeRaw`INSERT INTO "DailyAnalytics" (id,date,completed,"averageChatDuration") VALUES (${randomUUID()},${day()},1,${seconds}) ON CONFLICT(date) DO UPDATE SET "averageChatDuration"=("DailyAnalytics"."averageChatDuration"*"DailyAnalytics".completed+EXCLUDED."averageChatDuration")/("DailyAnalytics".completed+1),"completed"="DailyAnalytics".completed+1`.catch(
    () => console.warn("Duration unavailable"),
  );
}
export async function saveReport(
  author: string,
  subject: string,
  input: z.infer<typeof report>,
  history: Message[],
) {
  const expiresAt = new Date(Date.now() + env.REPORT_RETENTION_DAYS * 86400000);
  await db.report.create({
    data: {
      reporterSessionReference: author,
      reportedSessionReference: subject,
      reason: input.reason,
      optionalDescription: input.description,
      expiresAt,
      evidence: {
        create: {
          expiresAt,
          limitedMessageEvidence: history
            .slice(-10)
            .map(({ mine, time, text }) => ({
              speaker: mine ? "Reporter" : "Reported",
              time,
              text,
            })),
        },
      },
    },
  });
  count("totalReports");
}
export async function cleanup() {
  const where = { expiresAt: { lte: new Date() } };
  await db.$transaction([
    db.reportEvidence.deleteMany({ where }),
    db.report.deleteMany({ where }),
    db.ban.deleteMany({ where }),
    db.anonymousSession.deleteMany({ where }),
  ]);
}
