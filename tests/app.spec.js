const { test, expect } = require("@playwright/test");

const STORAGE_KEY = "share-location-prototype-v3";

test.beforeEach(async ({ page }) => {
  await page.addInitScript((storageKey) => {
    if (!sessionStorage.getItem("share-location-v3-test")) {
      localStorage.removeItem(storageKey);
      sessionStorage.setItem("share-location-v3-test", "ready");
    }
    window.__geoCalls = 0;
    const original = navigator.geolocation?.getCurrentPosition?.bind(navigator.geolocation);
    if (navigator.geolocation && original) {
      navigator.geolocation.getCurrentPosition = (...args) => {
        window.__geoCalls += 1;
        return original(...args);
      };
    }
  }, STORAGE_KEY);
});

async function completeOnboarding(page) {
  await page.locator("#prototype-menu-button").click();
  await page.locator('[data-scenario="first-use"]').click();
  await expect(page.locator("#onboarding-dialog")).toBeVisible();
  await page.locator("#age-confirm").check();
  await page.locator("#rules-confirm").check();
  await page.locator("#onboarding-button").click();
  await expect(page.locator("#onboarding-dialog")).toBeHidden();
}

async function chooseScenario(page, scenario) {
  await page.locator("#prototype-menu-button").click();
  await page.locator(`[data-scenario="${scenario}"]`).click();
}

async function openShonan(page) {
  await page.locator('.spot-card[data-spot-id="shonan-base"]').click();
  await expect(page.locator("#spot-dialog-title")).toHaveText("湘南ライダーベース");
}

async function assertNoCoordinates(value) {
  const serialized = JSON.stringify(value).toLowerCase();
  expect(serialized).not.toMatch(/latitude|longitude|"lat"|"lng"|coords/);
}

test("初回同意を終えるまで開始できず、オンボーディング中は位置を要求しない", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#map")).toBeVisible();
  await expect(page.locator("#onboarding-dialog")).toBeHidden();
  await page.locator("#toolbar-checkin").click();
  await expect(page.locator("#onboarding-dialog")).toBeVisible();
  await expect(page.locator("#share-dialog")).toBeHidden();
  await expect(page.locator("#onboarding-button")).toBeDisabled();
  await page.locator("#age-confirm").check();
  await expect(page.locator("#onboarding-button")).toBeDisabled();
  await page.locator("#rules-confirm").check();
  await expect(page.locator("#onboarding-button")).toBeEnabled();
  expect(await page.evaluate(() => window.__geoCalls)).toBe(0);
  await page.locator("#onboarding-button").click();

  const state = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  await expect(page.locator("#share-dialog")).toBeVisible();
  expect(state.onboardingComplete).toBe(true);
  expect(state.phoneVerifiedDemo).toBe(true);
  expect(state.prototypeLocationSpotId).toBe("shonan-base");
  expect(await page.evaluate(() => window.__geoCalls)).toBe(0);
});

test("Spot外では個人カードをDOMに出さず、0人Spotを正直に表示する", async ({ page }) => {
  await page.goto("/");
  await completeOnboarding(page);
  await openShonan(page);

  await expect(page.locator(".people-lock")).toBeVisible();
  await expect(page.locator("#spot-dialog .rider-post")).toHaveCount(0);
  await expect(page.locator("#spot-dialog [data-say-hi]")).toHaveCount(0);
  await page.locator("#spot-dialog [data-close-dialog]").click();

  const emptyCard = page.locator('.spot-card[data-spot-id="miyagase-stop"]');
  await expect(emptyCard).toContainText("現在0人");
  await expect(emptyCard.locator(".rider-count strong")).toHaveText("0");
  await emptyCard.click();
  await expect(page.locator(".empty-posts--window")).toContainText("現在のチェックインは0人です");
  await page.locator('[data-request-alert="miyagase-stop"]').click();
  await expect(page.locator('[data-request-alert="miyagase-stop"]')).toBeDisabled();
});

