const { test, expect } = require("@playwright/test");
const { AxeBuilder } = require("@axe-core/playwright");

const key = "share-location-prototype-v3";
const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
const click = (page, selector) => page.locator(selector).click();
async function agree(page) {
  await page.locator("#age-confirm").check();
  await page.locator("#rules-confirm").check();
  await click(page, "#onboarding-button");
}
async function checkin(page, photo = "#sample-photo") {
  await click(page, photo);
  await click(page, "#detect-location-button");
  await page.locator("#parked-confirm").check();
  await click(page, "#publish-button");
  await expect(page.locator("#spot-dialog")).toBeVisible();
}

test("出典、確認日、地域、重複、実在スポットとデモの分離", async ({ page }) => {
  await page.goto("/");
  const spots = await page.evaluate(async () => (await import("./src/venues.js")).venues);
  expect(spots.length).toBeGreaterThanOrEqual(80);
  for (const k of ["id", "name", "coordinates"]) {
    expect(new Set(spots.map((s) => JSON.stringify(s[k]))).size).toBe(spots.length);
  }
  expect(new Set(spots.map((s) => s.kind)).size).toBe(10);
  expect(new Set(spots.map((s) => s.area)).size).toBeGreaterThanOrEqual(9);
  for (const s of spots) {
    expect([true, false, null]).toContain(s.parkingAllowed);
    expect(s.parking === "要確認").toBe(s.parkingAllowed === null);
    expect(s.address).toMatch(/^神奈川県/);
    expect(s.checked).toMatch(/^\d{4}-\d\d-\d\d$/);
    expect(s.sources.length).toBeGreaterThan(0);
    expect(s.sources.every((url) => new URL(url).protocol === "https:")).toBe(true);
    expect(s.coordinates.lat > 35.1 && s.coordinates.lat < 35.69).toBeTruthy();
    expect(s.coordinates.lng > 138.9 && s.coordinates.lng < 139.86).toBeTruthy();
    expect([s.hours, s.closed, s.parking, s.fee, s.description, s.official].every(Boolean)).toBe(true);
    expect(JSON.stringify(s)).not.toMatch(/userId|partner|offer|checkin|クーポン/);
  }
});

test("地図の集約とドラッグ、検索結果、ピン、一覧を連動", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const cluster = page.locator(".cluster");
  await expect(cluster.first()).toBeVisible();
  const original = await page.locator(".map-marker").count();
  expect(original).toBeLessThan(82);
  await page.locator("#in-view").check();
  await cluster.first().click();
  await expect(page.locator(".spot-card")).not.toHaveCount(82);
  const map = await page.locator("#map-surface").boundingBox();
  const before = await page.locator("#spot-list").textContent();
  await page.mouse.move(map.x + 83, map.y + 77);
  await page.mouse.down();
  await page.mouse.move(map.x + 290, map.y + 125, { steps: 14 });
  await page.mouse.up();
  await expect.poll(() => page.locator("#spot-list").textContent()).not.toEqual(before);
  await click(page, "#map-home");
  await page.locator("#query").fill("宮が瀬  鳥居原");
  await expect(page.locator(".spot-card")).toHaveCount(1);
  await click(page, '.map-marker[data-spot-id="torii"]');
  await expect(page.locator("#spot-dialog-title")).toContainText("鳥居原");
  await click(page, "#spot-dialog [data-close-dialog]");
  await click(page, "#available");
  await expect(page.locator(".spot-card")).toHaveCount(0);
  await click(page, "#clear-search");
  await click(page, "#available");
  await expect(page.locator(".spot-card")).toHaveCount(2);
  await expect(page.locator("#total-rider-count")).toHaveText("4");
});

test("GPSは本人の1回操作のみ。実距離順、ドット消去、外部通信・記録なし", async ({ page }) => {
  const external = [];
  page.on("request", (req) => { if (!req.url().startsWith("http://127.0.0.1:4173/")) external.push(req.url()); });
  await page.addInitScript(() => {
    window.uses = 0;
    navigator.geolocation.getCurrentPosition = (ok) => {
      window.uses++;
      ok({ coords: { latitude: 35.538893, longitude: 139.221983, accuracy: 26 } });
    };
  });
  await page.goto("/");
  expect(await page.evaluate(() => window.uses)).toBe(0);
  await click(page, "#near-me");
  await expect(page.locator(".location-dot")).toBeVisible();
  await expect(page.locator(".spot-card").first()).toContainText("鳥居原");
  await expect(page.locator(".spot-card").first()).toContainText("直線 0.0 km");
  await click(page, "#near-me");
  await expect(page.locator(".location-dot")).toHaveCount(0);
  await expect(page.locator("#spot-list")).not.toContainText("km");
  expect(await page.evaluate(() => window.uses)).toBe(1);
  expect(JSON.stringify(await saved(page))).not.toMatch(/35\.538893|139\.221983|latitude|longitude|events/);
  expect(external).toEqual([]);
});

