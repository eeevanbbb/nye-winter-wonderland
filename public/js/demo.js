// Fake "coloured-in" sheets for testing the pipeline and populating the scene during a dry run.
import { PAGE, BOX, NAME_BOX, MARKER, MARKER_DICT, SERIAL, markerIds, drawArtwork } from './templates.js';
import { homography } from './pipeline.js';

const PALETTE = ['#ff4d6d', '#ff9f1c', '#ffd60a', '#70e000', '#2ec4b6', '#3a86ff', '#8338ec', '#ff5dc8', '#00bbf9', '#f15bb5', '#fee440', '#9b5de5', '#06d6a0', '#ef476f'];
const NAMES = ['Maya', 'Jonah', 'Priya', 'Leo', 'Sophia', 'Theo', 'Ava', 'Sam', 'Noor', 'Eli', 'Rosa', 'Kenji', 'Zoe', 'Felix'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

function drawMarker(ctx, dict, id, cx, cy, size = MARKER.size) {
  const code = dict.codeList[id];
  const bits = dict.markSize - 2;
  const n = bits + 4; // generateSVG layout: 1 white, 1 black border, bits, 1 black, 1 white
  const cell = size / n;
  const x0 = cx - size / 2, y0 = cy - size / 2;
  ctx.fillStyle = '#fff'; ctx.fillRect(x0, y0, size, size);
  ctx.fillStyle = '#000'; ctx.fillRect(x0 + cell, y0 + cell, cell * (bits + 2), cell * (bits + 2));
  ctx.fillStyle = '#fff';
  for (let y = 0; y < bits; y++) for (let x = 0; x < bits; x++) {
    if (code[y * bits + x] === '1') ctx.fillRect(x0 + (x + 2) * cell, y0 + (y + 2) * cell, cell + 0.3, cell + 0.3);
  }
}

// Crayon-ish texture inside a shape layer.
function crayon(ctx, tpl, i, color) {
  const layer = tpl.layers[i];
  if (!layer.shape) return;
  ctx.save();
  ctx.clip(new Path2D(layer.shape));
  ctx.globalAlpha = 0.35;
  ctx.strokeStyle = color; ctx.lineCap = 'round';
  for (let k = 0; k < 60; k++) {
    ctx.lineWidth = 6 + Math.random() * 10;
    ctx.beginPath();
    const x = Math.random() * 700, y = Math.random() * 700;
    ctx.moveTo(x, y); ctx.lineTo(x + 80 + Math.random() * 120, y + (Math.random() - 0.5) * 60);
    ctx.stroke();
  }
  const style = Math.random();
  if (style < 0.35) { // dots
    ctx.globalAlpha = 0.9; ctx.fillStyle = pick(PALETTE);
    for (let k = 0; k < 40; k++) { ctx.beginPath(); ctx.arc(Math.random() * 700, Math.random() * 700, 8 + Math.random() * 10, 0, 7); ctx.fill(); }
  } else if (style < 0.6) { // stripes
    ctx.globalAlpha = 0.85; ctx.strokeStyle = pick(PALETTE); ctx.lineWidth = 14;
    for (let y = -700; y < 1400; y += 46) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(700, y + 300); ctx.stroke(); }
  }
  ctx.restore();
}

