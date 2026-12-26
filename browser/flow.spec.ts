import { test, expect, Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import argon2 from "argon2";
import dotenv from "dotenv";
dotenv.config({ path: "apps/server/.env", quiet: true });
const db = new PrismaClient();
test("admin removes and restores an unreported Wall post live", async ({
  page,
  browser,
}) => {
  expect(["localhost", "127.0.0.1"]).toContain(
    new URL(process.env.DATABASE_URL!).hostname,
  );
  const admin = await browser.newPage();
  const email = randomUUID() + "@example.org";
  const password = randomUUID();
  const body = "Wall review " + randomUUID().replace(/[^a-f]/g, "");
  await db.admin.create({
    data: { email, passwordHash: await argon2.hash(password) },
  });
  try {
    await page.goto("/wall");
    await page.getByLabel("Post text").fill(body);
    await page.getByRole("button", { name: "Post", exact: true }).click();
    const post = page.locator("article").filter({ hasText: body });
    await expect(post).toBeVisible();
    await admin.goto("/admin");
    await admin.getByPlaceholder("Admin email").fill(email);
    await admin.getByPlaceholder("Password").fill(password);
    await admin.getByRole("button", { name: "Sign in" }).click();
    await admin.getByText("Anonymous Wall · Review").click();
    await admin.getByText("Manage Wall posts").click();
    const card = admin.locator("article").filter({ hasText: body });
    admin.on("dialog", (dialog) => dialog.accept());
    await card.getByText("Remove post").click();
    await expect(post).toHaveCount(0);
    await card.getByText("Restore post").click();
    await expect(post).toBeVisible();
    await expect(card.getByText("Remove post")).toBeVisible();
  } finally {
    await admin.close();
    await db.admin.delete({ where: { email } });
  }
});
async function english(page: Page) {
  await page.goto("/");
  await expect(page).toHaveTitle("Let's-ConnectBD");
  await expect(page.getByText("Start Chatting")).toBeVisible();
  await page.getByRole("button", { name: "বাংলা", exact: true }).click();
  await page.reload();
  await expect(page.getByText("কথা শুরু করুন")).toBeVisible();
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await expect(page.getByText(/\d+ online/)).toBeVisible();
}
test("rooftop themes and responsive start button", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  await english(page);
  const scene = page.locator(".rooftop");
  const night = scene.locator(".sky-night");
  await expect(night).toHaveCSS("transition-duration", "1.6s");
  for (const theme of ["light", "dark"]) {
    if (theme === "dark") await page.getByTitle("Theme").click();
    await expect(night).toHaveCSS("opacity", theme === "dark" ? "1" : "0");
    for (const width of [320, 360, 390, 650, 768, 801, 1024, 1440]) {
      await page.setViewportSize({ width, height: 810 });
      await scene
        .locator("img")
        .evaluateAll((images) =>
          Promise.all(images.map((img) => (img as HTMLImageElement).decode())),
        );
      const counter = page.locator(".online");
      expect(
        await counter.evaluate(
          (el) => el.clientHeight / parseFloat(getComputedStyle(el).lineHeight),
        ),
      ).toBeLessThan(3);
      const art = await scene.boundingBox();
      const intro = await page.locator(".intro").boundingBox();
      const button = await page.locator(".start-chat").boundingBox();
      if (width < 760) {
        expect(art!.y + art!.height).toBeLessThan(intro!.y);
        expect(button!.width).toBeGreaterThan(intro!.width * 0.85);
        const group = await page.locator(".explore").boundingBox();
        expect(group!.y).toBeGreaterThan(button!.y + button!.height);
      } else {
        expect(art!.x).toBeGreaterThan(intro!.x + intro!.width);
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      await page.screenshot({
        path: `test-results/${theme}${width}.png`,
        fullPage: true,
      });
    }
  }
  expect(errors).toEqual([]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(night).toHaveCSS("transition-duration", "0s");
  await page.locator(".start-chat").click();
  await expect(
    page.getByRole("dialog", { name: "Before you chat" }),
  ).toBeVisible();
  await expect(page.locator(".consent-portraits img")).toHaveCount(2);
  await page
    .locator(".consent-portraits img")
    .evaluateAll((images) =>
      Promise.all(images.map((img) => (img as HTMLImageElement).decode())),
    );
});
test("pre-chat topics, required consent, dismissal and responsive layout", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText(/\d+ online/)).toBeVisible();
  const start = page.getByRole("button", { name: "Start Chatting" });
  const dialog = page.getByRole("dialog", { name: "Before you chat" });
  const topics = dialog.getByRole("group").getByRole("button");
  const boxes = dialog.getByRole("checkbox");
  const submit = dialog.getByRole("button", { name: "Find Someone to Chat" });
  await start.click();
  await expect(topics).toHaveCount(15);
  await expect(dialog.locator('[aria-pressed="true"]')).toHaveCount(0);
  for (const box of await boxes.all()) await expect(box).not.toBeChecked();
  await submit.click();
  await expect(boxes.first()).toBeFocused();
  await boxes.first().check();
  await submit.click();
  await expect(boxes.last()).toBeFocused();
  await expect(dialog).toBeVisible();
  for (const n of [0, 2, 4]) await topics.nth(n).click();
  await expect(topics.nth(1)).toBeDisabled();
  await expect(dialog.locator('[aria-pressed="true"]')).toHaveCount(3);
  await topics.nth(2).click();
  await expect(topics.nth(1)).toBeEnabled();
  for (const width of [1280, 768, 390, 320]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await page.screenshot({ path: "test-results/prechat-" + width + ".png" });
    await submit.scrollIntoViewIfNeeded();
    await expect(submit).toBeInViewport({ ratio: 1 });
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(start).toBeFocused();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByTitle("Theme").click();
  await start.click();
  await expect(dialog).toBeVisible();
  await expect(boxes.first()).not.toBeChecked();
  await expect(boxes.last()).not.toBeChecked();
  await expect(dialog).toHaveCSS("background-color", "rgb(18, 23, 46)");
  await dialog.screenshot({
    path: "test-results/prechat-dark.png",
    animations: "disabled",
  });
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(start).toBeFocused();
});
async function enter(page: Page) {
  await page.getByText("Start Chatting").click();
  const music = page.getByRole("button", { name: "Music", exact: true });
  if ((await music.getAttribute("aria-pressed")) !== "true")
    await music.click();
  for (const el of await page.getByRole("checkbox").all()) await el.check();
  await page.getByText("Find Someone to Chat", { exact: true }).click();
}
test("reconnect recovers unsent messages and reconciles a lost acknowledgement", async ({
  page,
  browser,
}) => {
  let dropSend = true;
  let dropAck = true;
  await page.routeWebSocket(/\/socket\.io\//, (socket) => {
    const server = socket.connectToServer();
    socket.onMessage((data) => {
      if (dropSend && data.toString().includes('"chat:send"')) {
        dropSend = false;
        void server.close();
        void socket.close();
      } else server.send(data);
    });
    server.onMessage((data) => {
      if (dropAck && data.toString().includes('"chat:ack"')) {
        dropAck = false;
        void server.close();
        void socket.close();
      } else socket.send(data);
    });
  });
  const peer = await browser.newPage();
  try {
    for (const participant of [page, peer]) {
      await participant.goto("/");
      await expect(participant.getByText(/\d+ online/)).toBeVisible();
      await enter(participant);
    }
    const input = page.getByRole("textbox");
    await input.fill("message after reconnect");
    await input.press("Enter");
    const retry = page.getByRole("button", { name: "Retry" });
    await expect(retry).toBeEnabled();
    await expect(peer.locator("article")).toHaveCount(0);
    await retry.click();
    await expect(peer.getByText("message after reconnect")).toBeVisible();
    await expect.poll(() => dropAck).toBe(false);
    await expect(page.getByLabel("Delivered")).toBeVisible();
    await expect(page.locator("article")).toHaveCount(1);
    await expect(retry).toHaveCount(0);
  } finally {
    await peer.close();
  }
});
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
      for (const width of [320, 360, 390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 810 });
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
          .toBeLessThanOrEqual(width);
        if (width === 360 || width === 1440)
          await page.screenshot({
            path: "test-results/" + name + width + ".png",
            animations: "disabled",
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
    await sizes("search");
    await english(b);
    await enter(b);
    await expect(page.getByText("Stranger", { exact: true })).toBeVisible();
    await sizes("chat");
    await page.setViewportSize({ width: 320, height: 340 });
    await page.getByRole("textbox").focus();
    await expect(page.getByRole("textbox")).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: 1440, height: 810 });
    const opener = page.getByRole("button", {
      name: "What song is on repeat lately?",
    });
    await opener.click();
    await expect(page.getByRole("textbox")).toBeFocused();
    await expect(page.getByRole("textbox")).toHaveValue(
      "What song is on repeat lately?",
    );
    await expect(b.locator("article")).toHaveCount(0);
    await expect(b.locator(".typing")).toBeEmpty();
    await page.getByTitle("Emoji").click();
    await page.keyboard.press("Tab");
    await expect(page.locator(".emoji button").first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByTitle("Emoji")).toBeFocused();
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
    await sizes("moderation");
    await page.getByText("Resolve", { exact: true }).click();
    await expect(page.getByText(/Spam · RESOLVED/).first()).toBeVisible();
    await page.getByText("Logout").click();
    await expect(page.getByText("Moderator sign in")).toBeVisible();
    const c = await browser.newPage();
    await english(c);
    await b.getByText("Find Someone New").click();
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

