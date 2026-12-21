import { heights } from "./elevation.js?v=e78c0224cc28";
import { geography } from "./geography.js?v=29f1d8518de4";

// Delta-encoded WGS84 lines, stored at 1e-5 degree precision. Project once
// to unit Web Mercator, then paint only features crossing the requested tile.
function project(path) {
  let i = 0, lat = 0, lng = 0;
  const points = [];
  const read = () => {
    let n = 0, shift = 0, b;
    do {
      b = path.charCodeAt(i++) - 63;
      n |= (b & 31) << shift;
      shift += 5;
    } while (b >= 32);
    return (n >>> 1) ^ -(n & 1);
  };
  let west = 1, north = 1, east = 0, south = 0;
  while (i < path.length) {
    lng += read();
    lat += read();
    const x = (319 + lng / 1e5) / 360;
    const y = (1 - Math.asinh(Math.tan((35 + lat / 1e5) * Math.PI / 180)) / Math.PI) / 2;
    west = Math.min(west, x);
    east = Math.max(east, x);
    north = Math.min(north, y);
    south = Math.max(south, y);
    points.push(x, y);
  }
  return { west, north, east, south, points };
}

const layers = Object.fromEntries(Object.entries(geography).map(([name, data]) => [name, data.map(project)]));
const paper = "#f6f3e9";
const water = "#a7dcea";

// Mapzen's elevation grid is sampled every 1/600 degree. Reproject it once
// for canvas tiles. The grid also supplies relief beyond the OSM extract.
const northY = (lat) => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2;
const top = northY(36), bottom = northY(34.8), left = (138.6 + 180) / 360;
function relief() {
  const grid = Uint8Array.from(atob(heights), (c) => c.charCodeAt(0));
  const canvas = document.createElement("canvas");
  canvas.width = 840;
  canvas.height = 880;
  const ctx = canvas.getContext("2d");
  const raster = ctx.createImageData(840, 880);
  for (let y = 0; y < 880; y++) {
    const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (top + y / 880 * (bottom - top))))) * 180 / Math.PI;
    const row = Math.min(719, Math.round((36 - lat) * 600));
    for (let x = 0; x < 840; x++) {
      const i = row * 840 + x;
      const offset = (y * 840 + x) * 4;
      const h = grid[i];
      if (h === 255) {
        if (lat < 35.112) raster.data.set([167, 220, 234, 255], offset);
        continue;
      }
      const tone = Math.min(1, Math.max(0, (h - 4) / 50));
      const slope = grid[i - 840] + grid[i - 1] - grid[i + 1] - grid[i + 840];
      const shade = Math.max(-31, Math.min(31, (slope || 0) * 1.5)) * tone;
      raster.data.set([246 - 72 * tone - shade, 243 - 33 * tone - shade, 233 - 55 * tone - shade, 255], offset);
    }
  }
  ctx.putImageData(raster, 0, 0);
  return canvas;
}

export function addBase(map) {
  const terrain = relief();
  const LocalTiles = L.GridLayer.extend({
    createTile({ x, y, z }) {
      const tile = document.createElement("canvas");
      const pixelRatio = Math.min(2, devicePixelRatio);
      tile.width = tile.height = 256 * pixelRatio;
      const ctx = tile.getContext("2d");
      ctx.scale(pixelRatio, pixelRatio);
      const size = 256 * 2 ** z;
      ctx.fillStyle = paper;
      ctx.fillRect(0, 0, 256, 256);
      ctx.drawImage(terrain, left * size - x * 256, top * size - y * 256, 1.4 * size / 360, (bottom - top) * size);
      ctx.lineCap = ctx.lineJoin = "round";
      const scale = Math.min(3, 2 ** ((z - 10) / 3));
      function paint(layer, color, width = 0, casing = null) {
        ctx.beginPath();
        for (const line of layers[layer]) {
          if (line.east * size < x * 256 - 8 || line.west * size > x * 256 + 264 ||
              line.south * size < y * 256 - 8 || line.north * size > y * 256 + 264) continue;
          const p = line.points;
          ctx.moveTo(p[0] * size - x * 256, p[1] * size - y * 256);
          for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i] * size - x * 256, p[i + 1] * size - y * 256);
        }
        if (!width) {
          ctx.fillStyle = color;
          ctx.fill();
          return;
        }
        if (casing) {
          ctx.strokeStyle = casing;
          ctx.lineWidth = width * scale + 1.1;
          ctx.stroke();
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = width * scale;
        ctx.stroke();
      }
      paint("sea", water);
      paint("islands", paper);
      paint("forest", "#93c89d55");
      paint("park", "#bddfbb");
      paint("river", "#a6d4e5", 1.4);
      paint("water", "#92cfe6");
      paint("tertiary", "#fff", 1.2, z >= 12 ? "#e1dfd6" : null);
      paint("secondary", "#fff", 1.8, "#e6e3d9");
      paint("primary", "#fff", 2, "#e1ddd2");
      paint("trunk", "#ffdc91", 1.8, "#fff");
      paint("motorway", "#fabb72", 2.4, "#fff");
      return tile;
    },
  });
  new LocalTiles({ keepBuffer: 1, noWrap: true }).addTo(map);
}
