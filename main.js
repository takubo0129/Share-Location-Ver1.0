"use strict";

const STORAGE_KEY = "share-location-prototype-v3";
const CHECKIN_MINUTES = 30;
const CHAT_MINUTES = 15;
const seedStartedAt = Date.now();

const currentUser = {
  id: "user-taku",
  name: "TAKU",
  initial: "T",
  vehicle: "HONDA CB400SF",
  avatarClass: "avatar--me",
};

const spots = [
  {
    id: "shonan-base",
    name: "湘南ライダーベース",
    area: "湘南エリア（デモ）",
    distance: 0.2,
    riders: 3,
    activity: "hot",
    newPosts: 3,
    coordinates: { lat: 35.299, lng: 139.48 },
    verificationRadiusKm: 0.5,
    liveWindow: "土曜 10:00–12:00",
    hours: "土日 8:00–17:00（デモ）",
    capacity: 20,
    parking: "二輪専用エリアに前向き駐車",
    rules: "空ぶかし禁止・場内徐行・住宅側での会話禁止",
    partner: true,
    sponsored: true,
    offer: "アイスコーヒー ¥300（デモ）",
  },
  {
    id: "miyagase-stop",
    name: "宮ヶ瀬ライドストップ",
    area: "宮ヶ瀬エリア（デモ）",
    distance: 31.5,
    riders: 0,
    activity: "empty",
    newPosts: 0,
    coordinates: { lat: 35.535, lng: 139.225 },
    verificationRadiusKm: 0.5,
    liveWindow: "日曜 9:00–11:00",
    hours: "Live Window開催時のみ",
    capacity: 30,
    parking: "指定された二輪枠のみ",
    rules: "早朝の騒音に配慮・一般利用者を優先",
    alerts: 18,
  },
  {
    id: "hakone-terrace",
    name: "箱根ライダーテラス",
    area: "箱根エリア（デモ）",
    distance: 42.3,
    riders: 0,
    activity: "scheduled",
    newPosts: 0,
    coordinates: { lat: 35.222, lng: 139.025 },
    verificationRadiusKm: 0.5,
    liveWindow: "本日 13:00–15:00",
    hours: "9:00–16:00（デモ）",
    capacity: 24,
    parking: "案内板に従い二輪枠へ",
    rules: "霧・強風時は開催中止",
    planned: 12,
  },
];

const seedPosts = [
  {
    id: "post-yuma",
    userId: "user-yuma",
    spotId: "shonan-base",
    user: "YUMA",
    initial: "Y",
    vehicle: "HONDA CB400SF",
    topic: "同じ車種",
    message: "同じ車種の話がしたいです",
    minutesAgo: 3,
    image: "mountain-road.webp",
    avatarClass: "avatar--green",
  },
  {
    id: "post-ren",
    userId: "user-ren",
    spotId: "shonan-base",
    user: "REN",
    initial: "R",
    vehicle: "KAWASAKI Z900RS",
    topic: "コーヒー休憩",
    message: "コーヒー休憩中です。少し挨拶できます",
    minutesAgo: 7,
    image: "step1.webp",
    avatarClass: "avatar--yellow",
  },
  {
    id: "post-aya",
    userId: "user-aya",
    spotId: "shonan-base",
    user: "AYA",
    initial: "A",
    vehicle: "HONDA REBEL 250",
    topic: "ルート相談",
    message: "海沿いのおすすめルートを相談したいです",
    minutesAgo: 11,
    image: "step4.webp",
    avatarClass: "avatar--coral",
  },
];

let state = loadState();
let currentSpotId = "shonan-base";
let currentChatId = null;
let spotSort = "distance";
let previewObjectUrl = null;
let toastTimer = null;
let verifiedSpotId = null;
let verificationMethod = null;
let safetyTarget = null;
let lastDialogTrigger = null;

const views = [...document.querySelectorAll("[data-view]")];
const spotList = document.getElementById("spot-list");
const spotDialog = document.getElementById("spot-dialog");
const spotDialogContent = document.getElementById("spot-dialog-content");
const shareDialog = document.getElementById("share-dialog");
const shareForm = document.getElementById("share-form");
const photoInput = document.getElementById("photo");
const photoPreview = document.getElementById("photo-preview");
const cameraPlaceholder = document.getElementById("camera-placeholder");
const spotSelect = document.getElementById("spot-select");
const commentInput = document.getElementById("comment");
const commentCount = document.getElementById("comment-count");
const parkedConfirm = document.getElementById("parked-confirm");
const publishButton = document.getElementById("publish-button");
const locationHelp = document.getElementById("location-help");
const chatDialog = document.getElementById("chat-dialog");
const chatMessages = document.getElementById("chat-messages");
const chatForm = document.getElementById("chat-form");
const chatInput = document.getElementById("chat-input");
const conversationList = document.getElementById("conversation-list");
const safetyActionDialog = document.getElementById("safety-action-dialog");
const reportDialog = document.getElementById("report-dialog");
const reportForm = document.getElementById("report-form");
const feedbackDialog = document.getElementById("feedback-dialog");
const scenarioDialog = document.getElementById("scenario-dialog");
const onboardingDialog = document.getElementById("onboarding-dialog");
const onboardingForm = document.getElementById("onboarding-form");
const partnerDialog = document.getElementById("partner-dialog");
const toast = document.getElementById("toast");
const toastMessage = document.getElementById("toast-message");
const toastIcon = document.getElementById("toast-icon");
const toastAction = document.getElementById("toast-action");

initialize();

function initialize() {
  cleanupExpiredData(false, false);
  renderAll();
  bindEvents();
  if (!state.onboardingComplete) {
    window.requestAnimationFrame(() => openDialog(onboardingDialog));
  }
  window.setInterval(() => {
    cleanupExpiredData(true, true);
    updateOpenDialogTimes();
    updateChatTimer();
  }, 15_000);
}

function bindEvents() {
  document.addEventListener("click", handleGlobalClick);

  document.querySelectorAll("dialog").forEach((dialog) => {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog && (dialog !== onboardingDialog || state.onboardingComplete)) closeDialog(dialog);
    });
    dialog.addEventListener("close", () => restoreDialogFocus());
  });
  onboardingDialog.addEventListener("cancel", (event) => {
    if (!state.onboardingComplete) event.preventDefault();
  });

  photoInput.addEventListener("change", handlePhotoChange);
  spotSelect.addEventListener("change", () => {
    if (verifiedSpotId !== spotSelect.value) {
      verifiedSpotId = null;
      verificationMethod = null;
      setLocationMessage("Spotを変更したため、もう一度現地確認が必要です", "error");
    }
    validateShareForm();
  });
  parkedConfirm.addEventListener("change", validateShareForm);
  commentInput.addEventListener("input", () => {
    commentCount.textContent = String([...commentInput.value].length);
  });
  shareForm.addEventListener("submit", publishCheckin);
  chatForm.addEventListener("submit", sendChatMessage);
  reportForm.addEventListener("submit", submitReport);
  onboardingForm.addEventListener("submit", completeOnboarding);

  document.getElementById("detect-location-button").addEventListener("click", detectNearestSpot);
  document.getElementById("chat-safety-button").addEventListener("click", openChatSafetyMenu);
  document.getElementById("end-chat-button").addEventListener("click", endCurrentChat);
  document.getElementById("report-user-button").addEventListener("click", openReportForm);
  document.getElementById("block-user-button").addEventListener("click", blockSafetyTarget);
  document.getElementById("prototype-menu-button").addEventListener("click", (event) => openDialog(scenarioDialog, event.currentTarget));
  document.getElementById("reset-demo-button").addEventListener("click", resetDemoData);
  document.getElementById("delete-account-button").addEventListener("click", deleteLocalAccount);
  document.getElementById("partner-interest-button").addEventListener("click", recordPartnerInterest);
  document.getElementById("edit-profile-button").addEventListener("click", () => {
    showToast("プロフィール編集は本番版の認証フローで提供します", "", null, "i");
  });
  document.getElementById("safety-guide-button").addEventListener("click", () => {
    showToast("人目のある場所で会い、走行中は操作せず、困ったときは通報・ブロックしてください", "", null, "✓");
  });
  document.getElementById("area-button").addEventListener("click", () => {
    showToast("検証対象は神奈川県内を想定した3つの架空Spotです", "", null, "01");
  });

  [document.getElementById("age-confirm"), document.getElementById("rules-confirm")].forEach((checkbox) => {
    checkbox.addEventListener("change", validateOnboarding);
  });
}

