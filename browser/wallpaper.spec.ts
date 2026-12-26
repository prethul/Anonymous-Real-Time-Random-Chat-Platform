import { expect, test } from "@playwright/test";

test("wallpapers preview locally without interrupting a live conversation", async ({
  page,
  browser,
}) => {
  expect(["localhost", "127.0.0.1"]).toContain(
    new URL(process.env.DATABASE_URL!).hostname,
  );
  const peer = await browser.newPage();
  const errors: string[] = [];
  const connections: string[] = [];
  page.on("websocket", (socket) => connections.push(socket.url()));
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  try {
    for (const tab of [page, peer]) {
      await tab.goto("/");
      await expect(tab.getByText(/\d+ online/)).toBeVisible();
      await tab.getByText("Start Chatting").click();
      const music = tab.getByRole("button", { name: "Music", exact: true });
      if ((await music.getAttribute("aria-pressed")) !== "true")
        await music.click();
      for (const box of await tab.getByRole("checkbox").all())
        await box.check();
      await tab.getByText("Find Someone to Chat", { exact: true }).click();
    }
    const trigger = page.getByTitle("Change chat background");
    const winter = page.getByTitle("Winter Mode");
    const snow = page.locator(".message-stage > .snowfall");
    const dialog = page.getByRole("dialog");
    const layer = page.locator(".chat-wallpaper > div");
    const apply = dialog.getByText("Apply Background");
    const input = page.getByRole("textbox");
    await expect(trigger).toBeVisible();
    await expect(winter).toHaveAttribute("aria-pressed", "true");
    await expect(peer.locator(".snowfall")).toBeVisible();
    await peer.getByTitle("Winter Mode").click();
    await expect(snow).toHaveCSS("pointer-events", "none");
    await expect(snow.locator("i").first()).toHaveCSS(
      "animation-name",
      "winter-fall",
    );
    await expect(peer.locator(".snowfall")).toHaveCount(0);
    await expect(layer).toHaveCount(0);
    for (const width of [320, 360, 721, 768, 920, 1280]) {
      await page.setViewportSize({ width, height: 760 });
      await expect(trigger).toBeInViewport({ ratio: 1 });
      await expect(winter).toBeInViewport({ ratio: 1 });
      await expect(snow.locator("i:visible")).toHaveCount(
        width <= 720 ? 18 : 38,
      );
      expect(await snow.boundingBox()).toEqual(
        await page.locator(".message-stage").boundingBox(),
      );
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
    await input.fill("One message before choosing a background");
    await input.press("Enter");
    await expect(
      peer.getByText("One message before choosing a background"),
    ).toBeVisible();
    await input.fill("keep this draft");
    await expect(page.locator(".match-flash")).toHaveCount(0);
    await page.screenshot({ path: "test-results/winter-light.png" });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(snow.locator("i").first()).toHaveCSS("animation-name", "none");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const sockets = connections.length;
    const position = await input.boundingBox();
    await trigger.click();
    for (const [name, id] of [
      ["Cozy Doodles", "cozy"],
      ["Dhaka Nights", "dhaka"],
      ["Rainy Window", "rain"],
      ["Peach Sunset", "peach"],
    ]) {
      await dialog.getByText(name).click();
      await expect(
        page.locator(`[data-theme-id="${id}"]:only-child`),
      ).toBeVisible();
      await expect(layer).toHaveCSS("opacity", "1");
    }
    await page.screenshot({ path: "test-results/wallpaper-desktop.png" });
    await page.keyboard.press("Escape");
    await expect(layer).toHaveCount(0);
    await expect(input).toHaveValue("keep this draft");
    expect(await input.boundingBox()).toEqual(position);
    await page.setViewportSize({ width: 360, height: 700 });
    await trigger.click();
    await dialog.getByText("Dhaka Nights").click();
    await dialog.getByRole("slider", { name: "Brightness" }).press("ArrowLeft");
    await dialog.getByRole("slider", { name: "Blur" }).press("ArrowRight");
    await expect(
      page.locator('[data-theme-id="dhaka"]:only-child'),
    ).toBeVisible();
    await expect(layer).toHaveCSS("opacity", "1");
    await page.screenshot({ path: "test-results/wallpaper-mobile.png" });
    await apply.click();
    await expect(layer).toHaveCSS("filter", "brightness(0.99) blur(1px)");
    await trigger.click();
    await dialog.getByText("Rainy Window").click();
    await expect(
      page.locator('[data-theme-id="rain"]:only-child'),
    ).toBeVisible();
    await dialog.getByText("Cancel").click();
    await expect(
      page.locator('[data-theme-id="dhaka"]:only-child'),
    ).toBeVisible();
    await expect(peer.locator(".chat-wallpaper > div")).toHaveCount(0);
    await expect(input).toHaveValue("keep this draft");
    await input.press("Enter");
    await expect(peer.getByText("keep this draft")).toBeVisible();
    expect(connections).toHaveLength(sockets);
    await page.reload();
    await expect(winter).toHaveAttribute("aria-pressed", "true");
    await expect(layer).toHaveAttribute("data-theme-id", "dhaka");
    await expect(layer).toHaveCSS("filter", "brightness(0.99) blur(1px)");
    await expect(page.locator("article")).toHaveCount(2);
    await peer
      .getByRole("textbox")
      .fill("A quiet evening by the river. ".repeat(24));
    await peer.getByRole("textbox").press("Enter");
    await expect(page.locator("article")).toHaveCount(3);
    const log = page.getByRole("log");
    await log.evaluate((el) => {
      el.scrollTop = 60;
    });
    await expect.poll(() => log.evaluate((el) => el.scrollTop)).toBe(60);
    await winter.click();
    await expect(snow).toHaveCount(0);
    await expect(layer).toHaveCSS("filter", "brightness(0.99) blur(1px)");
    expect(await log.evaluate((el) => el.scrollTop)).toBe(60);
    await trigger.click();
    await dialog.getByText("Reset to Default").click();
    await apply.click();
    await expect(layer).toHaveCount(0);
    expect(await log.evaluate((el) => el.scrollTop)).toBe(60);
    await page.reload();
    await expect(winter).toHaveAttribute("aria-pressed", "false");
    await expect(snow).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await peer.close();
  }
});
