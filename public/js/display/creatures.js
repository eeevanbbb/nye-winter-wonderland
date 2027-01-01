// Living drawings: each scan becomes a bendable mesh with a per-species rig and behaviour.
import * as THREE from 'three';
import { byKey, BIG_SHOULDER } from '../templates.js';
import { ORDER, HORIZON, pond, inPond, SLED_HILL, sledRidge } from './scene.js';

const SEG = 28;
const SEG_FOR = { deer: 64, bigfoot: 96, otter: 40 }; // finer meshes where parts are close together or thin
let SCENE = 'winter';
export const setSceneName = (n) => { SCENE = n; };
const angWrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const rand = (a, b) => a + Math.random() * (b - a);
const approach = (v, target, rate, dt) => v + (target - v) * (1 - Math.exp(-rate * dt));
const rot = (x, y, cx, cy, a) => {
  const s = Math.sin(a), c = Math.cos(a), dx = x - cx, dy = y - cy;
  return [cx + dx * c - dy * s, cy + dx * s + dy * c];
};

// ------------------------------------------------------------------ rigs (box coords, y down)
export const RIGS = {
  owl(x, y, p) {
    const dx = x - 350, ad = Math.abs(dx), sg = Math.sign(dx) || 1;
    if (ad > 95) {
      const ext = ad - 95;
      const e2 = ext * (1 - 0.7 * p.fold) * (1 - 0.18 * Math.abs(p.flap));
      x = 350 + sg * (95 + e2);
      y = y - p.flap * e2 * 0.8 * smooth(95, 220, ad) - p.fold * e2 * 0.15;
    }
    if (p.tilt && y < 340) [x, y] = rot(x, y, 350, 340, p.tilt * smooth(340, 250, y) * smooth(125, 95, ad));
    if (p.head) { // turning its head all the way round: the face narrows to a sliver and comes back
      const w = smooth(352, 322, y) * smooth(128, 98, Math.abs(x - 350));
      x = 350 + (x - 350) * lerp(1, Math.max(0.04, Math.abs(Math.cos(p.head))), w); // never mirrored, so no fold
    }
    return [x, y];
  },
  deer(x, y, p, tpl, part = PARTS.deer(x, y, tpl)) {
    // Each leg is its own piece of a "torn" mesh, so all four swing independently (and can pass each other).
    // A leg pivots at the hip and stays joined to the body: its swing fades in just below the belly.
    if (part > 0) {
      const leg = tpl.legs[part - 1], c = (leg.x0 + leg.x1) / 2, ph = p.walk + leg.phase;
      const a = p.walkAmt * 0.25 * Math.sin(ph) * smooth(DEER_BELLY, DEER_BELLY + 50, y);
      [x, y] = rot(x, y, c, DEER_BELLY - 12, a);
      y -= p.walkAmt * Math.max(0, Math.cos(ph)) * 9 * smooth(520, 610, y); // the swinging leg lifts its hoof
    }
    const w = smooth(470, 560, x) * (1 - smooth(330, 430, y));
    if (w > 0 && p.graze) [x, y] = rot(x, y, 505, 320, p.graze * 0.95 * w);
    if (x < 205 && y < 350) [x, y] = rot(x, y, 190, 336, p.tail * smooth(205, 160, x));
    return [x, y + p.bob];
  },
  penguin(x, y, p) {
    if (x > 462 && y > 240 && y < 500) [x, y] = rot(x, y, 476, 282, -p.flipper * 0.55 * smooth(462, 500, x));
    if (x < 238 && y > 240 && y < 500) [x, y] = rot(x, y, 224, 282, p.flipper * 0.55 * smooth(238, 200, x));
    if (y > 585) { const lift = x > 350 ? Math.max(0, p.foot) : Math.max(0, -p.foot); y -= lift * 16 * smooth(585, 625, y); }
    return rot(x, y, 350, 650, p.waddle);
  },
  goose(x, y, p) {
    const sy = 430; // shoulder line (box units)
    if (y < sy + 12) {
      const w = smooth(sy + 12, sy - 14, y), f = p.flapF ?? 1;
      y = lerp(y, sy + (y - sy) * f, w);
      x = lerp(x, 380 + (x - 380) * (0.85 + 0.15 * f), w);
    }
    if (x > 560) y += Math.sin(p.t * 2.4) * 3 * smooth(560, 640, x);
    return [x, y];
  },
  bigfoot(x, y, p, tpl, part = PARTS.bigfoot(x, y)) {
    // Each arm hangs from a round shoulder joint drawn over the body and turns about the joint's centre, so the
    // joint always covers itself and the arm stays whole at any angle. Legs hinge at the hips.
    const S = BIG_SHOULDER;
    if (part === 1) [x, y] = rot(x, y, S.x, S.y, p.armL || 0);
    else if (part === 2) [x, y] = rot(x, y, 700 - S.x, S.y, -(p.armR || 0));
    else if (part === 3) { [x, y] = rot(x, y, 312, 505, p.spread || 0); y -= p.liftL || 0; }
    else if (part === 4) { [x, y] = rot(x, y, 388, 505, -(p.spread || 0)); y -= p.liftR || 0; }
    return rot(x, y, 350, 652, p.rock || 0);
  },
  bear(x, y, p) {
    if (x < 445 && y < 272) { // scarf tail streams in the wind
      const w = smooth(440, 320, x) * smooth(270, 236, y);
      y += Math.sin(p.t * 15 + x * 0.06) * 12 * (p.wind || 0) * w;
      x -= 10 * (p.wind || 0) * w;
    }
    return [x, y];
  },
  otter(x, y, p) {
    // the rod pivots in the paws (the line itself is drawn live by the otter's behaviour)
    const a = p.rod || 0;
    if (a && x > 425) {
      const w = smooth(425, 455, x) * (x > 515 ? 1 : smooth(262, 300, y));
      if (w > 0) [x, y] = rot(x, y, 420, 392, a * w);
    }
    if (p.shake && y < 270 && x < 520) [x, y] = rot(x, y, 370, 280, p.shake * smooth(275, 240, y) * smooth(520, 490, x));
    return rot(x, y, 350, 625, p.lean || 0);
  },
  lantern(x, y, p) {
    if (y > 592) {
      const k = smooth(592, 612, y);
      x = 350 + (x - 350) * (1 + 0.1 * k * Math.sin(p.t * 13));
      y = 600 + (y - 600) * (1 + 0.14 * k * Math.sin(p.t * 9 + 1));
    }
    x = 350 + (x - 350) * (1 + 0.012 * Math.sin(p.t * 1.7));
    return rot(x, y, 350, 90, p.sway || 0);
  },
  snowflake(x, y, p) {
    const s = 1 + 0.025 * Math.sin(p.t * 1.3);
    return [350 + (x - 350) * s, 350 + (y - 350) * s];
  },
  skater(x, y, p) {
    if (x < 325 && y > 385) [x, y] = rot(x, y, 318, 402, p.leg * 0.25 * smooth(330, 295, x) * smooth(385, 415, y));
    if (x > 405 && y > 235 && y < 335) [x, y] = rot(x, y, 400, 272, p.arm * 0.3 * smooth(405, 440, x));
    if (x < 335 && y > 200 && y < 300) [x, y] = rot(x, y, 350, 268, -p.arm * 0.3 * smooth(335, 290, x));
    if (x < 360 && y > 228 && y < 290) y += Math.sin(p.t * 7 + x * 0.045) * 5 * smooth(360, 250, x);
    return [x, y];
  },
};

// ------------------------------------------------------------------ shared resources
let haloTex;
function haloTexture() {
  if (haloTex) return haloTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d').createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  const ctx = c.getContext('2d'); ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  haloTex = new THREE.CanvasTexture(c);
  return haloTex;
}

const CREATURE_MAT = {
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: /* glsl */`
    uniform sampler2D map; uniform float uOpacity, uGlow;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(map, vUv);
      gl_FragColor = vec4(c.rgb * (0.97 + uGlow), c.a * uOpacity);
    }`,
};

// Turn a canvas into a texture + a palette of the guest's colours (for halos and fireworks).
export function assetsFromCanvas(image, name) {
  const tex = new THREE.CanvasTexture(image);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const d = image.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, image.width, image.height).data;
  const colors = []; let sr = 0, sg = 0, sb = 0, n = 0;
  for (let k = 0; k < 4000 && colors.length < 300; k++) {
    const i = Math.floor(Math.random() * (d.length / 4)) * 4;
    if (d[i + 3] < 220) continue;
    const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (mx < 0.2) continue; // outline ink
    sr += r; sg += g; sb += b; n++;
    if (mx - mn > 0.18 || Math.random() < 0.15) colors.push([Math.min(1, r * 1.15), Math.min(1, g * 1.15), Math.min(1, b * 1.15)]);
  }
  if (colors.length < 8) colors.push([0.8, 0.9, 1], [0.6, 0.8, 1], [1, 1, 1]);
  const avg = n ? [sr / n, sg / n, sb / n] : [0.7, 0.8, 1];
  let nameTex = null;
  if (name) { nameTex = new THREE.CanvasTexture(name); nameTex.colorSpace = THREE.SRGBColorSpace; }
  return { tex, nameTex, colors, avg, nameAspect: name ? name.width / name.height : 5 };
}

export async function loadCanvas(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  c.getContext('2d').drawImage(img, 0, 0);
  return c;
}