function handleGlobalClick(event) {
  const closeButton = event.target.closest("[data-close-dialog]");
  if (closeButton) {
    closeDialog(closeButton.closest("dialog"));
    return;
  }

  const viewButton = event.target.closest("[data-view-target]");
  if (viewButton) {
    switchView(viewButton.dataset.viewTarget);
    return;
  }

  const shareButton = event.target.closest("[data-open-share]");
  if (shareButton) {
    openShareDialog(shareButton.dataset.shareAt || "", shareButton);
    return;
  }

  const sortButton = event.target.closest("[data-spot-sort]");
  if (sortButton) {
    spotSort = sortButton.dataset.spotSort;
    document.querySelectorAll("[data-spot-sort]").forEach((button) => button.classList.toggle("is-active", button === sortButton));
    renderSpotList();
    return;
  }

  const spotButton = event.target.closest("[data-spot-id]");
  if (spotButton) {
    openSpot(spotButton.dataset.spotId, spotButton);
    return;
  }

  const sayHiButton = event.target.closest("[data-say-hi]");
  if (sayHiButton) {
    sendHi(sayHiButton.dataset.sayHi);
    return;
  }

  const returnHiButton = event.target.closest("[data-return-hi]");
  if (returnHiButton) {
    returnHi(returnHiButton.dataset.returnHi);
    return;
  }

  const chatButton = event.target.closest("[data-open-chat]");
  if (chatButton) {
    openChat(chatButton.dataset.openChat, chatButton);
    return;
  }

  const quickReply = event.target.closest("[data-quick-reply]");
  if (quickReply) {
    chatInput.value = quickReply.dataset.quickReply;
    chatInput.focus();
    return;
  }

  const topicButton = event.target.closest("[data-topic]");
  if (topicButton) {
    commentInput.value = topicButton.dataset.topic;
    commentCount.textContent = String([...commentInput.value].length);
    document.querySelectorAll("[data-topic]").forEach((button) => button.classList.toggle("is-selected", button === topicButton));
    return;
  }

  const menuButton = event.target.closest("[data-post-menu]");
  if (menuButton) {
    const post = getPostById(menuButton.dataset.postMenu);
    if (post) openPostSafetyMenu(post, menuButton);
    return;
  }

  if (event.target.closest("[data-end-checkin]")) {
    endCheckin();
    return;
  }

  const alertButton = event.target.closest("[data-request-alert]");
  if (alertButton) {
    requestLiveWindowAlert(alertButton.dataset.requestAlert);
    return;
  }

  const offerButton = event.target.closest("[data-claim-offer]");
  if (offerButton) {
    claimOffer(offerButton.dataset.claimOffer);
    return;
  }

  if (event.target.closest("[data-open-partner-dashboard]")) {
    openPartnerDashboard(event.target.closest("[data-open-partner-dashboard]"));
    return;
  }

  const scenarioButton = event.target.closest("[data-scenario]");
  if (scenarioButton) {
    applyScenario(scenarioButton.dataset.scenario);
    return;
  }

  const feedbackButton = event.target.closest("[data-meetup-result]");
  if (feedbackButton) {
    submitMeetupFeedback(feedbackButton.dataset.meetupResult);
    return;
  }

  const policyButton = event.target.closest("[data-policy]");
  if (policyButton) showPolicySummary(policyButton.dataset.policy);
}

function renderAll() {
  renderSpotList();
  renderActivity();
  renderConversations();
  updateLiveCounts();
  document.getElementById("blocked-user-count").textContent = String(state.blockedUserIds.length);
  const partnerButton = document.getElementById("partner-interest-button");
  partnerButton.textContent = state.partnerInterest ? "関心を記録しました（デモ）" : "有料PoCに関心がある（デモ）";
  partnerButton.disabled = state.partnerInterest;
}

