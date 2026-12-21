import { renderGarage, setupProfile, publicProfile } from "./src/profile.js?v=066ca374ebbb";
import { seedPosts, replyTo } from "./src/demo.js?v=91d7276faad4";
import { CHECKIN_MINUTES, CHAT_MINUTES, currentUser, spots, intents, social, departure, getSpot, formatRemaining, remaining,
  timeNow, haversine, safeAvatarClass, escapeHtml, icon } from "./src/catalog.js?v=ff7a47d0a979";
import { spotMarkup } from "./src/spot.js?v=7980b3f97652";
import { setupMap } from "./src/map.js?v=2b4fd440823c";
import { STORAGE_KEY, createDefaultState, loadState, saveState, removeState, renderLegacy } from "./src/storage.js?v=47f47ccc3d22";
import { resizeImage } from "./src/photo.js?v=e1f55b6b32d5";

let state = loadState();
let currentSpotId = "chigasaki";
let currentChatId = null;
let previewObjectUrl = null;
let toastTimer = null;
let verifiedSpotId = null;
let verificationMethod = null;
let safetyTarget = null;

const views = [...document.querySelectorAll("[data-view]")];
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
const postMaker = document.getElementById("post-maker");
const postModel = document.getElementById("post-model");
const duration = document.getElementById("duration");
const intent = document.getElementById("intent");
const garagePhoto = document.getElementById("garage-photo");
const toast = document.getElementById("toast");
const toastMessage = document.getElementById("toast-message");
const toastIcon = document.getElementById("toast-icon");
const toastAction = document.getElementById("toast-action");

const guideDialog = document.getElementById("guide-dialog");
const sampleButton = document.getElementById("sample-photo");
const toolbarCheckin = document.getElementById("toolbar-checkin");
const refreshMap = setupMap(getPostsForSpot, getActiveSpotId);
let afterConsent = null;
let verificationRequest = 0;
let processing = false;
let lastSeedCount = 0;

function persistState() {
  document.getElementById("storage-warning").hidden = saveState(state);
}

initialize();

function initialize() {
  intent.innerHTML = intents.map((value) => `<option>${value}</option>`).join("");
  duration.innerHTML = [15, 30, 45, 60].map((value) => `<option value="${value}" ${value === 30 ? "selected" : ""}>${value}分</option>`).join("");
  duration.onchange = validateShareForm;
  spotSelect.innerHTML = spots.map((spot) => `<option value="${spot.id}">[${spot.area}] ${escapeHtml(spot.name)}</option>`).join("");
  cleanupExpiredData(false, false);
  renderAll();
  bindEvents();
  renderLegacy();
  persistState();
  window.setInterval(tick, 1000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) tick();
  });
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    if (event.newValue === null) return window.location.reload();
    // Reading current storage avoids reviving a session ended in another tab.
    const priorProfile = state.profile;
    state = loadState();
    if (shareDialog.open && JSON.stringify(priorProfile) !== JSON.stringify(state.profile)) {
      closeDialog(shareDialog);
      showToast("別タブでプロフィールが変わりました。公開範囲を確認して再度参加してください");
    }
    cleanupExpiredData(false, false);
    renderAll();
    if (currentChatId) {
      const chat = state.chats[currentChatId];
      if (chat) renderChatMessages(chat);
      else closeDialog(chatDialog);
    }
    if (spotDialog.open) renderSpotDialog(getSpot(currentSpotId));
    validateShareForm();
  });
}

function tick() {
  cleanupExpiredData(true, true);
  document.querySelectorAll("[data-expires]").forEach((node) => {
    const text = formatRemaining(Number(node.dataset.expires));
    if (node.textContent !== text) node.textContent = text;
  });
  updateChatTimer();
  if (shareDialog.open) updateDepartures();
}

function requestConsent(done) {
  if (state.onboardingComplete) return done();
  afterConsent = done;
  onboardingForm.reset();
  validateOnboarding();
  openDialog(onboardingDialog);
}

