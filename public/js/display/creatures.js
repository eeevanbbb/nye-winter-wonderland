// Living drawings: each scan becomes a bendable mesh with a per-species rig and behaviour.
import * as THREE from 'three';
import { byKey } from '../templates.js';
import { ORDER, HORIZON, pond, inPond } from './scene.js';

const SEG = 28;
const SEG_FOR = { deer: 64 }; // the deer's legs are close together, so it needs a finer mesh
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
    return [x, y];
  },
  deer(x, y, p, tpl) {
    // Legs swing from the hip. A single mesh can't let two legs overlap, so each leg only ever swings
    // *away* from its neighbour (the outer leg of each pair swings outward, the inner one inward), and its
    // influence fades smoothly across its width: the legs step without tearing into each other.
    const hip = 428;
    if (y > hip - 12) {
      let wsum = 0, th = 0, cx = 0;
      for (const leg of tpl.legs) {
        const c = (leg.x0 + leg.x1) / 2, half = (leg.x1 - leg.x0) / 2;
        const w = Math.exp(-Math.pow(Math.abs(x - c) / (half * 0.95), 6));
        const pairMid = leg.x0 === tpl.legs.find((l) => l.x1 === leg.x0)?.x1 ? leg.x0 : leg.x1; // shared edge of the pair
        const dir = Math.sign(c - pairMid) || 1;
        wsum += w; th += w * dir * (1 - Math.cos(p.walk + leg.phase)) / 2; cx += w * c;
      }
      if (wsum > 1e-3) {
        const a = p.walkAmt * 0.36 * (th / wsum) * Math.min(1, wsum) * smooth(hip - 12, hip + 28, y);
        const px = cx / wsum, dx = x - px, dy = y - hip, ca = Math.cos(a), sa = Math.sin(a);
        x = px + dx * ca + dy * sa; y = hip - dx * sa + dy * ca;
      }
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

// ------------------------------------------------------------------ habitat
export function depthScale(y) { return lerp(1.12, 0.58, clamp(y / HORIZON)); }

// Creatures that drift freely through the air (everywhere on the ceiling; in the sky above the meadow on the wall).
export const FREE_FLYERS = new Set(['goose', 'snowflake']);

export function randomSpot(key, W) {
  if (SCENE === 'sky') return { x: rand(0.1, 0.9) * W, y: rand(110, 890) };
  if (FREE_FLYERS.has(key)) return { x: rand(0.08, 0.92) * W, y: rand(540, 910) };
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
    const uv = this.geo.attributes.uv.array;
    this.base = new Float32Array((uv.length / 2) * 2);
    for (let i = 0; i < uv.length / 2; i++) { this.base[i * 2] = uv[i * 2] * 700; this.base[i * 2 + 1] = (1 - uv[i * 2 + 1]) * 700; }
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

    this.pose = { t: rand(0, 100), flap: 0, flapPhase: rand(0, TAU), flapAmp: 1, fold: 0, tilt: 0, walk: rand(0, TAU), walkAmt: 0, graze: 0, tail: 0, bob: 0, flipper: 0, foot: 0, waddle: 0, leg: 0, arm: 0 };
    this.x = 0; this.y = 0; this.size = this.tpl.world; this.sizeMul = 1;
    this.facing = Math.random() < 0.5 ? 1 : -1; this.fx = this.facing; this.spinX = 1;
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
    this.baseHalo = 0.07;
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
      this.updateSize();
      return;
    }
    if (this.key === 'owl') { this.target = randomSpot('owl', this.W); this.setState('fly', rand(12, 35)); this.vx = rand(-60, 60); }
    else if (this.key === 'skater') {
      const p = pond(this.W);
      this.ang = spot.ang ?? Math.atan2((spot.y - p.cy) / p.ry, (spot.x - p.cx) / p.rx);
      this.k = this.kTarget = spot.k ?? 0.6;
      this.dir = Math.random() < 0.5 ? 1 : -1;
      this.setState('skate', rand(8, 20));
    } else { this.target = randomSpot(this.key, this.W); this.setState(this.key === 'deer' ? 'walk' : 'waddle'); }
    this.updateSize();
  }

  // Resting size at a habitat spot (used when an arrival shrinks into place).
  sizeAt(spot) {
    if (this.sky || this.free) return this.tpl.world * this.depth;
    if (this.key === 'owl') return this.tpl.world;
    return this.tpl.world * depthScale(spot.y);
  }

  updateSize() {
    if (this.sky || this.free) { this.size = this.tpl.world * this.depth; return; }
    if (this.key === 'owl') this.size = this.tpl.world * (this.state === 'perch' ? 0.72 : 1);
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

  // Crowd control: wander off-screen for a while (snowflakes recede into the distance instead), then come back.
  wanderOff() {
    if (this.dead || !['fly', 'perch', 'toPerch', 'walk', 'graze', 'look', 'waddle', 'idle', 'hop', 'skate', 'spin', 'drift'].includes(this.state)) return false;
    this.nameTarget = 0;
    if (this.key === 'snowflake') { this.roaming = true; this.setState('recede'); return true; }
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
    if (this.key === 'snowflake') { this.sizeMul = 0.06; this.opacity = 0; this.growing = true; return; } // from the distance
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
    if (this.state === 'arrive' || this.state === 'leave' || this.dead) return;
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
    const flip = this.key === 'deer' || this.key === 'skater' || this.key === 'goose' ? this.fx : 1;
    this.root.position.set(this.x, this.y + this.hop, 0);
    this.root.scale.set(s * flip * this.spinX || 0.0001, s, 1);
    this.root.rotation.z = this.rotZ;
    this.mat.uniforms.uOpacity.value = this.opacity;
    this.mat.uniforms.uGlow.value = this.glow;
    this.halo.material.opacity = this.haloAmt * this.opacity;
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
      const [x, y] = this.rig(b[i * 2], b[i * 2 + 1], p, tpl);
      pos[i * 3] = x / 700 - 0.5;
      pos[i * 3 + 1] = 0.5 - y / 700;
    }
    this.geo.attributes.position.needsUpdate = true;
  }

  // Shared walking movement; returns true on arrival.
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
    this.releasePerch();
    this.world.scene.remove(this.root);
    this.geo.dispose(); this.mat.dispose(); this.tex.dispose(); this.halo.geometry.dispose(); this.halo.material.dispose();
    if (this.nameMesh) { this.world.scene.remove(this.nameMesh); this.nameMesh.geometry.dispose(); this.nameMesh.material.dispose(); this.nameTex.dispose(); }
  }

  // -------------------------------------------------------------- species behaviour
  owl(dt) {
    const p = this.pose, W = this.W;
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

  penguin(dt) {
    const p = this.pose;
    const walking = this.state === 'waddle' || this.state === 'leave';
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
      if (this.timer < 0) { this.target = randomSpot('penguin', this.W); this.setState('waddle'); }
    }
  }

  // Gentle wandering steering used by snowflakes (and anything leaving the sky).
  drift(dt, speed) {
    if (this.state !== 'leave' && (!this.target || Math.hypot(this.target.x - this.x, this.target.y - this.y) < 60)) this.target = randomSpot(this.key, this.W);
    const dx = this.target.x - this.x, dy = this.target.y - this.y, d = Math.hypot(dx, dy) || 1;
    const sp = this.state === 'leave' ? speed * 4 : speed;
    this.vx += ((dx / d) * sp - this.vx) * Math.min(1, dt * 0.35);
    this.vy += ((dy / d) * sp - this.vy) * Math.min(1, dt * 0.35);
    this.x += this.vx * dt; this.y += this.vy * dt;
  }

  snowflake(dt) {
    this.rotZ += this.spin * dt;
    if (this.state === 'recede') { // shrink away into the distance, then vanish
      this.sizeMul = approach(this.sizeMul, 0.04, 0.3, dt);
      if (this.sizeMul < 0.14) this.opacityTarget = 0;
      if (this.sizeMul < 0.1 && this.opacity < 0.02) { this.goAway(); return; }
    } else if (this.growing) { // drifting back in from far away
      this.sizeMul = approach(this.sizeMul, 1, 0.3, dt);
      if (this.sizeMul > 0.98) { this.sizeMul = 1; this.growing = false; }
    }
    this.drift(dt, 28 * this.depth * Math.max(0.15, this.sizeMul));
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