// Creatures whose limbs swing far get a "torn" mesh: every triangle belongs to exactly one part and moves
// rigidly with it, so a raised arm doesn't drag a smear of body along with it.
const DEER_BELLY = 452; // below this, each leg is its own part
const BIG_ARM_INNER = [[226, 262], [226, 279], [217, 320], [211, 380], [204, 440], [198, 494], [198, 540]];
const bigArmInner = (y) => { // x of the inner edge of Bigfoot's left arm at height y
  for (let i = 1; i < BIG_ARM_INNER.length; i++) if (y <= BIG_ARM_INNER[i][1]) { const [x0, y0] = BIG_ARM_INNER[i - 1], [x1, y1] = BIG_ARM_INNER[i]; return x0 + ((x1 - x0) * (y - y0)) / (y1 - y0); }
  return 198;
};
const PART_RANK = { // draw order of each part number (lower first)
  bigfoot: [1, 2, 2, 0, 0], // legs behind the body, arms over it
  deer: [1, 0, 2, 0, 2],                                                  // far legs, body, near legs
};
const PARTS = {
  deer(x, y, tpl = byKey.deer) { // 0 body, 1..4 the legs in tpl.legs order
    if (y <= DEER_BELLY) return 0;
    const i = tpl.legs.findIndex((l) => x >= l.x0 && x < l.x1);
    return i + 1;
  },
  bigfoot(x, y) { // 0 body, 1 left arm, 2 right arm, 3 left leg, 4 right leg
    const S = BIG_SHOULDER, side = x < 350 ? -1 : 1, ax = side < 0 ? x : 700 - x;
    if (Math.hypot(ax - S.x, y - S.y) < S.r + 2.5 || (y > 262 && y < 540 && ax > 110 && ax < bigArmInner(y) + 3)) return side < 0 ? 1 : 2;
    if (y > 508 && x > 205 && x < 495) return x < 350 ? 3 : 4;
    return 0;
  },
};

