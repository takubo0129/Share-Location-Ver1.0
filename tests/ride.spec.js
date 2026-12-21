const { test, expect } = require("@playwright/test");
const { AxeBuilder } = require("@axe-core/playwright");

const key = "share-location-prototype-v3";
const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);

async function consent(page) {
  await page.locator("#age-confirm").check();
  await page.locator("#rules-confirm").check();
  await page.locator("#onboarding-button").click();
}

async function start(page, spot = "shonan-base") {
  await page.goto("/");
  await page.locator(`.spot-card[data-spot-id="${spot}"]`).click();
  await page.locator("#spot-dialog [data-open-share]").click();
  await consent(page);
  await expect(page.locator("#spot-select")).toHaveValue(spot);
}

async function publishSample(page) {
  await page.locator("#sample-photo").click();
  await page.locator("#detect-location-button").click();
  await page.locator("#parked-confirm").check();
  await page.locator("#publish-button").click();
  await expect(page.locator("#spot-dialog")).toBeVisible();
}

async function chat(page) {
  await start(page);
  await publishSample(page);
  await page.locator("#spot-dialog [data-return-hi]").click();
  await page.locator("#toast-action").click();
  await page.locator("#chat-input").fill("海沿いを走りたいです");
  await page.locator("#chat-form button").click();
  await expect(page.locator("#chat-messages")).toContainText("デモ返信");
}

test("仮想チェックインから会話とスタンプまで外部に送信しない", async ({ page }) => {
  const external = [];
  page.on("request", (request) => {
    if (!request.url().startsWith("http://127.0.0.1:4173/")) external.push(request.url());
  });
  await chat(page);
  await page.locator("#chat-dialog [data-close-dialog]").click();
  await page.locator("[data-stamp]").click();
  await expect(page.locator("[data-stamp]")).toBeDisabled();
  await page.locator("#spot-dialog [data-close-dialog]").click();
  await page.reload();
  await page.getByRole("button", { name: "マイページを開く" }).click();
  await expect(page.locator("#stamp-list .earned")).toHaveCount(1);
  const state = await saved(page);
  expect(state.stamps).toEqual(["shonan-base"]);
  expect(JSON.stringify(state.events)).not.toMatch(/海沿いを走りたいです|image|latitude|longitude/);
  expect(external).toEqual([]);
});

test("他の場所のHiは出さず、選択変更後は再確認が必要", async ({ page }) => {
  await start(page, "hakone-terrace");
  await page.locator("#sample-photo").click();
  await page.locator("#detect-location-button").click();
  await page.locator("#parked-confirm").check();
  await page.locator("#spot-select").selectOption("miyagase-stop");
  await expect(page.locator("#publish-button")).toBeDisabled();
  await page.locator("#detect-location-button").click();
  await page.locator("#publish-button").click();
  await expect(page.locator(".rider-post")).toHaveCount(1);
  await expect(page.locator("#toast-message")).not.toContainText("AYA");
  expect((await saved(page)).incomingHi).toEqual([]);
  await page.locator("#spot-dialog [data-close-dialog]").click();
  await page.locator(".spot-card").first().click();
  await expect(page.locator("#spot-dialog-title")).toContainText("宮ヶ瀬");
});

test("絞り込み、並び替え、拡大、広域表示、キーボード操作", async ({ page }) => {
  await page.goto("/");
  await page.locator("#sort-select").selectOption("capacity");
  await expect(page.locator(".spot-card").first()).toContainText("宮ヶ瀬");
  await page.locator("#area-select").selectOption("hakone-terrace");
  await expect(page.locator(".spot-card")).toHaveCount(1);
  await expect(page.locator(".map-marker:visible")).toHaveCount(1);
  await expect(page.locator("#total-rider-count")).toHaveText("0");
  await page.locator("#zoom-in").click();
  expect(await page.locator("#map-plane").evaluate((el) => el.style.width)).toBe("250%");
  await page.locator("#map-expand").click();
  await expect(page.locator(".expanded-map")).toBeVisible();
  await page.locator(".map-marker:visible").press("Enter");
  await expect(page.locator("#spot-dialog-title")).toContainText("箱根");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(page.locator("#map-expand")).toBeFocused();
  await page.locator("#map-home").click();
  await expect(page.locator(".spot-card")).toHaveCount(3);
});

test("GPSは明示操作のみ。遅延応答、低精度、圏外を受け入れない", async ({ page }) => {
  await page.addInitScript(() => {
    window.calls = [];
    navigator.geolocation.getCurrentPosition = (success) => window.calls.push(success);
  });
  await start(page);
  const gps = page.locator("#gps-button");
  const result = async (latitude, accuracy) => page.evaluate(([latitude, accuracy]) => {
    window.calls.shift()({ coords: { latitude, longitude: 139.48, accuracy } });
  }, [latitude, accuracy]);
  expect(await page.evaluate(() => window.calls.length)).toBe(0);
  await gps.click();
  await page.locator("#spot-select").selectOption("hakone-terrace");
  await result(35.299, 10);
  await expect(page.locator("#spot-select")).toHaveValue("hakone-terrace");
  await page.locator("#spot-select").selectOption("shonan-base");
  await gps.click();
  await result(35.299, 300);
  await expect(page.locator("#location-help")).toContainText("精度");
  await gps.click();
  await result(35, 5);
  await expect(page.locator("#location-help")).toContainText("圏外");
  await gps.click();
  await result(35.299, 10);
  await expect(page.locator("#location-help")).toContainText("確認しました");
  expect(JSON.stringify(await saved(page))).not.toMatch(/35\.299|139\.48|latitude|longitude/);
});

