// Capture the same local demo used in the README, in an isolated browser context.
const { chromium } = require("@playwright/test");
const { mkdir } = require("node:fs/promises");

async function capture() {
  const browser = await chromium.launch();
  try {
    await mkdir("docs/screenshots", { recursive: true });
    const page = await browser.newPage({
      viewport: { width: 1440, height: 940 },
      reducedMotion: "reduce",
      locale: "ja-JP",
      timezoneId: "Asia/Tokyo",
    });
    const shot = async (name, fullPage = false) => {
      await page.evaluate(() => Promise.all([...document.images].filter((img) => img.offsetWidth).map((img) => img.decode())));
      await page.screenshot({ path: `docs/screenshots/${name}.png`, fullPage });
    };
    const click = (selector) => page.locator(selector).click();
    await page.clock.setFixedTime(new Date("2026-12-22T10:30:00+09:00"));
    await page.goto("http://127.0.0.1:4173/");
    await shot("map", true);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await shot("mobile");
    await click('.spot-card[data-spot-id="chigasaki"]');
    await shot("spot");
    await click("#spot-dialog [data-open-share]");
    await click("#age-confirm");
    await click("#rules-confirm");
    await click("#onboarding-button");
    await click("#sample-photo");
    await page.locator("#post-maker").fill("Honda");
    await page.locator("#post-model").fill("CB400SF");
    await click("#detect-location-button");
    await shot("checkin");
    await click('[data-topic="おすすめルートを相談したいです"]');
    await click("#parked-confirm");
    await click("#publish-button");
    await page.locator("#toast").waitFor({ state: "hidden" });
    await shot("riders");
    await click("#spot-dialog [data-return-hi]");
    await click("#toast-action");
    await click(".quick-replies button:first-child");
    await click("#chat-form button");
    await page.locator("#chat-input").fill("はい！ 海沿いなら、どの道がおすすめですか？");
    await click("#chat-form button");
    await shot("chat");
  } finally {
    await browser.close();
  }
}

capture().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
