// Fictional riders and local responses. No network or user-supplied coordinates.
export function replyTo(text) {
  return /会わず|終了/.test(text) ? "了解です。気をつけて、よい旅を！" : "こんにちは！ 海沿い、気持ちいいですね。少しルートの話をしませんか？";
}

export const seedPosts = [
  {
    id: "post-yuma",
    userId: "user-yuma",
    spotId: "chigasaki",
    user: "YUMA",
    initial: "Y",
    vehicle: "HONDA CB400SF",
    intent: "バイク仲間募集中",
    profile: { year: "2018", experience: "5年", interests: "ネイキッド・写真" },
    message: "同じ車種の話がしたいです",
    minutesAgo: 3,
    image: "assets/yuma.webp",
    avatarClass: "avatar--green",
  },
  {
    id: "post-ren",
    userId: "user-ren",
    spotId: "chigasaki",
    user: "REN",
    initial: "R",
    vehicle: "KAWASAKI Z900RS",
    intent: "話しかけてOK",
    message: "コーヒー休憩中です。少し挨拶できます",
    minutesAgo: 7,
    image: "assets/ren.webp",
    avatarClass: "avatar--yellow",
  },
  {
    id: "post-sora", userId: "user-sora", spotId: "torii", user: "SORA", initial: "S",
    vehicle: "YAMAHA SR400", intent: "今日は一人で休憩中", message: "湖を眺めてひと休み。",
    minutesAgo: 6, image: "assets/cafe.webp", avatarClass: "avatar--blue",
  },
  {
    id: "post-kai", userId: "user-kai", spotId: "hakone", user: "KAI", initial: "K",
    vehicle: "SUZUKI SV650", intent: "話しかけてOK", message: "峠の走り方や装備の話ができたら。",
    minutesAgo: 4, image: "assets/shonan.webp", avatarClass: "avatar--green",
  },
  {
    id: "post-aya",
    userId: "user-aya",
    spotId: "chigasaki",
    user: "AYA",
    initial: "A",
    vehicle: "HONDA REBEL 250",
    intent: "ツーリング仲間募集中",
    profile: { year: "2022", destination: "三浦半島", bio: "海を見ながら走るのが好きです。" },
    message: "海沿いのおすすめルートを相談したいです",
    minutesAgo: 11,
    image: "assets/aya.webp",
    avatarClass: "avatar--coral",
  },
];