function switchView(viewName) {
  const nextView = views.find((view) => view.dataset.view === viewName);
  if (!nextView) return;
  views.forEach((view) => {
    const active = view === nextView;
    view.hidden = !active;
    view.classList.toggle("is-active", active);
  });
  document.querySelectorAll("[data-view-target]").forEach((button) => {
    const active = button.dataset.viewTarget === viewName;
    button.classList.toggle("is-active", active);
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  if (viewName === "activity") renderActivity();
  if (viewName === "messages") renderConversations();
  window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
}

function renderSpotList() {
  const ordered = [...spots].sort((a, b) => spotSort === "live" ? getSpotRiderCount(b) - getSpotRiderCount(a) : a.distance - b.distance);
  spotList.innerHTML = ordered.map((spot) => {
    const count = getSpotRiderCount(spot);
    const isEmpty = count === 0;
    const status = isEmpty ? (spot.activity === "scheduled" ? "開催予定" : "現在0人") : "CHECK-IN NOW";
    const statusClass = isEmpty ? "is-scheduled" : "is-hot";
    const footer = isEmpty
      ? `<span class="empty-spot-meta">次回 ${escapeHtml(spot.liveWindow)}${spot.alerts ? ` · 通知希望 ${spot.alerts}人` : ""}</span>`
      : `<span class="avatar-stack" aria-hidden="true"><span>Y</span><span>R</span><span>A</span></span><span>${spot.newPosts}件のデモ投稿 · 30分以内</span>`;
    return `
      <button class="spot-card ${isEmpty ? "is-empty" : ""}" type="button" data-spot-id="${spot.id}" aria-label="${escapeHtml(spot.name)}、チェックイン中${count}人。詳細を見る">
        <span class="spot-card__top">
          <span class="activity-label ${statusClass}">${isEmpty ? "○" : "●"} ${status}</span>
          <span class="spot-distance">${escapeHtml(spot.liveWindow)}</span>
        </span>
        <span class="spot-card__main">
          <span><span class="spot-card__name">${escapeHtml(spot.name)}</span><span class="spot-card__area">${escapeHtml(spot.area)}${spot.sponsored ? " · PRデモ" : ""}</span></span>
          <span class="rider-count"><strong>${count}</strong>CHECKED IN</span>
        </span>
        <span class="spot-card__footer">${footer}<svg class="icon" aria-hidden="true"><use href="#icon-chevron"></use></svg></span>
      </button>
    `;
  }).join("");
}

function openSpot(spotId, trigger = null) {
  const spot = getSpot(spotId);
  if (!spot) return;
  currentSpotId = spotId;
  trackEvent("spot_view", { spotId });
  persistState();
  renderSpotDialog(spot);
  openDialog(spotDialog, trigger);
}

function renderSpotDialog(spot) {
  if (!spot) return;
  const activeHere = hasActiveCheckinAt(spot.id);
  const count = getSpotRiderCount(spot);
  const partnerDetails = spot.partner ? `
    <section class="venue-details">
      <div class="venue-details__heading"><span>PARTNER DEMO · PR</span><strong>来店判断に必要な情報</strong></div>
      <dl>
        <div><dt>営業時間</dt><dd>${escapeHtml(spot.hours)}</dd></div>
        <div><dt>駐輪</dt><dd>${escapeHtml(spot.parking)} · 容量${spot.capacity}台</dd></div>
        <div><dt>利用ルール</dt><dd>${escapeHtml(spot.rules)}</dd></div>
      </dl>
      <div class="spot-offer ${activeHere ? "is-unlocked" : ""}">
        <div><small>CHECK-IN OFFER / DEMO</small><strong>${escapeHtml(spot.offer)}</strong><span>${activeHere ? "店舗へ氏名・写真・会話内容は共有されません" : "現地チェックイン後だけデモ特典を表示します"}</span></div>
        ${activeHere ? `<button type="button" data-claim-offer="${spot.id}">${state.offerClaimed ? "SL-DEMO-300" : "特典を表示"}</button>` : `<span class="offer-lock">チェックインで解放</span>`}
      </div>
    </section>` : "";

  let peopleArea;
  if (activeHere) {
    const posts = getPostsForSpot(spot.id);
    peopleArea = `
      <div class="feed-heading"><h3>同じSpotのライダー</h3><span>30分以内のデモ投稿 ${posts.length}件</span></div>
      <div class="post-feed">${posts.map(renderPostCard).join("")}</div>`;
  } else if (count === 0) {
    const alertSet = state.alertSpotIds.includes(spot.id);
    peopleArea = `
      <div class="empty-posts empty-posts--window">
        <span class="empty-count">0</span><strong>現在のチェックインは0人です</strong>
        <span>架空の賑わいは表示しません。次回Live Windowは ${escapeHtml(spot.liveWindow)} です。</span>
        <button type="button" data-request-alert="${spot.id}" ${alertSet ? "disabled" : ""}>${alertSet ? "通知予約済み（デモ）" : "開催通知を予約する（デモ）"}</button>
      </div>`;
  } else {
    peopleArea = `
      <div class="people-lock">
        <div class="people-lock__icon"><svg class="icon"><use href="#icon-shield"></use></svg></div>
        <strong>人物カードは現地でだけ表示</strong>
        <p>このSpotへチェックインすると、同じ時間にいるライダーとHiできます。Spot外から個人は見えません。</p>
        <button class="primary-button" type="button" data-open-share data-share-at="${spot.id}">現地確認へ進む</button>
      </div>`;
  }

  spotDialogContent.innerHTML = `
    <section class="spot-hero">
      <p class="section-kicker">${spot.partner ? "PARTNER DEMO · PR" : count ? "LIVE WINDOW · DEMO" : "NEXT LIVE WINDOW"}</p>
      <h2 id="spot-dialog-title">${escapeHtml(spot.name)}</h2>
      <div class="spot-hero__meta">
        <span><span class="live-dot"></span><strong>${count}人</strong> チェックイン中</span>
        <span>${escapeHtml(spot.liveWindow)}</span>
        <span>${escapeHtml(spot.area)}</span>
      </div>
      ${activeHere
        ? `<span class="active-checkin-chip"><svg class="icon"><use href="#icon-clock"></use></svg>あなたの残り ${formatRemaining(state.userPost.expiresAt)}</span>`
        : `<button class="primary-button" type="button" data-open-share data-share-at="${spot.id}"><svg class="icon"><use href="#icon-camera"></use></svg>ここにチェックイン</button>`}
    </section>
    <div class="spot-dialog__body">
      <div class="safety-strip"><svg class="icon"><use href="#icon-shield"></use></svg>表示するのはSpot名だけ。正確な座標・移動履歴・ユーザー間距離は表示しません。</div>
      ${partnerDetails}
      ${peopleArea}
    </div>`;
}

function renderPostCard(post) {
  const isMine = post.userId === currentUser.id;
  const hiStatus = state.hi[post.id] || "idle";
  const chat = Object.values(state.chats).find((item) => item.postId === post.id);
  const action = isMine
    ? `<button class="say-hi-button is-sent" type="button" data-end-checkin>チェックインを終了</button>`
    : hiStatus === "mutual" && chat
      ? `<button class="say-hi-button is-mutual" type="button" data-open-chat="${escapeHtml(chat.id)}"><svg class="icon"><use href="#icon-message"></use></svg>15分チャットを開く</button>`
      : hiStatus === "sent"
        ? `<button class="say-hi-button is-sent" type="button" disabled><svg class="icon"><use href="#icon-wave"></use></svg>返事待ち</button>`
        : `<button class="say-hi-button" type="button" data-say-hi="${post.id}"><svg class="icon"><use href="#icon-wave"></use></svg>Say Hi</button>`;
  return `
    <article class="rider-post" data-post-id="${escapeHtml(post.id)}">
      <div class="post-photo">
        <img src="${safeImage(post.image)}" alt="${escapeHtml(post.user)}さんが今撮影したことを想定したデモ写真">
        <span class="time-chip"><svg class="icon"><use href="#icon-clock"></use></svg>残り ${formatRemaining(post.expiresAt)}</span>
        <span class="photo-demo-chip">DEMO PHOTO</span>
      </div>
      <div class="post-body">
        <header class="post-author">
          <div class="avatar ${safeAvatarClass(post.avatarClass)}">${escapeHtml(post.initial)}</div>
          <div class="post-author__meta"><strong>${escapeHtml(post.user)} <span class="demo-mark">OTP DEMO</span></strong><span>${escapeHtml(post.vehicle)} · ${formatRelative(post.createdAt)}</span></div>
          ${isMine ? "" : `<button class="post-menu" type="button" data-post-menu="${escapeHtml(post.id)}" aria-label="${escapeHtml(post.user)}さんを通報またはブロック">•••</button>`}
        </header>
        <span class="topic-label">${escapeHtml(post.topic || "少し挨拶")}</span>
        <p class="post-message">${escapeHtml(post.message)}</p>
        ${action}
      </div>
    </article>`;
}

function getPostsForSpot(spotId) {
  const blocked = new Set(state.blockedUserIds);
  const posts = seedPosts
    .filter((post) => post.spotId === spotId && !blocked.has(post.userId))
    .map(materializeSeedPost)
    .filter((post) => post.expiresAt > Date.now());
  if (state.userPost && state.userPost.spotId === spotId && state.userPost.expiresAt > Date.now()) posts.unshift(state.userPost);
  return posts;
}

function materializeSeedPost(base) {
  return {
    ...base,
    createdAt: seedStartedAt - base.minutesAgo * 60_000,
    expiresAt: seedStartedAt + (CHECKIN_MINUTES - base.minutesAgo) * 60_000,
  };
}

function getPostById(postId) {
  if (state.userPost?.id === postId && state.userPost.expiresAt > Date.now()) return state.userPost;
  const base = seedPosts.find((post) => post.id === postId);
  if (!base) return null;
  const post = materializeSeedPost(base);
  return post.expiresAt > Date.now() ? post : null;
}

function sendHi(postId) {
  const post = getPostById(postId);
  if (!post || post.userId === currentUser.id) return;
  if (!hasActiveCheckinAt(post.spotId)) {
    showToast("同じSpotへの有効なチェックインが必要です", "チェックイン", () => openShareDialog(post.spotId), "!");
    return;
  }
  if (state.blockedUserIds.includes(post.userId) || post.expiresAt <= Date.now()) {
    showToast("この投稿には現在Hiを送れません", "", null, "!");
    return;
  }
  if (state.hi[postId] === "mutual") {
    const chat = Object.values(state.chats).find((item) => item.postId === postId);
    if (chat) openChat(chat.id);
    return;
  }
  if (state.hi[postId] === "sent") return;
  state.hi[postId] = "sent";
  trackEvent("hi_sent", { spotId: post.spotId });
  persistState();
  renderActivity();
  if (spotDialog.open) renderSpotDialog(getSpot(currentSpotId));
  showToast(`${post.user}さんにHiを送りました。相手が返すまでチャットは開きません`, "", null, "👋");
}

function returnHi(postId) {
  const post = getPostById(postId);
  if (!post || !state.incomingHi.includes(postId) || !hasActiveCheckinAt(post.spotId) || state.blockedUserIds.includes(post.userId)) return;
  state.incomingHi = state.incomingHi.filter((id) => id !== postId);
  state.hi[postId] = "mutual";
  trackEvent("hi_returned", { spotId: post.spotId });
  trackEvent("hi_mutual", { spotId: post.spotId });
  addChat(post);
  renderActivity();
  if (spotDialog.open) renderSpotDialog(getSpot(currentSpotId));
}

function addChat(post) {
  if (!hasActiveCheckinAt(post.spotId) || state.blockedUserIds.includes(post.userId)) return;
  const existing = Object.values(state.chats).find((chat) => chat.postId === post.id);
  const chatId = existing?.id || `chat-${post.userId}`;
  if (!existing) {
    state.chats[chatId] = {
      id: chatId,
      postId: post.id,
      targetUserId: post.userId,
      name: post.user,
      initial: post.initial,
      vehicle: post.vehicle,
      spotId: post.spotId,
      spot: getSpot(post.spotId)?.name || "Spot",
      avatarClass: post.avatarClass,
      expiresAt: Math.min(Date.now() + CHAT_MINUTES * 60_000, state.userPost.expiresAt, post.expiresAt),
      messages: [{ from: "system", text: "双方のHiが揃いました。会話は最大15分です", at: timeNow() }],
    };
  }
  persistState();
  renderConversations();
  showToast(`${post.user}さんと双方のHiが揃いました`, "チャットを開く", () => openChat(chatId), "👋");
}

function renderActivity() {
  const activeSpotId = getActiveSpotId();
  const incoming = activeSpotId
    ? state.incomingHi.map(getPostById).filter((post) => post && post.spotId === activeSpotId && !state.blockedUserIds.includes(post.userId))
    : [];
  const sent = activeSpotId
    ? Object.entries(state.hi).filter(([, status]) => status === "sent").map(([id]) => getPostById(id)).filter((post) => post && post.spotId === activeSpotId && !state.blockedUserIds.includes(post.userId))
    : [];

  document.getElementById("incoming-hi-list").innerHTML = incoming.length
    ? incoming.map((post) => `
      <article class="person-row" data-incoming-hi="${post.id}">
        <div class="avatar ${safeAvatarClass(post.avatarClass)}">${escapeHtml(post.initial)}</div>
        <div class="person-row__text"><strong>${escapeHtml(post.user)}</strong><span>${escapeHtml(post.vehicle)} · ${escapeHtml(getSpot(post.spotId)?.name)}</span><small>同じSpotから届いたHi（デモ）</small></div>
        <button class="wave-button" type="button" data-return-hi="${post.id}"><svg class="icon"><use href="#icon-wave"></use></svg>返す</button>
      </article>`).join("")
    : renderActivityEmpty(activeSpotId ? "届いたHiはありません" : "Spotへチェックインすると、同じSpotからのHiだけが表示されます");

  document.getElementById("sent-hi-list").innerHTML = sent.length
    ? sent.map((post) => `
      <article class="person-row">
        <div class="avatar ${safeAvatarClass(post.avatarClass)}">${escapeHtml(post.initial)}</div>
        <div class="person-row__text"><strong>${escapeHtml(post.user)}</strong><span>${escapeHtml(post.vehicle)} · ${escapeHtml(getSpot(post.spotId)?.name)}</span><small>相手が返すまで会話は開きません</small></div>
        <span class="waiting-chip">返事待ち</span>
      </article>`).join("")
    : renderActivityEmpty(activeSpotId ? "送ったHiはありません" : "未チェックイン時はHiを送れません");

  document.getElementById("incoming-count").textContent = String(incoming.length);
  document.getElementById("sent-hi-count").textContent = String(sent.length);
  document.querySelectorAll("[data-hi-badge]").forEach((badge) => {
    badge.textContent = String(incoming.length);
    badge.hidden = incoming.length === 0;
  });
}

function renderActivityEmpty(message) {
  return `<div class="activity-empty"><svg class="icon"><use href="#icon-shield"></use></svg><span>${escapeHtml(message)}</span></div>`;
}

function renderConversations() {
  const activeSpotId = getActiveSpotId();
  const chats = Object.values(state.chats)
    .filter((chat) => activeSpotId && chat.spotId === activeSpotId && chat.expiresAt > Date.now() && state.hi[chat.postId] === "mutual" && !state.blockedUserIds.includes(chat.targetUserId))
    .sort((a, b) => b.expiresAt - a.expiresAt);
  conversationList.innerHTML = chats.map((chat) => {
    const lastMessage = [...chat.messages].reverse().find((message) => message.from !== "system");
    return `
      <button class="conversation-row" type="button" data-open-chat="${escapeHtml(chat.id)}">
        <span class="avatar ${safeAvatarClass(chat.avatarClass)}">${escapeHtml(chat.initial)}</span>
        <span class="conversation-row__body">
          <span class="conversation-row__heading"><strong>${escapeHtml(chat.name)}</strong><time>Hi成立</time></span>
          <p>${escapeHtml(lastMessage?.text || "15分チャットを開けます")}</p>
          <span><svg class="icon"><use href="#icon-clock"></use></svg>残り ${formatRemaining(chat.expiresAt)}</span>
        </span>
        <span class="unread-dot" aria-label="未読あり"></span>
      </button>`;
  }).join("");
  document.getElementById("active-chat-count").textContent = String(chats.length);
  const placeholder = document.getElementById("new-chat-placeholder");
  placeholder.hidden = chats.length > 0;
  placeholder.innerHTML = activeSpotId
    ? `<strong>まだ話せる人はいません</strong><span>双方のHiが揃ったときだけ15分チャットが作られます。</span>`
    : `<strong>チェックインが必要です</strong><span>同じSpotにいる相手と双方のHiが揃った場合だけ会話できます。</span>`;
}

function openChat(chatId, trigger = null) {
  const chat = state.chats[chatId];
  const authorized = chat && state.hi[chat.postId] === "mutual" && hasActiveCheckinAt(chat.spotId) && !state.blockedUserIds.includes(chat.targetUserId);
  if (!authorized) {
    showToast("同じSpotへの有効なチェックインと双方のHiが必要です", "", null, "!");
    return;
  }
  if (chat.expiresAt <= Date.now()) {
    finishChat(chatId, true);
    return;
  }
  currentChatId = chatId;
  document.getElementById("chat-name").textContent = chat.name;
  document.getElementById("chat-spot").textContent = chat.spot;
  document.getElementById("chat-avatar").textContent = chat.initial;
  document.getElementById("chat-avatar").className = `avatar ${safeAvatarClass(chat.avatarClass)}`;
  renderChatMessages(chat);
  updateChatTimer();
  trackEvent("chat_opened", { spotId: chat.spotId });
  persistState();
  openDialog(chatDialog, trigger);
}

function renderChatMessages(chat) {
  chatMessages.innerHTML = chat.messages.map((message) => {
    if (message.from === "system") return `<div class="chat-bubble is-system">${escapeHtml(message.text)}</div>`;
    return `<div class="chat-bubble ${message.from === "me" ? "is-me" : ""}">${escapeHtml(message.text)}<time>${escapeHtml(message.at)}</time></div>`;
  }).join("");
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function sendChatMessage(event) {
  event.preventDefault();
  const text = chatInput.value.trim();
  const chat = state.chats[currentChatId];
  if (!text || !chat || chat.expiresAt <= Date.now() || !hasActiveCheckinAt(chat.spotId) || state.blockedUserIds.includes(chat.targetUserId)) return;
  if (containsSensitiveContact(text) && !window.confirm("電話番号・URL・住所のような情報が含まれている可能性があります。個人情報を送らずに書き直すことを推奨します。送信しますか？")) return;
  chat.messages.push({ from: "me", text: text.slice(0, 120), at: timeNow() });
  trackEvent("message_sent", { spotId: chat.spotId, lengthBucket: text.length <= 20 ? "short" : text.length <= 60 ? "medium" : "long" });
  chatInput.value = "";
  persistState();
  renderChatMessages(chat);
  renderConversations();
}

function containsSensitiveContact(text) {
  return /(https?:\/\/|www\.|(?:\d[\s-]?){10,}|住所|丁目|番地|号室|マンション)/i.test(text);
}

function updateChatTimer() {
  if (!currentChatId) return;
  const chat = state.chats[currentChatId];
  if (!chat) return;
  const remaining = chat.expiresAt - Date.now();
  const timeElement = document.getElementById("chat-time");
  if (remaining <= 0) {
    timeElement.textContent = "終了";
    chatInput.disabled = true;
    chatInput.placeholder = "このチャットは終了しました";
    finishChat(currentChatId, true);
    return;
  }
  chatInput.disabled = false;
  chatInput.placeholder = "個人情報を含めずに入力";
  timeElement.textContent = formatRemaining(chat.expiresAt);
}

function endCurrentChat() {
  if (!currentChatId || !state.chats[currentChatId]) return;
  if (!window.confirm("この15分チャットを終了しますか？会話本文はこの端末から削除されます。")) return;
  finishChat(currentChatId, false);
}

function finishChat(chatId, expired) {
  const chat = state.chats[chatId];
  if (!chat) return;
  state.pendingFeedback = { chatId, targetUserId: chat.targetUserId, name: chat.name, spotId: chat.spotId };
  delete state.chats[chatId];
  state.hi[chat.postId] = "expired";
  if (chatDialog.open) closeDialog(chatDialog);
  currentChatId = null;
  persistState();
  renderConversations();
  if (spotDialog.open) renderSpotDialog(getSpot(currentSpotId));
  document.getElementById("feedback-dialog-title").textContent = `${chat.name}さんと挨拶できましたか？`;
  openDialog(feedbackDialog);
  if (expired) showToast("時間になったため会話本文を削除しました", "", null, "i");
}

function submitMeetupFeedback(result) {
  if (!state.pendingFeedback || !["safe", "not_met", "concern"].includes(result)) return;
  state.feedback.push({
    id: `feedback-${Date.now()}`,
    targetUserId: state.pendingFeedback.targetUserId,
    spotId: state.pendingFeedback.spotId,
    result,
    createdAt: Date.now(),
  });
  trackEvent("meetup_feedback_submitted", { spotId: state.pendingFeedback.spotId, result });
  const targetName = state.pendingFeedback.name;
  state.pendingFeedback = null;
  persistState();
  closeDialog(feedbackDialog);
  if (result === "concern") {
    safetyTarget = { userId: state.feedback.at(-1).targetUserId, name: targetName, contentType: "feedback", contentId: state.feedback.at(-1).id };
    showToast("不安な内容は通報として詳しく記録できます", "安全メニュー", () => openSafetyAction(safetyTarget), "!");
  } else {
    showToast(result === "safe" ? "安全な挨拶として非公開で記録しました" : "今回は会わなかったと記録しました", "", null, "✓");
  }
}

function openShareDialog(preselectedSpotId = "", trigger = null) {
  if (state.userPost && state.userPost.expiresAt > Date.now()) {
    showToast("チェックインは1人1件です。現在のチェックインを終了してから変更できます", "投稿を見る", () => openSpot(state.userPost.spotId), "i");
    return;
  }
  if (spotDialog.open) closeDialog(spotDialog);
  resetShareForm();
  if (preselectedSpotId && getSpot(preselectedSpotId)) spotSelect.value = preselectedSpotId;
  trackEvent("checkin_started", { spotId: preselectedSpotId || undefined });
  persistState();
  validateShareForm();
  openDialog(shareDialog, trigger);
}

function resetShareForm() {
  shareForm.reset();
  verifiedSpotId = null;
  verificationMethod = null;
  commentCount.textContent = "0";
  photoPreview.hidden = true;
  photoPreview.removeAttribute("src");
  cameraPlaceholder.hidden = false;
  setLocationMessage("判定時だけ現在地を利用し、座標は保存しません", "normal");
  document.querySelectorAll("[data-topic]").forEach((button) => button.classList.remove("is-selected"));
  if (previewObjectUrl) {
    URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = null;
  }
}

function handlePhotoChange() {
  const file = photoInput.files?.[0];
  if (!file) {
    photoPreview.hidden = true;
    cameraPlaceholder.hidden = false;
    validateShareForm();
    return;
  }
  if (!file.type.startsWith("image/") || file.size > 10 * 1024 * 1024) {
    photoInput.value = "";
    showToast("10MB以下の画像を使用してください", "", null, "!");
    validateShareForm();
    return;
  }
  if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
  previewObjectUrl = URL.createObjectURL(file);
  photoPreview.src = previewObjectUrl;
  photoPreview.hidden = false;
  cameraPlaceholder.hidden = true;
  validateShareForm();
}

function validateShareForm() {
  publishButton.disabled = !(photoInput.files?.length && spotSelect.value && parkedConfirm.checked && verifiedSpotId === spotSelect.value);
}

async function detectNearestSpot() {
  const chosenSpot = getSpot(spotSelect.value);
  if (state.prototypeLocationSpotId) {
    setLocationMessage("仮想現在地を確認しています…", "loading");
    window.setTimeout(() => {
      const prototypeSpot = getSpot(state.prototypeLocationSpotId);
      if (!prototypeSpot) return showLocationError("仮想現在地を設定できませんでした");
      if (chosenSpot && chosenSpot.id !== prototypeSpot.id) {
        verifiedSpotId = null;
        verificationMethod = null;
        trackEvent("spot_verification_result", { spotId: chosenSpot.id, result: "prototype_mismatch" });
        persistState();
        showLocationError(`仮想現在地は「${prototypeSpot.name}」です。選択したSpotとは一致しません。`);
        return;
      }
      spotSelect.value = prototypeSpot.id;
      verifiedSpotId = prototypeSpot.id;
      verificationMethod = "prototype";
      trackEvent("spot_verification_result", { spotId: prototypeSpot.id, result: "prototype_success" });
      persistState();
      setLocationMessage(`プロトタイプ判定成功：「${prototypeSpot.name}」。座標は取得・保存していません。`, "success");
      validateShareForm();
    }, 250);
    return;
  }

  if (!navigator.geolocation) return showLocationError("この端末では位置情報を利用できません。Spot閲覧はそのまま利用できます。");
  setLocationMessage("現在地から対応Spotを確認しています…", "loading");
  navigator.geolocation.getCurrentPosition(
    (position) => {
      if (!Number.isFinite(position.coords.accuracy) || position.coords.accuracy > 150) {
        trackEvent("spot_verification_result", { result: "low_accuracy" });
        persistState();
        showLocationError("位置精度が不足しています（150m以内が必要）。屋外で再試行してください。");
        return;
      }
      const nearest = spots.map((spot) => ({ spot, distance: haversine(position.coords, spot.coordinates) })).sort((a, b) => a.distance - b.distance)[0];
      if (!nearest || nearest.distance > nearest.spot.verificationRadiusKm) {
        trackEvent("spot_verification_result", { result: "outside_geofence" });
        persistState();
        showLocationError("対応Spotの圏外です。人物カードやHiは利用できません。");
        return;
      }
      if (chosenSpot && chosenSpot.id !== nearest.spot.id) {
        trackEvent("spot_verification_result", { spotId: chosenSpot.id, result: "spot_mismatch" });
        persistState();
        showLocationError(`現在地は「${nearest.spot.name}」の圏内です。選択したSpotを確認してください。`);
        return;
      }
      spotSelect.value = nearest.spot.id;
      verifiedSpotId = nearest.spot.id;
      verificationMethod = "foreground-client-demo";
      trackEvent("spot_verification_result", { spotId: nearest.spot.id, result: "success" });
      persistState();
      setLocationMessage(`「${nearest.spot.name}」を確認しました。生の座標は保存していません。`, "success");
      validateShareForm();
    },
    () => {
      trackEvent("spot_verification_result", { result: "permission_or_unavailable" });
      persistState();
      showLocationError("位置情報を確認できませんでした。閲覧は続けられますが、チェックインはできません。");
    },
    { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 },
  );
}

function setLocationMessage(message, mode) {
  locationHelp.className = "field-help";
  if (mode === "loading") locationHelp.classList.add("is-loading");
  if (mode === "error") locationHelp.classList.add("is-error");
  if (mode === "success") locationHelp.classList.add("is-success");
  locationHelp.textContent = message;
}

function showLocationError(message) {
  verifiedSpotId = null;
  verificationMethod = null;
  setLocationMessage(message, "error");
  validateShareForm();
}

async function publishCheckin(event) {
  event.preventDefault();
  const file = photoInput.files?.[0];
  const spot = getSpot(spotSelect.value);
  if (!file || !spot || !parkedConfirm.checked || verifiedSpotId !== spot.id || state.userPost) return;
  publishButton.disabled = true;
  publishButton.textContent = "写真を処理しています…";
  try {
    const image = await resizeImage(file);
    const now = Date.now();
    state.userPost = {
      id: `post-me-${now}`,
      userId: currentUser.id,
      spotId: spot.id,
      user: currentUser.name,
      initial: currentUser.initial,
      vehicle: currentUser.vehicle,
      topic: "少し挨拶",
      message: commentInput.value.trim().slice(0, 60) || "少し挨拶できます",
      createdAt: now,
      expiresAt: now + CHECKIN_MINUTES * 60_000,
      image,
      avatarClass: currentUser.avatarClass,
      verification: verificationMethod,
      demo: true,
    };
    state.scenario = "checked-in";
    if (!state.blockedUserIds.includes("user-aya")) state.incomingHi = ["post-aya"];
    trackEvent("checkin_published", { spotId: spot.id, result: verificationMethod });
    persistState();
    renderAll();
    closeDialog(shareDialog);
    showToast(`${spot.name}に30分チェックインしました。AYAさんからHiが届いています（デモ）`, "Hiを見る", () => switchView("activity"), "✓");
  } catch (error) {
    console.error(error);
    showToast("写真を処理できませんでした。別の画像で再試行してください", "", null, "!");
  } finally {
    publishButton.innerHTML = `<svg class="icon"><use href="#icon-pin"></use></svg>30分チェックイン`;
    validateShareForm();
  }
}

async function resizeImage(file) {
  const bitmap = typeof createImageBitmap === "function" ? await createImageBitmap(file) : await loadImageElement(file);
  const maxSide = 1100;
  const sourceWidth = bitmap.width || bitmap.naturalWidth;
  const sourceHeight = bitmap.height || bitmap.naturalHeight;
  const scale = Math.min(1, maxSide / Math.max(sourceWidth, sourceHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sourceWidth * scale));
  canvas.height = Math.max(1, Math.round(sourceHeight * scale));
  const context = canvas.getContext("2d", { alpha: false });
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  if (typeof bitmap.close === "function") bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.76);
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("画像を読み込めませんでした")); };
    image.src = url;
  });
}

