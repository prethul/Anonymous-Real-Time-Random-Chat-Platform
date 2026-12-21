import { test, expect, Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import argon2 from "argon2";
import dotenv from "dotenv";
dotenv.config({ path: "apps/server/.env", quiet: true });
const db = new PrismaClient();
async function english(page: Page) {
  await page.goto("/");
  await expect(page).toHaveTitle("Strangers Meet");
  await expect(page.getByText("Start Chatting")).toBeVisible();
  await page.getByRole("button", { name: "বাংলা", exact: true }).click();
  await page.reload();
  await expect(page.getByText("কথা শুরু করুন")).toBeVisible();
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await expect(page.getByText(/\d+ online/)).toBeVisible();
}
async function enter(page: Page) {
  await page.getByText("Start Chatting").click();
  const music = page.getByRole("button", { name: "Music", exact: true });
  if ((await music.getAttribute("aria-pressed")) !== "true")
    await music.click();
  for (const el of await page.getByRole("checkbox").all()) await el.check();
  await page.getByText("Find someone", { exact: true }).click();
}
test("responsive landing, consent, chat, reload, block and moderation", async ({
  page,
  browser,
}) => {
  expect(["localhost", "127.0.0.1"]).toContain(
    new URL(process.env.DATABASE_URL!).hostname,
  );
  const email = randomUUID() + "@example.org",
    password = randomUUID();
  await db.admin.create({
    data: { email, passwordHash: await argon2.hash(password) },
  });
  try {
    const b = await browser.newPage();
    await english(page);
    await page.getByTitle("Theme").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.getByTitle("Theme").click();
    async function sizes(name: string) {
      for (const width of [360, 390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 810 });
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
          .toBeLessThanOrEqual(width);
        if (width === 360 || width === 1440)
          await page.screenshot({
            path: "test-results/" + name + width + ".png",
            fullPage: true,
          });
      }
    }
    await page.evaluate(() =>
      Promise.all(
        document
          .getAnimations()
          .filter((a) => a.effect?.getTiming().iterations === 1)
          .map((a) => a.finished),
      ),
    );
    await sizes("home");
    await enter(page);
    await page.getByText("Cancel Search").click();
    await enter(page);
    await expect(page.getByText("Cancel Search")).toBeVisible();
    await english(b);
    await enter(b);
    await expect(page.getByText("Stranger", { exact: true })).toBeVisible();
    await sizes("chat");
    await page.setViewportSize({ width: 360, height: 715 });
    await page.getByRole("textbox").fill("বাংলা hello");
    await expect(b.getByText(/Stranger is typing/)).toBeVisible();
    await page.getByRole("textbox").press("Enter");
    await expect(b.getByText("বাংলা hello")).toBeVisible();
    await b.reload();
    await expect(b.getByText("বাংলা hello")).toBeVisible();
    await b.getByRole("textbox").fill("response");
    await b.getByRole("textbox").press("Enter");
    await expect(page.getByText("response")).toBeVisible();
    await page.getByRole("button", { name: "Report" }).click();
    await page.getByRole("combobox").selectOption("Spam");
    await page.getByPlaceholder("Details (optional)").fill(email.split("@")[0]);
    await page.getByText("Submit report").click();
    await expect(b.getByText("The stranger left the chat.")).toBeVisible();
    await page.goto("/admin");
    await expect(page.getByRole("button", { name: "Sign in" })).toBeEnabled();
    await page.getByPlaceholder("Admin email").fill(email);
    await page.getByPlaceholder("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page
      .getByText(/Spam · PENDING/)
      .first()
      .click();
    await expect(page.getByText(/বাংলা hello/)).toBeVisible();
    await page.getByText("Resolve", { exact: true }).click();
    await expect(page.getByText(/Spam · RESOLVED/).first()).toBeVisible();
    await page.getByText("Logout").click();
    await expect(page.getByText("Moderator sign in")).toBeVisible();
    const c = await browser.newPage();
    await english(c);
    await b.getByText("Find another stranger").click();
    await enter(c);
    await c.getByRole("button", { name: "Block", exact: true }).click();
    await c.getByText("Confirm block").click();
    await expect(b.getByText("The stranger left the chat.")).toBeVisible();
    await b.close();
    await c.close();
  } finally {
    await db.report.deleteMany({
      where: { optionalDescription: email.split("@")[0] },
    });
    await db.admin.delete({ where: { email } });
    await db.$disconnect();
  }
});
