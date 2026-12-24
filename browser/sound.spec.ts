import { expect, test, type Page } from "@playwright/test";

async function enter(page: Page) {
  await page.addInitScript(() => {
    const tone = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) {
      sessionStorage.tone = Number(sessionStorage.tone || 0) + 1;
      tone.call(this, when);
    };
    const noise = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      sessionStorage.noise = Number(sessionStorage.noise || 0) + 1;
      noise.apply(this, args);
    };
  });
  await page.goto("/");
  await expect(page.getByText(/\d+ online/)).toBeVisible();
  await page.getByText("Start Chatting").click();
  const music = page.getByRole("button", { name: "Music", exact: true });
  if ((await music.getAttribute("aria-pressed")) !== "true")
    await music.click();
  for (const box of await page.getByRole("checkbox").all()) await box.check();
  await page.getByText("Find Someone to Chat", { exact: true }).click();
}

function counts(page: Page) {
  return page.evaluate(() => [
    Number(sessionStorage.tone || 0),
    Number(sessionStorage.noise || 0),
  ]);
}

test("live chat cues, mute, preview and silent history", async ({
  page,
  browser,
}) => {
  expect(["localhost", "127.0.0.1"]).toContain(
    new URL(process.env.DATABASE_URL!).hostname,
  );
  const peer = await browser.newPage();
  const errors: string[] = [];
  for (const tab of [page, peer])
    tab.on("pageerror", (e) => errors.push(e.message));
  try {
    await enter(page);
    await enter(peer);
    await expect.poll(() => counts(page)).toEqual([3, 0]);
    await expect.poll(() => counts(peer)).toEqual([3, 0]);
    async function send(text: string) {
      await peer.getByRole("textbox").fill(text);
      await peer.getByRole("textbox").press("Enter");
      await expect(page.getByText(text, { exact: true })).toBeVisible();
    }
    await send("first live message");
    await expect.poll(() => counts(page)).toEqual([4, 0]);
    expect(await counts(peer)).toEqual([3, 0]);
    await page.setViewportSize({ width: 360, height: 715 });
    await page.getByRole("button", { name: "Mute notifications" }).click();
    const toast = page.locator('.toast[role="alert"]');
    await expect(toast).toHaveText("Sound notifications muted");
    const settings = page.getByTitle("Sound settings");
    await settings.click();
    await expect(page.locator(".sound-panel")).toBeInViewport({ ratio: 1 });
    const slider = page.getByRole("slider");
    await expect(slider).toHaveValue("35");
    await slider.press("ArrowRight");
    await expect(page.getByText("Preview sound")).toBeDisabled();
    await slider.press("Escape");
    await expect(settings).toBeFocused();
    await send("silent message");
    expect(await counts(peer)).toEqual([3, 0]);
    await page.reload();
    await expect(page.getByText("silent message")).toBeVisible();
    await page.getByTitle("Enable notifications").press("Enter");
    await expect(toast).toHaveText("Sound notifications enabled");
    await settings.click();
    await expect(slider).toHaveValue("36");
    expect(await counts(page)).toEqual([4, 0]);
    await page.getByText("Preview sound").dblclick();
    await expect.poll(() => counts(page)).toEqual([5, 0]);
    // The peer heard one disconnect tone when the other tab reloaded.
    expect(await counts(peer)).toEqual([4, 0]);
    await peer.getByRole("button", { name: "Next", exact: true }).click();
    await expect.poll(() => counts(page)).toEqual([6, 0]);
    expect(errors).toEqual([]);
  } finally {
    await peer.close();
  }
});
