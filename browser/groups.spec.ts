import { test, expect, type Page } from "@playwright/test";

async function consent(page: Page, name: string) {
  const dialog = page.getByRole("dialog");
  for (const box of await dialog.getByRole("checkbox").all()) await box.check();
  await dialog.getByRole("button", { name, exact: true }).click();
  await expect(dialog).toHaveCount(0);
}
async function create(page: Page, hidden: boolean) {
  await page.getByRole("button", { name: "Create Room" }).click();
  await page.getByLabel("Room name").fill("Tea and stories");
  if (hidden) await page.getByLabel("Visibility").selectOption("private");
  await consent(page, "Create");
  await expect(page.locator(".group-title")).toContainText("1/6");
}
async function leave(page: Page) {
  await page.getByRole("button", { name: "Leave Group" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Leave Group" })
    .click();
  await expect(page.locator(".group-lobby")).toBeVisible();
}
test("group lobby, six participants, live chat and responsive controls", async ({
  page,
  browser,
}) => {
  expect(["localhost", "127.0.0.1"]).toContain(
    new URL(process.env.DATABASE_URL!).hostname,
  );
  const peers: Page[] = [];
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.goto("/");
    await page.getByText("Explore Rooms").click();
    await expect(page.locator(".empty-rooms")).toBeVisible();
    await create(page, false);
    await expect(page.getByTitle("Winter Mode")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.locator(".group-room .snowfall")).toBeVisible();
    for (let i = 0; i < 6; i++) {
      const other = await browser.newPage();
      peers.push(other);
      await other.goto("/groups");
      await expect(other.getByText("Tea and stories")).toBeVisible();
      if (i === 5) {
        await expect(
          other.getByRole("button", { name: "Full" }),
        ).toBeDisabled();
        await expect(
          other.getByRole("button", { name: "Join Random Room" }),
        ).toBeDisabled();
        break;
      }
      await other
        .getByRole("button", {
          name: i === 0 ? "Join Random Room" : "Join",
          exact: true,
        })
        .click();
      await consent(other, "Join Room");
    }
    await expect(page.locator(".group-title")).toContainText("6/6");
    const participants = [page, ...peers.slice(0, 5)];
    await Promise.all(
      participants.map(async (p, i) => {
        const box = p.getByRole("textbox");
        await box.fill("Message from guest " + i);
        await box.press("Enter");
      }),
    );
    for (const p of participants)
      await expect(p.locator("article")).toHaveCount(6);
    await page.screenshot({ path: "test-results/group-conversation.png" });
    await peers[5].screenshot({ path: "test-results/group-lobby.png" });
    await page.evaluate(() => localStorage.setItem("theme", "dark"));
    await page.reload();
    await expect(page.getByTitle("Winter Mode")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.locator(".snowfall")).toHaveCSS(
      "color",
      "rgb(236, 250, 255)",
    );
    await expect(page.locator("article")).toHaveCount(6);
    await expect(page.locator(".shell")).toHaveCSS(
      "background-color",
      "rgb(29, 28, 34)",
    );
    await page.screenshot({ path: "test-results/winter-dark.png" });
    await page.getByRole("textbox").fill("a".repeat(999));
    await expect(peers[0].locator(".typing")).toContainText("is typing");
    await page.getByRole("textbox").press("Enter");
    await expect(peers[0].locator("article")).toHaveCount(7);
    await page.getByTitle("Emoji").click();
    await page.locator(".emoji button").first().click();
    await expect(page.getByRole("textbox")).not.toHaveValue("");
    await expect(page.getByTitle("Change chat background")).toBeVisible();
    await expect(page.getByTitle("Sound settings")).toBeVisible();
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: width === 320 ? 420 : 850 });
      await expect(page.getByRole("textbox")).toBeInViewport({ ratio: 1 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      expect(
        await page
          .locator(".messages")
          .evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      await page.screenshot({ path: "test-results/group" + width + ".png" });
      await page.locator(".group-title").click();
      await expect(page.locator(".member-row")).toHaveCount(6);
      if (width === 390)
        await page.screenshot({
          path: "test-results/group-members.png",
          animations: "disabled",
        });
      await page.keyboard.press("Escape");
    }
    await leave(page);
    await expect(
      peers[5].getByRole("button", { name: "Join", exact: true }),
    ).toBeEnabled();
    await expect(peers[0].getByText(/left$/)).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await Promise.all(peers.map((p) => p.close()));
  }
});
test("private invite, copy, refresh and blocking on mobile", async ({
  page,
  browser,
}) => {
  const guest = await browser.newPage({
    viewport: { width: 320, height: 620 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    await page.goto("/groups");
    await create(page, true);
    await guest.goto("/groups");
    await guest.getByTitle("Theme").tap();
    await expect(guest.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(guest.getByText("Tea and stories")).toHaveCount(0);
    await page.getByRole("button", { name: "Invite", exact: true }).click();
    const link = await page.getByLabel("Invite link").inputValue();
    expect(link).toMatch(/groups#[a-f0-9]{64}$/);
    await page
      .context()
      .grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.getByText("Copy Link").click();
    await expect(page.getByText("Copied!")).toBeVisible();
    await page.keyboard.press("Escape");
    await guest.goto(link);
    await expect(guest.getByText("Room invitation")).toBeVisible();
    await consent(guest, "Join Room");
    await expect(guest.locator(".group-title")).toContainText("2/6");
    await guest.reload();
    await expect(guest.locator(".group-title")).toContainText("2/6");
    await guest.getByTitle("Sound settings").tap();
    await expect(guest.locator(".sound-panel")).toBeInViewport({ ratio: 1 });
    await guest.keyboard.press("Escape");
    await guest.getByTitle("Change chat background").tap();
    await guest.getByText("Dhaka Nights").tap();
    await guest.getByText("Apply Background").tap();
    await expect(
      guest.locator(".chat-wallpaper [data-theme-id=dhaka]"),
    ).toBeVisible();
    await guest.locator(".group-title").tap();
    await guest.getByRole("button", { name: "Block", exact: true }).tap();
    await guest.getByText("Confirm block").tap();
    await expect(page.locator(".group-title")).toContainText("1/6");
    await guest.goto(link);
    const dialog = guest.getByRole("dialog");
    for (const box of await dialog.getByRole("checkbox").all())
      await box.check();
    await guest.getByText("Join Room", { exact: true }).tap();
    await expect(dialog.getByRole("alert")).toBeVisible();
    await leave(page);
  } finally {
    await guest.close();
  }
});