test("写真・停車・Spot確認が揃ったときだけ30分チェックインでき、座標を保存しない", async ({ page }) => {
  await page.goto("/");
  await completeOnboarding(page);
  await page.locator("[data-open-share]").first().click();
  await page.locator("#spot-select").selectOption("shonan-base");
  await expect(page.locator("#publish-button")).toBeDisabled();

  await page.locator("#detect-location-button").click();
  await expect(page.locator("#location-help")).toContainText("プロトタイプ判定成功");
  await expect(page.locator("#publish-button")).toBeDisabled();
  await page.locator("#photo").setInputFiles("mountain-road.webp");
  await expect(page.locator("#publish-button")).toBeDisabled();
  await page.locator("#parked-confirm").check();
  await page.locator('[data-topic="同じ車種の話がしたいです"]').click();
  await expect(page.locator("#publish-button")).toBeEnabled();
  await page.locator("#publish-button").click();

  await expect(page.locator("#toast-message")).toContainText("30分チェックインしました");
  await expect(page.locator("#total-rider-count")).toHaveText("4");
  const state = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  expect(state.userPost.spotId).toBe("shonan-base");
  expect(state.userPost.expiresAt - state.userPost.createdAt).toBe(30 * 60 * 1000);
  expect(state.userPost.message).toBe("同じ車種の話がしたいです");
  await assertNoCoordinates(state);
  expect(state.events.some((event) => event.name === "checkin_published")).toBe(true);
});

test("同Spotチェックイン後だけ人物が見え、Hi送信だけでは相互成立しない", async ({ page }) => {
  await page.goto("/");
  await completeOnboarding(page);
  await chooseScenario(page, "checked-in");
  await openShonan(page);
  await expect(page.locator(".rider-post")).toHaveCount(4);

  await page.locator('[data-post-id="post-ren"] [data-say-hi]').click();
  await expect(page.locator('[data-post-id="post-ren"] .say-hi-button')).toContainText("返事待ち");
  let state = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  expect(state.hi["post-ren"]).toBe("sent");
  expect(Object.keys(state.chats)).toHaveLength(0);

  await page.reload();
  await openShonan(page);
  await expect(page.locator('[data-post-id="post-ren"] .say-hi-button')).toContainText("返事待ち");
  state = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  expect(Object.keys(state.chats)).toHaveLength(0);
});

test("届いたHiを返した場合だけ15分チャットを一度生成し、終了後に安全フィードバックを残す", async ({ page }) => {
  await page.goto("/");
  await completeOnboarding(page);
  await chooseScenario(page, "incoming-hi");
  await expect(page.locator('[data-return-hi="post-aya"]')).toBeVisible();
  await page.locator('[data-return-hi="post-aya"]').click();
  await expect(page.locator("#toast-message")).toContainText("双方のHiが揃いました");

  let state = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  expect(state.hi["post-aya"]).toBe("mutual");
  expect(Object.keys(state.chats)).toHaveLength(1);
  const chat = Object.values(state.chats)[0];
  expect(chat.expiresAt).toBeLessThanOrEqual(Date.now() + 15 * 60 * 1000 + 1000);

  await page.locator("#toast-action").click();
  await expect(page.locator("#chat-dialog")).toBeVisible();
  await expect(page.locator("#chat-name")).toHaveText("AYA");
  await page.locator('[data-quick-reply="こんにちは、白いCBです"]').click();
  await page.locator("#chat-form button[type=submit]").click();
  await expect(page.locator("#chat-messages")).toContainText("こんにちは、白いCBです");

  page.once("dialog", (dialog) => dialog.accept());
  await page.locator("#end-chat-button").click();
  await expect(page.locator("#feedback-dialog")).toBeVisible();
  await page.locator('[data-meetup-result="safe"]').click();
  state = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  expect(Object.keys(state.chats)).toHaveLength(0);
  expect(state.feedback.at(-1).result).toBe("safe");
  expect(state.events.some((event) => event.name === "meetup_feedback_submitted")).toBe(true);
});

test("通報は理由を必須とし、ブロックとは独立して記録する", async ({ page }) => {
  await page.goto("/");
  await completeOnboarding(page);
  await chooseScenario(page, "checked-in");
  await openShonan(page);
  await page.locator('[data-post-id="post-ren"] [data-post-menu]').click();
  await page.locator("#report-user-button").click();
  await expect(page.locator("#report-dialog")).toBeVisible();

  await page.locator('input[name="report-reason"][value="romance"]').check();
  await page.locator("#report-detail").fill("デモ通報です");
  await page.locator("#report-form button[type=submit]").click();
  let state = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  expect(state.reports).toHaveLength(1);
  expect(state.reports[0].targetUserId).toBe("user-ren");
  expect(state.reports[0].reason).toBe("romance");
  expect(state.blockedUserIds).toHaveLength(0);

  await page.locator('[data-post-id="post-ren"] [data-post-menu]').click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.locator("#block-user-button").click();
  await expect(page.locator('[data-post-id="post-ren"]')).toHaveCount(0);
  state = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  expect(state.blockedUserIds).toContain("user-ren");
  expect(state.reports).toHaveLength(1);
});

