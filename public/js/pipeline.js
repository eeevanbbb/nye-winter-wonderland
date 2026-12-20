// Scan pipeline: find the corner markers, flatten the page, fix the lighting, cut out the drawing.
// Runs in the browser on the scan station. Needs the classic js-aruco2 scripts loaded (global AR).
import { TEMPLATES, BOX, NAME_BOX, MARKER, MARKER_DICT, MARKER_BASE, SERIAL, OUT, drawMask } from './templates.js';

let detector;
export function getDetector() {
  if (!detector) detector = new AR.Detector({ dictionaryName: MARKER_DICT });
  return detector;
}

// Detect markers in a canvas (optionally downscaled for speed) and return the best sheet:
// { template, points: [{k, x, y}], markers } in full-resolution canvas pixels, or null.
export function detectSheet(canvas, maxWidth = 1280) {
  const scale = Math.min(1, maxWidth / canvas.width);
  let src = canvas;
  if (scale < 1) {
    src = document.createElement('canvas');
    src.width = Math.round(canvas.width * scale);
    src.height = Math.round(canvas.height * scale);
    src.getContext('2d').drawImage(canvas, 0, 0, src.width, src.height);
  }
  const ctx = src.getContext('2d', { willReadFrequently: true });
  const markers = getDetector().detect(ctx.getImageData(0, 0, src.width, src.height));
  const BY_ID = Object.fromEntries(TEMPLATES.map((tp) => [tp.id, tp]));
  const groups = new Map();
  let serial = null;
  for (const m of markers) {
    if (m.id >= SERIAL.base && m.id < SERIAL.base + SERIAL.count) { serial = m.id - SERIAL.base; continue; }
    const i = m.id - MARKER_BASE;
    const t = Math.floor(i / 4), k = i % 4;
    if (i < 0 || !BY_ID[t]) continue; // t is the template's permanent id (ids never get reused)
    const x = m.corners.reduce((a, c) => a + c.x, 0) / 4 / scale;
    const y = m.corners.reduce((a, c) => a + c.y, 0) / 4 / scale;
    const g = groups.get(t) || new Map();
    if (!g.has(k)) g.set(k, { k, x, y, corners: m.corners.map((c) => ({ x: c.x / scale, y: c.y / scale })) });
    groups.set(t, g);
  }
  let best = null;
  for (const [t, g] of groups) if (g.size >= 3 && (!best || g.size > best.points.length)) best = { template: BY_ID[t], points: [...g.values()] };
  return best ? { ...best, serial, all: markers.length } : { template: null, points: [], serial: null, all: markers.length };
}

// ------------------------------------------------------------------ geometry
function solve(A, b) { // Gaussian elimination with partial pivoting
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / A[c][c];
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r];
    for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k];
    x[r] = s / A[r][r];
  }
  return x;
}

// Homography (or affine for 3 points) mapping src[i] -> dst[i]. Returns [h0..h8].
export function homography(src, dst) {
  if (src.length === 3) {
    const A = [], b = [];
    src.forEach(([x, y], i) => {
      A.push([x, y, 1, 0, 0, 0]); b.push(dst[i][0]);
      A.push([0, 0, 0, x, y, 1]); b.push(dst[i][1]);
    });
    const h = solve(A, b);
    return [...h, 0, 0, 1];
  }
  // Least-squares DLT with h8 = 1 (normal equations)
  const M = Array.from({ length: 8 }, () => new Array(8).fill(0)), v = new Array(8).fill(0);
  src.forEach(([x, y], i) => {
    const [u, w] = dst[i];
    const rows = [[x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -w * x, -w * y, w]];
    for (const r of rows) for (let a = 0; a < 8; a++) { v[a] += r[a] * r[8]; for (let c = 0; c < 8; c++) M[a][c] += r[a] * r[c]; }
  });
  return [...solve(M, v), 1];
}
const apply = (h, x, y) => {
  const d = h[6] * x + h[7] * y + h[8];
  return [(h[0] * x + h[1] * y + h[2]) / d, (h[3] * x + h[4] * y + h[5]) / d];
};

