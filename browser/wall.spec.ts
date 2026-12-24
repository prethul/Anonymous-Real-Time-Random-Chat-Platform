import { test, expect } from "@playwright/test";
test("Wall persists across reload, adapts to mobile and syncs two guests", async ({
  page,
  browser,
}) => {
  expect(["localhost", "127.0.0.1"]).toContain(
    new URL(process.env.DATABASE_URL!).hostname,
  );
  const b = await browser.newPage();
  await page.addInitScript(() => {
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) {
      sessionStorage.tones = Number(sessionStorage.tones || 0) + 1;
      start.call(this, when);
    };
  });
  const tones = () => page.evaluate(() => Number(sessionStorage.tones || 0));
  try {
    await page.goto("/");
    await page.locator(".wall-entry").click();
    await expect(page.getByLabel("Post text")).toBeVisible();
    const name = await page.locator(".wall-editor strong").innerText();
    await page.reload();
    await expect(page.locator(".wall-editor strong")).toHaveText(name);
    await b.goto("/wall");
    await expect(b.getByLabel("Post text")).toBeVisible();
    const text =
      "রাতের আকাশ · " +
      Math.random().toString(36).slice(2).replace(/[0-9]/g, "a");
    await page.getByLabel("Post text").fill(text);
    await page.getByRole("button", { name: "Post", exact: true }).click();
    const card = b.locator("article").filter({ hasText: text });
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: "Love" }).click();
    await expect(
      page.locator("article").filter({ hasText: text }),
    ).toContainText("1 reaction");
    await expect.poll(tones).toBe(1);
    await card.getByText("0 comments").click();
    await b.getByLabel("Comment", { exact: true }).fill("চমৎকার");
    await b.getByRole("button", { name: "Send", exact: true }).click();
    await expect(b.getByText("চমৎকার")).toBeVisible();
    await expect.poll(tones).toBe(3);
    await b.keyboard.press("Escape");
    await page.getByTitle("Theme").click();
    await page.waitForTimeout(450);
    for (const width of [360, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 840 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      expect(
        await page
          .locator(".wall-stream article")
          .first()
          .evaluate((e) => e.clientWidth / e.parentElement!.clientWidth),
      ).toBeGreaterThan(0.97);
      if (width === 360 || width === 1440)
        await page.screenshot({ path: "test-results/wall" + width + ".png" });
    }
    await card.getByText("Request chat").click();
    await b
      .getByRole("dialog")
      .getByRole("button", { name: "Request chat" })
      .click();
    await page.getByRole("button", { name: /Inbox/ }).click();
    await page.getByText("Accept", { exact: true }).click();
    await page.getByText("Open chat").click();
    await b.getByRole("button", { name: /Inbox/ }).click();
    await b.getByText("Open chat").click();
    await page.getByLabel("Private message").fill("Hello there");
    await page.getByText("Send message").click();
    await expect(b.getByText("Hello there")).toBeVisible();
  } finally {
    await b.close();
  }
});

test("mobile guests can share a lost connection on the Wall", async ({
  browser,
}) => {
  expect(["localhost", "127.0.0.1"]).toContain(
    new URL(process.env.DATABASE_URL!).hostname,
  );
  const pages = await Promise.all(
    [320, 390].map((width) =>
      browser.newPage({
        viewport: { width, height: 740 },
        isMobile: true,
        hasTouch: true,
        reducedMotion: "reduce",
      }),
    ),
  );
  try {
    for (const tab of pages) {
      await tab.goto("/");
      await expect(tab.locator(".start-chat")).toBeVisible();
      await tab.locator(".wall-entry").tap();
      await expect(tab.getByLabel("Post text")).toBeVisible();
      expect(
        await tab.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(tab.viewportSize()!.width);
    }
    const [author, reader] = pages;
    const category = author.getByLabel("Post category");
    await expect(
      category.locator('option[value="University Life"]'),
    ).toContainText("Study Life");
    await category.selectOption("University Life");
    const message =
      "Lost connection while chatting about study tips " +
      Math.random().toString(36).slice(2).replace(/[0-9]/g, "a");
    await author.getByLabel("Post text").fill(message);
    await author.getByRole("button", { name: "Post", exact: true }).tap();
    const post = reader.locator("article").filter({ hasText: message });
    await expect(post).toContainText("Study Life");
    await reader.getByRole("button", { name: /Study Life/ }).tap();
    await expect(post).toBeVisible();
  } finally {
    await Promise.all(pages.map((tab) => tab.close()));
  }
});