function bindEvents() {
  document.addEventListener("click", handleGlobalClick);
  document.querySelectorAll("dialog").forEach((dialog) => {
    dialog.addEventListener("click", (event) => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) closeDialog(dialog);
    });
    dialog.addEventListener("close", () => {
      if (dialog.open) return;
      if (dialog.contains(toast)) document.body.append(toast);
      if (dialog === spotDialog) spotDialogContent.replaceChildren();
      if (dialog === reportDialog) reportForm.reset();
      if (dialog === shareDialog) resetShareForm();
      if (dialog === chatDialog) {
        currentChatId = null;
        chatMessages.replaceChildren();
        chatInput.value = "";
      }
    });
  });
  document.getElementById("mobile-guide").onclick = document.getElementById("guide-button").onclick = () => openDialog(guideDialog);
  document.getElementById("safety-guide-button").onclick = () => showPolicySummary("community");
  setupProfile({
    getProfile: () => state.profile, warn: showToast, sensitive: containsSensitiveContact, open: openDialog,
    onSave: (profile) => {
      state.profile = profile;
      persistState();
      renderAll();
      closeDialog(document.getElementById("edit-dialog"));
      showToast("プロフィールを更新しました。次のチェックインから反映されます");
    },
  });
  garagePhoto.onclick = () => {
    photoInput.value = "";
    previewSample(false);
    garagePhoto.setAttribute("aria-pressed", "true");
    if (!state.profile?.bike) return;
    photoPreview.src = state.profile.bike;
    photoPreview.hidden = false;
    cameraPlaceholder.hidden = true;
    validateShareForm();
  };
  sampleButton.onclick = () => {
    photoInput.value = "";
    previewSample(true);
  };
  document.getElementById("gps-button").onclick = detectNearestSpot;
  photoInput.addEventListener("change", handlePhotoChange);
  spotSelect.addEventListener("change", () => {
    verificationRequest++;
    if (sampleButton.getAttribute("aria-pressed") === "true") previewSample(true);
    if (verifiedSpotId !== spotSelect.value) {
      verifiedSpotId = null;
      verificationMethod = null;
      setLocationMessage("場所を変更しました。もう一度到着を確認してください。", "error");
    }
    validateShareForm();
  });
  parkedConfirm.addEventListener("change", validateShareForm);
  commentInput.addEventListener("input", () => {
    commentCount.textContent = String([...commentInput.value].length);
    document.querySelectorAll("[data-topic]").forEach((button) => {
      button.classList.toggle("is-selected", button.dataset.topic === commentInput.value);
    });
  });
  shareForm.addEventListener("submit", publishCheckin);
  chatForm.addEventListener("submit", sendChatMessage);
  reportForm.addEventListener("submit", submitReport);
  onboardingForm.addEventListener("submit", completeOnboarding);

  document.getElementById("detect-location-button").addEventListener("click", verifyDemo);
  document.getElementById("chat-safety-button").addEventListener("click", openChatSafetyMenu);
  document.getElementById("end-chat-button").addEventListener("click", endCurrentChat);
  document.getElementById("report-user-button").addEventListener("click", openReportForm);
  document.getElementById("block-user-button").addEventListener("click", blockSafetyTarget);
  document.getElementById("prototype-menu-button").addEventListener("click", (event) => openDialog(scenarioDialog, event.currentTarget));
  document.getElementById("reset-demo-button").addEventListener("click", resetDemoData);
  document.getElementById("delete-account-button").addEventListener("click", deleteLocalAccount);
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
    const view = viewButton.dataset.viewTarget;
    if (view === "discover") switchView(view);
    else requestConsent(() => switchView(view));
    return;
  }

  const shareButton = event.target.closest("[data-open-share]");
  if (shareButton) {
    requestConsent(() => openShareDialog(shareButton.dataset.shareAt));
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

  const dismiss = event.target.closest("[data-dismiss-hi]");
  if (dismiss) {
    const id = dismiss.dataset.dismissHi;
    if (!canGreet(id) || !state.incomingHi.includes(id)) return;
    state.incomingHi = state.incomingHi.filter((item) => item !== id);
    state.hi[id] = "dismissed";
    persistState();
    renderActivity();
    if (spotDialog.open) renderSpotDialog(getSpot(currentSpotId));
    showToast("Hiを見送りました。相手には通知されません");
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
    commentInput.dispatchEvent(new Event("input"));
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

  const scenarioButton = event.target.closest("[data-scenario]");
  if (scenarioButton) {
    const scenario = scenarioButton.dataset.scenario;
    closeDialog(scenarioDialog);
    if (scenario === "first-use") applyScenario(scenario);
    else requestConsent(() => applyScenario(scenario));
    return;
  }

  const feedbackButton = event.target.closest("[data-meetup-result]");
  if (feedbackButton) {
    submitMeetupFeedback(feedbackButton.dataset.meetupResult);
    return;
  }

  const stamp = event.target.closest("[data-stamp]");
  if (stamp) {
    const id = stamp.dataset.stamp;
    if (!hasActiveCheckinAt(id) || state.stamps.includes(id)) return;
    state.stamps.push(id);
    persistState();
    renderAll();
    renderSpotDialog(getSpot(id));
    showToast(state.stamps.length === spots.length ? "全スポット制覇！" : "旅のスタンプを押しました", "台紙を見る", () => {
      closeDialog(spotDialog);
      switchView("profile");
    });
    return;
  }
  const policyButton = event.target.closest("[data-policy]");
  if (policyButton) showPolicySummary(policyButton.dataset.policy);
}

function renderAll() {
  currentUser.name = state.profile?.nickname || "ゲスト";
  currentUser.initial = [...currentUser.name][0];
  currentUser.vehicle = [state.profile?.maker, state.profile?.vehicle].filter(Boolean).join(" ") || "愛車を登録してみましょう";
  document.getElementById("profile-title").textContent = currentUser.name;
  document.getElementById("profile-vehicle").textContent = currentUser.vehicle;
  renderGarage(state.profile);
  document.getElementById("stamp-count").textContent = `${state.stamps.length} / ${spots.length}`;
  document.getElementById("stamp-list").innerHTML = spots.filter((spot) => state.stamps.includes(spot.id)).map((spot) => {
    return `<button type="button" data-spot-id="${spot.id}" class="stamp earned">${icon(spot.icon)}${spot.name}<small>取得済み</small></button>`;
  }).join("");
  const active = getActiveSpotId();
  toolbarCheckin.innerHTML = active
    ? `${icon("clock")}残り ${remaining(state.userPost.expiresAt)}`
    : `${icon("plus")}チェックイン`;
  document.querySelector(".share-fab span").textContent = active ? "投稿を見る" : "チェックイン";
  document.querySelector(".share-fab").setAttribute("aria-label", active ? "投稿を見る" : "チェックイン");
  guideDialog.querySelector("[data-open-share]").textContent = active ? "現在のスポットへ" : "湘南で試してみる";
  refreshMap();
  renderActivity();
  renderConversations();
  document.getElementById("blocked-user-count").textContent = String(state.blockedUserIds.length);
}

function switchView(viewName) {
  closeDialog(document.querySelector(".expanded-map"));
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
  nextView.tabIndex = -1;
  nextView.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
}

function openSpot(spotId, trigger = null) {
  const spot = getSpot(spotId);
  if (!spot) return;
  currentSpotId = spotId;
  if (trigger?.classList.contains("spot-card")) refreshMap.center(spotId);
  refreshMap.highlight(spotId);
  renderSpotDialog(spot);
  openDialog(spotDialog, trigger);
}

function renderSpotDialog(spot) {
  spotDialogContent.innerHTML = spotMarkup(spot, getPostsForSpot(spot.id), state, getActiveSpotId());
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
    createdAt: state.seedStartedAt - base.minutesAgo * 60_000,
    expiresAt: state.seedStartedAt + (CHECKIN_MINUTES - base.minutesAgo) * 60_000,
  };
}