function endCheckin() {
  if (!state.userPost) return;
  if (!window.confirm("現在のチェックインを終了しますか？写真、Hi、会話本文をこの端末から削除します。")) return;
  const spotId = state.userPost.spotId;
  state.userPost = null;
  state.hi = {};
  state.incomingHi = [];
  state.chats = {};
  currentChatId = null;
  trackEvent("checkin_ended", { spotId, result: "manual" });
  persistState();
  renderAll();
  if (spotDialog.open) renderSpotDialog(getSpot(currentSpotId));
  showToast("チェックイン、写真、Hi、会話本文を削除しました", "", null, "✓");
}

function cleanupExpiredData(notify, rerender) {
  const now = Date.now();
  let checkinExpired = false;
  if (state.userPost && state.userPost.expiresAt <= now) {
    checkinExpired = true;
    state.userPost = null;
    state.hi = {};
    state.incomingHi = [];
    state.chats = {};
  }
  const expiredChatIds = Object.entries(state.chats).filter(([, chat]) => chat.expiresAt <= now).map(([id]) => id);
  expiredChatIds.forEach((id) => delete state.chats[id]);
  if (!checkinExpired && expiredChatIds.length === 0) return;
  if (currentChatId && (checkinExpired || expiredChatIds.includes(currentChatId))) {
    if (chatDialog.open) closeDialog(chatDialog);
    currentChatId = null;
  }
  persistState();
  if (rerender) {
    renderAll();
    if (spotDialog.open) renderSpotDialog(getSpot(currentSpotId));
  }
  if (notify) showToast(checkinExpired ? "30分が終了し、写真・Hi・会話本文を削除しました" : "終了した会話本文を削除しました", "", null, "✓");
}