test("Partner DemoはPR・利用条件・匿名集計を示し、現地チェックイン後だけ特典を解放する", async ({ page }) => {
  await page.goto("/");
  await completeOnboarding(page);
  await openShonan(page);
  await expect(page.locator(".venue-details")).toContainText("PARTNER DEMO · PR");
  await expect(page.locator(".venue-details")).toContainText("容量20台");
  await expect(page.locator(".offer-lock")).toContainText("チェックインで解放");
  await page.locator("#spot-dialog [data-close-dialog]").click();

  await chooseScenario(page, "checked-in");
  await openShonan(page);
  await page.locator('[data-claim-offer="shonan-base"]').click();
  await expect(page.locator('[data-claim-offer="shonan-base"]')).toHaveText("SL-DEMO-300");
  await page.locator("#spot-dialog [data-close-dialog]").click();

  await page.locator("[data-open-partner-dashboard]").click();
  await expect(page.locator("#partner-dialog")).toBeVisible();
  await expect(page.locator("#partner-dialog")).toContainText("個人を追跡しない");
  await expect(page.locator("#partner-dialog")).toContainText("ユーザー名、写真、メッセージ、電話番号、正確な座標");
  await expect(page.locator("#partner-dialog")).toContainText("Growth ¥24,800 / 月");
});

test("期限切れチェックインは画像・Hi・会話本文とともに復活しない", async ({ page }) => {
  await page.goto("/");
  const expiredAt = Date.now() - 1000;
  await page.evaluate(({ key, expiredAt }) => {
    localStorage.setItem(key, JSON.stringify({
      version: 3,
      onboardingComplete: true,
      phoneVerifiedDemo: true,
      scenario: "checked-in",
      prototypeLocationSpotId: "shonan-base",
      userPost: {
        id: "expired-post",
        userId: "user-taku",
        spotId: "shonan-base",
        user: "TAKU",
        initial: "T",
        vehicle: "HONDA CB400SF",
        message: "expired",
        topic: "test",
        createdAt: expiredAt - 60_000,
        expiresAt: expiredAt,
        image: "data:image/jpeg;base64,expired",
        avatarClass: "avatar--me"
      },
      hi: { "post-aya": "mutual" },
      incomingHi: ["post-aya"],
      blockedUserIds: [],
      reports: [],
      chats: {
        "chat-user-aya": {
          id: "chat-user-aya",
          postId: "post-aya",
          targetUserId: "user-aya",
          name: "AYA",
          spotId: "shonan-base",
          expiresAt: expiredAt,
          messages: [{ from: "them", text: "expired body", at: "12:00" }]
        }
      },
      feedback: [],
      alertSpotIds: [],
      events: []
    }));
  }, { key: STORAGE_KEY, expiredAt });
  await page.reload();

  const state = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  expect(state.userPost).toBeNull();
  expect(state.hi).toEqual({});
  expect(state.incomingHi).toEqual([]);
  expect(state.chats).toEqual({});
  expect(JSON.stringify(state)).not.toContain("expired body");
  expect(JSON.stringify(state)).not.toContain("base64,expired");
});

test("320pxと390pxで主要画面・ダイアログに横はみ出しがない", async ({ page }) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await completeOnboarding(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await page.locator("#prototype-menu-button").click();
    const dialogOverflow = await page.locator("#scenario-dialog").evaluate((element) => element.scrollWidth - element.clientWidth);
    expect(dialogOverflow).toBeLessThanOrEqual(1);
    await page.locator("#scenario-dialog [data-close-dialog]").click();
    await page.evaluate((key) => localStorage.removeItem(key), STORAGE_KEY);
    await page.evaluate(() => sessionStorage.removeItem("share-location-v3-test"));
  }
});

test("開発ファイルと旧PHPは公開しない", async ({ request }) => {
  expect((await request.get("/.git/config")).status()).toBe(404);
  expect((await request.get("/tests/app.spec.js")).status()).toBe(404);
  expect((await request.get("/index.php")).status()).toBe(404);
  expect((await request.get("/post.php")).status()).toBe(404);
  expect((await request.get("/package.json")).status()).toBe(404);
  expect((await request.get("/style.css")).status()).toBe(200);
});
