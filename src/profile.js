import { safeImage, escapeHtml as html } from "./catalog.js?v=ff7a47d0a979";
import { resizeImage } from "./photo.js?v=e1f55b6b32d5";

const fields = {
  nickname: ["ニックネーム", 16], maker: ["メーカー", 24], vehicle: ["車種", 30],
  year: ["年式", 10], experience: ["バイク歴", 20], area: ["主な活動エリア", 30],
  destination: ["好きなツーリング先", 40], interests: ["趣味・バイクジャンル", 50],
  bio: ["自己紹介", 100], hope: ["交流への希望", 60],
};
const images = { avatar: "プロフィール画像", bike: "愛車の写真" };
const byId = (id) => document.getElementById(id);

export function readProfile(input = {}) {
  const profile = {};
  for (const [id, [, size]] of Object.entries(fields)) {
    const value = input[id] ?? (id === "nickname" ? input.name : "");
    profile[id] = typeof value === "string" ? value.trim().slice(0, size) : "";
  }
  for (const key of Object.keys(images)) {
    if (input[key] && safeImage(input[key]) === input[key]) profile[key] = input[key];
  }
  profile.visibility = ["bike", "all"].includes(input.visibility) ? input.visibility : "private";
  return profile;
}

// Only these fields ever enter a rider card. The garage itself stays private.
export function publicProfile(profile) {
  if (!profile || profile.visibility === "private") return {};
  const { nickname, maker, vehicle, year, ...rest } = profile;
  if (profile.visibility === "bike") return { nickname, maker, vehicle, year };
  const { avatar, experience, area, destination, interests, bio, hope } = rest;
  return { nickname, maker, vehicle, year, avatar, experience, area, destination, interests, bio, hope };
}

export function describe(profile, keys = ["experience", "area", "destination", "interests", "bio", "hope"]) {
  return keys.filter((k) => profile[k]).map((k) =>
    `<div><dt>${fields[k][0]}</dt><dd>${html(profile[k])}</dd></div>`).join("");
}

export function renderGarage(profile) {
  const p = profile || {};
  const scope = { all: "同じ場所の人に全項目", bike: "ニックネームと愛車情報", private: "非公開" };
  byId("garage").innerHTML = `<h2>愛車とプロフィール</h2>
    <p>次回の公開範囲　${scope[p.visibility] || "非公開"}</p>
    ${p.bike ? `<img class="garage-bike" src="${safeImage(p.bike)}" alt="登録した愛車">` : ""}
    <dl>${describe(p, ["maker", "vehicle", "year"])}${describe(p)}</dl>`;
  document.querySelectorAll(".my-avatar").forEach((node) => {
    node.innerHTML = p.avatar ? `<img src="${safeImage(p.avatar)}" alt="">` : '<svg viewBox="0 0 48 48" aria-hidden="true"><use href="#helmet"/></svg>';
  });
}

export function setupProfile({ getProfile, onSave, warn, sensitive, open }) {
  const form = byId("profile-form");
  const dialog = byId("edit-dialog");
  const keys = Object.keys(fields);
  byId("profile-fields").innerHTML = keys.map((id) =>
    `<label>${fields[id][0]}<input type="text" autocomplete="off" id="${id}" maxlength="${fields[id][1]}"></label>`).join("")
    + Object.entries(images).map(([key, label]) =>
      `<label>${label}<input id="${key}-file" type="file" accept="image/jpeg,image/png,image/webp"></label>
      <label class="remove-image"><input type="checkbox" id="${key}-clear">保存済みの${label}を削除</label>`).join("");
  let revision = 0;
  byId("edit-profile-button").onclick = () => {
    form.reset();
    const p = getProfile() || {};
    for (const id of keys) byId(id).value = p[id] || "";
    for (const key of Object.keys(images)) byId(key + "-clear").parentElement.hidden = !p[key];
    byId("visibility").value = p.visibility || "private";
    open(dialog);
  };
  dialog.addEventListener("close", () => { revision++; form.reset(); });
  form.onsubmit = async (event) => {
    event.preventDefault();
    const current = ++revision;
    const p = { ...getProfile(), visibility: byId("visibility").value };
    for (const id of keys) {
      p[id] = byId(id).value.trim();
      if (sensitive(p[id])) return warn("連絡先や住所を含めないでください");
    }
    const button = form.querySelector("button");
    button.disabled = true;
    try {
      for (const key of Object.keys(images)) {
        const file = byId(key + "-file").files[0];
        if (byId(key + "-clear").checked) delete p[key];
        if (!file) continue;
        if (file.size > 10 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
          return warn("10MB以下のJPEG・PNG・WebPを選んでください");
        }
        p[key] = await resizeImage(file, key === "avatar" ? 240 : 850);
      }
      if (current === revision && dialog.open) onSave(readProfile(p));
    } catch {
      if (dialog.open) warn("写真を読み取れませんでした");
    } finally {
      button.disabled = false;
    }
  };
}