function openPostSafetyMenu(post, trigger = null) {
  safetyTarget = { userId: post.userId, name: post.user, contentType: "post", contentId: post.id };
  openSafetyAction(safetyTarget, trigger);
}

function openChatSafetyMenu() {
  const chat = state.chats[currentChatId];
  if (!chat) return;
  safetyTarget = { userId: chat.targetUserId, name: chat.name, contentType: "chat", contentId: chat.id };
  openSafetyAction(safetyTarget, document.getElementById("chat-safety-button"));
}

function openSafetyAction(target, trigger = null) {
  if (!target) return;
  safetyTarget = target;
  document.getElementById("safety-action-copy").textContent = `${target.name}さんについて、通報またはブロックを選べます。通報だけでは自動ブロックされません。`;
  trackEvent("safety_menu_opened", { source: target.contentType });
  persistState();
  openDialog(safetyActionDialog, trigger);
}

function openReportForm() {
  if (!safetyTarget) return;
  closeDialog(safetyActionDialog);
  reportForm.reset();
  document.getElementById("report-target-copy").textContent = `${safetyTarget.name}さんの${safetyTarget.contentType === "chat" ? "会話" : "投稿"}を、理由と一緒に端末内へ記録します。実際の運営には送信されません。`;
  openDialog(reportDialog);
}