// Warp a rectangle of page units into an output ImageData of w x h, bilinear sampling.
function warp(srcData, H, rect, w, h) {
  const out = new ImageData(w, h);
  const s = srcData.data, sw = srcData.width, sh = srcData.height, o = out.data;
  for (let oy = 0; oy < h; oy++) {
    const py = rect.y + ((oy + 0.5) / h) * rect.h;
    for (let ox = 0; ox < w; ox++) {
      const px = rect.x + ((ox + 0.5) / w) * rect.w;
      let [sx, sy] = apply(H, px, py);
      sx -= 0.5; sy -= 0.5;
      const x0 = Math.floor(sx), y0 = Math.floor(sy);
      const oi = (oy * w + ox) * 4;
      if (x0 < 0 || y0 < 0 || x0 >= sw - 1 || y0 >= sh - 1) { o[oi] = o[oi + 1] = o[oi + 2] = 255; o[oi + 3] = 255; continue; }
      const fx = sx - x0, fy = sy - y0;
      const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4;
      for (let c = 0; c < 3; c++) {
        o[oi + c] = (s[i00 + c] * (1 - fx) + s[i10 + c] * fx) * (1 - fy) + (s[i01 + c] * (1 - fx) + s[i11 + c] * fx) * fy;
      }
      o[oi + 3] = 255;
    }
  }
  return out;
}

// ------------------------------------------------------------------ main entry
// source: a canvas holding the full-resolution photo/frame. sheet: result of detectSheet.
export function processScan(source, sheet) {
  const tpl = sheet.template;
  const H = homography(
    sheet.points.map((p) => MARKER.centers[p.k]),
    sheet.points.map((p) => [p.x, p.y]),
  );
  const srcData = source.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, source.width, source.height);

  // 1) Flatten the drawing box.
  const N = OUT.size;
  const img = warp(srcData, H, { x: BOX.x, y: BOX.y, w: BOX.size, h: BOX.size }, N, N);

  // 2) Masks: the creature silhouette (kept) and a padded version (everything outside it is blank paper).
  const maskOf = (pad, blur) => {
    const c = document.createElement('canvas'); c.width = c.height = N;
    const x = c.getContext('2d', { willReadFrequently: true });
    if (blur) x.filter = `blur(${blur}px)`;
    x.scale(N / BOX.size, N / BOX.size);
    drawMask(x, tpl, pad);
    return x.getImageData(0, 0, N, N).data;
  };
  const inner = maskOf(-2, 0.8); // safely inside the printed outline
  const outer = maskOf(7, 0);    // generous: covers the outline even if alignment is a little off
  const keepOut = maskOf(22, 0);

  // 3) Model the paper's brightness across the sheet (uneven lighting) with a quadratic fit per channel,
  //    using bright samples from blank paper around the creature.
  const samples = [];
  const d = img.data;
  for (let y = 6; y < N - 6; y += 5) for (let x = 6; x < N - 6; x += 5) {
    const i = (y * N + x) * 4;
    if (keepOut[i + 3] > 0) continue;
    samples.push([x / N, y / N, d[i], d[i + 1], d[i + 2], d[i] + d[i + 1] + d[i + 2]]);
  }
  samples.sort((a, b) => b[5] - a[5]);
  const paper = samples.slice(0, Math.max(30, Math.floor(samples.length * 0.6)));
  const fit = paper.length >= 30 ? [2, 3, 4].map((ch) => fitQuadratic(paper, ch)) : null;
  const flat = paper.length ? [2, 3, 4].map((ch) => paper.reduce((a, s) => a + s[ch], 0) / paper.length) : [255, 255, 255];
  const paperAt = (u, v, ch) => (fit ? Math.max(60, evalQuadratic(fit[ch], u, v)) : flat[ch]);

  // 4) Normalise: paper -> white, find the ink black point, boost saturation for the projector.
  const lum = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4;
    for (let c = 0; c < 3; c++) d[i + c] = Math.min(255, (d[i + c] / paperAt(x / N, y / N, c)) * 250);
    lum[y * N + x] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  }
  const inside = [];
  for (let p = 0; p < N * N; p += 7) if (inner[p * 4 + 3] > 200) inside.push(lum[p]);
  inside.sort((a, b) => a - b);
  const black = Math.min(90, inside[Math.floor(inside.length * 0.01)] || 0);
  const SAT = 1.4;
  for (let p = 0; p < N * N; p++) {
    const i = p * 4;
    let r = (d[i] - black) / (250 - black), g = (d[i + 1] - black) / (250 - black), b = (d[i + 2] - black) / (250 - black);
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    r = l + (r - l) * SAT; g = l + (g - l) * SAT; b = l + (b - l) * SAT;
    // Uncoloured paper reads as soft snow rather than harsh white.
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    if (l > 0.8 && chroma < 0.12) { r *= 0.9; g *= 0.94; b *= 1.0; }
    // Alpha: everything inside the outline; in the edge band keep only real ink (drops paper fringe).
    let a = inner[i + 3];
    if (a < 255 && outer[i + 3] > 0) {
      const ink = Math.min(1, Math.max(0, (Math.max(1 - l, chroma * 1.2) - 0.18) * 3));
      a = Math.max(a, outer[i + 3] * ink);
    }
    d[i] = clamp255(r * 255); d[i + 1] = clamp255(g * 255); d[i + 2] = clamp255(b * 255);
    d[i + 3] = a;
  }
  const out = document.createElement('canvas'); out.width = out.height = N;
  out.getContext('2d').putImageData(img, 0, 0);

  // 5) The handwritten name: keep only the ink, as glowing white.
  const inset = 7;
  const nameImg = warp(srcData, H, { x: NAME_BOX.x + inset, y: NAME_BOX.y + inset, w: NAME_BOX.w - 2 * inset, h: NAME_BOX.h - 2 * inset }, OUT.nameW, OUT.nameH);
  const nd = nameImg.data, nl = new Float32Array(OUT.nameW * OUT.nameH);
  for (let p = 0; p < nl.length; p++) nl[p] = 0.299 * nd[p * 4] + 0.587 * nd[p * 4 + 1] + 0.114 * nd[p * 4 + 2];
  const sorted = Float32Array.from(nl).sort();
  const white = sorted[Math.floor(sorted.length * 0.85)] || 255;
  let inkPixels = 0;
  for (let p = 0; p < nl.length; p++) {
    const ink = Math.max(0, Math.min(1, ((white - nl[p]) / white - 0.22) * 2.6));
    if (ink > 0.5) inkPixels++;
    nd[p * 4] = nd[p * 4 + 1] = nd[p * 4 + 2] = 255;
    nd[p * 4 + 3] = ink * 255;
  }
  let name = null;
  if (inkPixels > nl.length * 0.004) {
    name = document.createElement('canvas'); name.width = OUT.nameW; name.height = OUT.nameH;
    name.getContext('2d').putImageData(nameImg, 0, 0);
  }

  // A small flattened copy of the whole page, for the keepsake gallery.
  const pageImg = warp(srcData, H, { x: 0, y: 0, w: 850, h: 1100 }, 425, 550);
  const page = document.createElement('canvas'); page.width = 425; page.height = 550;
  page.getContext('2d').putImageData(pageImg, 0, 0);

  return { template: tpl, image: out, name, page, serial: sheet.serial ?? null };
}

