import { currentUser, escapeHtml, icon, safeImage, remaining } from "./catalog.js";

export function spotMarkup(spot, posts, state, activeId) {
  const active = activeId === spot.id;
  const count = posts.length;
  const reserved = state.alertSpotIds.includes(spot.id);
  const stamped = state.stamps.includes(spot.id);
  const spotAction = active ? `
    <div class="checkin-actions">
      <span>${icon("clock")} 残り ${remaining(state.userPost.expiresAt)}</span>
      <button type="button" data-end-checkin>終了する</button>
      <button type="button" class="outline-button" data-stamp="${spot.id}" ${stamped ? "disabled" : ""}>${icon(spot.icon)}${stamped ? "スタンプ取得済み" : "スタンプを押す"}</button>
    </div>` : activeId ?
    `<button class="primary-button" type="button" data-open-share>チェックイン中の場所に戻る</button>` :
    `<button class="primary-button" type="button" data-open-share data-share-at="${spot.id}">${icon("plus")}ここにチェックイン</button>`;

  let people;
  if (active) {
    const priority = (post) => post.userId === currentUser.id ? 2 : state.incomingHi.includes(post.id) ? 0 : 1;
    posts.sort((a, b) => priority(a) - priority(b));
    people = `<div class="feed-heading"><h3>ここにいるライダー</h3><small>デモ投稿 ${count}件</small></div>
      <div class="post-feed">${posts.map((post) => renderPostCard(post, state)).join("")}</div>`;
  } else if (count === 0) {
    people = `<div class="empty-posts empty-posts--window"><strong>現在のチェックインは0人です</strong>
      <p>次の交流タイムは ${spot.liveWindow} です。</p>
      <button class="outline-button" type="button" data-request-alert="${spot.id}" ${reserved ? "disabled" : ""}>${reserved ? "通知予約済み（デモ）" : "開催通知を予約する（デモ）"}</button></div>`;
  } else {
    people = `<div class="people-lock">${icon("shield")}<div><strong>チェックインすると投稿が見られます</strong>
      <p>同じ場所でお互いにHiを送ると、最長15分間話せます。正確な位置は共有しません。</p></div></div>`;
  }
  return `
    <section class="spot-hero">
      <img src="${spot.image}" alt="">
      <div><p class="section-kicker">${spot.partner ? "PARTNER SPOT · PR" : "RIDE SPOT"} / DEMO</p>
        <h2 id="spot-dialog-title">${spot.name}</h2>
        <div class="spot-hero__meta">${icon("group")}${count}人 チェックイン中</div>
        ${spotAction}
      </div>
    </section>
    <div class="spot-dialog__body">
      ${people}
      <section class="venue-details">
        <div class="feed-heading"><h3>スポット情報</h3><small>${spot.partner ? "PARTNER DEMO · PR" : "DEMO"}</small></div>
        <dl>
          <div><dt>交流タイム</dt><dd>${spot.liveWindow}</dd></div>
          <div><dt>営業時間</dt><dd>${spot.hours}</dd></div>
          <div><dt>駐輪</dt><dd>${spot.parking} · 容量${spot.capacity}台</dd></div>
          <div><dt>利用ルール</dt><dd>${spot.rules}</dd></div>
        </dl>
        ${spot.partner ? `<div class="spot-offer"><strong>${spot.offer}</strong>
          ${active ? `<button type="button" class="outline-button" data-claim-offer="${spot.id}">${state.offerClaimed ? "SL-DEMO-300" : "特典を表示"}</button>` : '<span class="offer-lock">チェックインで解放</span>'}
        </div>` : ""}
      </section>
    </div>`;
}

function renderPostCard(post, state) {
  const isMine = post.userId === currentUser.id;
  const hiStatus = state.hi[post.id];
  const chat = Object.values(state.chats).find((item) => item.postId === post.id);
  const incoming = state.incomingHi.includes(post.id);
  let action;
  if (isMine) action = '<span class="waiting-chip">あなたの投稿</span>';
  else if (chat) action = `<button class="say-hi-button" type="button" data-open-chat="${escapeHtml(chat.id)}">${icon("message")}トークを開く</button>`;
  else if (incoming) action = `<button class="say-hi-button" type="button" data-return-hi="${post.id}">${icon("wave")}Hiを返す</button>`;
  else if (hiStatus === "sent") action = '<button class="say-hi-button is-sent" disabled>返事待ち</button>';
  else if (hiStatus) action = '<span class="waiting-chip">トーク終了</span>';
  else action = `<button class="say-hi-button" type="button" data-say-hi="${post.id}">${icon("wave")}Hiを送る</button>`;
  return `
    <article class="rider-post" data-post-id="${escapeHtml(post.id)}">
      <img src="${safeImage(post.image)}" alt="${escapeHtml(post.user)}さんの投稿写真">
      <div class="post-body">
        <header class="post-author">
          <strong>${escapeHtml(post.user)}</strong><small>残り ${remaining(post.expiresAt)}</small>
          ${isMine ? "" : `<button class="post-menu" type="button" data-post-menu="${post.id}" aria-label="${escapeHtml(post.user)}さんを通報またはブロック">•••</button>`}
        </header>
        <small>${escapeHtml(post.vehicle)}</small>
        <p class="post-message">${escapeHtml(post.message)}</p>
        ${action}
      </div>
    </article>`;
}