test("現在地を拒否しても手動検索・デモ参加を継続", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = (_, fail) => fail({ code: 1 });
  });
  await page.goto("/");
  await click(page, "#near-me");
  await expect(page.locator("#location-status")).toContainText("取得できません");
  await page.locator("#query").fill("箱根峠");
  await click(page, "#toolbar-checkin");
  await agree(page);
  await expect(page.locator("#spot-select")).toHaveValue("hakone");
  await checkin(page);
  await expect(page.locator(".rider-post")).toHaveCount(2);
});

test("一人の休憩では双方のHiを止め、選択した15分で投稿と写真を消す", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  await click(page, "#toolbar-checkin");
  await agree(page);
  await page.locator("#duration").selectOption("15");
  await page.locator("#post-maker").fill("Yamaha");
  await page.locator("#post-model").fill("SR400");
  await page.locator("#intent").selectOption({ label: "今日は一人で休憩中" });
  await checkin(page);
  await expect(page.locator("#spot-dialog")).toContainText("Yamaha SR400");
  await expect(page.locator("[data-say-hi], [data-return-hi]")).toHaveCount(0);
  const state = await saved(page);
  expect(state.incomingHi).toEqual([]);
  expect(state.userPost.expiresAt - state.userPost.createdAt).toBe(900000);
  await page.reload();
  await click(page, "#toolbar-checkin");
  await expect(page.locator("[data-say-hi], [data-return-hi]")).toHaveCount(0);
  await page.clock.fastForward(901000);
  await expect(page.locator(".rider-post")).toHaveCount(0);
  expect((await saved(page)).userPost).toBeNull();
});

test("プロフィールと愛車写真を別々に許可し、公開しない項目は投稿にコピーしない", async ({ page }) => {
  await page.goto("/");
  await click(page, ".topbar .my-avatar");
  await agree(page);
  await click(page, "#edit-profile-button");
  const values = { nickname: "カイ", maker: "Honda", vehicle: "CL250", year: "2024", area: "湘南", experience: "2年", bio: "<b>一休み</b>", hope: "整備の話", destination: "箱根", interests: "写真" };
  for (const [field, text] of Object.entries(values)) await page.locator("#" + field).fill(text);
  await page.locator("#avatar-file").setInputFiles("mountain-road.webp");
  await page.locator("#bike-file").setInputFiles("assets/shonan.webp");
  await click(page, "#profile-form button");
  await expect(page.locator(".garage-bike")).toBeVisible();
  await expect(page.locator("#garage b")).toHaveCount(0);
  for (const scope of ["private", "bike", "all"]) {
    if (scope !== "private") {
      await click(page, ".topbar .my-avatar");
      await click(page, "#edit-profile-button");
      await page.locator("#visibility").selectOption(scope);
      await click(page, "#profile-form button");
    }
    await click(page, ".brand");
    await click(page, "#toolbar-checkin");
    await expect(page.locator("#post-maker")).toHaveValue(scope === "private" ? "" : "Honda");
    await page.locator("#duration").selectOption("45");
    await checkin(page, scope === "private" ? "#sample-photo" : "#garage-photo");
    const { userPost } = await saved(page);
    expect(userPost.user).toBe(scope === "private" ? "匿名ライダー" : "カイ");
    expect(userPost.expiresAt - userPost.createdAt).toBe(2700000);
    expect(Boolean(userPost.profile.avatar)).toBe(scope === "all");
    expect(Boolean(userPost.profile.bio)).toBe(scope === "all");
    expect(userPost.image.startsWith("data:image/jpeg")).toBe(scope !== "private");
    await expect(page.locator("#spot-dialog .post-body b")).toHaveCount(0);
    page.once("dialog", (d) => d.accept());
    await click(page, "[data-end-checkin]");
    const cleaned = await saved(page);
    expect(cleaned.userPost).toBeNull();
    expect(JSON.stringify(cleaned)).not.toContain("chigasaki");
    await click(page, "#spot-dialog [data-close-dialog]");
  }
});

test("スマホのプロフィール・チャットでアクセシビリティを検査", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 770 });
  const audit = async () => {
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes.map((n) => n.target)])).toEqual([]);
    expect(await page.evaluate(() => Math.max(...[document.documentElement, ...document.querySelectorAll("dialog[open]")].map((el) => el.scrollWidth - el.clientWidth)))).toBeLessThanOrEqual(1);
  };
  await page.goto("/");
  await click(page, ".topbar .my-avatar");
  await agree(page);
  await audit();
  await click(page, "#edit-profile-button");
  await audit();
  await click(page, "#edit-dialog [data-close-dialog]");
  await click(page, "#prototype-menu-button");
  await click(page, '[data-scenario="incoming-hi"]');
  await click(page, "#incoming-hi-list [data-return-hi]");
  await click(page, "#toast-action");
  await audit();
});