function submitReport(event) {
  event.preventDefault();
  if (!safetyTarget) return;
  const data = new FormData(reportForm);
  const reason = data.get("report-reason");
  if (!reason) return;
  state.reports.push({
    id: `report-${Date.now()}`,
    targetUserId: safetyTarget.userId,
    contentType: safetyTarget.contentType,
    contentId: safetyTarget.contentId,
    reason,
    detail: document.getElementById("report-detail").value.trim().slice(0, 100),
    createdAt: Date.now(),
    prototypeOnly: true,
  });
  trackEvent("report_submitted", { reason, source: safetyTarget.contentType });
  persistState();
  closeDialog(reportDialog);
  showToast("通報内容を端末内に記録しました。実際の運営には送信されていません", "ブロックもする", () => blockUser(safetyTarget.userId, safetyTarget.name), "✓");
}

function blockSafetyTarget() {
  if (safetyTarget) blockUser(safetyTarget.userId, safetyTarget.name);
}

function blockUser(userId, userName, skipConfirm = false) {
  if (!skipConfirm && !window.confirm(`${userName}さんをブロックしますか？投稿、Hi、会話がすぐ非表示になります。`)) return;
  if (!state.blockedUserIds.includes(userId)) state.blockedUserIds.push(userId);
  seedPosts.filter((post) => post.userId === userId).forEach((post) => {
    delete state.hi[post.id];
    state.incomingHi = state.incomingHi.filter((id) => id !== post.id);
  });
  Object.entries(state.chats).forEach(([id, chat]) => {
    if (chat.targetUserId === userId) delete state.chats[id];
  });
  if (currentChatId && !state.chats[currentChatId]) {
    currentChatId = null;
    if (chatDialog.open) closeDialog(chatDialog);
  }
  trackEvent("user_blocked", { source: safetyTarget?.contentType || "unknown" });
  persistState();
  if (safetyActionDialog.open) closeDialog(safetyActionDialog);
  renderAll();
  if (spotDialog.open) renderSpotDialog(getSpot(currentSpotId));
  showToast(`${userName}さんをブロックし、すべての接点を非表示にしました`, "", null, "✓");
}

