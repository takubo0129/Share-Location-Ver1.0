import { spots, social, icon, haversine, escapeHtml as html } from "./catalog.js?v=ff7a47d0a979";
import { addBase } from "./basemap.js?v=74020f31ed2c";

const $ = (id) => document.getElementById(id);
const normalize = (value) => value.normalize("NFKC").toLowerCase().replace(/[ヶケ]/g, "が");
const labels = [
  [35.225, 139.374, "相 模 湾"], [35.39, 139.77, "東 京 湾"],
  [35.45, 139.634, "横浜"], [35.531, 139.704, "川崎"], [35.571, 139.373, "相模原"],
  [35.443, 139.363, "厚木"], [35.265, 139.152, "小田原"], [35.319, 139.547, "鎌倉"],
  [35.281, 139.672, "横須賀"], [35.375, 139.22, "秦野"], [35.335, 139.35, "平塚"],
  [35.33, 139.405, "茅ヶ崎"], [35.339, 139.491, "藤沢"], [35.348, 139.139, "松田"],
  [35.446, 139.391, "海老名"], [35.296, 139.58, "逗子"],
];

export function setupMap(postsFor, activeId) {
  const area = $("area-select"), category = $("category-select"), sort = $("sort-select");
  const query = $("query"), available = $("available"), list = $("spot-list"), inView = $("in-view");
  const expand = $("map-expand"), container = $("map"), near = $("near-me");
  const parkingOnly = $("parking-only");
  const full = document.createElement("dialog");
  full.className = "expanded-map";
  full.setAttribute("aria-label", "広域マップ");
  document.body.append(full);
  for (const [field, select] of [["area", area], ["category", category]]) {
    for (const item of new Set(spots.map((spot) => spot[field]))) select.add(new Option(item, item));
  }

  const map = L.map("map-surface", {
    attributionControl: false, zoomControl: false, zoomSnap: 0.25, zoomDelta: 1,
    maxBounds: [[35.05, 138.85], [35.75, 139.92]], maxBoundsViscosity: 1,
    minZoom: 8, maxZoom: 15, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false,
    // Stop where the finger lifts, keeping the viewport list in sync even on fast flicks.
    inertia: false, scrollWheelZoom: false,
  });
  addBase(map);
  const pins = L.layerGroup().addTo(map);
  const titles = L.layerGroup().addTo(map);
  let selected = [], markerById = new Map(), position = null, dot = null, locating = 0;
  let filtersChanged = true;

  function fit(results) {
    if (!results.length) return;
    const mobile = container.clientWidth < 510;
    map.fitBounds(results.map((s) => s.coordinates), {
      paddingTopLeft: [mobile ? 29 : 54, 58], paddingBottomRight: [mobile ? 43 : 68, 42],
      maxZoom: results.length > 1 ? 15 : 13, animate: false,
    });
  }

  function matches(spot, words) {
    const text = normalize([spot.area, spot.name, spot.category, spot.address, spot.description].join(" "));
    return (area.value === "all" || spot.area === area.value)
      && (category.value === "all" || spot.category === category.value)
      && (!parkingOnly.checked || spot.parkingAllowed === true)
      && words.every((word) => text.includes(word));
  }

  function refresh() {
    const words = normalize(query.value.trim()).split(/\s+/);
    const onlySocial = available.getAttribute("aria-pressed") === "true";
    const active = activeId();
    selected = spots.filter((s) => matches(s, words)).map((spot) => {
      const posts = postsFor(spot.id);
      const open = posts.filter((post) => social(post) && !post.demo).length;
      return { ...spot, open, mine: active === spot.id, count: posts.length,
        distance: position ? haversine(position, spot.coordinates) : null };
    }).filter((s) => !onlySocial || s.open);
    selected.sort((a, b) => {
      if (sort.value === "name") return a.name.localeCompare(b.name, "ja");
      if (sort.value === "distance") return a.distance - b.distance;
      return b.mine - a.mine || b.open - a.open || b.count - a.count;
    });
    for (const select of [area, category, sort]) {
      $(select.id.replace("select", "value")).textContent = select.selectedOptions[0].text;
    }
    if (filtersChanged && container.clientWidth) fit(selected.length ? selected : spots);
    filtersChanged = !container.clientWidth;
    renderMap();
    renderList();
  }

  function renderList() {
    const results = selected.filter((s) => !inView.checked || map.getBounds().contains(s.coordinates));
    $("spots-count").textContent = results.length;
    $("total-rider-count").textContent = results.reduce((n, s) => n + s.count, 0);
    list.innerHTML = results.map((s) => `<button type="button" class="spot-card" data-spot-id="${s.id}">
      <span class="kind kind-${s.kind}">${icon(s.icon)}</span>
      <span class="spot-summary">
        <strong class="spot-name">${html(s.name)}</strong>
        <span class="spot-meta">${s.area} · ${s.category}${s.distance == null ? "" : " · 直線 " + s.distance.toFixed(1) + " km"}</span>
        <span class="rider-count ${s.open ? "is-live" : ""}">${icon("group")}デモ <strong>${s.count}</strong>人${s.open ? "　交流OK " + s.open + "人" : s.count && !s.mine ? "　休憩中" : ""}${s.mine ? "　参加中" : ""}</span>
      </span>${icon("chevron")}</button>`).join("") ||
      '<div class="empty-posts"><strong>該当するスポットはありません</strong><p>エリアや検索条件を変えてみましょう。</p><button class="outline-button" type="button" id="clear-search">条件をリセット</button></div>';
    if ($("clear-search")) $("clear-search").onclick = reset;
    for (const button of list.querySelectorAll(".spot-card")) {
      button.onmouseenter = button.onfocus = () => highlight(button.dataset.spotId);
      button.onmouseleave = button.onblur = () => highlight(null);
    }
  }

  function highlight(id) {
    pins.eachLayer((marker) => marker.getElement()?.classList.remove("highlight"));
    markerById.get(id)?.classList.add("highlight");
  }

  // Merge nearby screen points, retaining the member IDs for list highlighting.
  function renderMap() {
    if (!map.getZoom()) return;
    pins.clearLayers();
    titles.clearLayers();
    markerById = new Map();
    const groups = [];
    const gap = map.getZoom() >= 12 ? 44 : container.clientWidth < 510 ? 47 : 68;
    for (const spot of selected) {
      const point = map.latLngToLayerPoint(spot.coordinates);
      let group = { point, items: [spot] };
      while (true) {
        const index = groups.findIndex((other) => other.point.distanceTo(group.point) < gap);
        if (index < 0) break;
        const [other] = groups.splice(index, 1);
        const items = group.items.concat(other.items);
        const center = group.point.multiplyBy(group.items.length).add(other.point.multiplyBy(other.items.length)).divideBy(items.length);
        group = { point: center, items };
      }
      groups.push(group);
    }

    const used = groups.map((g) => g.point);
    for (const [lat, lng, title] of labels) {
      const origin = map.latLngToLayerPoint([lat, lng]);
      const sea = title.includes("湾");
      const small = container.clientWidth < 510;
      const offsets = sea ? [0] : [0, -12, 12];
      const point = offsets.map((dy) => origin.add([0, dy])).find((pos) =>
        !used.some((p) => Math.hypot(pos.x - p.x, (pos.y - p.y) * 1.3) < (small ? 32 : 41)));
      if (!point) continue;
      used.push(point);
      L.marker(map.layerPointToLatLng(point), { interactive: false, keyboard: false, zIndexOffset: -2000,
        icon: L.divIcon({ className: sea ? "sea-label" : "town-label", html: title, iconSize: [82, 22] }),
      }).addTo(titles);
    }
    for (const { point, items } of groups) {
      const projected = map.layerPointToContainerPoint(point);
      const size = map.getSize();
      if (projected.x < 0 || projected.x > size.x || projected.y < 0 || projected.y > size.y) continue;
      const spot = items[0], cluster = items.length > 1;
      const open = items.some((s) => s.open);
      const name = cluster ? `${items.length}スポットを拡大` : spot.name + "の詳細";
      const button = document.createElement("button");
      button.type = "button";
      button.className = `map-marker ${cluster ? "cluster" : "single"} ${open ? "is-hot" : ""}`;
      button.setAttribute("aria-label", name + (open ? "、交流OK（デモ）" : ""));
      button.title = cluster ? name : spot.name;
      button.innerHTML = `<span class="marker-pin">${cluster ? items.length : icon(spot.icon)}</span>`;
      if (cluster) {
        button.onclick = () => {
          fit(items);
          $("map-surface").focus({ preventScroll: true });
        };
      } else {
        button.dataset.spotId = spot.id;
      }
      const clearBelow = !groups.some((g) => g.point !== point && Math.abs(g.point.x - point.x) < 100
        && g.point.y >= point.y - 9 && g.point.y < point.y + 84);
      if (!cluster && clearBelow && (map.getZoom() >= 12 || selected.length <= 3)) {
        const label = document.createElement("span");
        label.className = "pin-name";
        label.textContent = spot.name;
        button.append(label);
      }
      const marker = L.marker(map.layerPointToLatLng(point), {
        keyboard: false, interactive: false, zIndexOffset: open ? 500 : 0,
        icon: L.divIcon({ className: "pin-wrap", html: button, iconSize: [44, 44] }),
      }).addTo(pins);
      for (const item of items) markerById.set(item.id, marker.getElement());
      button.onmouseenter = button.onfocus = () => {
        for (const item of items) list.querySelector(`[data-spot-id="${item.id}"]`)?.classList.add("highlight");
      };
      button.onmouseleave = button.onblur = () => list.querySelectorAll(".highlight").forEach((n) => n.classList.remove("highlight"));
    }
    $("zoom-in").disabled = map.getZoom() >= map.getMaxZoom();
    $("zoom-out").disabled = map.getZoom() <= map.getMinZoom();
  }

  function search() {
    filtersChanged = true;
    list.scrollTop = 0;
    refresh();
  }
  function reset() {
    area.value = category.value = "all";
    query.value = "";
    inView.checked = false;
    parkingOnly.checked = false;
    available.setAttribute("aria-pressed", "false");
    search();
  }

  function locate() {
    const request = ++locating;
    const status = $("location-status");
    const fail = () => {
      if (request !== locating) return;
      near.disabled = false;
      status.textContent = "現在地を取得できません。位置情報の許可を確認するか、地名で検索してください。";
    };
    if (position) {
      position = null;
      if (dot) dot.remove();
      dot = null;
      near.innerHTML = icon("locate") + "現在地検索";
      status.textContent = "";
      sort.value = "live";
      sort.querySelector('[value="distance"]').disabled = true;
      return search();
    }
    if (!navigator.geolocation) return fail();
    status.textContent = "現在地を確認中…";
    near.disabled = true;
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (request !== locating) return;
      near.disabled = false;
      const { latitude, longitude, accuracy } = coords;
      if (![latitude, longitude, accuracy].every(Number.isFinite) || Math.abs(latitude) > 90 ||
          Math.abs(longitude) > 180 || accuracy < 0 || accuracy > 1500) return fail();
      position = { latitude, longitude };
      near.textContent = "現在地を消す";
      sort.querySelector('[value="distance"]').disabled = false;
      sort.value = "distance";
      inView.checked = false;
      refresh();
      list.scrollTop = 0;
      const here = [latitude, longitude];
      if (!L.latLngBounds([[35.10, 138.95], [35.69, 139.86]]).contains(here)) {
        status.textContent = "地図の対象範囲外です。現在地からの直線距離を一覧に表示します。";
        return;
      }
      status.textContent = `取得時の現在地（精度 約${Math.round(accuracy)}m）からの直線距離です。位置は保存しません。`;
      dot = L.marker(here, { keyboard: false, interactive: false, zIndexOffset: 1200,
        icon: L.divIcon({ className: "location-dot", html: '<span role="img" aria-label="取得時の現在地"></span>', iconSize: [18, 18] }),
      }).addTo(map);
      map.setView(here, 12);
    }, fail, { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
  }

  near.onclick = locate;
  area.onchange = category.onchange = parkingOnly.onchange = query.oninput = search;
  inView.onchange = renderList;
  sort.onchange = () => { list.scrollTop = 0; refresh(); };
  available.onclick = () => {
    available.setAttribute("aria-pressed", String(available.getAttribute("aria-pressed") !== "true"));
    search();
  };
  $("zoom-in").onclick = () => map.zoomIn();
  $("zoom-out").onclick = () => map.zoomOut();
  $("map-home").onclick = reset;
  expand.onclick = () => {
    if (full.open) return full.close();
    full.append(container);
    expand.setAttribute("aria-label", "地図を元に戻す");
    expand.setAttribute("aria-pressed", "true");
    full.showModal();
    expand.focus();
  };
  full.onclose = () => {
    document.querySelector(".discover-grid").prepend(container);
    expand.setAttribute("aria-label", "地図を広げる");
    expand.setAttribute("aria-pressed", "false");
    if (!$("view-discover").hidden) expand.focus({ preventScroll: true });
  };
  map.on("moveend", () => {
    renderMap();
    if (inView.checked) renderList();
  });
  new ResizeObserver(() => {
    if (!container.clientWidth) return;
    const oldSize = map.getSize();
    map.invalidateSize({ animate: false });
    if (filtersChanged || (oldSize.x > 510) !== (container.clientWidth > 510)) search();
  }).observe(container);
  refresh.highlight = highlight;
  refresh.center = (id) => {
    const spot = selected.find((s) => s.id === id);
    if (spot && container.clientWidth && !inView.checked) {
      map.setView(spot.coordinates, Math.max(map.getZoom(), 13), { animate: false });
    }
  };
  refresh.first = () => list.querySelector(".spot-card")?.dataset.spotId;
  refresh.reset = reset;
  return refresh;
}