const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

// Least-squares fit of c = a + b u + c v + d u^2 + e v^2 + f u v
function fitQuadratic(samples, ch) {
  const M = Array.from({ length: 6 }, () => new Array(6).fill(0)), v = new Array(6).fill(0);
  for (const s of samples) {
    const [u, w] = s, f = [1, u, w, u * u, w * w, u * w];
    for (let a = 0; a < 6; a++) { v[a] += f[a] * s[ch]; for (let b = 0; b < 6; b++) M[a][b] += f[a] * f[b]; }
  }
  for (let a = 0; a < 6; a++) M[a][a] += 1e-3; // tiny ridge for stability
  return solve(M, v);
}
const evalQuadratic = (k, u, w) => k[0] + k[1] * u + k[2] * w + k[3] * u * u + k[4] * w * w + k[5] * u * w;

// Send a finished scan to the server.
export async function uploadScan(result, extra = {}) {
  const body = {
    template: result.template.key,
    image: result.image.toDataURL('image/png'),
    name: result.name ? result.name.toDataURL('image/png') : null,
    raw: result.page ? result.page.toDataURL('image/png') : null,
    serial: result.serial ?? null,
    ...extra,
  };
  const res = await fetch('/api/scan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`upload failed (${res.status})`);
  return res.json();
}
