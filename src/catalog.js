import { venues } from "./venues.js?v=441db8d0f7c0";

export const intents = ["話しかけてOK", "バイク仲間募集中", "ツーリング仲間募集中", "今日は一人で休憩中"];
export const social = (post) => intents.slice(0, 3).includes(post?.intent);
export const departure = (ms) => new Date(ms).toLocaleTimeString("ja-JP", { hourCycle: "h23", hour: "2-digit", minute: "2-digit" });
export const spots = venues.map((venue) => ({
  ...venue, verificationRadiusKm: 0.5,
  icon: ["cup", "shop", "bike", "bike", "lake", "mountain", "road", "road", "torii", "cup"][venue.kind],
  category: ["ライダーズカフェ", "バイク用品店", "バイク販売店", "カスタムショップ", "ツーリング", "展望・絶景", "道の駅", "SA・PA", "神社・寺院", "飲食・休憩"][venue.kind],
}));

export const CHECKIN_MINUTES = 30;
export const CHAT_MINUTES = 15;

export const currentUser = {
  id: "user-taku",
  name: "TAKU",
  initial: "T",
  vehicle: "HONDA CB400SF",
  avatarClass: "avatar--me",
};

export function getSpot(spotId) {
  return spots.find((spot) => spot.id === spotId);
}

export function formatRemaining(expiresAt) {
  const seconds = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1_000));
  if (seconds < 60) return `${seconds}秒`;
  return `${Math.ceil(seconds / 60)}分`;
}

export function timeNow() {
  return new Intl.DateTimeFormat("ja-JP", { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
}

export function haversine(a, b) {
  const radius = 6371;
  const toRadians = (degrees) => degrees * Math.PI / 180;
  const deltaLat = toRadians(b.lat - a.latitude);
  const deltaLng = toRadians(b.lng - a.longitude);
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.lat);
  const value = Math.sin(deltaLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2;
  return radius * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

export function safeImage(value) {
  const allowedFiles = new Set(["assets/aya.webp", "assets/yuma.webp", "assets/ren.webp", "assets/sample.webp", "assets/cafe.webp", "assets/shonan.webp", "mountain-road.webp", "step1.webp", "step3.webp", "step4.webp"]);
  if (allowedFiles.has(value)) return value;
  if (typeof value === "string" && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(value)) return value;
  return "mountain-road.webp";
}

export function safeAvatarClass(value) {
  const allowed = new Set(["avatar--green", "avatar--yellow", "avatar--coral", "avatar--blue", "avatar--me"]);
  return allowed.has(value) ? value : "avatar--green";
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function icon(name) {
  return `<svg class="icon" aria-hidden="true"><use href="#icon-${name}"></use></svg>`;
}

export function remaining(time) {
  return `<span data-expires="${time}">${formatRemaining(time)}</span>`;
}
