import { currentUser, escapeHtml as html, icon, safeImage, remaining, social, departure } from "./catalog.js?v=ff7a47d0a979";
import { describe } from "./profile.js?v=066ca374ebbb";

function link(url, label) {
  return /^https:\/\//.test(url) ? `<a href="${html(url)}" target="_blank" rel="noopener noreferrer">${html(label)} ↗</a>` : "要確認";
}

function venueDetails(spot) {
  const { lat, lng } = spot.coordinates;
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  const fields = [
    ["所在地", spot.address], ["営業時間", spot.hours], ["定休日", spot.closed],
    ["二輪駐車", spot.parkingAllowed == null ? "要確認" : (spot.parkingAllowed ? "可 · " : "不可 · ") + spot.parking],
    ["二輪料金", spot.fee], ["施設座標", `${lat}, ${lng}`],
  ];
  return `<section class="venue-details">
    <div class="feed-heading"><h3>スポット情報</h3><small>実在施設 · 提携なし</small></div>
    <p>${html(spot.description)}</p>
    <dl>${fields.map(([k, v]) => `<div><dt>${k}</dt><dd>${html(v)}</dd></div>`).join("")}
      <div><dt>公式サイト</dt><dd>${link(spot.official, "施設・運営者の案内")}</dd></div>
      <div><dt>確認日</dt><dd>${spot.checked}</dd></div>
      <div><dt>出典</dt><dd>${spot.sources.map((url) => link(url, new URL(url).hostname.replace(/^www\./, ""))).join("<br>")}</dd></div>
    </dl>
    <p>ピンは施設の代表地点です。駐輪場所・通行規制は事前に確認し、施設のルールを優先してください。</p>
    <div class="directions">${link(directions, "Google マップで経路を確認")}</div>
    <small>外部地図には目的地のみ渡します。安全な場所に停車してから操作してください。</small>
  </section>`;
}

export function spotMarkup(spot, posts, state, activeId) {
  const active = activeId === spot.id;
  const count = posts.length;
  const open = posts.filter((p) => social(p) && p.userId !== currentUser.id).length;
  const stamped = state.stamps.includes(spot.id);
  const spotAction = active ? `
    <div class="checkin-actions">
      <span>${icon("clock")} ${departure(state.userPost.expiresAt)}まで · 残り ${remaining(state.userPost.expiresAt)}</span>
      <button type="button" data-end-checkin>チェックアウト</button>
      <button type="button" class="outline-button" data-stamp="${spot.id}" ${stamped ? "disabled" : ""}>${icon(spot.icon)}${stamped ? "スタンプ取得済み" : "スタンプを押す"}</button>
    </div>` : activeId ?
    '<button class="primary-button" type="button" data-open-share>チェックイン中の場所に戻る</button>' :
    `<button class="primary-button" type="button" data-open-share data-share-at="${spot.id}">${icon("plus")}ここにチェックイン</button>`;

  let people;
  if (active) {
    const priority = (post) => post.userId === currentUser.id ? 2 : state.incomingHi.includes(post.id) ? 0 : 1;
    posts.sort((a, b) => priority(a) - priority(b));
    people = `<div class="feed-heading"><h3>同じ場所のライダー</h3><small>デモ投稿・写真はイメージ</small></div>
      ${social(state.userPost) ? "" : "<p>一人で休憩中はHiの送受信がオフになります。</p>"}
      <div class="post-feed">${posts.map((post) => renderPostCard(post, state)).join("")}</div>`;
  } else if (!count) {
    people = '<div class="empty-posts"><strong>この場所のデモ投稿はありません</strong><p>一人で休憩中でも、写真とひと言を登録して参加できます。</p></div>';
  } else {
    people = `<div class="people-lock">${icon("shield")}<div><strong>チェックインすると投稿が見られます</strong>
      <p>同じ場所でお互いにHiを送ると、最長15分間話せます。正確な位置は共有しません。</p></div></div>`;
  }
  return `
    <section class="spot-hero">
      <div><p class="section-kicker">${spot.area}　/　${spot.category}</p>
        <h2 id="spot-dialog-title">${html(spot.name)}</h2>
        <div class="spot-hero__meta">${icon("group")}デモ参加 ${count}人　交流OKの相手 ${open}人</div>
        ${spotAction}
      </div>
    </section>
    <div class="spot-dialog__body">${people}${venueDetails(spot)}</div>`;
}

function renderPostCard(post, state) {
  const isMine = post.userId === currentUser.id;
  const hiStatus = state.hi[post.id];
  const chat = Object.values(state.chats).find((item) => item.postId === post.id);
  const incoming = state.incomingHi.includes(post.id);
  const profile = post.profile || {};
  const details = describe(profile);
  let action;
  if (isMine) action = '<span class="waiting-chip">あなたの投稿</span>';
  else if (!social(post) || !social(state.userPost)) action = '<span class="waiting-chip">Hi オフ</span>';
  else if (chat) action = `<button class="say-hi-button" type="button" data-open-chat="${html(chat.id)}">${icon("message")}トークを開く</button>`;
  else if (incoming) action = `<button class="say-hi-button" type="button" data-return-hi="${post.id}">${icon("wave")}Hiを返す</button> <button type="button" class="dismiss-hi" data-dismiss-hi="${post.id}">見送る</button>`;
  else if (hiStatus === "sent") action = '<button class="say-hi-button is-sent" disabled>返事待ち</button>';
  else if (hiStatus === "dismissed") action = '<span class="waiting-chip">見送り済み</span>';
  else if (hiStatus) action = '<span class="waiting-chip">トーク終了</span>';
  else action = `<button class="say-hi-button" type="button" data-say-hi="${post.id}">${icon("wave")}Hiを送る</button>`;
  return `
    <article class="rider-post" data-post-id="${html(post.id)}">
      <img src="${safeImage(post.image)}" alt="${html(post.user)}さんの投稿写真">
      <div class="post-body">
        <header class="post-author">
          ${profile.avatar ? `<img class="face" src="${safeImage(profile.avatar)}" alt="">` : ""}
          <strong>${html(post.user)}</strong><small>${departure(post.expiresAt)}まで</small>
          ${isMine ? "" : `<button class="post-menu" type="button" data-post-menu="${post.id}" aria-label="${html(post.user)}さんを通報またはブロック">•••</button>`}
        </header>
        <small>${html([post.vehicle, profile.year].filter(Boolean).join(" · "))}</small>
        <div class="intent">${html(post.intent)}</div>
        <p class="post-message">${html(post.message)}</p>
        ${details ? `<details><summary>プロフィール</summary><dl>${details}</dl></details>` : ""}
        ${action}
      </div>
    </article>`;
}
