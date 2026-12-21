import { CHECKIN_MINUTES, CHAT_MINUTES, currentUser, spots, seedPosts, getSpot, formatRemaining, remaining,
  timeNow, haversine, safeAvatarClass, escapeHtml, icon } from "./src/catalog.js";
import { spotMarkup } from "./src/spot.js";
import { setupMap } from "./src/map.js";
import { STORAGE_KEY, createDefaultState, loadState, saveState, removeState, renderLegacy, track } from "./src/storage.js";
import { resizeImage } from "./src/photo.js";

let state = loadState();
let currentSpotId = "shonan-base";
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
const partnerDialog = document.getElementById("partner-dialog");
const toast = document.getElementById("toast");
const toastMessage = document.getElementById("toast-message");
const toastIcon = document.getElementById("toast-icon");
const toastAction = document.getElementById("toast-action");

const guideDialog = document.getElementById("guide-dialog");
const sampleButton = document.getElementById("sample-photo");
const toolbarCheckin = document.getElementById("toolbar-checkin");
const refreshMap = setupMap(getSpotRiderCount, () => getSpot(state.prototypeLocationSpotId) || spots[0]);
let afterConsent = null;
let verificationRequest = 0;
let processing = false;
let lastSeedCount = 0;
const trackEvent = (name, payload) => track(state, name, payload);

function persistState() {
  document.getElementById("storage-warning").hidden = saveState(state);
}

initialize();