function requestLiveWindowAlert(spotId) {
  const spot = getSpot(spotId);
  if (!spot || state.alertSpotIds.includes(spotId)) return;
  state.alertSpotIds.push(spotId);
  trackEvent("live_window_alert_requested", { spotId });
  persistState();
  renderSpotDialog(spot);
  showToast(`${spot.liveWindow} の開催通知を予約しました（端末内デモ）`, "", null, "✓");
}

function claimOffer(spotId) {
  if (!hasActiveCheckinAt(spotId)) {
    showToast("同じSpotへの有効なチェックイン後だけ表示できます", "", null, "!");
    return;
  }
  state.offerClaimed = true;
  trackEvent("offer_viewed", { spotId, campaignId: "coffee-300-demo" });
  persistState();
  renderSpotDialog(getSpot(spotId));
  showToast("デモコード SL-DEMO-300 を表示しました。実際には利用できません", "", null, "✓");
}

function openPartnerDashboard(trigger = null) {
  trackEvent("partner_dashboard_viewed", { spotId: "shonan-base" });
  persistState();
  openDialog(partnerDialog, trigger);
}

function recordPartnerInterest() {
  state.partnerInterest = true;
  trackEvent("partner_plan_interest", { spotId: "shonan-base", result: "growth_24800" });
  persistState();
  renderAll();
  showToast("有料PoCへの関心を端末内に記録しました", "", null, "✓");
}

function validateOnboarding() {
  document.getElementById("onboarding-button").disabled = !(document.getElementById("age-confirm").checked && document.getElementById("rules-confirm").checked);
}

function completeOnboarding(event) {
  event.preventDefault();
  if (!document.getElementById("age-confirm").checked || !document.getElementById("rules-confirm").checked) return;
  state.onboardingComplete = true;
  state.phoneVerifiedDemo = true;
  state.scenario = "arrived";
  state.prototypeLocationSpotId = "shonan-base";
  trackEvent("onboarding_complete", { result: "age_and_rules_confirmed_demo" });
  persistState();
  closeDialog(onboardingDialog);
  showToast("仮想現在地を湘南ライダーベースに設定しました", "チェックイン", () => openShareDialog("shonan-base"), "✓");
}

function applyScenario(scenario) {
  const next = createDefaultState();
  next.onboardingComplete = scenario !== "first-use";
  next.phoneVerifiedDemo = scenario !== "first-use";
  next.scenario = scenario;
  if (["arrived", "checked-in", "incoming-hi", "partner-dashboard"].includes(scenario)) next.prototypeLocationSpotId = "shonan-base";
  if (scenario === "empty-spot") next.prototypeLocationSpotId = "miyagase-stop";
  if (["checked-in", "incoming-hi", "partner-dashboard"].includes(scenario)) next.userPost = makeDemoUserPost("shonan-base");
  if (scenario === "incoming-hi") next.incomingHi = ["post-aya"];
  state = next;
  currentChatId = null;
  verifiedSpotId = null;
  verificationMethod = null;
  persistState();
  if (scenarioDialog.open) closeDialog(scenarioDialog);
  document.querySelectorAll("dialog[open]").forEach((dialog) => closeDialog(dialog));
  switchView("discover");
  renderAll();
  if (scenario === "first-use") {
    onboardingForm.reset();
    validateOnboarding();
    openDialog(onboardingDialog);
    return;
  }
  if (scenario === "empty-spot") {
    openSpot("miyagase-stop");
    return;
  }
  if (scenario === "partner-dashboard") {
    openPartnerDashboard();
    return;
  }
  if (scenario === "incoming-hi") switchView("activity");
  showToast(scenario === "arrived" ? "仮想現在地：湘南ライダーベース" : scenario === "checked-in" ? "30分チェックイン済みの状態です" : "AYAさんからHiが届いた状態です", "", null, "DEMO");
}

function makeDemoUserPost(spotId) {
  const now = Date.now();
  return {
    id: `post-me-${now}`,
    userId: currentUser.id,
    spotId,
    user: currentUser.name,
    initial: currentUser.initial,
    vehicle: currentUser.vehicle,
    topic: "少し挨拶",
    message: "同じ車種の話がしたいです",
    createdAt: now,
    expiresAt: now + CHECKIN_MINUTES * 60_000,
    image: "mountain-road.webp",
    avatarClass: currentUser.avatarClass,
    verification: "prototype",
    demo: true,
  };
}

function resetDemoData() {
  if (!window.confirm("チェックイン、Hi、会話、通報、フィードバックを初期状態へ戻しますか？")) return;
  localStorage.removeItem(STORAGE_KEY);
  window.location.reload();
}

function deleteLocalAccount() {
  if (!window.confirm("この端末のプロトタイプアカウントと、チェックイン、画像、Hi、会話、フィードバックをすべて削除しますか？")) return;
  localStorage.removeItem(STORAGE_KEY);
  window.location.reload();
}

