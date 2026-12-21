import { currentUser, getSpot, safeImage, seedPosts } from "./catalog.js";

export const STORAGE_KEY = "share-location-prototype-v3";

export function createDefaultState() {
  return {
    version: 3,
    stamps: [],
    profile: null,
    seedStartedAt: Date.now(),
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

export function loadState() {
  const fallback = createDefaultState();
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || saved.version !== 3) return fallback;
    return {
      ...fallback,
      onboardingComplete: saved.onboardingComplete === true,
      phoneVerifiedDemo: saved.phoneVerifiedDemo === true,
      scenario: typeof saved.scenario === "string" ? saved.scenario : fallback.scenario,
      prototypeLocationSpotId: getSpot(saved.prototypeLocationSpotId)?.id || null,
      stamps: stringArray(saved.stamps).filter(getSpot),
      seedStartedAt: saved.userPost && Number.isFinite(saved.seedStartedAt) ? saved.seedStartedAt : Date.now(),
      profile: typeof saved.profile?.name === "string" && typeof saved.profile?.vehicle === "string"
        ? { name: saved.profile.name.slice(0, 16), vehicle: saved.profile.vehicle.slice(0, 30) } : null,
      offerClaimed: saved.offerClaimed === true,
      partnerInterest: saved.partnerInterest === true,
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
  } catch {
    console.warn("保存状態を読み込めなかったため初期状態を使います");
    return fallback;
  }
}

function normalizeHi(value) {
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(Object.entries(value).filter(([id, status]) => seedPosts.some((post) => post.id === id) && ["sent", "mutual", "expired"].includes(status)));
}

function normalizeChats(value) {
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(Object.entries(value).flatMap(([id, chat]) => {
    if (!chat || typeof chat !== "object" || typeof id !== "string" || typeof chat.targetUserId !== "string" || typeof chat.postId !== "string" || !Number.isFinite(chat.expiresAt) || !Array.isArray(chat.messages)) return [];
    if (!seedPosts.some((post) => post.id === chat.postId && post.userId === chat.targetUserId && post.spotId === chat.spotId)) return [];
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

export function track(state, name, payload = {}) {
  const allowedKeys = new Set(["spotId", "result", "reason", "source", "lengthBucket", "campaignId"]);
  const safePayload = Object.fromEntries(Object.entries(payload).filter(([key, value]) => allowedKeys.has(key) && ["string", "number", "boolean"].includes(typeof value)));
  state.events.push({ name, at: Date.now(), scenario: state.scenario, ...safePayload });
  state.events = state.events.slice(-100);
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function removeState() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    window.location.reload();
  } catch {
    document.getElementById("storage-warning").hidden = false;
  }
}

// Keep the first release's exact addresses out of the public feed and the v3 store.
export function renderLegacy() {
  const details = document.getElementById("legacy");
  const container = document.getElementById("legacy-posts");
  try {
    const posts = JSON.parse(localStorage.getItem("shareLocationPosts"));
    if (!Array.isArray(posts) || !posts.length) return;
    details.hidden = false;
    details.ontoggle = () => {
      container.replaceChildren();
      if (!details.open) return;
      for (const post of posts) {
        if (!post || typeof post !== "object") continue;
        const item = document.createElement("article");
        const img = new Image();
        img.loading = "lazy";
        img.alt = "保存済みの投稿写真";
        img.src = safeImage(post.imageURL);
        item.textContent = [post.address, post.time, post.comment].filter(Boolean).join(" · ");
        if (img.getAttribute("src") === post.imageURL) item.prepend(img);
        container.append(item);
      }
    };
  } catch {
    // An unreadable legacy entry must never prevent the current app from loading.
  }
}