// ------------------------------------------------------------------ props (party hat, ice hole, catches)
const propCache = {};
function propTexture(kind) {
  if (propCache[kind]) return propCache[kind];
  const c = document.createElement('canvas'), ctx = c.getContext('2d');
  ctx.lineJoin = ctx.lineCap = 'round';
  if (kind === 'hat') {
    c.width = 120; c.height = 170;
    ctx.beginPath(); ctx.moveTo(60, 18); ctx.lineTo(108, 160); ctx.quadraticCurveTo(60, 172, 12, 160); ctx.closePath();
    ctx.fillStyle = '#ff4fa3'; ctx.fill();
    ctx.save(); ctx.clip(); ctx.fillStyle = '#ffd84a';
    for (let k = 0; k < 6; k++) { ctx.save(); ctx.translate(60, 30 + k * 28); ctx.rotate(-0.4); ctx.fillRect(-80, 0, 160, 11); ctx.restore(); }
    ctx.restore();
    ctx.lineWidth = 5; ctx.strokeStyle = '#111'; ctx.stroke();
    ctx.beginPath(); ctx.arc(60, 18, 15, 0, TAU); ctx.fillStyle = '#7ef0ff'; ctx.fill(); ctx.stroke();
  } else if (kind === 'hole') {
    c.width = 220; c.height = 80;
    ctx.beginPath(); ctx.ellipse(110, 40, 104, 34, 0, 0, TAU); ctx.fillStyle = 'rgba(150,172,205,0.9)'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(110, 42, 84, 24, 0, 0, TAU); ctx.fillStyle = '#06142b'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(96, 38, 40, 7, -0.1, 0, TAU); ctx.fillStyle = 'rgba(90,140,200,0.3)'; ctx.fill();
  } else if (kind === 'line') {
    c.width = 4; c.height = 4; ctx.fillStyle = 'rgba(225,232,245,0.9)'; ctx.fillRect(0, 0, 4, 4);
  } else if (kind === 'fish') {
    c.width = 170; c.height = 90;
    ctx.beginPath(); ctx.moveTo(150, 45); ctx.bezierCurveTo(120, 5, 50, 5, 30, 45); ctx.bezierCurveTo(50, 85, 120, 85, 150, 45);
    ctx.moveTo(34, 45); ctx.lineTo(6, 18); ctx.lineTo(10, 45); ctx.lineTo(6, 72); ctx.closePath();
    const g = ctx.createLinearGradient(0, 10, 0, 80); g.addColorStop(0, '#ff9a3c'); g.addColorStop(1, '#ffe08a');
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = '#111'; ctx.stroke();
    ctx.beginPath(); ctx.arc(128, 38, 6, 0, TAU); ctx.fillStyle = '#111'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(108, 26); ctx.quadraticCurveTo(100, 45, 108, 64); ctx.stroke();
  } else if (kind === 'boot') {
    c.width = 140; c.height = 150;
    ctx.beginPath(); ctx.moveTo(30, 10); ctx.lineTo(80, 10); ctx.lineTo(82, 86); ctx.quadraticCurveTo(130, 92, 132, 124);
    ctx.lineTo(132, 138); ctx.lineTo(20, 138); ctx.lineTo(26, 86); ctx.closePath();
    ctx.fillStyle = '#8a5a35'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = '#111'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(20, 124); ctx.lineTo(132, 124); ctx.stroke();
    ctx.fillStyle = 'rgba(140,200,255,0.8)'; // dripping
    for (const [x, y] of [[40, 148], [96, 146]]) { ctx.beginPath(); ctx.arc(x, y - 4, 4, 0, TAU); ctx.fill(); }
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return (propCache[kind] = { tex, aspect: c.width / c.height });
}

// ------------------------------------------------------------------ habitat
export function depthScale(y) { return lerp(1.12, 0.58, clamp(y / HORIZON)); }

// Creatures that drift freely through the air (everywhere on the ceiling; in the sky above the meadow on the wall).
export const FREE_FLYERS = new Set(['goose', 'lantern', 'snowflake']);

// Penguins stay clear of the pond, including the strip in front of it (they're tall enough to cover the ice):
// they live beside it and on the meadow behind it, and walk round (never across) to get about.
const penguinBanned = (W, x, y) => { const P = pond(W); return Math.abs(x - P.cx) < P.rx * 1.08 && y < P.cy + P.ry * 1.15; };

export function randomSpot(key, W, side = 0) {
  if (key === 'penguin' && SCENE !== 'sky') {
    const P = pond(W), s = side || (Math.random() < 0.5 ? -1 : 1);
    if (Math.random() < 0.5) return { x: s < 0 ? rand(0.12 * W, P.cx - 40) : rand(P.cx + 40, 0.88 * W), y: rand(P.cy + P.ry * 1.25, 335) }; // behind the pond
    return { x: s < 0 ? rand(0.1 * W, P.cx - P.rx * 1.12) : rand(P.cx + P.rx * 1.12, 0.9 * W), y: rand(18, 290) };      // beside it
  }
  if (SCENE === 'sky') return { x: rand(0.1, 0.9) * W, y: rand(110, 890) };
  if (FREE_FLYERS.has(key)) return { x: rand(0.08, 0.92) * W, y: rand(540, 910) };
  if (key === 'otter') { const p = pond(W), a = rand(0, TAU), k = rand(0.5, 0.78); return { x: p.cx + Math.cos(a) * p.rx * k, y: p.cy + Math.sin(a) * p.ry * k }; }
  if (key === 'bear') { const x = rand(0.07, 0.15) * W; return { x, y: sledRidge(W, x) }; } // top of the sledding hill
  if (key === 'owl') return { x: rand(0.12, 0.88) * W, y: rand(560, 860) };
  if (key === 'skater') {
    const ang = rand(0, TAU), k = rand(0.45, 0.8), p = pond(W);
    return { x: p.cx + Math.cos(ang) * p.rx * k, y: p.cy + Math.sin(ang) * p.ry * k, ang, k };
  }
  for (let i = 0; i < 50; i++) {
    const x = rand(0.14, 0.86) * W;
    const y = key === 'deer' ? rand(250, 405) : rand(18, 290);
    if (!inPond(W, x, y, 1.12)) return { x, y };
  }
  return { x: W * 0.15, y: 60 };
}

// ------------------------------------------------------------------ creature
export class Creature {
  constructor(world, entry, assets) {
    this.world = world;
    this.entry = entry;
    this.id = entry.id;
    this.tpl = byKey[entry.template];
    this.key = this.tpl.key;
    Object.assign(this, assets); // tex, nameTex, colors, avg, nameAspect
    this.rig = RIGS[this.key];

    this.geo = new THREE.PlaneGeometry(1, 1, SEG_FOR[this.key] || SEG, SEG_FOR[this.key] || SEG);
    const partOf = PARTS[this.key];
    if (partOf) this.geo = this.geo.toNonIndexed();
    const uv = this.geo.attributes.uv.array;
    this.base = new Float32Array((uv.length / 2) * 2);
    for (let i = 0; i < uv.length / 2; i++) { this.base[i * 2] = uv[i * 2] * 700; this.base[i * 2 + 1] = (1 - uv[i * 2 + 1]) * 700; }
    if (partOf) { // each triangle goes wholly to the part its centre lies in
      const b = this.base;
      this.parts = new Uint8Array(b.length / 2);
      for (let t = 0; t < b.length / 6; t++) {
        const cx = (b[t * 6] + b[t * 6 + 2] + b[t * 6 + 4]) / 3, cy = (b[t * 6 + 1] + b[t * 6 + 3] + b[t * 6 + 5]) / 3;
        this.parts[t * 3] = this.parts[t * 3 + 1] = this.parts[t * 3 + 2] = partOf(cx, cy);
      }
      // Draw the parts in a fixed order (far limbs, then body, then near limbs), so a swinging limb passes
      // cleanly in front of or behind the rest instead of being cut up by the mesh's row order.
      const rank = PART_RANK[this.key] || [], nt = b.length / 6, order = [...Array(nt).keys()].sort((i, j) => (rank[this.parts[i * 3]] ?? 1) - (rank[this.parts[j * 3]] ?? 1) || i - j);
      const reorder = (arr, n) => { const out = new arr.constructor(arr.length); order.forEach((t, k) => out.set(arr.subarray(t * 3 * n, (t + 1) * 3 * n), k * 3 * n)); return out; };
      this.base = b.length ? reorder(b, 2) : b; this.parts = reorder(this.parts, 1);
      for (const name of Object.keys(this.geo.attributes)) { const at = this.geo.attributes[name]; at.array = reorder(at.array, at.itemSize); at.needsUpdate = true; }
    }
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.tex }, uOpacity: { value: 0 }, uGlow: { value: 0 } },
      ...CREATURE_MAT, transparent: true, depthTest: false, depthWrite: false,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.position.y = (this.tpl.ground - 350) / 700;
    this.mesh.frustumCulled = false;
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
      map: haloTexture(), color: new THREE.Color(...this.avg), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false,
    }));
    this.halo.position.y = this.mesh.position.y;
    this.halo.scale.set(1.5, 1.5, 1);
    this.root = new THREE.Group();
    this.root.add(this.halo, this.mesh);
    world.scene.add(this.root);

    if (this.nameTex) {
      this.nameMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.nameTex, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
      this.nameMesh.renderOrder = ORDER.arrival + 1;
      world.scene.add(this.nameMesh);
    }
    this.nameShow = 0; this.nameTarget = 0;

    this.pose = { t: rand(0, 100), flap: 0, flapPhase: rand(0, TAU), flapAmp: 1, fold: 0, tilt: 0, walk: rand(0, TAU), walkAmt: 0, graze: 0, tail: 0, bob: 0, flipper: 0, foot: 0, waddle: 0, leg: 0, arm: 0,
      armL: 0, armR: 0, liftL: 0, liftR: 0, rock: 0, spread: 0, rod: 0, wind: 0, shake: 0, lean: 0, wiggle: 0, sway: 0, head: 0 };
    this.x = 0; this.y = 0; this.size = this.tpl.world; this.sizeMul = 1;
    this.facing = Math.random() < 0.5 ? 1 : -1; this.fx = this.facing; this.spinX = 1; this.squash = 1; this.spread = 1;
    this.rotZ = 0; this.hop = 0;
    this.opacity = 0; this.opacityTarget = 1;
    this.glow = 0; this.haloAmt = 0.07;
    this.vx = 0; this.vy = 0;
    this.state = 'idle'; this.stateT = 0; this.timer = 0;
    this.trailT = 0;
    this.dead = false;
    this.sky = SCENE === 'sky';
    this.free = this.sky ? this.key !== 'owl' : FREE_FLYERS.has(this.key);
    this.depth = this.sky ? rand(0.72, 1.12) : rand(0.62, 0.86); // nearer creatures are bigger (and on the ceiling, drawn on top)
    this.seed = rand(0, 100);
    this.spin = rand(0.2, 0.45) * (Math.random() < 0.5 ? -1 : 1);
    this.followers = { '-1': null, '1': null };
    this.baseHalo = this.key === 'lantern' ? 0.22 : 0.07;
    if (this.key === 'lantern') this.halo.material.color.setRGB(1, 0.62, 0.28);
    this.props = {};
  }

  // A small extra sprite that belongs to this creature (party hat, ice hole, a catch).
  prop(kind, height) {
    if (this.props[kind]) return this.props[kind];
    const { tex, aspect } = propTexture(kind);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
    m.userData = { aspect, height };
    this.world.scene.add(m);
    return (this.props[kind] = m);
  }
  dropProp(kind) {
    const m = this.props[kind]; if (!m) return;
    this.world.scene.remove(m); m.geometry.dispose(); m.material.dispose(); delete this.props[kind];
  }
  placeProp(m, x, y, scale, rotZ = 0, opacity = 1, order = 0) {
    const h = m.userData.height * scale;
    m.scale.set(h * m.userData.aspect, h, 1); m.position.set(x, y, 0); m.rotation.z = rotZ;
    m.material.opacity = opacity * this.opacity; m.renderOrder = this.mesh.renderOrder + order;
  }

  // Where a point of the drawing (box units, after the rig bends it) is in the world right now.
  boxToWorld(bx, by, rigged = true) {
    if (rigged) [bx, by] = this.rig(bx, by, this.pose, this.tpl);
    const s = this.size * this.sizeMul, f = ['deer', 'skater', 'goose', 'bear', 'otter'].includes(this.key) ? this.fx : 1;
    const lx = ((bx - 350) / 700) * s * f, ly = ((this.tpl.ground - by) / 700) * s, c = Math.cos(this.rotZ), sn = Math.sin(this.rotZ);
    return { x: this.x + lx * c - ly * sn, y: this.y + this.hop + lx * sn + ly * c };
  }

  get W() { return this.world.W; }
  setState(s, timer = 0) { this.state = s; this.stateT = 0; this.timer = timer; }

  // Begin normal life at a habitat spot (after arrival, on load, or after the fireworks).
  startLife(spot = randomSpot(this.key, this.W)) {
    this.x = spot.x; this.y = spot.y;
    this.sizeMul = 1;
    this.opacityTarget = 1;
    this.haloAmt = this.baseHalo;
    if (this.free) {
      this.target = randomSpot(this.key, this.W);
      const a = rand(0, TAU);
      this.vx = Math.cos(a) * 40; this.vy = Math.sin(a) * 40;
      if (this.key === 'goose') { this.setState('fly'); this.joinFlock(); } else this.setState('drift');
      if (this.key === 'snowflake') this.startFall();
      this.updateSize();
      return;
    }
    this.rotZ = 0; this.hop = 0;
    if (this.key === 'bigfoot') { this.startCrossing(spot); this.updateSize(); return; }
    if (this.key === 'bear') { this.startSled(); this.updateSize(); return; }
    if (this.key === 'otter') { this.holePos = null; this.holeAmt = 0; this.facing = Math.sign(pond(this.W).cx - this.x) || 1; this.fx = this.facing; this.catches = 0; this.setState('fish', rand(3, 8)); this.updateSize(); return; }
    if (this.key === 'owl') { this.target = randomSpot('owl', this.W); this.setState('fly', rand(12, 35)); this.vx = rand(-60, 60); }
    else if (this.key === 'skater') {
      const p = pond(this.W);
      this.ang = spot.ang ?? Math.atan2((spot.y - p.cy) / p.ry, (spot.x - p.cx) / p.rx);
      this.k = this.kTarget = spot.k ?? 0.6;
      this.dir = Math.random() < 0.5 ? 1 : -1;
      this.setState('skate', rand(8, 20));
    } else { this.target = randomSpot(this.key, this.W, this.key === 'penguin' ? Math.sign(this.x - pond(this.W).cx) : 0); this.setState(this.key === 'deer' ? 'walk' : 'waddle'); }
    this.updateSize();
  }

  // Resting size at a habitat spot (used when an arrival shrinks into place).
  sizeAt(spot) {
    if (this.sky || this.free) return this.tpl.world * this.depth;
    if (this.key === 'owl') return this.tpl.world;
    if (this.key === 'bear') return this.tpl.world * depthScale(Math.min(spot.y, SLED_HILL.baseY));
    return this.tpl.world * depthScale(spot.y);
  }

  updateSize() {
    if (this.sky || this.free) { this.size = this.tpl.world * this.depth; return; }
    if (this.key === 'owl') this.size = this.tpl.world * (this.state === 'perch' ? 0.72 : 1);
    else if (this.key === 'bear') this.size = this.tpl.world * depthScale(Math.min(this.y, SLED_HILL.baseY)); // the hill is all at one depth
    else this.size = this.tpl.world * depthScale(this.y);
  }

  // fade: vanish in a sparkle within ~2 s (used by "clear") instead of walking/flying all the way off-screen.
  leave({ fade = false } = {}) {
    if (this.dead) return;
    if (fade && this.state !== 'gone' && this.state !== 'arrive') {
      this.opacityTarget = 0;
      this.world.particles.burst(this.x, this.y + this.size * 0.4, this.colors, 40, { speed: 110, life: 1.1, size: 6, grav: -15 });
    }
    if (this.state === 'away') { this.dispose(); return; }
    if (this.state === 'leave') return;
    if (this.state === 'arrive') { this.leaveAfterArrival = fade ? 'fade' : true; return; }
    if (this.state === 'gone') { this.dispose(); return; }
    this.releasePerch();
    if (this.key === 'skater') { this.setState('leave'); this.opacityTarget = 0; return; }
    this.leaveFlock();
    if (this.sky || this.free) { // fly out past the nearest edge
      const dx = this.x - this.W / 2, dy = this.y - 500, d = Math.hypot(dx, dy) || 1;
      this.target = { x: this.W / 2 + (dx / d) * this.W * 1.2, y: 500 + (dy / d) * this.W * 1.2 };
      this.setState('leave');
      return;
    }
    const side = this.x < this.W / 2 ? -1 : 1;
    this.target = this.key === 'owl' ? { x: this.x + side * 900, y: 1250 } : { x: side < 0 ? -250 : this.W + 250, y: this.y };
    this.setState('leave');
  }

  // An owl's next destination: the candidate spot furthest from where the other owls are heading.
  lonelySpot() {
    const others = this.world.creatures.filter((o) => o !== this && o.key === 'owl' && !o.dead && o.target);
    let best = null, bestD = -1;
    for (let i = 0; i < 6; i++) {
      const s = randomSpot('owl', this.W);
      const dmin = Math.min(Infinity, ...others.map((o) => Math.hypot(o.target.x - s.x, o.target.y - s.y), ...others.map((o) => Math.hypot(o.x - s.x, o.y - s.y))));
      if (dmin > bestD) { bestD = dmin; best = s; }
    }
    return best;
  }

  // Crowd control: wander off-screen for a while (lanterns recede into the distance; snowflakes just stay away after they melt), then come back.
  wanderOff() {
    if (this.dead || this.key === 'bigfoot') return false; // Bigfoot keeps his own (rare) schedule
    if (!['fly', 'perch', 'toPerch', 'walk', 'graze', 'look', 'waddle', 'idle', 'hop', 'skate', 'spin', 'drift', 'fall', 'sled', 'stopped', 'climb', 'rest', 'fish', 'bound'].includes(this.state)) return false;
    this.nameTarget = 0;
    if (this.key === 'snowflake') { this.roaming = true; return true; } // melts as usual, then stays away a while
    if (this.key === 'lantern') { this.roaming = true; this.setState('recede'); return true; }
    this.leave();
    this.roaming = true;
    return true;
  }

  goAway() {
    this.roaming = false; this.growing = false;
    this.releasePerch(); this.leaveFlock();
    this.opacity = 0; this.opacityTarget = 0; this.hop = 0;
    this.setState('away', rand(15, 40));
  }

  comeBack() {
    if (this.state !== 'away') return;
    const W = this.W, spot = randomSpot(this.key, W);
    this.startLife(spot);
    this.lastBack = this.pose.t;
    if (this.key === 'bigfoot') { // a rare sighting: stomp across from one side to the other
      const side = Math.random() < 0.5 ? -1 : 1, y = rand(130, 320);
      this.startCrossing({ x: side < 0 ? -200 : W + 200, y }, -side);
      this.opacity = 1; this.updateSize();
      return;
    }
    if (this.key === 'bear' || this.key === 'otter') { this.opacity = 0; return; } // fade in where they are
    if (this.key === 'snowflake') { this.startFall(true); return; }                                   // falls in from the top (or the distance)
    if (this.key === 'lantern') { this.sizeMul = 0.06; this.opacity = 0; this.growing = true; return; } // from the distance
    if (this.key === 'skater') { this.opacity = 0; return; }                                              // fades in on the ice
    const side = spot.x < W / 2 ? -1 : 1;
    let from;
    if (this.sky) { const a = Math.atan2(spot.y - 500, spot.x - W / 2); from = { x: W / 2 + Math.cos(a) * W * 0.7, y: 500 + Math.sin(a) * W * 0.7 }; }
    else if (this.key === 'owl') from = { x: side < 0 ? -200 : W + 200, y: rand(700, 950) };
    else from = { x: side < 0 ? -220 : W + 220, y: spot.y };
    this.x = from.x; this.y = from.y; this.target = { x: spot.x, y: spot.y };
    this.opacity = 1;
    this.updateSize();
  }

  launch() { // midnight: become a firework
    if (this.key === 'penguin') return this.party(); // the penguins are the midnight dancers
    if (this.key === 'bigfoot' && this.state === 'away') return; // Bigfoot keeps out of sight
    if (this.state === 'arrive' || this.state === 'leave' || this.dead) return;
    if (this.key === 'snowflake') { // even mid-melt or between falls
      if (this.state === 'wait' || this.state === 'melt') { const s = randomSpot('snowflake', this.W); this.x = s.x; this.y = s.y; this.opacity = 1; }
      this.squash = 1; this.spread = 1; this.sizeMul = 1; this.opacityTarget = 1;
    }
    this.releasePerch();
    this.setState('launch');
    this.leaveFlock();
    this.vy = 40; this.burstY = this.sky ? this.y + rand(120, 260) : rand(640, 900);
  }

  respawn() {
    if (this.state !== 'gone') return;
    this.opacity = 0;
    this.startLife();
    this.world.particles.burst(this.x, this.y + this.size * 0.3, this.colors, 60, { speed: 120, life: 1.2, size: 6, grav: 20 });
  }

  showName(seconds = 6) { if (this.nameMesh) { this.nameTarget = 1; this.nameUntil = this.pose.t + seconds; } }

  releasePerch() { if (this.perch) { this.perch.taken = null; this.perch = null; } }

  // -------------------------------------------------------------- per-frame
  update(dt) {
    const p = this.pose;
    p.t += dt; this.stateT += dt; this.timer -= dt;

    if (this.state === 'launch') this.doLaunch(dt);
    else if (this.state === 'gone' || this.state === 'away') { this.opacity = 0; }
    else if (this.state === 'arrive') this.animateInPlace(dt);
    else this[this.key](dt);
    if (!this.sky && !this.free && this.key !== 'owl' && !['launch', 'gone', 'away', 'arrive'].includes(this.state)) this.avoidHoles();
    if (['launch', 'gone', 'away', 'arrive'].includes(this.state)) {
      for (const m of Object.values(this.props)) m.material.opacity *= Math.exp(-dt * 6);
      if (this.props.line) this.props.line.material.opacity = 0;
    }

    if (this.state === 'leave') {
      const off = this.x < -300 || this.x > this.W + 300 || this.y > 1250 || this.y < -300;
      if (off || (this.opacityTarget === 0 && this.opacity < 0.01)) { if (this.roaming) this.goAway(); else this.dispose(); }
    }

    if (this.state !== 'gone' && this.state !== 'away') this.opacity = approach(this.opacity, this.opacityTarget, 2.5, dt);
    this.fx = approach(this.fx, this.facing, 7, dt);
    if (this.nameUntil && p.t > this.nameUntil) { this.nameTarget = 0; this.nameUntil = 0; }
    this.nameShow = approach(this.nameShow, this.nameTarget, 3, dt);
    this.applyTransform();
    this.deform();
  }

  applyTransform() {
    const s = this.size * this.sizeMul;
    const flip = ['deer', 'skater', 'goose', 'bear', 'otter'].includes(this.key) ? this.fx : 1;
    this.root.position.set(this.x, this.y + this.hop, 0);
    this.root.scale.set(s * flip * this.spinX * this.spread || 0.0001, s * this.squash, 1);
    this.root.rotation.z = this.rotZ;
    this.mat.uniforms.uOpacity.value = this.opacity;
    this.mat.uniforms.uGlow.value = this.glow;
    this.halo.material.opacity = this.haloAmt * this.opacity * (this.key === 'lantern' ? 0.8 + 0.4 * Math.sin(this.pose.t * 2.1 + this.seed) : 1);
    let order;
    if (this.state === 'arrive') order = ORDER.arrival;
    else if (this.sky) order = ORDER.ground + this.depth * 300 + (this.state === 'launch' ? 400 : 0);
    else if (this.key === 'owl' || this.free || this.state === 'launch') order = this.state === 'perch' ? ORDER.perched : ORDER.flying;
    else order = ORDER.ground + (500 - this.y);
    this.mesh.renderOrder = order; this.halo.renderOrder = order - 0.5;
    if (this.nameMesh) {
      const show = this.nameShow * this.opacity;
      this.nameMesh.visible = show > 0.01 && this.state !== 'arrive';
      const w = Math.max(160, s * 0.9), h = w / this.nameAspect;
      this.nameMesh.scale.set(w, h, 1);
      const top = this.key === 'owl' ? this.y + s * 0.95 : this.y + s * 0.92;
      this.nameMesh.position.set(this.x, top + h * 0.3, 0);
      this.nameMesh.material.opacity = show;
    }
  }

  deform() {
    const pos = this.geo.attributes.position.array, b = this.base, p = this.pose, tpl = this.tpl;
    for (let i = 0, n = b.length / 2; i < n; i++) {
      const [x, y] = this.parts ? this.rig(b[i * 2], b[i * 2 + 1], p, tpl, this.parts[i]) : this.rig(b[i * 2], b[i * 2 + 1], p, tpl);
      pos[i * 3] = x / 700 - 0.5;
      pos[i * 3 + 1] = 0.5 - y / 700;
    }
    this.geo.attributes.position.needsUpdate = true;
  }

  // Shared walking movement; returns true on arrival.
  // Nobody walks (or skates) over an otter's ice-fishing hole: anyone who'd step onto one is nudged around it.
  avoidHoles() {
    if (this.key === 'penguin' && this.state !== 'leave' && penguinBanned(this.W, this.x, this.y)) { // step back out to the nearer side
      const P = pond(this.W); this.x = P.cx + Math.sign(this.x - P.cx || 1) * P.rx * 1.08;
    }
    if ((this.key === 'penguin' || this.key === 'bear') && this.state !== 'leave') { // penguins and bears keep off the ice
      const P = pond(this.W), g = 1.1, dx = (this.x - P.cx) / (P.rx * g), dy = (this.y - P.cy) / (P.ry * g), d = Math.hypot(dx, dy);
      if (d < 1) { const a = Math.atan2(dy, dx); this.x = P.cx + Math.cos(a) * P.rx * g; this.y = P.cy + Math.sin(a) * P.ry * g; }
    }
    for (const o of this.world.creatures) {
      if (o === this || o.key !== 'otter' || o.dead || !o.holePos || (o.holeAmt || 0) < 0.1) continue;
      const h = o.size * 0.16, rx = h * 1.375 + this.size * 0.14, ry = h * 0.5 + this.size * 0.06; // hole half-size + clearance for feet
      const dx = (this.x - o.holePos.x) / rx, dy = (this.y - o.holePos.y) / ry, d = Math.hypot(dx, dy);
      if (d >= 1) continue;
      const a = d > 1e-3 ? Math.atan2(dy, dx) : Math.PI / 2;
      this.x = o.holePos.x + Math.cos(a) * rx; this.y = o.holePos.y + Math.sin(a) * ry;
      if (this.key === 'skater') this.kTarget = clamp(this.k + (Math.hypot(this.x - pond(this.W).cx, (this.y - pond(this.W).cy) * 1.5) > Math.hypot(o.holePos.x - pond(this.W).cx, (o.holePos.y - pond(this.W).cy) * 1.5) ? 0.12 : -0.12), 0.35, 0.88);
    }
  }

  moveToward(tx, ty, speed, dt) {
    const dx = tx - this.x, dy = ty - this.y, d = Math.hypot(dx, dy);
    if (d < 4) return true;
    const step = Math.min(d, speed * dt);
    this.x += (dx / d) * step; this.y += (dy / d) * step;
    if (Math.abs(dx) > 6) this.facing = Math.sign(dx);
    return false;
  }

  // Showing off at the arrival portal.
  animateInPlace(dt) {
    const p = this.pose;
    this.rotZ = 0; this.hop = 0; this.spinX = 1;
    if (this.key === 'owl') { p.flapPhase += dt * TAU * 1.1; p.flap = Math.sin(p.flapPhase) * 0.8; p.fold = 0; }
    if (this.key === 'deer') { p.walk += dt * TAU * 1.1; p.walkAmt = 0.8; p.graze = 0; p.bob = Math.sin(p.walk * 2) * 3; p.tail = Math.sin(p.t * 9) * 0.3; }
    if (this.key === 'penguin') { const ph = p.t * TAU * 1.6; p.waddle = Math.sin(ph) * 0.1; p.foot = Math.sin(ph); p.flipper = 0.45 + 0.45 * Math.sin(p.t * TAU * 2.2); }
    if (this.key === 'skater') { p.leg = 0.6 + 0.4 * Math.sin(p.t * 1.6); p.arm = Math.sin(p.t * 1.3) * 0.7; }
    if (this.key === 'goose') { p.flapPhase += dt * TAU * 1.2; p.flapF = 0.6 + 0.4 * Math.sin(p.flapPhase); }
    if (this.key === 'lantern') { p.sway = Math.sin(p.t * 0.9) * 0.06; }
    if (this.key === 'bigfoot') { p.armR = 2.3 + 0.35 * Math.sin(p.t * 8); p.armL = 0.08; p.rock = Math.sin(p.t * 2) * 0.03; p.liftL = p.liftR = 0; }
    if (this.key === 'bear') { p.wind = 0.8; this.hop = Math.abs(Math.sin(p.t * 3)) * 4; }
    if (this.key === 'otter') { p.rod = Math.sin(p.t * 2) * 0.06; p.lean = Math.sin(p.t * 1.5) * 0.04; }
  }

  doLaunch(dt) {
    this.vy += 520 * dt;
    this.y += this.vy * dt;
    this.rotZ += dt * 4;
    this.sizeMul = approach(this.sizeMul, 0.35, 1.5, dt);
    this.glow = approach(this.glow, 0.8, 2, dt);
    this.hop = 0;
    const c = this.colors[Math.floor(Math.random() * this.colors.length)];
    for (let k = 0; k < 3; k++) this.world.particles.spawn(this.x + rand(-8, 8), this.y, rand(-25, 25), -60, c[0], c[1], c[2], { life: 0.7, size: 7, drag: 2 });
    if (this.y + this.size * this.sizeMul * 0.4 > this.burstY) {
      const cy = this.y + this.size * this.sizeMul * 0.4;
      this.world.particles.burst(this.x, cy, this.colors, 420, { speed: 330, life: 2.4, size: 9, grav: -70, drag: 1.3, twinkle: 1 });
      this.world.particles.burst(this.x, cy, [[1, 1, 1]], 40, { speed: 90, life: 0.7, size: 16, grav: 0 });
      this.world.ring.fire(this.x, cy, 600, this.avg);
      this.setState('gone');
      this.opacity = 0; this.glow = 0; this.rotZ = 0; this.sizeMul = 1;
    }
  }

  dispose() {
    this.dead = true;
    for (const k of Object.keys(this.props)) this.dropProp(k);
    this.releasePerch();
    this.world.scene.remove(this.root);
    this.geo.dispose(); this.mat.dispose(); this.tex.dispose(); this.halo.geometry.dispose(); this.halo.material.dispose();
    if (this.nameMesh) { this.world.scene.remove(this.nameMesh); this.nameMesh.geometry.dispose(); this.nameMesh.material.dispose(); this.nameTex.dispose(); }
  }

  // -------------------------------------------------------------- species behaviour
  owl(dt) {
    const p = this.pose, W = this.W;
    // Very occasionally, an owl turns its head all the way round.
    if (this.headIn === undefined) this.headIn = rand(60, 240);
    this.headIn -= dt;
    if (this.headIn < 0 && !p.head && this.opacity > 0.9) { this.headT = 0; p.head = 1e-4; this.headIn = rand(90, 300); }
    if (p.head) { this.headT += dt; const u = clamp(this.headT / 1.8); p.head = TAU * u * u * (3 - 2 * u); if (u >= 1) p.head = 0; }
    if (this.state === 'perch') {
      p.fold = approach(p.fold, 1, 3, dt);
      p.flap = approach(p.flap, 0, 4, dt);
      p.tilt = Math.sin(p.t * 0.6) > 0.6 ? Math.sin(p.t * 1.7) * 0.25 : approach(p.tilt, 0, 3, dt);
      this.rotZ = approach(this.rotZ, 0, 3, dt);
      this.x = approach(this.x, this.perch.x, 6, dt); this.y = approach(this.y, this.perch.y, 6, dt);
      this.size = approach(this.size, this.tpl.world * 0.72, 3, dt);
      if (this.timer < 0) { this.releasePerch(); this.target = randomSpot('owl', W); this.vy = 120; this.setState('fly', rand(15, 40)); }
      return;
    }
    // flying (fly / toPerch / leave)
    const target = this.state === 'toPerch' ? this.perch : this.target;
    const dx = target.x - this.x, dy = target.y - this.y, d = Math.hypot(dx, dy) || 1;
    const max = this.state === 'leave' ? 220 : 150;
    const speed = this.state === 'toPerch' ? Math.min(max, 30 + d * 1.2) : max;
    let ax = (dx / d) * speed - this.vx, ay = (dy / d) * speed - this.vy;
    // Owls are solitary: steer away from any other flying owl that gets close (only geese fly together).
    if (this.state === 'fly') {
      for (const o of this.world.creatures) {
        if (o === this || o.key !== 'owl' || o.dead || o.state === 'perch' || o.state === 'away') continue;
        const ox = this.x - o.x, oy = this.y - o.y, od = Math.hypot(ox, oy) || 1, near = (this.size + o.size) * 1.1;
        if (od < near) { const push = 260 * (1 - od / near); ax += (ox / od) * push; ay += (oy / od) * push; }
      }
    }
    this.vx += ax * Math.min(1, dt * 1.1); this.vy += ay * Math.min(1, dt * 1.1);
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.size = approach(this.size, this.tpl.world * (this.sky ? this.depth : 1), 2, dt);
    p.fold = approach(p.fold, 0, 4, dt);
    p.tilt = approach(p.tilt, 0, 3, dt);
    if (Math.random() < dt * 0.15) this.gliding = !this.gliding;
    const climbing = this.vy > 30 || this.state !== 'fly';
    p.flapAmp = approach(p.flapAmp, this.gliding && !climbing ? 0.12 : 0.95, 2, dt);
    p.flapPhase += dt * TAU * (this.gliding ? 1.2 : 2.1);
    p.flap = Math.sin(p.flapPhase) * p.flapAmp;
    this.rotZ = approach(this.rotZ, clamp(-this.vx / 150, -1, 1) * 0.22, 3, dt);
    this.hop = Math.sin(p.flapPhase - 0.8) * 4 * p.flapAmp;

    if (this.state === 'fly') {
      if (d < 70) this.target = this.lonelySpot();
      if (this.timer < 0) {
        const free = this.world.backdrop.perches.filter((q) => !q.taken);
        if (free.length && Math.random() < 0.7) {
          this.perch = free[Math.floor(Math.random() * free.length)];
          this.perch.taken = this;
          this.setState('toPerch');
        } else this.timer = rand(10, 25);
      }
    } else if (this.state === 'toPerch' && d < 6) {
      this.vx = this.vy = 0; this.hop = 0;
      this.setState('perch', rand(14, 32));
    }
  }

  deer(dt) {
    const p = this.pose;
    const walking = this.state === 'walk' || this.state === 'leave';
    p.walkAmt = approach(p.walkAmt, walking ? 1 : 0, 4, dt);
    if (walking) p.walk += dt * TAU * (this.state === 'leave' ? 1.7 : 1.25);
    p.bob = Math.sin(p.walk * 2) * 2.5 * p.walkAmt;
    const grazeTarget = this.state === 'graze' && this.timer > 1.2 ? 1 : 0;
    p.graze = approach(p.graze, grazeTarget, 1.6, dt);
    p.tail = Math.sin(p.t * 3) > 0.92 ? Math.sin(p.t * 30) * 0.35 : approach(p.tail, 0, 5, dt);
    this.rotZ = 0;

    if (walking) {
      const speed = 42 * depthScale(this.y) * (this.state === 'leave' ? 1.6 : 1);
      if (this.moveToward(this.target.x, this.target.y, speed, dt) && this.state === 'walk') {
        if (Math.random() < 0.65) this.setState('graze', rand(4, 9)); else this.setState('look', rand(2, 4));
      }
      this.updateSize();
    } else if (this.timer < 0) {
      this.target = randomSpot('deer', this.W);
      if (Math.abs(this.target.x - this.x) > this.W * 0.45) this.target.x = this.x + (this.target.x - this.x) * 0.4;
      this.setState('walk');
    }
  }

  party() { // midnight: party hat on, dance until the fireworks are over
    if (this.dead || ['arrive', 'leave', 'away', 'gone'].includes(this.state)) return;
    this.rotZ = 0; this.spinX = 1;
    this.setState('party', 62);
  }

  penguin(dt) {
    const p = this.pose;
    const walking = this.state === 'waddle' || this.state === 'leave';
    if (this.props.hat && this.state !== 'party') { const m = this.props.hat; m.material.opacity *= 0.95; if (m.material.opacity < 0.02) this.dropProp('hat'); }
    if (this.state === 'party') { // sway, stamp, flap, hop on the beat, and now and then a twirl
      const ds = depthScale(this.y), b = p.t * 6 + this.seed;
      p.waddle = Math.sin(b) * 0.2; p.foot = Math.sin(b);
      p.flipper = 0.55 + 0.45 * Math.sin(b * 2);
      this.hop = Math.abs(Math.sin(b)) * 14 * ds;
      const tw = (this.stateT + this.seed) % 7; // a twirl every seven seconds
      this.spinX = tw < 1.2 ? Math.cos(smooth(0, 1.2, tw) * TAU) : 1;
      const hat = this.prop('hat', 0.3), top = this.boxToWorld(350, 92);
      this.placeProp(hat, top.x, top.y + this.size * 0.09, this.size * (tw < 1.2 ? Math.abs(this.spinX) * 0.6 + 0.4 : 1), -p.waddle, Math.min(1, this.stateT * 2), 1);
      if (Math.random() < dt * 2) { const c = this.colors[Math.floor(Math.random() * this.colors.length)]; this.world.particles.spawn(top.x + rand(-30, 30), top.y + 30, rand(-40, 40), rand(60, 140), c[0], c[1], c[2], { life: 1.2, size: 6 }); }
      if (this.timer < 0) { this.hop = 0; this.spinX = 1; p.flipper = 0; this.setState('idle', rand(1, 3)); }
      return;
    }
    if (walking) {
      p.walk += dt * TAU * 2.1;
      p.waddle = Math.sin(p.walk) * 0.11; p.foot = Math.sin(p.walk);
      p.flipper = approach(p.flipper, 0.15 + 0.08 * Math.sin(p.walk * 2), 5, dt);
      const speed = 30 * depthScale(this.y) * (this.state === 'leave' ? 1.8 : 1);
      if (this.moveToward(this.target.x, this.target.y, speed, dt) && this.state === 'waddle') {
        this.setState(Math.random() < 0.35 ? 'hop' : 'idle', Math.random() < 0.35 ? 1.8 : rand(2, 6));
      }
      this.updateSize();
      this.hop = 0;
    } else if (this.state === 'hop') {
      const ph = (this.stateT / 0.6) % 1;
      this.hop = Math.sin(ph * Math.PI) * 30 * depthScale(this.y);
      p.flipper = 0.6 + 0.4 * Math.sin(p.t * TAU * 4);
      p.waddle = approach(p.waddle, 0, 6, dt); p.foot = 0;
      if (this.timer < 0) { this.hop = 0; this.setState('idle', rand(1, 3)); }
    } else { // idle
      p.waddle = approach(p.waddle, Math.sin(p.t * 1.3) * 0.04, 4, dt);
      p.foot = approach(p.foot, 0, 6, dt);
      p.flipper = Math.sin(p.t * 0.5) > 0.8 ? 0.4 + 0.4 * Math.sin(p.t * TAU * 3) : approach(p.flipper, 0, 4, dt);
      this.hop = 0;
      if (this.timer < 0) { this.target = randomSpot('penguin', this.W, Math.sign(this.x - pond(this.W).cx)); this.setState('waddle'); }
    }
  }

  // -------------------------------------------------------------- Bigfoot: rarely seen, stomps across
  startCrossing(spot, dir) {
    this.x = spot.x; this.y = spot.y;
    if (!dir) dir = spot.x < this.W / 2 ? 1 : -1; // head for the far side
    this.target = { x: dir > 0 ? this.W + 260 : -260, y: clamp(spot.y + rand(-60, 60), 120, 330) };
    this.eventX = this.W * rand(0.3, 0.7);
    this.didEvent = false;
    this.setState('stomp');
  }


  bigfoot(dt) {
    const p = this.pose, st = this.state;
    const step = () => {
      const prev = Math.sin(p.walk);
      p.walk += dt * TAU * (st === 'leave' ? 1.3 : 0.95);
      const sw = Math.sin(p.walk);
      p.liftL = Math.max(0, sw) * 26; p.liftR = Math.max(0, -sw) * 26;
      p.rock = sw * 0.07; p.armL = 0.08 + 0.14 * sw; p.armR = 0.08 - 0.14 * sw; p.spread = 0; // arms swing with the stride
      if (Math.sign(prev) !== Math.sign(sw)) { // a heavy footfall
        const f = this.boxToWorld(sw > 0 ? 410 : 290, 650);
        this.world.particles.burst(f.x, f.y, [[0.92, 0.96, 1]], 14, { speed: 60, life: 0.7, size: 6, grav: 60 });
      }
    };
    if (st === 'stomp' || st === 'leave') {
      step();
      this.rotZ = approach(this.rotZ, 0, 6, dt);
      this.moveToward(this.target.x, this.target.y, 52 * depthScale(this.y) * (st === 'leave' ? 1.6 : 1), dt);
      this.updateSize();
      if (st === 'stomp' && !this.didEvent && Math.abs(this.x - this.eventX) < 20) {
        this.didEvent = true;
        if (Math.random() < 0.5) { this.angelDir = Math.random() < 0.5 ? 1 : -1; this.setState('angel'); }
        else this.setState('wave', 3.6);
      }
      if (this.x < -240 || this.x > this.W + 240) {
        if (st === 'leave') { if (this.roaming) this.goAway(); else this.dispose(); return; }
        this.goAway(); this.timer = rand(90, 200); // and off he goes, until the next sighting
      }
    } else if (st === 'wave') { // stops, looks right at everyone, waves
      p.liftL = approach(p.liftL, 0, 8, dt); p.liftR = approach(p.liftR, 0, 8, dt);
      p.armR = approach(p.armR, 2.3 + 0.38 * Math.sin(p.t * 9), 8, dt); p.armL = approach(p.armL, 0.08, 4, dt);
      p.rock = Math.sin(p.t * 2.2) * 0.03;
      if (this.timer < 0) this.setState('stomp');
    } else if (st === 'angel') { // flops over and makes a snow angel
      const T = this.stateT, lieAngle = this.angelDir * Math.PI / 2;
      p.liftL = p.liftR = 0; p.rock = 0;
      if (T < 0.6) this.rotZ = lieAngle * smooth(0, 0.6, T);
      else if (T < 5.2) {
        if (!this.landed) { this.landed = true; const c = this.boxToWorld(350, 380); this.world.particles.burst(c.x, c.y, [[0.92, 0.96, 1]], 90, { speed: 160, life: 1.2, size: 8, grav: 80 }); }
        const sw = 0.5 + 0.5 * Math.sin((T - 0.6) * 5);
        p.armL = p.armR = 0.3 + 1.8 * sw; p.spread = 0.08 + 0.32 * sw;
        this.rotZ = lieAngle;
      } else if (T < 6) { this.rotZ = lieAngle * (1 - smooth(5.2, 6, T)); p.armL = approach(p.armL, 0.1, 6, dt); p.armR = approach(p.armR, 0.1, 6, dt); p.spread = approach(p.spread, 0, 6, dt); }
      else {
        this.landed = false; this.rotZ = 0;
        const c = this.boxToWorld(350, 300); this.world.particles.burst(c.x, c.y, [[0.92, 0.96, 1]], 40, { speed: 90, life: 0.9, size: 6, grav: 60 }); // brushes off
        this.setState('stomp');
      }
    } else this.setState('stomp');
  }

  // -------------------------------------------------------------- Polar bear: sled down, wipe out, climb up
  startSled() {
    if (this.state !== 'climb') { const top = randomSpot('bear', this.W); this.x = top.x; this.y = top.y; }
    this.facing = 1; this.fx = 1; // the slope runs down to the right
    this.stopX = this.W * SLED_HILL.foot + rand(60, 220); // how far it skids across the meadow before wiping out
    this.willWipe = Math.random() < 0.4; // only some runs end in a wipe-out; the rest skid to a stop
    this.speed = 20;
    this.setState('sled');
  }

  // Height and angle of the ground under the bear (the hill, then the flat meadow below it).
  groundAt(x) {
    const y = sledRidge(this.W, x), y2 = sledRidge(this.W, x + 4);
    return { y, ang: Math.atan2(y2 - y, 4) };
  }

  bear(dt) {
    const p = this.pose, st = this.state;
    const ds = depthScale(SLED_HILL.baseY);
    if (st === 'sled') { // whoosh down the slope, then skid across the meadow
      const g = this.groundAt(this.x);
      const flat = this.x > this.W * SLED_HILL.foot;
      this.speed = clamp(this.speed + (-Math.sin(g.ang) * 420 - (flat && !this.willWipe ? 260 : 40)) * dt, flat && !this.willWipe ? 0 : 30, 340);
      p.wind = Math.min(1, this.speed / 180);
      this.x += this.speed * ds * Math.cos(g.ang) * dt;
      this.y = this.groundAt(this.x).y;
      this.rotZ = approach(this.rotZ, g.ang, 8, dt); // lie along the slope
      this.hop = Math.abs(Math.sin(p.t * 11)) * 3 * p.wind;
      const tail = this.boxToWorld(120, 590);
      for (let k = 0; k < 2; k++) this.world.particles.spawn(tail.x, tail.y, -rand(20, 90), rand(20, 90), 0.92, 0.96, 1, { life: 0.8, size: rand(4, 8), grav: 120 });
      if (this.willWipe && this.x >= this.stopX) { this.vx = this.speed * 0.5 * ds; this.flipFrom = this.rotZ; this.setState('wipe'); }
      else if (!this.willWipe && flat && this.speed < 12) { this.hop = 0; this.setState('stopped', rand(1, 2)); } // a clean run
    } else if (st === 'wipe') { // catches an edge: a forward flip, and a face-plant in the snow
      const u = Math.min(1, this.stateT / 0.95), e = u * u * (3 - 2 * u);
      this.x += this.vx * dt * (1 - u);
      this.rotZ = lerp(this.flipFrom, -(TAU + 0.55), e);
      this.hop = Math.sin(u * Math.PI) * 70 * ds;
      if (u >= 1) {
        this.hop = 0; this.rotZ = -0.55; // the same pose, minus the full turn
        const c = this.boxToWorld(560, 560, false);
        this.world.particles.burst(c.x, c.y, [[0.94, 0.97, 1]], 150, { speed: 210, life: 1.4, size: 9, grav: 90, drag: 1.5 });
        this.setState('dazed', 2.6);
      }
    } else if (st === 'dazed') { // nose in the snow, seeing stars
      p.wind = 0;
      if (Math.random() < dt * 5) { const h = this.boxToWorld(560, 240, false); const a = rand(0, TAU); this.world.particles.spawn(h.x + Math.cos(a) * 30, h.y + 30, -Math.sin(a) * 40, Math.cos(a) * 20, 1, 0.9, 0.3, { life: 0.8, size: 8 }); }
      if (this.timer < 0) {
        this.rotZ = approach(this.rotZ, 0, 5, dt); this.hop = Math.abs(Math.sin(this.stateT * 6)) * 10 * ds;
        if (Math.abs(this.rotZ) < 0.03) { this.rotZ = 0; this.hop = 0; this.target = randomSpot('bear', this.W); this.facing = -1; this.setState('climb'); }
      }
    } else if (st === 'stopped') { // nailed it: a moment to enjoy that, then back up the hill
      p.wind = approach(p.wind, 0, 3, dt); this.rotZ = approach(this.rotZ, 0, 5, dt);
      this.hop = this.stateT < 0.5 ? Math.sin(this.stateT / 0.5 * Math.PI) * 12 * ds : 0; // a little bounce of pride
      if (this.timer < 0) { this.hop = 0; this.target = randomSpot('bear', this.W); this.facing = -1; this.setState('climb'); }
    } else if (st === 'climb') { // trudge back up the hill, dragging the sled
      p.wind = 0;
      const g = this.groundAt(this.x);
      const sp = 34 * ds * (0.55 + 0.45 * Math.cos(g.ang) ** 2); // slower on the steep part
      this.x = Math.max(this.target.x, this.x - sp * dt);
      this.y = this.groundAt(this.x).y;
      this.rotZ = approach(this.rotZ, g.ang + 0.08, 4, dt); // leaning into the climb
      this.hop = Math.abs(Math.sin(p.t * 4.5)) * 7 * ds;
      if (this.x <= this.target.x + 0.5) { this.hop = 0; this.setState('rest', rand(1.2, 3)); }
    } else if (st === 'leave') {
      p.wind = 0;
      this.moveToward(this.target.x, this.target.y, 60 * ds, dt);
      this.rotZ = approach(this.rotZ, 0, 3, dt);
      this.hop = Math.abs(Math.sin(p.t * 4.5)) * 7 * ds;
    } else if (st === 'rest') { // catch its breath at the top, then go again
      this.rotZ = approach(this.rotZ, this.groundAt(this.x).ang * 0.5, 4, dt); this.hop = 0;
      if (this.timer < 0) this.startSled();
    } else this.startSled();
    this.updateSize();
  }

  // -------------------------------------------------------------- Ice-fishing otter
  otter(dt) {
    const p = this.pose, st = this.state, ds = depthScale(this.y);
    const fishing = ['fish', 'bite', 'reel', 'happy', 'grumpy'].includes(st);
    // the hole in the ice under the end of the line
    const hole = this.prop('hole', 0.16);
    this.holeAmt = approach(this.holeAmt || 0, fishing ? 1 : 0, 3, dt);
    // cut where the line goes in when fishing starts; it then stays put on the ice (it doesn't hop with the otter)
    if (!this.holePos || (fishing && this.holeAmt < 0.05)) { const at = this.boxToWorld(640, 628, false); this.holePos = { x: at.x, y: at.y - this.hop }; }
    const hp = this.holePos;
    this.placeProp(hole, hp.x, hp.y - this.size * 0.01, this.size, 0, this.holeAmt, -1);
    // the fishing line, from the rod tip down into the hole (swings free while bounding)
    const tip = this.boxToWorld(640, 214), end = fishing ? { x: hp.x + Math.sin(p.t * 25) * (p.wiggle || 0) * 0.15, y: hp.y } : { x: tip.x, y: tip.y - this.size * 0.25 };
    const line = this.prop('line', 1), dx = end.x - tip.x, dy = end.y - tip.y, len = Math.hypot(dx, dy) || 1;
    line.scale.set(Math.max(1.2, this.size * 0.006), len, 1); line.position.set((tip.x + end.x) / 2, (tip.y + end.y) / 2, 0);
    line.rotation.z = Math.atan2(dy, dx) - Math.PI / 2; line.material.opacity = this.opacity; line.renderOrder = this.mesh.renderOrder + 1;

    if (st === 'fish') {
      p.rod = Math.sin(p.t * 1.4) * 0.025; p.wiggle = 0; p.shake = 0; this.hop = 0;
      p.lean = Math.sin(p.t * 0.9) * 0.02;
      if (this.timer < 0) {
        if (this.catches >= 3 && Math.random() < 0.5) { this.target = randomSpot('otter', this.W); this.setState('bound'); this.catches = 0; }
        else this.setState('bite', rand(1, 1.8));
      }
    } else if (st === 'bite') { // something's nibbling
      p.rod = 0.05 + Math.sin(p.t * 32) * 0.06; p.wiggle = 18;
      if (this.timer < 0) {
        this.catchKind = Math.random() < 0.7 ? 'fish' : 'boot';
        this.catchFrom = { ...hp };
        this.setState('reel');
      }
    } else if (st === 'reel') { // yank! the catch flies out of the hole and over the otter's head
      p.rod = approach(p.rod, -0.5, 10, dt); p.wiggle = 0;
      const u = Math.min(1, this.stateT / 0.9), head = this.boxToWorld(380, 40, false);
      const c = this.prop(this.catchKind, this.catchKind === 'fish' ? 0.2 : 0.2);
      const x = lerp(this.catchFrom.x, head.x, u), y = lerp(this.catchFrom.y, head.y, u) + Math.sin(u * Math.PI) * 90 * ds;
      this.placeProp(c, x, y, this.size, u * TAU * this.facing * -1, 1, 2);
      if (u === 1) { this.catches++; this.setState(this.catchKind === 'fish' ? 'happy' : 'grumpy', this.catchKind === 'fish' ? 1.8 : 2.2); }
    } else if (st === 'happy') { // hops for joy, then gobbles the fish
      p.rod = approach(p.rod, 0, 4, dt);
      this.hop = Math.abs(Math.sin(this.stateT * 7)) * 22 * ds;
      const c = this.props.fish, head = this.boxToWorld(400, 60, false);
      if (c) this.placeProp(c, head.x, head.y, this.size * (1 - smooth(1.2, 1.8, this.stateT)), Math.sin(p.t * 20) * 0.4, 1, 2);
      if (this.timer < 0) {
        this.hop = 0; this.dropProp('fish');
        const m = this.boxToWorld(470, 230, false); this.world.particles.burst(m.x, m.y, [[1, 0.75, 0.3], [1, 1, 1]], 30, { speed: 90, life: 0.8, size: 6 });
        this.setState('fish', rand(5, 12));
      }
    } else if (st === 'grumpy') { // a boot. shakes its head and tosses it over its shoulder
      p.rod = approach(p.rod, 0, 4, dt);
      p.shake = this.stateT < 1 ? Math.sin(this.stateT * 22) * 0.14 : approach(p.shake, 0, 8, dt);
      const c = this.props.boot, head = this.boxToWorld(380, 40, false);
      if (c) {
        const u = smooth(1, 2.1, this.stateT), back = this.boxToWorld(-150, 630, false);
        this.placeProp(c, lerp(head.x, back.x, u), lerp(head.y, back.y, u) + Math.sin(u * Math.PI) * 80 * ds, this.size, u * 4, 1, 2);
      }
      if (this.timer < 0) {
        if (c) { const b = this.boxToWorld(-150, 630, false); this.world.particles.burst(b.x, b.y, [[0.92, 0.96, 1]], 25, { speed: 70, life: 0.7, size: 6, grav: 60 }); }
        this.dropProp('boot'); p.shake = 0;
        this.setState('fish', rand(5, 12));
      }
    } else if (st === 'bound' || st === 'leave') { // lollop across the ice to a new spot
      p.rod = approach(p.rod, -0.3, 4, dt); p.wiggle = 0;
      p.walk += dt * TAU * 2.2;
      this.hop = Math.abs(Math.sin(p.walk)) * 20 * ds;
      p.lean = 0.15 * this.facing * -1;
      if (this.moveToward(this.target.x, this.target.y, (st === 'leave' ? 120 : 70) * ds, dt) && st === 'bound') {
        this.hop = 0; p.lean = 0; this.facing = Math.sign(pond(this.W).cx - this.x) || 1;
        this.setState('fish', rand(4, 9));
      }
    } else this.setState('fish', rand(3, 8));
    this.updateSize();
  }

  // Gentle wandering steering used by lanterns and snowflakes (and anything leaving the sky).
  drift(dt, speed) {
    if (this.state !== 'leave' && (!this.target || Math.hypot(this.target.x - this.x, this.target.y - this.y) < 60)) this.target = randomSpot(this.key, this.W);
    const dx = this.target.x - this.x, dy = this.target.y - this.y, d = Math.hypot(dx, dy) || 1;
    const sp = this.state === 'leave' ? speed * 4 : speed;
    this.vx += ((dx / d) * sp - this.vx) * Math.min(1, dt * 0.35);
    this.vy += ((dy / d) * sp - this.vy) * Math.min(1, dt * 0.35);
    this.x += this.vx * dt; this.y += this.vy * dt;
  }

  lantern(dt) {
    const p = this.pose;
    p.sway = Math.sin(p.t * 0.8 + this.seed) * 0.07;
    this.glow = 0.03 + 0.03 * Math.sin(p.t * 2.1 + this.seed);
    this.rotZ = approach(this.rotZ, 0, 2, dt);
    if (this.distance(dt)) return;
    this.drift(dt, 20 * this.depth * Math.max(0.15, this.sizeMul));
  }

  // Snowflakes fall: on the wall, from the top of the sky to the meadow, where they settle and melt; on the
  // ceiling (looking up), from far away towards you until they drift past. Then a new fall begins.
  startFall(fromTop = false) {
    this.squash = 1; this.spread = 1; this.opacityTarget = 1; this.rotZ = rand(0, TAU);
    this.spin = rand(0.2, 0.45) * (Math.random() < 0.5 ? -1 : 1);
    if (this.sky) {
      if (fromTop) { this.sizeMul = 0.12; this.opacity = 0; }
      else if (this.opacity < 0.5) this.sizeMul = rand(0.25, 1.1); // not on screen yet: start somewhere along the fall, so flakes don't move in step
    } else {
      this.landY = rand(50, 400);
      this.depth = depthScale(this.landY) * 0.8; this.updateSize();
      this.fallSpeed = rand(28, 45) * this.depth;
      if (fromTop) { this.x = rand(0.06, 0.94) * this.W; this.y = 1000 + this.size * 0.6; this.opacity = 1; }
      this.vx = rand(-12, 12);
    }
    this.setState('fall');
  }

  snowflake(dt) {
    const st = this.state, s = this.size * this.sizeMul;
    if (st === 'wait') { // between falls
      this.opacity = 0;
      if (this.timer < 0) { if (this.roaming) this.goAway(); else this.startFall(true); }
      return;
    }
    if (this.sky) {
      this.rotZ += this.spin * dt;
      this.sizeMul *= Math.exp(dt * 0.07);
      if (this.sizeMul > 1.3) this.opacityTarget = 0; // drifting past you
      if (this.sizeMul > 1.3 && this.opacity < 0.02) { this.setState('wait', rand(2, 8)); return; }
      this.drift(dt, 28 * this.depth * Math.max(0.2, this.sizeMul));
      return;
    }
    if (st === 'fall') {
      this.rotZ += this.spin * dt;
      this.vx += (Math.sin(this.pose.t * 0.7 + this.seed) * 22 - this.vx) * Math.min(1, dt * 0.8); // flutter side to side
      this.x += this.vx * dt;
      this.y -= this.fallSpeed * dt;
      if (this.y - s * 0.42 <= this.landY) { // touchdown
        this.y = this.landY + s * 0.42;
        this.meltFrom = this.rotZ;
        this.meltTo = Math.round(this.rotZ / (Math.PI / 3)) * (Math.PI / 3); // settles flat on a point
        this.world.particles.burst(this.x, this.landY + 4, [[1, 1, 1], [0.85, 0.92, 1]], 12, { speed: 45, life: 0.7, size: 4, grav: -40 });
        this.setState('melt');
      }
      return;
    }
    if (st === 'melt') {
      const u = this.stateT;
      this.rotZ = u < 0.8 ? lerp(this.meltFrom, this.meltTo, smooth(0, 0.8, u)) : 0; // a sixth of a turn looks identical, so 0 once settled (keeps the slump level)
      const m = smooth(1.2, 7, u); // slowly slumps into a little puddle, then is gone
      this.squash = lerp(1, 0.16, m);
      this.spread = lerp(1, 1.3, m);
      this.y = this.landY + s * 0.42 * this.squash;
      this.glow = 0.1 * m;
      if (u > 5.5) this.opacityTarget = 0;
      if (u > 5.5 && this.opacity < 0.02) { this.glow = 0; this.squash = 1; this.spread = 1; this.setState('wait', rand(2, 9)); }
    }
  }

  // Receding into the distance (crowd control) and drifting back in.
  distance(dt) {
    if (this.state === 'recede') { // shrink away into the distance, then vanish
      this.sizeMul = approach(this.sizeMul, 0.04, 0.3, dt);
      if (this.sizeMul < 0.14) this.opacityTarget = 0;
      if (this.sizeMul < 0.1 && this.opacity < 0.02) { this.goAway(); return true; }
    } else if (this.growing) { // drifting back in from far away
      this.sizeMul = approach(this.sizeMul, 1, 0.3, dt);
      if (this.sizeMul > 0.98) { this.sizeMul = 1; this.growing = false; }
    }
  }

  // V formations: each goose follows a leader, offset behind and to one side.
  joinFlock() {
    this.leaveFlock();
    const depthOf = (g) => { let n = 0; while (g.leader && n < 10) { g = g.leader; n++; } return n; };
    const geese = this.world.creatures.filter((g) => g !== this && g.key === 'goose' && !g.dead && g.state === 'fly');
    for (const g of geese.sort(() => Math.random() - 0.5)) {
      if (depthOf(g) >= 3) continue;
      const sides = g.leader ? [g.side] : [-1, 1];
      const side = sides.find((sd) => !g.followers[sd]);
      if (side === undefined) continue;
      this.leader = g; this.side = side; g.followers[side] = this;
      return;
    }
  }
  leaveFlock() {
    if (this.leader) { if (this.leader.followers[this.side] === this) this.leader.followers[this.side] = null; this.leader = null; }
  }

  goose(dt) {
    const p = this.pose;
    if (Math.random() < dt * 0.1) this.gliding = !this.gliding;
    p.flapAmp = approach(p.flapAmp, this.gliding ? 0.25 : 1, 2, dt);
    p.flapPhase += dt * TAU * (this.gliding ? 1.1 : 2.2);
    p.flapF = 0.6 + 0.4 * Math.sin(p.flapPhase) * p.flapAmp;
    const L = this.leader;
    if (L && (L.dead || L.state !== 'fly')) this.leaveFlock();
    let dvx, dvy;
    if (this.state === 'leave') {
      const dx = this.target.x - this.x, dy = this.target.y - this.y, d = Math.hypot(dx, dy) || 1;
      dvx = (dx / d) * 220; dvy = (dy / d) * 220;
    } else if (this.leader) {
      const h = this.leader.heading ?? 0, back = this.size * 0.7, lat = this.size * 0.5 * this.side;
      const tx = this.leader.x - Math.cos(h) * back - Math.sin(h) * lat;
      const ty = this.leader.y - Math.sin(h) * back + Math.cos(h) * lat;
      dvx = this.leader.vx + (tx - this.x) * 1.6; dvy = this.leader.vy + (ty - this.y) * 1.6;
      const sp = Math.hypot(dvx, dvy); if (sp > 220) { dvx *= 220 / sp; dvy *= 220 / sp; }
    } else {
      if (!this.target || Math.hypot(this.target.x - this.x, this.target.y - this.y) < 90) this.target = randomSpot('goose', this.W);
      const dx = this.target.x - this.x, dy = this.target.y - this.y, d = Math.hypot(dx, dy) || 1;
      dvx = (dx / d) * 105; dvy = (dy / d) * 105;
    }
    const k = Math.min(1, dt * (this.leader ? 3 : 0.8));
    this.vx += (dvx - this.vx) * k; this.vy += (dvy - this.vy) * k;
    this.x += this.vx * dt; this.y += this.vy * dt;
    if (Math.hypot(this.vx, this.vy) > 8) this.heading = Math.atan2(this.vy, this.vx);
    const h = this.heading ?? 0;
    this.facing = Math.cos(h) >= 0 ? 1 : -1;
    const want = this.facing > 0 ? h : angWrap(h - Math.PI);
    this.rotZ += angWrap(want - this.rotZ) * Math.min(1, dt * 4);
    this.hop = Math.sin(p.flapPhase - 0.8) * 3 * p.flapAmp;
  }

  skater(dt) {
    const p = this.pose, P = pond(this.W);
    if (this.state === 'leave') { this.opacityTarget = 0; }
    if (Math.random() < dt * 0.1) this.kTarget = rand(0.4, 0.85);
    this.k = approach(this.k, this.kTarget, 0.3, dt);
    const r = (P.rx + P.ry) * 0.5 * this.k;
    this.ang += (this.dir * 70 * dt) / r;
    const nx = P.cx + Math.cos(this.ang) * P.rx * this.k, ny = P.cy + Math.sin(this.ang) * P.ry * this.k;
    if (Math.abs(nx - this.x) > 0.05) this.facing = Math.sign(nx - this.x);
    this.x = nx; this.y = ny;
    this.updateSize();

    if (this.state === 'spin') {
      const u = clamp(this.stateT / 2.4);
      const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      this.spinX = Math.cos(e * TAU * 4);
      p.arm = approach(p.arm, -0.9, 5, dt); p.leg = approach(p.leg, 0, 5, dt);
      if (u >= 1) { this.spinX = 1; this.setState('skate', rand(10, 24)); }
    } else {
      this.spinX = 1;
      p.leg = 0.5 + 0.5 * Math.sin(p.t * 1.1);
      p.arm = Math.sin(p.t * 0.9) * 0.5;
      if (this.state === 'skate' && this.timer < 0) this.setState('spin');
    }
    this.rotZ = -this.fx * 0.06 + Math.sin(p.t * 0.8) * 0.03;
    this.trailT -= dt;
    if (this.trailT < 0 && this.opacity > 0.5) {
      this.trailT = 0.06;
      this.world.particles.spawn(this.x + rand(-6, 6), this.y + 2, 0, 0, 0.7, 0.85, 1, { life: 1.4, size: 4, drag: 0 });
    }
  }
}