function getPostById(postId) {
  if (state.userPost?.id === postId && state.userPost.expiresAt > Date.now()) return state.userPost;
  const base = seedPosts.find((post) => post.id === postId);
  if (!base) return null;
  const post = materializeSeedPost(base);
  return post.expiresAt > Date.now() ? post : null;
}

function canGreet(postId) {
  const post = getPostById(postId);
  return social(state.userPost) && social(post) && post.userId !== currentUser.id
    && hasActiveCheckinAt(post.spotId) && !state.blockedUserIds.includes(post.userId);
}

function sendHi(postId) {
  if (!canGreet(postId)) return;
  if (state.incomingHi.includes(postId)) return returnHi(postId);
  if (["expired", "dismissed"].includes(state.hi[postId])) return;
  const post = getPostById(postId);
  if (!post || post.userId === currentUser.id) return;
  if (!hasActiveCheckinAt(post.spotId)) {
    showToast("同じスポットへの有効なチェックインが必要です", "チェックイン", () => openShareDialog(post.spotId), "!");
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
  persistState();
  renderActivity();
  if (spotDialog.open) renderSpotDialog(getSpot(currentSpotId));
  showToast(`${post.user}さんにHiを送りました。相手が返すまでチャットは開きません`, "", null, "👋");
}

function returnHi(postId) {
  if (!canGreet(postId)) return;
  const post = getPostById(postId);
  if (!post || post.userId === currentUser.id || !state.incomingHi.includes(postId) || !hasActiveCheckinAt(post.spotId) || state.blockedUserIds.includes(post.userId)) return;
  state.incomingHi = state.incomingHi.filter((id) => id !== postId);
  state.hi[postId] = "mutual";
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
        <div class="person-row__text"><strong>${escapeHtml(post.user)}</strong><span>${escapeHtml(post.vehicle)} · ${escapeHtml(getSpot(post.spotId)?.name)}</span><small>同じスポットから届いたHi（デモ）</small></div>
        <div class="hi-actions"><button class="wave-button" type="button" data-return-hi="${post.id}">${icon("wave")}返す</button>
        <button class="dismiss-hi" type="button" data-dismiss-hi="${post.id}">見送る</button></div>
      </article>`).join("")
    : renderActivityEmpty(activeSpotId ? "届いたHiはありません" : "スポットへチェックインすると、同じスポットからのHiだけが表示されます");

  document.getElementById("sent-hi-list").innerHTML = sent.length
    ? sent.map((post) => `
      <article class="person-row">
        <div class="avatar ${safeAvatarClass(post.avatarClass)}">${escapeHtml(post.initial)}</div>
        <div class="person-row__text"><strong>${escapeHtml(post.user)}</strong><span>${escapeHtml(post.vehicle)} · ${escapeHtml(getSpot(post.spotId)?.name)}</span><small>相手が返すまで会話は開きません</small></div>
        <span class="waiting-chip">返事待ち</span>
      </article>`).join("")
    : renderActivityEmpty(activeSpotId ? "送ったHiはありません" : "未チェックイン時はHiを送れません");

  if (Object.keys(state.chats).length) {
    document.getElementById("incoming-hi-list").insertAdjacentHTML("beforeend",
      '<button class="outline-button" type="button" data-view-target="messages">成立したトークを見る →</button>');
  }
  document.getElementById("incoming-count").textContent = String(incoming.length);
  document.getElementById("sent-hi-count").textContent = String(sent.length);
  document.querySelectorAll("[data-hi-badge]").forEach((badge) => {
    badge.textContent = String(incoming.length);
    badge.hidden = incoming.length === 0;
  });
}

function renderActivityEmpty(message) {
  return `<div class="activity-empty"><svg class="icon"><use href="#icon-shield"></use></svg><span>${escapeHtml(message)}</span><button class="text-button" type="button" data-open-share>${getActiveSpotId() ? "ライダーを見る" : "チェックイン"}</button></div>`;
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
          <span><svg class="icon"><use href="#icon-clock"></use></svg>残り ${remaining(chat.expiresAt)}</span>
        </span>

      </button>`;
  }).join("");
  document.getElementById("active-chat-count").textContent = String(chats.length);
  const placeholder = document.getElementById("new-chat-placeholder");
  placeholder.hidden = chats.length > 0;
  placeholder.innerHTML = activeSpotId
    ? `<strong>まだ話せる人はいません</strong><span>双方のHiが揃ったときだけ15分チャットが作られます。</span>`
    : `<strong>チェックインが必要です</strong><span>同じ場所でお互いにHiを送ると会話できます。</span>`;
  placeholder.innerHTML += '<button class="outline-button" type="button" data-open-share>' + (activeSpotId ? "ライダーを見る" : "チェックイン") + '</button>';
}

