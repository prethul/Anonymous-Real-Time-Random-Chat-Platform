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

test("mobile chat recovers suspended audio and waits for delayed preview playback", async ({
  browser,
}) => {
  const phone = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 375, height: 720 },
  });
  const peer = await browser.newPage();
  try {
    await phone.addInitScript(() => {
      window.AudioContext = class extends AudioContext {
        constructor(options?: AudioContextOptions) {
          super(options);
          Object.assign(window, { chatAudio: this });
        }
      };
    });
    await enter(phone);
    await enter(peer);
    await expect.poll(() => counts(phone)).toEqual([3, 0]);
    const suspend = () =>
      phone.evaluate(async () => {
        const ctx = (window as Window & { chatAudio: AudioContext }).chatAudio;
        await ctx.suspend();
      });
    await suspend();
    await peer.getByRole("textbox").fill("while interrupted");
    await peer.getByRole("textbox").press("Enter");
    await expect(phone.getByText("while interrupted")).toBeVisible();
    await expect.poll(() => counts(phone), { timeout: 3000 }).toEqual([4, 0]);
    await phone.getByTitle("Sound settings").tap();
    await suspend();
    await phone.evaluate(() => {
      const ctx = (window as Window & { chatAudio: AudioContext }).chatAudio;
      const resume = ctx.resume.bind(ctx);
      ctx.resume = async () => {
        await new Promise((resolve) => setTimeout(resolve, 450));
        await resume();
      };
    });
    await phone.getByText("Preview sound").tap();
    await expect.poll(() => counts(phone)).toEqual([5, 0]);
    await suspend();
    await phone.evaluate(() => window.dispatchEvent(new Event("pageshow")));
    await expect
      .poll(() =>
        phone.evaluate(
          () =>
            (window as Window & { chatAudio: AudioContext }).chatAudio.state,
        ),
      )
      .toBe("running");
    expect(await counts(phone)).toEqual([5, 0]);
    await phone.keyboard.press("Escape");
    await suspend();
    await phone.evaluate(() => {
      const ctx = (window as Window & { chatAudio: AudioContext }).chatAudio;
      ctx.resume = () => Promise.reject(new Error("Requires user interaction"));
    });
    await peer.getByRole("textbox").fill("blocked by autoplay");
    await peer.getByRole("textbox").press("Enter");
    const retry = phone.getByRole("button", { name: "Tap to resume sound" });
    await expect(retry).toBeInViewport({ ratio: 1 });
    await phone.evaluate(() => {
      const ctx = (window as Window & { chatAudio: AudioContext }).chatAudio;
      ctx.resume = AudioContext.prototype.resume.bind(ctx);
    });
    await retry.tap();
    await expect(retry).toHaveCount(0);
    expect(await counts(phone)).toEqual([5, 0]);
    await peer.getByRole("textbox").fill("after recovery");
    await peer.getByRole("textbox").press("Enter");
    await expect.poll(() => counts(phone)).toEqual([6, 0]);
  } finally {
    await phone.close();
    await peer.close();
  }
});
