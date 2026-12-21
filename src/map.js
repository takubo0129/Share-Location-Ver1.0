import { spots, getSpot, icon } from "./catalog.js";

export function setupMap(getCount, getLocation) {
  const map = document.getElementById("map");
  const surface = document.getElementById("map-surface");
  const plane = document.getElementById("map-plane");
  const list = document.getElementById("spot-list");
  const markers = document.getElementById("markers");
  const area = document.getElementById("area-select");
  const sort = document.getElementById("sort-select");
  const expand = document.getElementById("map-expand");
  const zoomIn = document.getElementById("zoom-in");
  const zoomOut = document.getElementById("zoom-out");
  const home = document.getElementById("map-home");
  const full = document.createElement("dialog");
  full.className = "expanded-map";
  full.setAttribute("aria-label", "広域マップ");
  document.body.append(full);

  let zoom = 1;
  let x = 0;
  let y = 0;
  let drag = null;

  function move(left, top, scale) {
    zoom = Math.max(1, Math.min(3, scale));
    x = Math.min(0, Math.max(1 - zoom, left));
    y = Math.min(0, Math.max(1 - zoom, top));
    plane.style.width = plane.style.height = zoom * 100 + "%";
    plane.style.transform = `translate(${x / zoom * 100}%,${y / zoom * 100}%)`;
    surface.classList.toggle("pannable", zoom > 1);
    zoomIn.disabled = zoom === 3;
    zoomOut.disabled = zoom === 1;
  }

  function focusSpot(spot, scale = 1.5) {
    move(0.5 - spot.x * scale / 100, 0.5 - spot.y * scale / 100, scale);
  }

  function scaleBy(delta) {
    const factor = (zoom + delta) / zoom;
    move(0.5 + (x - 0.5) * factor, 0.5 + (y - 0.5) * factor, zoom + delta);
  }

  zoomIn.onclick = () => scaleBy(0.5);
  zoomOut.onclick = () => scaleBy(-0.5);
  home.onclick = () => {
    area.value = "all";
    refresh();
    focusSpot(getLocation(), 2);
  };
  expand.onclick = () => {
    if (full.open) return full.close();
    full.append(map);
    expand.setAttribute("aria-label", "地図を元に戻す");
    expand.setAttribute("aria-pressed", "true");
    full.showModal();
    expand.focus();
  };
  full.onclose = () => {
    document.querySelector(".discover-grid").prepend(map);
    expand.setAttribute("aria-label", "地図を広げる");
    expand.setAttribute("aria-pressed", "false");
    if (!document.querySelector("#view-discover").hidden) expand.focus({ preventScroll: true });
  };

  surface.onpointerdown = (event) => {
    if (zoom === 1 || event.target.closest("button") || !event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, left: event.clientX, top: event.clientY, x, y };
    surface.setPointerCapture(event.pointerId);
  };
  surface.onpointermove = (event) => {
    if (drag?.id !== event.pointerId) return;
    move(drag.x + (event.clientX - drag.left) / surface.clientWidth,
      drag.y + (event.clientY - drag.top) / surface.clientHeight, zoom);
  };
  surface.onlostpointercapture = () => { drag = null; };
  surface.onfocusin = (event) => {
    const marker = event.target.closest(".map-marker");
    if (marker && zoom > 1 && marker.matches(":focus-visible")) focusSpot(getSpot(marker.dataset.spotId), zoom);
  };

  for (const spot of spots) {
    const marker = document.createElement("button");
    marker.className = "map-marker";
    marker.type = "button";
    marker.dataset.spotId = spot.id;
    marker.style.left = spot.x + "%";
    marker.style.top = spot.y + "%";
    marker.innerHTML = `<span class="marker-pin">${icon(spot.icon)}</span><span class="marker-label">${spot.name}</span>`;
    markers.append(marker);
  }

  function refresh() {
    const distance = (spot) => spot.distance[getLocation().id];
    const order = {
      distance: (a, b) => distance(a) - distance(b),
      live: (a, b) => getCount(b) - getCount(a) || distance(a) - distance(b),
      capacity: (a, b) => b.capacity - a.capacity,
    };
    const selected = spots.filter((spot) => area.value === "all" || area.value === spot.id).sort(order[sort.value]);
    document.getElementById("area-value").textContent = area.selectedOptions[0].text;
    document.getElementById("sort-value").textContent = sort.selectedOptions[0].text;
    document.getElementById("spots-count").textContent = selected.length;
    document.getElementById("total-rider-count").textContent = selected.reduce((n, spot) => n + getCount(spot), 0);
    const dot = document.getElementById("my-dot");
    dot.style.left = getLocation().x - 12 + "%";
    dot.style.top = getLocation().y - 4 + "%";
    dot.hidden = !selected.includes(getLocation());
    for (const marker of markers.children) {
      const spot = getSpot(marker.dataset.spotId);
      const count = getCount(spot);
      marker.hidden = !selected.includes(spot);
      marker.classList.toggle("is-hot", count > 0);
      marker.setAttribute("aria-label", `${spot.name}、現在${count}人。詳細を見る`);
    }
    list.innerHTML = selected.map((spot) => {
      const count = getCount(spot);
      return `<button class="spot-card" type="button" data-spot-id="${spot.id}">
        <img src="${spot.image}" alt="" width="112" height="104">
        <span class="spot-summary">
          <strong class="spot-name">${spot.name}</strong>
          <span class="spot-meta">${icon("pin")}${distance(spot).toFixed(1)} km <i></i>${spot.category}</span>
          <span class="rider-count ${count ? "is-live" : ""}">${icon("group")}${count ? "" : "現在"}<strong>${count}</strong>人${count ? " チェックイン中" : ""}</span>
        </span>
        ${icon("chevron")}
      </button>`;
    }).join("");
    for (const button of list.children) {
      const marker = markers.querySelector(`[data-spot-id="${button.dataset.spotId}"]`);
      button.onmouseenter = button.onfocus = () => marker.classList.add("highlight");
      button.onmouseleave = button.onblur = () => marker.classList.remove("highlight");
      marker.classList.remove("highlight");
      marker.onmouseenter = () => button.classList.add("highlight");
      marker.onmouseleave = () => button.classList.remove("highlight");
    }
  }
  area.onchange = () => {
    refresh();
    if (area.value === "all") move(0, 0, 1);
    else focusSpot(getSpot(area.value), 2);
  };
  sort.onchange = refresh;
  move(0, 0, 1);
  return refresh;
}