function openChat(chatId, trigger = null) {
  const chat = state.chats[chatId];
  const authorized = chat && canGreet(chat.postId) && state.hi[chat.postId] === "mutual" && hasActiveCheckinAt(chat.spotId) && !state.blockedUserIds.includes(chat.targetUserId);
  if (!authorized) {
    showToast("同じスポットへの有効なチェックインと双方のHiが必要です", "", null, "!");
    return;
  }
  if (chat.expiresAt <= Date.now()) {
    finishChat(chatId, true);
    return;
  }
  currentChatId = chatId;
  document.getElementById("chat-name").textContent = chat.name;
  const intro = document.querySelector(".quick-replies button");
  const vehicle = state.userPost.vehicle;
  const text = vehicle ? `こんにちは、${vehicle}に乗っています` : "こんにちは、少しお話しできますか？";
  intro.dataset.quickReply = intro.textContent = text;
  document.getElementById("chat-spot").textContent = chat.spot;
  document.getElementById("chat-avatar").textContent = chat.initial;
  document.getElementById("chat-avatar").className = `avatar ${safeAvatarClass(chat.avatarClass)}`;
  renderChatMessages(chat);
  updateChatTimer();
  openDialog(chatDialog, trigger);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function renderChatMessages(chat) {
  chatMessages.innerHTML = chat.messages.map((message) => {
    if (message.from === "system") return `<div class="chat-bubble is-system">${escapeHtml(message.text)}</div>`;
    return `<div class="chat-bubble ${message.from === "me" ? "is-me" : ""}">${message.from === "them" ? "<small>デモ返信</small>" : ""}${escapeHtml(message.text)}<time>${escapeHtml(message.at)}</time></div>`;
  }).join("");
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function sendChatMessage(event) {
  event.preventDefault();
  const text = chatInput.value.trim();
  const chat = state.chats[currentChatId];
  if (!text || !chat || state.hi[chat.postId] !== "mutual" || !canGreet(chat.postId) || chat.expiresAt <= Date.now() || !hasActiveCheckinAt(chat.spotId) || state.blockedUserIds.includes(chat.targetUserId)) return;
  if (containsSensitiveContact(text) && !window.confirm("電話番号・URL・住所のような情報が含まれている可能性があります。個人情報を送らずに書き直すことを推奨します。送信しますか？")) return;
  chat.messages.push({ from: "me", text: text.slice(0, 120), at: timeNow() });
  if (chat.messages.filter((message) => message.from === "me").length === 1) {
    const reply = replyTo(text);
    chat.messages.push({ from: "them", text: reply, at: timeNow() });
  }
  chat.messages = chat.messages.slice(-50);
  chatInput.value = "";
  persistState();
  renderChatMessages(chat);
  renderConversations();
}

function containsSensitiveContact(text) {
  return /(https?:\/\/|www\.|(?:\d[\s-]?){10,}|住所|丁目|番地|号室|マンション)/i.test(text.normalize("NFKC"));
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
  const text = formatRemaining(chat.expiresAt);
  if (timeElement.textContent !== text) timeElement.textContent = text;
}

function endCurrentChat() {
  if (!currentChatId || !state.chats[currentChatId]) return;
  if (!window.confirm("この15分チャットを終了しますか？会話本文はこの端末から削除されます。")) return;
  finishChat(currentChatId, false);
}

function finishChat(chatId, expired) {
  const chat = state.chats[chatId];
  if (!chat) return;
  state.pendingFeedback = { chatId, targetUserId: chat.targetUserId, name: chat.name };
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
    result,
  });
  state.feedback = state.feedback.slice(-50);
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

function openShareDialog(preselectedSpotId = "") {
  closeDialog(guideDialog);
  if (getActiveSpotId()) return openSpot(state.userPost.spotId);
  closeDialog(spotDialog);
  resetShareForm();
  spotSelect.value = getSpot(preselectedSpotId)?.id || refreshMap.first() || spots[0].id;
  const shared = publicProfile(state.profile);
  postMaker.value = shared.maker || "";
  postModel.value = shared.vehicle || "";
  garagePhoto.hidden = !state.profile?.bike;
  document.getElementById("sharing-note").textContent = `${shared.nickname || "匿名ライダー"} として参加。写真・車種・ひと言・希望・終了予定${state.profile?.visibility === "all" ? "とプロフィール" : shared.year ? "と年式" : ""}を表示します。`;
  updateDepartures();
  validateShareForm();
  openDialog(shareDialog);
}

function resetShareForm() {
  shareForm.reset();
  verifiedSpotId = null;
  verificationMethod = null;
  verificationRequest++;
  commentCount.textContent = "0";
  previewSample(false);
  setLocationMessage("「デモで到着」なら位置情報は不要です。GPSは判定時のみ使います。", "normal");
  document.querySelectorAll("[data-topic]").forEach((button) => button.classList.remove("is-selected"));
}

function updateDepartures() {
  for (const option of duration.options) {
    const label = `${departure(Date.now() + Number(option.value) * 60_000)} まで（${option.value}分）`;
    if (option.text !== label) option.text = label;
  }
}

function previewSample(selected) {
  garagePhoto.setAttribute("aria-pressed", "false");
  if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
  previewObjectUrl = null;
  sampleButton.setAttribute("aria-pressed", String(selected));
  sampleButton.textContent = selected ? "✓ サンプル写真を使用中" : "サンプル写真を使う";
  if (selected) photoPreview.src = "assets/sample.webp";
  else photoPreview.removeAttribute("src");
  photoPreview.hidden = !selected;
  cameraPlaceholder.hidden = selected;
  validateShareForm();
}

function handlePhotoChange() {
  previewSample(false);
  const file = photoInput.files?.[0];
  if (!file) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) {
    photoInput.value = "";
    validateShareForm();
    showToast("10MB以下のJPEG・PNG・WebPを使用してください", "", null, "!");
    return;
  }
  previewObjectUrl = URL.createObjectURL(file);
  photoPreview.src = previewObjectUrl;
  photoPreview.hidden = false;
  cameraPlaceholder.hidden = true;
  validateShareForm();
}