test("private keepsake, both export sizes, sharing and refresh during mutual consent", async ({
  page,
  browser,
}) => {
  const b = await browser.newPage();
  await Promise.all([english(page), english(b)]);
  await enter(page);
  await enter(b);
  await page.getByRole("textbox").fill("Private text");
  await page.getByRole("textbox").press("Enter");
  await b.getByRole("button", { name: "React with heart" }).click();
  await expect(page.getByLabel("Heart reaction")).toBeVisible();
  await page.getByRole("button", { name: "Leave" }).click();
  const preview = page.getByRole("button", { name: "Preview Memory" });
  await expect(preview).toBeEnabled();
  const alt = await preview.locator("img").getAttribute("alt");
  expect(alt).toContain("1 message, 1 reaction");
  expect(alt).not.toContain("Private text");
  await expect(b.locator(".memory-preview img")).toHaveAttribute("alt", alt!);
  for (const width of [360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 820 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width);
    if (width === 360 || width === 1440)
      await page.screenshot({
        path: "test-results/memory" + width + ".png",
        fullPage: true,
      });
  }
  await preview.click();
  await expect(page.locator("dialog img")).toBeVisible();
  await page.keyboard.press("Escape");
  for (const height of [1080, 1920]) {
    if (height === 1920) await page.getByText("Story · 9:16").click();
    await expect
      .poll(() =>
        preview
          .locator("img")
          .evaluate((el: HTMLImageElement) => el.naturalHeight),
      )
      .toBe(height);
    const download = page.waitForEvent("download");
    await page.getByText("Download Memory", { exact: true }).click();
    const file = await download;
    const buf = await readFile(await file.path());
    expect(buf.readUInt32BE(16)).toBe(1080);
    expect(buf.readUInt32BE(20)).toBe(height);
    const same = await preview
      .locator("img")
      .evaluate(async (el: HTMLImageElement) => {
        const blob = await (await fetch(el.src)).blob();
        return await new Promise<string>((resolve) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result).split(",")[1]);
          r.readAsDataURL(blob);
        });
      });
    expect(buf.equals(Buffer.from(same, "base64"))).toBeTruthy();
    await file.saveAs("test-results/card" + height + ".png");
  }
  await page.evaluate(() => {
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: () => true,
    });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async ({ files }: ShareData) => {
        document.body.dataset.shared = files?.[0].type;
      },
    });
  });
  await page.getByText("Share Memory").click();
  await expect(page.locator("body")).toHaveAttribute(
    "data-shared",
    "image/png",
  );
  await page.evaluate(
    () =>
      Object.defineProperty(navigator, "canShare", { value: () => false }) &&
      true,
  );
  const fallback = page.waitForEvent("download");
  await page.getByText("Share Memory").click();
  expect((await fallback).suggestedFilename()).toContain("story.png");
  await page.getByText("Meet Again", { exact: true }).click();
  await expect(
    page.getByText("Waiting for the other stranger..."),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByText("Cancel Request")).toBeVisible();
  await b.getByText("Meet Again", { exact: true }).click();
  await expect(page.getByText(/Good to see you both again/)).toBeVisible();
  await expect(page.locator("article")).toHaveCount(0);
  await b.getByRole("button", { name: "Leave" }).click();
  await page.getByText("Meet Again", { exact: true }).click();
  await page.getByText("Cancel Request").click();
  await expect(
    b.getByText("Some moments are meant to be memories."),
  ).toBeVisible();
  await b.close();
});

test("public pages, sign in and missing pages fit mobile and desktop", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const path of [
    "/",
    "/chat",
    "/wall",
    "/about",
    "/privacy",
    "/terms",
    "/guidelines",
    "/safety",
    "/problem",
    "/admin",
    "/missing-page",
  ]) {
    await page.goto(path);
    await expect(page.locator("main")).toBeVisible();
    await expect(page.locator("body")).not.toContainText(
      /Uttara University|UU Connecting|Strangers Meet/i,
    );
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
      await page.evaluate(() => document.fonts.ready);
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth), {
          message: path + " width " + width,
        })
        .toBeLessThanOrEqual(width);
    }
  }
});
