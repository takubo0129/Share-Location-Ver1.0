export const CHECKIN_MINUTES = 30;
export const CHAT_MINUTES = 15;

export const currentUser = {
  id: "user-taku",
  name: "TAKU",
  initial: "T",
  vehicle: "HONDA CB400SF",
  avatarClass: "avatar--me",
};

export const spots = [
  {
    id: "shonan-base",
    name: "湘南ライダーベース",
    area: "湘南",
    distance: { "shonan-base": 0.2, "miyagase-stop": 31.5, "hakone-terrace": 42.3 },
    category: "海沿い",
    x: 68,
    y: 54,
    icon: "bike",
    image: "assets/shonan.webp",
    coordinates: { lat: 35.299, lng: 139.48 },
    verificationRadiusKm: 0.5,
    liveWindow: "土曜 10:00–12:00",
    hours: "土日 8:00–17:00（デモ）",
    capacity: 20,
    parking: "二輪専用エリアに前向き駐車",
    rules: "空ぶかし禁止・場内徐行・住宅側での会話禁止",
    partner: true,
    offer: "アイスコーヒー ¥300（デモ）",
  },
  {
    id: "miyagase-stop",
    name: "宮ヶ瀬ライドストップ",
    area: "宮ヶ瀬",
    distance: { "shonan-base": 31.5, "miyagase-stop": 0.2, "hakone-terrace": 38.2 },
    category: "湖畔",
    x: 47,
    y: 25,
    icon: "lake",
    image: "assets/miyagase.webp",
    coordinates: { lat: 35.535, lng: 139.225 },
    verificationRadiusKm: 0.5,
    liveWindow: "日曜 9:00–11:00",
    hours: "交流タイムのみ",
    capacity: 30,
    parking: "指定された二輪枠のみ",
    rules: "早朝の騒音に配慮・一般利用者を優先",
  },
  {
    id: "hakone-terrace",
    name: "箱根ライダーテラス",
    area: "箱根",
    distance: { "shonan-base": 42.3, "miyagase-stop": 38.2, "hakone-terrace": 0.2 },
    category: "峠",
    x: 23,
    y: 69,
    icon: "mountain",
    image: "assets/hakone.webp",
    coordinates: { lat: 35.222, lng: 139.025 },
    verificationRadiusKm: 0.5,
    liveWindow: "本日 13:00–15:00",
    hours: "9:00–16:00（デモ）",
    capacity: 24,
    parking: "案内板に従い二輪枠へ",
    rules: "霧・強風時は開催中止",
  },
];

export const seedPosts = [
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
    image: "assets/shonan.webp",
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
    image: "assets/cafe.webp",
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
    image: "assets/hakone.webp",
    avatarClass: "avatar--coral",
  },
];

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
  const allowedFiles = new Set(["assets/cafe.webp", ...spots.map((spot) => spot.image), "mountain-road.webp", "step1.webp", "step3.webp", "step4.webp"]);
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