// Render a full coloured sheet (with markers) at `scale` pixels per page unit.
export function renderSheet(tpl, { scale = 2, name = pick(NAMES), dict = new AR.Dictionary(MARKER_DICT), serial = null } = {}) {
  const c = document.createElement('canvas');
  c.width = PAGE.w * scale; c.height = PAGE.h * scale;
  const ctx = c.getContext('2d');
  ctx.scale(scale, scale);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, PAGE.w, PAGE.h);
  const ids = markerIds(tpl.id);
  MARKER.centers.forEach(([x, y], k) => drawMarker(ctx, dict, ids[k], x, y));
  if (serial !== null) drawMarker(ctx, dict, SERIAL.base + serial, SERIAL.center[0], SERIAL.center[1], SERIAL.size);
  ctx.fillStyle = '#14213d'; ctx.font = '700 40px Avenir Next, Helvetica, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(tpl.title, 425, 78);

  ctx.save();
  ctx.translate(BOX.x, BOX.y);
  const fills = tpl.layers.map(() => (Math.random() < 0.12 ? null : pick(PALETTE)));
  drawArtwork(ctx, tpl, (i) => fills[i]);
  // Crayon texture, layered back-to-front so later shapes cover earlier ones like the real artwork.
  tpl.layers.forEach((l, i) => {
    if (l.shape) { if (fills[i]) crayon(ctx, tpl, i, pick(PALETTE)); }
  });
  ctx.strokeStyle = '#111'; ctx.lineWidth = 5;
  for (const l of tpl.layers) if (l.shape) ctx.stroke(new Path2D(l.shape));
  ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  for (const d of tpl.details) ctx.stroke(new Path2D(d));
  ctx.fillStyle = '#111';
  for (const [x, y, r] of tpl.dots) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
  ctx.restore();

  ctx.strokeStyle = '#bcc8da'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(NAME_BOX.x, NAME_BOX.y, NAME_BOX.w, NAME_BOX.h, 12); ctx.stroke();
  if (name) {
    ctx.fillStyle = '#1a1a1a'; ctx.font = '58px "Marker Felt", "Chalkboard SE", "Comic Sans MS", cursive';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(name, NAME_BOX.x + NAME_BOX.w / 2, NAME_BOX.y + NAME_BOX.h / 2 + 4);
  }
  return c;
}

// A perfectly flat "scan" of a sheet: marker positions are known exactly.
export const flatSheet = (canvas, tpl, scale) => ({
  template: tpl,
  points: MARKER.centers.map(([x, y], k) => ({ k, x: x * scale, y: y * scale })),
});

// Make a fake phone/webcam photo: perspective tilt, uneven warm lighting, noise, background clutter.
export function fakePhoto(sheet, { w = 1920, h = 1080, seed = Math.random() } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const bg = ctx.createLinearGradient(0, 0, w, h); bg.addColorStop(0, '#5b4a3c'); bg.addColorStop(1, '#2b2522');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  // True perspective: pick where the page corners land in the photo, then inverse-map every pixel.
  const ph = h * 0.92, pw = ph * (PAGE.w / PAGE.h), cx = w / 2 + (seed - 0.5) * 300, cy = h / 2;
  const j = () => (Math.random() - 0.5) * 70;
  const top = 0.86 + seed * 0.1; // the top edge is further from the camera
  const quad = [
    [cx - (pw * top) / 2 + j(), cy - ph / 2 + j()], [cx + (pw * top) / 2 + j(), cy - ph / 2 + j()],
    [cx + pw / 2 + j(), cy + ph / 2 + j()], [cx - pw / 2 + j(), cy + ph / 2 + j()],
  ];
  const H = homography(quad, [[0, 0], [sheet.width, 0], [sheet.width, sheet.height], [0, sheet.height]]);
  const sd = sheet.getContext('2d').getImageData(0, 0, sheet.width, sheet.height).data;
  const out = ctx.getImageData(0, 0, w, h), o = out.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dd = H[6] * x + H[7] * y + H[8];
    const sx = ((H[0] * x + H[1] * y + H[2]) / dd) | 0, sy = ((H[3] * x + H[4] * y + H[5]) / dd) | 0;
    if (sx < 0 || sy < 0 || sx >= sheet.width || sy >= sheet.height) continue;
    const si = (sy * sheet.width + sx) * 4, oi = (y * w + x) * 4;
    o[oi] = sd[si]; o[oi + 1] = sd[si + 1]; o[oi + 2] = sd[si + 2];
  }
  ctx.putImageData(out, 0, 0);
  // Warm, uneven lighting + vignette
  const light = ctx.createRadialGradient(w * 0.3, h * 0.2, 50, w * 0.5, h * 0.5, w * 0.8);
  light.addColorStop(0, 'rgba(255,240,210,0)'); light.addColorStop(1, 'rgba(40,25,10,0.45)');
  ctx.fillStyle = light; ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#f3dcc0'; ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
  const id = ctx.getImageData(0, 0, w, h);
  for (let i = 0; i < id.data.length; i += 4) { const n = (Math.random() - 0.5) * 18; id.data[i] += n; id.data[i + 1] += n; id.data[i + 2] += n; }
  ctx.putImageData(id, 0, 0);
  return c;
}