function initialize() {
  spotSelect.innerHTML = spots.map((spot) => `<option value="${spot.id}">${spot.name}</option>`).join("");
  cleanupExpiredData(false, false);
  renderAll();
  bindEvents();
  renderLegacy();
  window.setInterval(tick, 1000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) tick();
  });
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    if (event.newValue === null) return window.location.reload();
    // Reading current storage avoids reviving a session ended in another tab.
    state = loadState();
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
  document.getElementById("guide-button").onclick = () => openDialog(guideDialog);
  document.getElementById("safety-guide-button").onclick = () => showPolicySummary("community");
  document.getElementById("edit-profile-button").onclick = () => {
    document.getElementById("nickname").value = currentUser.name;
    document.getElementById("vehicle").value = currentUser.vehicle;
    openDialog(document.getElementById("edit-dialog"));
  };
  document.getElementById("profile-form").onsubmit = (event) => {
    event.preventDefault();
    const name = document.getElementById("nickname").value.trim();
    const vehicle = document.getElementById("vehicle").value.trim();
    if (!name || !vehicle) return;
    if (containsSensitiveContact(name + " " + vehicle)) return showToast("連絡先や住所を含めないでください");
    state.profile = { name, vehicle };
    if (state.userPost) Object.assign(state.userPost, { user: name, initial: [...name][0], vehicle });
    persistState();
    renderAll();
    closeDialog(document.getElementById("edit-dialog"));
    showToast("プロフィールを更新しました");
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
  document.getElementById("partner-interest-button").addEventListener("click", recordPartnerInterest);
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
  currentUser.name = state.profile?.name || "TAKU";
  currentUser.initial = [...currentUser.name][0];
  currentUser.vehicle = state.profile?.vehicle || "HONDA CB400SF";
  document.getElementById("profile-title").textContent = currentUser.name;
  document.getElementById("profile-vehicle").textContent = currentUser.vehicle;
  document.getElementById("stamp-count").textContent = `${state.stamps.length} / ${spots.length}`;
  document.getElementById("stamp-list").innerHTML = spots.map((spot) => {
    const earned = state.stamps.includes(spot.id);
    return `<button type="button" data-spot-id="${spot.id}" class="stamp ${earned ? "earned" : ""}">${icon(spot.icon)}${spot.area}<small>${earned ? "取得済み" : "未取得"}</small></button>`;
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
  const occupied = getSpotRiderCount(spots[0]);
  document.getElementById("capacity-label").textContent = `${occupied} / ${spots[0].capacity}台 · 余裕あり`;
  document.querySelector(".capacity-bar span").style.width = (100 * occupied / spots[0].capacity) + "%";
  const partnerButton = document.getElementById("partner-interest-button");
  partnerButton.textContent = state.partnerInterest ? "関心を記録しました（デモ）" : "有料PoCに関心がある（デモ）";
  partnerButton.disabled = state.partnerInterest;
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
  trackEvent("spot_view", { spotId });
  persistState();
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

function sendHi(postId) {
  if (state.incomingHi.includes(postId)) return returnHi(postId);
  if (state.hi[postId] === "expired") return;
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
  trackEvent("hi_sent", { spotId: post.spotId });
  persistState();
  renderActivity();
  if (spotDialog.open) renderSpotDialog(getSpot(currentSpotId));
  showToast(`${post.user}さんにHiを送りました。相手が返すまでチャットは開きません`, "", null, "👋");
}

function returnHi(postId) {
  const post = getPostById(postId);
  if (!post || post.userId === currentUser.id || !state.incomingHi.includes(postId) || !hasActiveCheckinAt(post.spotId) || state.blockedUserIds.includes(post.userId)) return;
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
        <div class="person-row__text"><strong>${escapeHtml(post.user)}</strong><span>${escapeHtml(post.vehicle)} · ${escapeHtml(getSpot(post.spotId)?.name)}</span><small>同じスポットから届いたHi（デモ）</small></div>
        <button class="wave-button" type="button" data-return-hi="${post.id}"><svg class="icon"><use href="#icon-wave"></use></svg>返す</button>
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
  const authorized = chat && getPostById(chat.postId) && state.hi[chat.postId] === "mutual" && hasActiveCheckinAt(chat.spotId) && !state.blockedUserIds.includes(chat.targetUserId);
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
  document.getElementById("chat-spot").textContent = chat.spot;
  document.getElementById("chat-avatar").textContent = chat.initial;
  document.getElementById("chat-avatar").className = `avatar ${safeAvatarClass(chat.avatarClass)}`;
  renderChatMessages(chat);
  updateChatTimer();
  trackEvent("chat_opened", { spotId: chat.spotId });
  persistState();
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
  if (!text || !chat || state.hi[chat.postId] !== "mutual" || !getPostById(chat.postId) || chat.expiresAt <= Date.now() || !hasActiveCheckinAt(chat.spotId) || state.blockedUserIds.includes(chat.targetUserId)) return;
  if (containsSensitiveContact(text) && !window.confirm("電話番号・URL・住所のような情報が含まれている可能性があります。個人情報を送らずに書き直すことを推奨します。送信しますか？")) return;
  chat.messages.push({ from: "me", text: text.slice(0, 120), at: timeNow() });
  if (chat.messages.filter((message) => message.from === "me").length === 1) {
    const reply = /会わず|終了/.test(text) ? "了解です。気をつけて、よい旅を！" : "こんにちは！ 海沿い、気持ちいいですね。少しルートの話をしませんか？";
    chat.messages.push({ from: "them", text: reply, at: timeNow() });
  }
  chat.messages = chat.messages.slice(-50);
  trackEvent("message_sent", { spotId: chat.spotId, lengthBucket: text.length <= 20 ? "short" : text.length <= 60 ? "medium" : "long" });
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
  state.feedback = state.feedback.slice(-50);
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

function openShareDialog(preselectedSpotId = "") {
  closeDialog(guideDialog);
  if (getActiveSpotId()) return openSpot(state.userPost.spotId);
  closeDialog(spotDialog);
  resetShareForm();
  const selectedArea = document.getElementById("area-select").value;
  spotSelect.value = getSpot(preselectedSpotId)?.id || getSpot(selectedArea)?.id || state.prototypeLocationSpotId || spots[0].id;
  trackEvent("checkin_started", { spotId: spotSelect.value });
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

function previewSample(selected) {
  if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
  previewObjectUrl = null;
  sampleButton.setAttribute("aria-pressed", String(selected));
  sampleButton.textContent = selected ? "✓ サンプル写真を使用中" : "サンプル写真を使う";
  if (selected) photoPreview.src = getSpot(spotSelect.value).image;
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
  const photoReady = photoInput.files?.length || sampleButton.getAttribute("aria-pressed") === "true";
  publishButton.disabled = processing || !state.onboardingComplete || Boolean(state.userPost)
    || !(photoReady && parkedConfirm.checked && spotSelect.value && verifiedSpotId === spotSelect.value);
}

function verifyDemo() {
  verificationRequest++;
  verifiedSpotId = spotSelect.value;
  verificationMethod = "prototype";
  trackEvent("spot_verification_result", { spotId: verifiedSpotId, result: "prototype_success" });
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
      if (![position.coords.latitude, position.coords.longitude, position.coords.accuracy].every(Number.isFinite) || position.coords.accuracy > 150) {
        trackEvent("spot_verification_result", { result: "low_accuracy" });
        persistState();
        showLocationError("位置精度が不足しています（150m以内が必要）。屋外で再試行してください。");
        return;
      }
      const nearest = spots.map((spot) => ({ spot, distance: haversine(position.coords, spot.coordinates) })).sort((a, b) => a.distance - b.distance)[0];
      if (!nearest || nearest.distance > nearest.spot.verificationRadiusKm) {
        trackEvent("spot_verification_result", { result: "outside_geofence" });
        persistState();
        showLocationError("対応スポットの圏外です。人物カードやHiは利用できません。");
        return;
      }
      if (chosenSpot && chosenSpot.id !== nearest.spot.id) {
        trackEvent("spot_verification_result", { spotId: chosenSpot.id, result: "spot_mismatch" });
        persistState();
        showLocationError(`現在地は「${nearest.spot.name}」の圏内です。選択したスポットを確認してください。`);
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
      if (request !== verificationRequest || !shareDialog.open) return;
      trackEvent("spot_verification_result", { result: "permission_or_unavailable" });
      persistState();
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
  if (containsSensitiveContact(commentInput.value)) return showToast("連絡先や住所を含めないでください");
  const request = verificationRequest;
  processing = true;
  publishButton.disabled = true;
  publishButton.textContent = "写真を処理しています…";
  let image;
  try {
    image = file ? await resizeImage(file) : spot.image;
  } catch {
    if (shareDialog.open && request === verificationRequest && photoInput.files?.[0] === file) {
      photoInput.value = "";
      previewSample(false);
      showToast("写真を処理できませんでした。別の画像で再試行してください", "", null, "!");
    }
    return;
  } finally {
    processing = false;
    publishButton.innerHTML = `${icon("pin")}30分チェックイン`;
    validateShareForm();
  }
  if (!shareDialog.open || request !== verificationRequest || state.userPost || !parkedConfirm.checked || photoInput.files?.[0] !== file) return;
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
  state.prototypeLocationSpotId = spot.id;
  state.seedStartedAt = now;
  const received = getPostsForSpot(spot.id).find((post) => post.id === "post-aya");
  state.incomingHi = received ? [received.id] : [];
  trackEvent("checkin_published", { spotId: spot.id, result: verificationMethod });
  persistState();
  renderAll();
  closeDialog(shareDialog);
  openSpot(spot.id);
  const label = received ? "30分チェックインしました。AYAさんからHiが届きました" : "30分チェックインしました";
  showToast(label);
}

function endCheckin() {
  if (!state.userPost) return;
  if (!window.confirm("現在のチェックインを終了しますか？写真、Hi、会話本文をこの端末から削除します。")) return;
  const spotId = state.userPost.spotId;
  state.userPost = null;
  state.offerClaimed = false;
  state.pendingFeedback = null;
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
  const expired = state.userPost && !getActiveSpotId();
  if (expired) {
    state.userPost = null;
    state.offerClaimed = false;
  }
  const active = getActiveSpotId();
  const live = seedPosts.filter((post) => getPostById(post.id) && !state.blockedUserIds.includes(post.userId));
  const available = new Set(live.filter((post) => post.spotId === active).map((post) => post.id));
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
  if (notify && (expired || closedChat)) showToast(expired ? "30分が終了し、写真・Hi・会話本文を削除しました" : "終了した会話本文を削除しました");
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
  state.reports = state.reports.slice(-50);
  trackEvent("report_submitted", { reason, source: safetyTarget.contentType });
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
    showToast("同じスポットへの有効なチェックイン後だけ表示できます", "", null, "!");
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
  const done = afterConsent;
  afterConsent = null;
  done?.();
}

function applyScenario(scenario) {
  const next = createDefaultState();
  for (const key of ["profile", "stamps", "blockedUserIds", "feedback", "reports", "events", "alertSpotIds", "partnerInterest"]) next[key] = state[key];
  next.onboardingComplete = scenario !== "first-use";
  next.phoneVerifiedDemo = scenario !== "first-use";
  next.scenario = scenario;
  if (["arrived", "checked-in", "incoming-hi", "partner-dashboard"].includes(scenario)) next.prototypeLocationSpotId = "shonan-base";
  if (scenario === "empty-spot") next.prototypeLocationSpotId = "miyagase-stop";
  if (["checked-in", "incoming-hi", "partner-dashboard"].includes(scenario)) next.userPost = makeDemoUserPost("shonan-base");
  if (scenario === "incoming-hi" && !state.blockedUserIds.includes("user-aya")) next.incomingHi = ["post-aya"];
  state = next;
  currentChatId = null;
  verifiedSpotId = null;
  verificationMethod = null;
  persistState();
  document.getElementById("area-select").value = "all";
  document.getElementById("area-select").dispatchEvent(new Event("change"));
  document.querySelectorAll("dialog[open]").forEach((dialog) => closeDialog(dialog));
  switchView("discover");
  renderAll();
  if (scenario === "first-use") {
    requestConsent(() => switchView("discover"));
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
  showToast(scenario === "arrived" ? "仮想現在地：湘南ライダーベース" : scenario === "checked-in" ? "30分チェックイン済みの状態です" : state.incomingHi.length ? "AYAさんからHiが届いた状態です" : "ブロック中のHiは届きません", "", null, "DEMO");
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
    image: "assets/shonan.webp",
    avatarClass: currentUser.avatarClass,
    verification: "prototype",
    demo: true,
  };
}

function resetDemoData() {
  if (!window.confirm("写真・Hi・会話・スタンプ・通知予約をリセットしますか？プロフィール・ブロック・通報・フィードバックは残ります。")) return;
  state.stamps = [];
  state.alertSpotIds = [];
  applyScenario("arrived");
}

function deleteLocalAccount() {
  if (!window.confirm("デモの全記録を削除しますか？初代の投稿はこの操作では消えません。")) return;
  removeState();
}

function showPolicySummary(policy) {
  const messages = {
    community: "18歳以上のライダー交流限定。恋愛・性的勧誘、営業、嫌がらせ、危険運転、なりすましを禁止します。",
    privacy: "GPSの座標は判定時のみ使用します。写真は30分、会話は最長15分で期限切れになり、起動時または表示中に削除されます。プロフィール、スタンプ、通報、評価、スポットを含む操作記録はブラウザに残ります。「デモアカウントと記録を削除」で消せます。",
    support: "投稿・会話から理由を選んで通報できます。緊急時はこのアプリではなく110／119へ連絡してください。",
  };
  document.getElementById("info-title").textContent = { community: "安全に楽しむために", privacy: "プライバシーと保存期間", support: "通報・サポート" }[policy];
  document.getElementById("info-copy").textContent = messages[policy];
  openDialog(document.getElementById("info-dialog"));
}

function getSpotRiderCount(spot) {
  return getPostsForSpot(spot.id).length;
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