test("旧投稿を変更せず本人用画面だけに表示し、名前・車種を再読み込み後も保持", async ({ page }) => {
  await page.goto("/");
  const old = [{ address: "旧スポット", comment: "<b>そのまま表示</b>", time: "13:00" }];
  await page.evaluate((items) => localStorage.setItem("shareLocationPosts", JSON.stringify(items)), old);
  await page.reload();
  await expect(page.locator("body")).not.toContainText("旧スポット");
  await page.getByRole("button", { name: "マイページを開く" }).click();
  await consent(page);
  await page.locator("#legacy summary").click();
  await expect(page.locator("#legacy-posts")).toContainText("<b>そのまま表示</b>");
  await expect(page.locator("#legacy-posts b")).toHaveCount(0);
  await page.locator("#edit-profile-button").click();
  await page.locator("#nickname").fill("ハル");
  await page.locator("#vehicle").fill("SR400");
  await page.locator("#profile-form button").click();
  await page.reload();
  await page.getByRole("button", { name: "マイページを開く" }).click();
  await expect(page.locator("#profile-title")).toHaveText("ハル");
  await expect(page.locator("#profile-vehicle")).toHaveText("SR400");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("shareLocationPosts")))).toEqual(old);
});

test("別タブから終了した会話と写真は開いたままのタブにも残らない", async ({ page, context }) => {
  await chat(page);
  const second = await context.newPage();
  await second.goto("/");
  await second.locator("#toolbar-checkin").click();
  second.once("dialog", (dialog) => dialog.accept());
  await second.locator("[data-end-checkin]").click();
  await expect(page.locator("#chat-dialog")).toBeHidden();
  await expect(page.locator("#chat-messages")).toBeEmpty();
  await expect(page.locator(".rider-post")).toHaveCount(0);
  expect((await saved(page)).chats).toEqual({});
});

test("開いたままの会話は15分、写真は30分で期限切れになり人数も再計算", async ({ page }) => {
  await page.clock.install();
  await chat(page);
  await page.clock.fastForward(15 * 60 * 1000 + 2000);
  await expect(page.locator("#chat-dialog")).toBeHidden();
  await expect(page.locator("#chat-messages")).toBeEmpty();
  expect((await saved(page)).chats).toEqual({});
  await expect(page.locator('[data-post-id="post-aya"]')).toContainText("トーク終了");
  await page.clock.fastForward(15 * 60 * 1000);
  await expect(page.locator("#total-rider-count")).toHaveText("0");
  await expect(page.locator(".rider-post")).toHaveCount(0);
  expect((await saved(page)).userPost).toBeNull();
});

test("320〜1440pxでマップ、投稿、会話が画面に収まる", async ({ page }) => {
  const verify = async () => {
    for (const width of [320, 390, 740, 768, 912, 1024, 1440]) {
      await page.setViewportSize({ width, height: 820 });
      expect(await page.evaluate(() => {
        const elements = [document.documentElement, ...document.querySelectorAll("dialog[open]")];
        return Math.max(...elements.map((el) => el.scrollWidth - el.clientWidth));
      }), `${width}px`).toBeLessThanOrEqual(1);
    }
  };
  await page.goto("/");
  await verify();
  await start(page);
  await verify();
  await publishSample(page);
  await verify();
  await page.locator("#spot-dialog [data-return-hi]").click();
  await page.locator("#toast-action").click();
  await verify();
});

test("主要画面のアクセシビリティを自動検査", async ({ page }) => {
  const audit = async () => {
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes.map((n) => [n.target, n.failureSummary])])).toEqual([]);
  };
  await page.goto("/");
  await audit();
  await page.setViewportSize({ width: 390, height: 844 });
  await audit();
  await page.locator(".share-fab").click();
  await audit();
  await consent(page);
  await audit();
  await publishSample(page);
  await audit();
});

test("投稿の入力と画像を検査し、撮影データを送信せずやり直せる", async ({ page }) => {
  await start(page);
  await page.locator("#detect-location-button").click();
  await page.locator("#parked-confirm").check();
  await page.locator("#photo").setInputFiles({ name: "invalid.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not an image") });
  await page.locator("#publish-button").click();
  await expect(page.locator("#toast-message")).toContainText("写真を処理できませんでした");
  await expect(page.locator("#publish-button")).toBeDisabled();
  await page.locator("#sample-photo").click();
  await page.locator("#comment").fill("住所を教えてください");
  await page.locator("#publish-button").click();
  await expect(page.locator("#toast-message")).toContainText("連絡先や住所");
  expect((await saved(page)).userPost).toBeNull();
  await page.locator("#comment").fill("<b>コーヒー休憩</b>");
  await page.locator("#publish-button").click();
  await expect(page.locator(".post-message").last()).toHaveText("<b>コーヒー休憩</b>");
  await expect(page.locator(".post-message b")).toHaveCount(0);
});

test("配信対象はアプリのみに限定し、外部通信とフォーム送信を許可しない", async ({ request }) => {
  const response = await request.get("/");
  const headers = response.headers();
  expect(headers["content-security-policy"]).toContain("default-src 'none'");
  expect(headers["content-security-policy"]).toContain("form-action 'none'");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  for (const path of ["/data.txt", "/.env", "/package-lock.json", "/router.php"]) {
    expect((await request.get(path)).status()).toBe(404);
  }
  expect((await request.post("/post.php")).status()).toBe(404);
  expect((await request.get("/src/map.js")).status()).toBe(200);
});