function showPolicySummary(policy) {
  const messages = {
    community: "18歳以上のライダー交流限定。恋愛・性的勧誘、営業、嫌がらせ、危険運転、なりすましを禁止します。",
    privacy: "座標は判定時だけ使用。チェックインは30分、会話は最大15分。デモ状態はこの端末のlocalStorageに保存します。",
    support: "投稿・会話から理由を選んで通報できます。緊急時はこのアプリではなく110／119へ連絡してください。",
  };
  showToast(messages[policy] || "本番版では公開Webページへ接続します", "", null, "i");
}

function updateOpenDialogTimes() {
  if (spotDialog.open) renderSpotDialog(getSpot(currentSpotId));
  renderConversations();
}

function updateLiveCounts() {
  document.getElementById("total-rider-count").textContent = String(spots.reduce((sum, spot) => sum + getSpotRiderCount(spot), 0));
  document.querySelectorAll(".map-marker[data-spot-id]").forEach((marker) => {
    const spot = getSpot(marker.dataset.spotId);
    const core = marker.querySelector(".marker-core");
    if (spot && core) core.textContent = String(getSpotRiderCount(spot));
  });
}

function getSpotRiderCount(spot) {
  return spot.riders + (hasActiveCheckinAt(spot.id) ? 1 : 0);
}

function hasActiveCheckinAt(spotId) {
  return Boolean(state.userPost && state.userPost.spotId === spotId && state.userPost.expiresAt > Date.now());
}

function getActiveSpotId() {
  return state.userPost && state.userPost.expiresAt > Date.now() ? state.userPost.spotId : null;
}

function createDefaultState() {
  return {
    version: 3,
    onboardingComplete: false,
    phoneVerifiedDemo: false,
    scenario: "first-use",
    prototypeLocationSpotId: null,
    userPost: null,
    hi: {},
    incomingHi: [],
    blockedUserIds: [],
    reports: [],
    chats: {},
    pendingFeedback: null,
    feedback: [],
    alertSpotIds: [],
    offerClaimed: false,
    partnerInterest: false,
    events: [],
  };
}

function loadState() {
  const fallback = createDefaultState();
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || saved.version !== 3) return fallback;
    return {
      ...fallback,
      ...saved,
      userPost: validUserPost(saved.userPost) ? saved.userPost : null,
      hi: normalizeHi(saved.hi),
      incomingHi: stringArray(saved.incomingHi),
      blockedUserIds: stringArray(saved.blockedUserIds),
      reports: Array.isArray(saved.reports) ? saved.reports.slice(-50) : [],
      chats: normalizeChats(saved.chats),
      feedback: Array.isArray(saved.feedback) ? saved.feedback.slice(-50) : [],
      alertSpotIds: stringArray(saved.alertSpotIds),
      events: Array.isArray(saved.events) ? saved.events.slice(-100) : [],
    };
  } catch (error) {
    console.warn("プロトタイプ状態を読み込めなかったため初期状態を使います", error);
    return fallback;
  }
}

function normalizeHi(value) {
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(Object.entries(value).filter(([id, status]) => typeof id === "string" && ["sent", "mutual", "expired"].includes(status)));
}

function normalizeChats(value) {
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(Object.entries(value).flatMap(([id, chat]) => {
    if (!chat || typeof chat !== "object" || typeof id !== "string" || typeof chat.targetUserId !== "string" || typeof chat.postId !== "string" || !Number.isFinite(chat.expiresAt) || !Array.isArray(chat.messages)) return [];
    const messages = chat.messages.filter((message) => message && ["me", "them", "system"].includes(message.from) && typeof message.text === "string").slice(-50).map((message) => ({ from: message.from, text: message.text.slice(0, 120), at: String(message.at || "") }));
    return [[id, { ...chat, id, messages }]];
  }));
}

function validUserPost(post) {
  return Boolean(post && typeof post === "object" && typeof post.id === "string" && post.userId === currentUser.id && typeof post.spotId === "string" && Number.isFinite(post.expiresAt) && getSpot(post.spotId));
}

function stringArray(value) {
  return Array.isArray(value) ? [...new Set(value.filter((item) => typeof item === "string").slice(-100))] : [];
}

function trackEvent(name, payload = {}) {
  const allowedKeys = new Set(["spotId", "result", "reason", "source", "lengthBucket", "campaignId"]);
  const safePayload = Object.fromEntries(Object.entries(payload).filter(([key, value]) => allowedKeys.has(key) && ["string", "number", "boolean"].includes(typeof value)));
  state.events.push({ name, at: Date.now(), scenario: state.scenario, ...safePayload });
  state.events = state.events.slice(-100);
}

function persistState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    if (state.userPost?.image?.startsWith("data:image/")) {
      const image = state.userPost.image;
      state.userPost.image = "mountain-road.webp";
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
      catch (fallbackError) { console.warn("プロトタイプ状態を保存できませんでした", fallbackError); }
      finally { state.userPost.image = image; }
    }
    console.warn("写真を除いた状態を保存しました", error);
  }
}

function openDialog(dialog, trigger = null) {
  if (!dialog) return;
  lastDialogTrigger = trigger instanceof HTMLElement ? trigger : document.activeElement;
  if (typeof dialog.showModal === "function" && !dialog.open) dialog.showModal();
  else if (!dialog.open) dialog.setAttribute("open", "");
}

function closeDialog(dialog) {
  if (!dialog || !dialog.open) return;
  if (dialog.contains(toast)) document.body.append(toast);
  if (typeof dialog.close === "function") dialog.close();
  else dialog.removeAttribute("open");
}

function restoreDialogFocus() {
  if (lastDialogTrigger instanceof HTMLElement && document.contains(lastDialogTrigger)) lastDialogTrigger.focus({ preventScroll: true });
  lastDialogTrigger = null;
}

function showToast(message, actionLabel = "", action = null, icon = "✓") {
  window.clearTimeout(toastTimer);
  const openDialogs = [...document.querySelectorAll("dialog[open]")];
  (openDialogs.at(-1) || document.body).append(toast);
  toastMessage.textContent = message;
  toastIcon.textContent = icon;
  toastAction.hidden = !actionLabel;
  toastAction.textContent = actionLabel;
  toastAction.onclick = () => {
    toast.hidden = true;
    if (typeof action === "function") action();
  };
  toast.hidden = false;
  toastTimer = window.setTimeout(() => { toast.hidden = true; }, actionLabel ? 7_000 : 4_500);
}

function getSpot(spotId) {
  return spots.find((spot) => spot.id === spotId);
}

function formatRelative(timestamp) {
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000));
  return minutes < 1 ? "たった今" : `${minutes}分前`;
}

function formatRemaining(expiresAt) {
  const seconds = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1_000));
  if (seconds < 60) return `${seconds}秒`;
  return `${Math.ceil(seconds / 60)}分`;
}

function timeNow() {
  return new Intl.DateTimeFormat("ja-JP", { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
}

function haversine(a, b) {
  const radius = 6371;
  const toRadians = (degrees) => degrees * Math.PI / 180;
  const deltaLat = toRadians(b.lat - a.latitude);
  const deltaLng = toRadians(b.lng - a.longitude);
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.lat);
  const value = Math.sin(deltaLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2;
  return radius * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

function safeImage(value) {
  const allowedFiles = new Set(["mountain-road.webp", "step1.webp", "step3.webp", "step4.webp"]);
  if (allowedFiles.has(value)) return value;
  if (typeof value === "string" && /^data:image\/(jpeg|png|webp);base64,/i.test(value)) return value;
  return "mountain-road.webp";
}

function safeAvatarClass(value) {
  const allowed = new Set(["avatar--green", "avatar--yellow", "avatar--coral", "avatar--blue", "avatar--me"]);
  return allowed.has(value) ? value : "avatar--green";
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