function validateShareForm() {
  if (!processing) publishButton.innerHTML = `${icon("pin")}${duration.value}分チェックイン`;
  const photoReady = photoInput.files?.length || (garagePhoto.getAttribute("aria-pressed") === "true" && state.profile?.bike) || sampleButton.getAttribute("aria-pressed") === "true";
  publishButton.disabled = processing || !state.onboardingComplete || Boolean(state.userPost)
    || !(photoReady && parkedConfirm.checked && spotSelect.value && verifiedSpotId === spotSelect.value);
}

function verifyDemo() {
  verificationRequest++;
  verifiedSpotId = spotSelect.value;
  verificationMethod = "prototype";
  setLocationMessage("プロトタイプ判定成功。選んだスポットに到着しました。", "success");
  validateShareForm();
}

function detectNearestSpot() {
  const chosenSpot = getSpot(spotSelect.value);
  const request = ++verificationRequest;
  verifiedSpotId = null;
  validateShareForm();
  if (!navigator.geolocation) return showLocationError("位置情報は使えません。「デモで到着」なら試せます。");
  setLocationMessage("現在地から対応スポットを確認しています…", "loading");
  navigator.geolocation.getCurrentPosition(
    (position) => {
      if (request !== verificationRequest || !shareDialog.open) return;
      if (![position.coords.latitude, position.coords.longitude, position.coords.accuracy].every(Number.isFinite) || position.coords.accuracy < 0 || position.coords.accuracy > 150) {
        showLocationError("位置精度が不足しています（150m以内が必要）。屋外で再試行してください。");
        return;
      }
      const nearest = spots.map((spot) => ({ spot, distance: haversine(position.coords, spot.coordinates) })).sort((a, b) => a.distance - b.distance)[0];
      if (!nearest || nearest.distance > nearest.spot.verificationRadiusKm) {
        showLocationError("対応スポットの圏外です。人物カードやHiは利用できません。");
        return;
      }
      if (chosenSpot && chosenSpot.id !== nearest.spot.id) {
        showLocationError(`現在地は「${nearest.spot.name}」の圏内です。選択したスポットを確認してください。`);
        return;
      }
      spotSelect.value = nearest.spot.id;
      verifiedSpotId = nearest.spot.id;
      verificationMethod = "foreground-client-demo";
      setLocationMessage(`「${nearest.spot.name}」を確認しました。生の座標は保存していません。`, "success");
      validateShareForm();
    },
    () => {
      if (request !== verificationRequest || !shareDialog.open) return;
      showLocationError("位置情報を確認できませんでした。「デモで到着」なら試せます。");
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
  validateShareForm();
  if (publishButton.disabled || !spot) return;
  if ([commentInput, postMaker, postModel].some((field) => containsSensitiveContact(field.value))) return showToast("連絡先や住所を含めないでください");
  const request = verificationRequest;
  processing = true;
  publishButton.disabled = true;
  publishButton.textContent = "写真を処理しています…";
  let image;
  try {
    image = file ? await resizeImage(file) : photoPreview.getAttribute("src");
  } catch {
    if (shareDialog.open && request === verificationRequest && photoInput.files?.[0] === file) {
      photoInput.value = "";
      previewSample(false);
      showToast("写真を処理できませんでした。別の画像で再試行してください", "", null, "!");
    }
    return;
  } finally {
    processing = false;
    validateShareForm();
  }
  if (!shareDialog.open || request !== verificationRequest || state.userPost || !parkedConfirm.checked || photoInput.files?.[0] !== file) return;
  const now = Date.now();
  if ([commentInput, postMaker, postModel].some((field) => containsSensitiveContact(field.value))) return showToast("連絡先や住所を含めないでください");
  const minutes = Number(duration.value);
  if (![15, 30, 45, 60].includes(minutes) || !intents.includes(intent.value)) return;
  const profile = publicProfile(state.profile);
  delete profile.maker;
  delete profile.vehicle;
  const name = profile.nickname || "匿名ライダー";
  state.userPost = {
    id: `post-me-${now}`,
    userId: currentUser.id,
    spotId: spot.id,
    user: name,
    initial: [...name][0],
    vehicle: [postMaker.value.trim(), postModel.value.trim()].filter(Boolean).join(" "),
    intent: intent.value,
    profile,
    message: commentInput.value.trim().slice(0, 60),
    createdAt: now,
    expiresAt: now + minutes * 60_000,
    image,
    avatarClass: currentUser.avatarClass,
    verification: verificationMethod,
    demo: true,
  };
  state.seedStartedAt = now;
  const received = social(state.userPost) && getPostsForSpot(spot.id).find((post) => post.id === "post-aya");
  state.incomingHi = received ? [received.id] : [];
  persistState();
  renderAll();
  closeDialog(shareDialog);
  openSpot(spot.id);
  const label = `${minutes}分チェックインしました${received ? "。AYAさんからデモのHiが届きました" : ""}`;
  showToast(label);
}

function endCheckin() {
  if (!state.userPost) return;
  if (!window.confirm("現在のチェックインを終了しますか？投稿用の写真、Hi、会話本文を削除します。プロフィールの登録写真は残ります。")) return;
  state.userPost = null;
  state.pendingFeedback = null;
  state.hi = {};
  state.incomingHi = [];
  state.chats = {};
  currentChatId = null;
  persistState();
  renderAll();
  if (spotDialog.open) renderSpotDialog(getSpot(currentSpotId));
  showToast("チェックイン、写真、Hi、会話本文を削除しました", "", null, "✓");
}

function cleanupExpiredData(notify, rerender) {
  const expired = state.userPost && !getActiveSpotId();
  if (expired) {
    state.userPost = null;
  }
  const active = getActiveSpotId();
  const live = seedPosts.filter((post) => getPostById(post.id) && !state.blockedUserIds.includes(post.userId));
  const available = new Set(live.filter((post) => post.spotId === active && social(post) && social(state.userPost)).map((post) => post.id));
  const countChanged = lastSeedCount !== live.length;
  let changed = Boolean(expired);
  lastSeedCount = live.length;
  for (const [id, chat] of Object.entries(state.chats)) {
    if (!available.has(chat.postId) || state.hi[chat.postId] !== "mutual" || chat.expiresAt <= Date.now()) {
      delete state.chats[id];
      changed = true;
    }
  }
  for (const id of Object.keys(state.hi)) {
    if (!available.has(id)) {
      delete state.hi[id];
      changed = true;
    } else if (state.hi[id] === "mutual" && !Object.values(state.chats).some((chat) => chat.postId === id)) {
      state.hi[id] = "expired";
      changed = true;
    }
  }
  const incoming = state.incomingHi.filter((id) => available.has(id) && !state.hi[id]);
  if (incoming.length !== state.incomingHi.length) {
    state.incomingHi = incoming;
    changed = true;
  }
  if (!changed && !countChanged) return;
  const closedChat = currentChatId && !state.chats[currentChatId];
  if (closedChat) closeDialog(chatDialog);
  if (expired) {
    state.pendingFeedback = null;
    closeDialog(feedbackDialog);
  }
  if (changed) persistState();
  if (rerender) {
    renderAll();
    if (spotDialog.open) renderSpotDialog(getSpot(currentSpotId));
  }
  if (notify && (expired || closedChat)) showToast(expired ? "滞在時間が終了し、写真・Hi・会話本文を削除しました" : "終了した会話本文を削除しました");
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
  state.reports = state.reports.slice(-50);
  persistState();
  closeDialog(reportDialog);
  const { userId, name } = safetyTarget;
  showToast("通報内容を端末内に記録しました。実際の運営には送信されていません", "ブロックもする", () => blockUser(userId, name), "✓");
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
  persistState();
  if (safetyActionDialog.open) closeDialog(safetyActionDialog);
  renderAll();
  if (spotDialog.open) renderSpotDialog(getSpot(currentSpotId));
  showToast(`${userName}さんをブロックし、すべての接点を非表示にしました`, "", null, "✓");
}

function validateOnboarding() {
  document.getElementById("onboarding-button").disabled = !(document.getElementById("age-confirm").checked && document.getElementById("rules-confirm").checked);
}

function completeOnboarding(event) {
  event.preventDefault();
  if (!document.getElementById("age-confirm").checked || !document.getElementById("rules-confirm").checked) return;
  state.onboardingComplete = true;
  state.phoneVerifiedDemo = true;
  persistState();
  closeDialog(onboardingDialog);
  const done = afterConsent;
  afterConsent = null;
  done?.();
}

function applyScenario(scenario) {
  const next = createDefaultState();
  for (const key of ["profile", "stamps", "blockedUserIds", "feedback", "reports"]) next[key] = state[key];
  next.onboardingComplete = scenario !== "first-use";
  next.phoneVerifiedDemo = scenario !== "first-use";
  if (["checked-in", "incoming-hi"].includes(scenario)) next.userPost = makeDemoUserPost("chigasaki");
  if (scenario === "incoming-hi" && !state.blockedUserIds.includes("user-aya")) next.incomingHi = ["post-aya"];
  state = next;
  currentChatId = null;
  verifiedSpotId = null;
  verificationMethod = null;
  persistState();
  refreshMap.reset();
  document.querySelectorAll("dialog[open]").forEach((dialog) => closeDialog(dialog));
  switchView("discover");
  renderAll();
  if (scenario === "first-use") {
    requestConsent(() => switchView("discover"));
    return;
  }
  if (scenario === "reset") return showToast("デモの進行状況をリセットしました");
  if (scenario === "arrived") return openShareDialog("chigasaki");
  if (scenario === "empty-spot") {
    openSpot("miyagase");
    return;
  }
  if (scenario === "incoming-hi") switchView("activity");
  showToast(scenario === "checked-in" ? "30分チェックイン済みの状態です" : state.incomingHi.length ? "AYAさんからHiが届いた状態です" : "ブロック中のHiは届きません", "", null, "DEMO");
}

function makeDemoUserPost(spotId) {
  const now = Date.now();
  return {
    id: `post-me-${now}`,
    userId: currentUser.id,
    spotId,
    user: "TAKU",
    initial: "T",
    vehicle: "HONDA CB400SF",
    intent: intents[0],
    message: "同じ車種の話がしたいです",
    createdAt: now,
    expiresAt: now + CHECKIN_MINUTES * 60_000,
    image: "assets/sample.webp",
    avatarClass: currentUser.avatarClass,
    verification: "prototype",
    demo: true,
  };
}

function resetDemoData() {
  if (!window.confirm("写真・Hi・会話・スタンプをリセットしますか？プロフィール・ブロック・通報・フィードバックは残ります。")) return;
  state.stamps = [];
  applyScenario("reset");
}

function deleteLocalAccount() {
  if (!window.confirm("デモの全記録を削除しますか？初代の投稿はこの操作では消えません。")) return;
  removeState();
}

function showPolicySummary(policy) {
  const messages = {
    community: "18歳以上のライダー交流限定。恋愛・性的勧誘、営業、嫌がらせ、危険運転、なりすましを禁止します。",
    privacy: "GPSは操作したときだけ取得し、座標は保存・送信しません。投稿写真は最長60分、会話は最長15分で期限切れになり、起動時または表示中に削除されます。プロフィールと登録写真、任意のスタンプ、ブロック、通報、評価はブラウザに残ります。「デモアカウントと記録を削除」で消せます。",
    support: "投稿・会話から理由を選んで通報できます。緊急時はこのアプリではなく110／119へ連絡してください。",
  };
  document.getElementById("info-title").textContent = { community: "安全に楽しむために", privacy: "プライバシーと保存期間", support: "通報・サポート" }[policy];
  document.getElementById("info-copy").textContent = messages[policy];
  openDialog(document.getElementById("info-dialog"));
}

function hasActiveCheckinAt(spotId) {
  return getActiveSpotId() === spotId;
}

function getActiveSpotId() {
  return state.onboardingComplete && state.userPost && state.userPost.expiresAt > Date.now() ? state.userPost.spotId : null;
}

function openDialog(dialog, trigger) {
  if (dialog.open) return;
  if (!toast.hidden) toast.hidden = true;
  if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
  dialog.showModal();
  dialog.scrollTop = 0;
}

function closeDialog(dialog) {
  if (!dialog.open) return;
  if (dialog.contains(toast)) {
    toast.hidden = true;
    document.body.append(toast);
  }
  dialog.close();
}

function showToast(message, actionLabel = "", action = null, icon = "✓") {
  window.clearTimeout(toastTimer);
  (document.activeElement.closest("dialog[open]") || document.querySelector("dialog[open]") || document.body).append(toast);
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

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
