// -------------------- ① 要素の取得 --------------------
const photoInput = document.getElementById("photo");
const submitBtn = document.getElementById("submit-btn");
const form = document.getElementById("post-form");
const commentInput = document.getElementById("comment");
const timeInput = document.getElementById("until-time");
const locationResult = document.getElementById("location-result");
const postList = document.getElementById("post-list");
const locationBtn = document.getElementById("get-location-btn");

const API_KEY = ""; // ★OpenCageのAPIキー（アップ時は消す！）

// -------------------- ② 写真選択時のボタン制御 --------------------
photoInput.addEventListener("change", () => {
  submitBtn.disabled = photoInput.files.length === 0;
});

// -------------------- ③ 投稿時のバリデーション --------------------
form.addEventListener("submit", (e) => {
  if (photoInput.files.length === 0) {
    e.preventDefault();
    alert("📸 写真は必須です！");
    photoInput.scrollIntoView({ behavior: "smooth" });
    submitBtn.disabled = true;
  }
});

// -------------------- ④ 現在地の取得 → 住所へ変換 --------------------
locationBtn.addEventListener("click", () => {
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;

        try {
          const response = await fetch(
            `https://api.opencagedata.com/geocode/v1/json?q=${lat}+${lng}&key=${API_KEY}&language=ja&pretty=1`
          );
          const data = await response.json();

          if (data?.results?.[0]) {
            const address = data.results[0].formatted;
            locationResult.textContent = `現在地：${address}`;
          } else {
            locationResult.textContent = "住所が取得できませんでした。";
          }
        } catch {
          locationResult.textContent = "住所取得時にエラーが発生しました。";
        }
      },
      () => {
        locationResult.textContent = "位置情報の取得に失敗しました。";
      }
    );
  } else {
    locationResult.textContent = "このブラウザは位置情報に対応していません。";
  }
});

// -------------------- ⑤ 投稿処理 --------------------
form.addEventListener("submit", (e) => {
  e.preventDefault();

  const file = photoInput.files[0];
  if (!file) return;

  const reader = new FileReader();

  const address = locationResult.textContent.replace("現在地：", "").trim();

// 住所が空だったら警告＆投稿中断
if (!address) {
  alert("📍現在地を取得してください！");
  locationResult.scrollIntoView({ behavior: "smooth" });
  return;
}


  reader.onload = function () {
    const imageURL = reader.result;
    const comment = commentInput.value;
    const time = timeInput.value;
    const address = locationResult.textContent.replace("現在地：", "");

    const postCard = document.createElement("div");
    postCard.classList.add("post-card");
    postCard.innerHTML = `
      <img src="${imageURL}" alt="投稿画像" class="post-image" />
      <p><strong>📍住所:</strong> ${address}</p>
      <p><strong>💬コメント:</strong> ${comment}</p>
      <p><strong>⏰滞在予定:</strong> ${time} まで</p>
    `;

    postList.prepend(postCard);
    form.reset();
    submitBtn.disabled = true;
  };

  reader.readAsDataURL(file);
});

// -------------------- 🔁 投稿データ管理用 --------------------
let postDataList = [];

// -------------------- 🔃 localStorageから投稿データを復元 --------------------
window.addEventListener("DOMContentLoaded", () => {
  const storedData = localStorage.getItem("shareLocationPosts");
  if (storedData) {
    postDataList = JSON.parse(storedData);
    postDataList.forEach((post) => {
      renderPost(post);
    });
  }
});

// -------------------- 📝 投稿フォーム送信処理（保存付き） --------------------
form.addEventListener("submit", (e) => {
  e.preventDefault();

  const file = photoInput.files[0];
  if (!file) return;

  const reader = new FileReader();

  reader.onload = function () {
    const imageURL = reader.result;
    const comment = commentInput.value;
    const time = timeInput.value;
    const address = locationResult.textContent.replace("現在地：", "");

    const postData = {
      imageURL,
      comment,
      time,
      address,
    };

    // 保存：配列に追加してlocalStorageに保存
    postDataList.unshift(postData);
    localStorage.setItem("shareLocationPosts", JSON.stringify(postDataList));

    // 表示
    renderPost(postData);

    form.reset();
    submitBtn.disabled = true;
  };

  reader.readAsDataURL(file);
});

// -------------------- 📌 投稿表示用関数 --------------------
function renderPost(post) {
  const postCard = document.createElement("div");
  postCard.classList.add("post-card");
  postCard.innerHTML = `
    <img src="${post.imageURL}" alt="投稿画像" class="post-image" />
    <p><strong>📍住所:</strong> ${post.address}</p>
    <p><strong>💬コメント:</strong> ${post.comment}</p>
    <p><strong>⏰滞在予定:</strong> ${post.time} まで</p>
  `;
  postList.prepend(postCard);
}

window.addEventListener("DOMContentLoaded", () => {
    // 投稿UIを2秒後に表示させたい場合、必要に応じて切り替え処理を入れる
    // 例：mainタグを一旦非表示にしておいて、2秒後に表示するなど
  });
  
  