test("届いたHiの見送りを通知一覧とスポットに反映し、会話を開始しない", async ({ page }) => {
  await page.goto("/");
  await click(page, "#toolbar-checkin");
  await agree(page);
  await checkin(page);
  await click(page, "#spot-dialog [data-dismiss-hi]");
  await expect(page.locator("#spot-dialog")).toContainText("見送り済み");
  await expect(page.locator("[data-hi-badge]:visible")).toHaveCount(0);
  await page.reload();
  await click(page, "#toolbar-checkin");
  await expect(page.locator("#spot-dialog [data-return-hi]")).toHaveCount(0);
  const state = await saved(page);
  expect(state.chats).toEqual({});
  expect(state.incomingHi).toEqual([]);
});

test("Pagesのリポジトリ配下でCSS・全モジュール・画像を読み込み、相互Hiまで完了", async ({ page }) => {
  const prefix = "/Share-Location-Ver1.0/";
  const broken = [], resources = [];
  page.on("response", (res) => {
    const url = new URL(res.url());
    if (res.status() >= 400 || !url.pathname.startsWith(prefix)) broken.push(url.href);
    if (/\.(js|css)$/.test(url.pathname)) resources.push(url);
  });
  page.on("pageerror", (err) => broken.push(String(err)));
  await page.goto(prefix);
  await click(page, "#toolbar-checkin");
  await agree(page);
  await checkin(page);
  await click(page, "#spot-dialog [data-return-hi]");
  await click(page, "#toast-action");
  await expect(page.locator("#chat-dialog")).toBeVisible();
  expect(resources.length).toBeGreaterThanOrEqual(15);
  expect(resources.filter((url) => !url.searchParams.has("v"))).toEqual([]);
  expect(broken).toEqual([]);
});

test("二輪駐車を確認した施設に絞り込み、出典・目的地だけの経路リンクを表示", async ({ page }) => {
  await page.goto("/");
  await page.locator("#parking-only").check();
  const ids = await page.evaluate(async () => (await import("./src/venues.js")).venues
    .filter((s) => s.parkingAllowed === true).map((s) => s.id));
  expect(ids.length).toBeGreaterThan(10);
  const cards = page.locator(".spot-card");
  expect((await cards.evaluateAll((nodes) => nodes.map((n) => n.dataset.spotId))).sort()).toEqual(ids.sort());
  await page.locator("#area-select").selectOption("横浜");
  await click(page, '.spot-card[data-spot-id="daikoku"]');
  await expect(page.locator(".venue-details")).toContainText("二輪車マス");
  await expect(page.locator('.venue-details a[href="https://www.shutoko.jp/lang/driving/pa/"]')).toBeVisible();
  const link = page.locator(".directions a");
  const to = new URL(await link.getAttribute("href"));
  expect(Object.fromEntries(to.searchParams)).toEqual({ api: "1", destination: "35.461942,139.680021" });
  await expect(link).toHaveAttribute("rel", /noreferrer/);
  await page.keyboard.press("Escape");
  await click(page, "#map-home");
  await expect(page.locator("#parking-only")).not.toBeChecked();
  await expect(cards).toHaveCount(82);
});

test.describe("スマートフォンのタッチ操作", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });

  test("使い方から参加し、Hiと会話を経て、下部ナビからチェックアウト", async ({ page }) => {
    await page.goto("/Share-Location-Ver1.0/");
    const tap = (sel) => page.locator(sel).tap();
    await tap("#mobile-guide");
    await tap("#guide-dialog [data-open-share]");
    await tap("#age-confirm");
    await tap("#rules-confirm");
    await tap("#onboarding-button");
    await tap("#sample-photo");
    await tap("#detect-location-button");
    await tap("#parked-confirm");
    await tap("#publish-button");
    await tap("#spot-dialog [data-return-hi]");
    await tap("#toast-action");
    await tap(".quick-replies button:first-child");
    await tap("#chat-form button");
    await expect(page.locator("#chat-messages")).toContainText("デモ返信");
    await tap("#chat-dialog [data-close-dialog]");
    if (await page.locator("#spot-dialog").isVisible()) await tap("#spot-dialog [data-close-dialog]");
    await tap(".share-fab");
    page.once("dialog", (d) => d.accept());
    await tap("[data-end-checkin]");
    await expect(page.locator("#spot-dialog .rider-post")).toHaveCount(0);
    const state = await saved(page);
    expect(state.userPost).toBeNull();
    expect(state.chats).toEqual({});
    expect(state.hi).toEqual({});
  });
});
