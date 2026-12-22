// The winter-wonderland backdrop: aurora sky, moon, mountains, snowy meadow, frozen pond, pines, snowfall.
// World units: the view is 1000 tall and W = 1000 * aspect wide, origin bottom-left.
import * as THREE from 'three';

export const HORIZON = 440;
export const ORDER = { bg: 0, hillTrees: 10, ground: 1000, bigTrees: 1700, perched: 1750, flying: 1800, fx: 1850, frontSnow: 1900, arrival: 1950 };

// Same formula as the shader's near hill line, so trees sit on it.
export const hillY = (x) => HORIZON + 22 * Math.sin(x * 0.0031 + 2.0) + 14 * Math.sin(x * 0.0071 + 0.7);
export const pond = (W) => ({ cx: W * 0.5, cy: 178, rx: W * 0.27, ry: 88 });
export const inPond = (W, x, y, grow = 1) => { const p = pond(W); return ((x - p.cx) / (p.rx * grow)) ** 2 + ((y - p.cy) / (p.ry * grow)) ** 2 < 1; };
// The sledding hill on the left of the meadow: its ridge rises from the meadow (baseY) at footX to a peak, and
// stays high off the left edge. The polar bear sleds down its right-hand slope. (Same formula as the shader.)
export const SLED_HILL = { peak: 0.1, foot: 0.38, baseY: 300, peakY: 545 };
export function sledRidge(W, x) {
  const h = SLED_HILL, px = W * h.peak, fx = W * h.foot;
  if (x <= px) return h.peakY - 25 * ((px - x) / px) ** 2;
  if (x >= fx) return h.baseY;
  return h.baseY + (h.peakY - h.baseY) * (0.5 + 0.5 * Math.cos(Math.PI * (x - px) / (fx - px)));
}

export const COMMON_GLSL = /* glsl */`
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
  vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
`;

const SLED_HILL_GLSL = Object.fromEntries(Object.entries(SLED_HILL).map(([k, v]) => [k, v.toFixed(3)]));

const BG_FRAG = /* glsl */`
  uniform float uTime, uW, uDim;
  varying vec2 vPos;
  ${COMMON_GLSL}

  float sledRidge(float x) {
    float px = uW * ${SLED_HILL_GLSL.peak}, fx = uW * ${SLED_HILL_GLSL.foot};
    if (x <= px) { float u = (px - x) / px; return ${SLED_HILL_GLSL.peakY} - 25.0 * u * u; }
    if (x >= fx) return ${SLED_HILL_GLSL.baseY};
    return ${SLED_HILL_GLSL.baseY} + (${SLED_HILL_GLSL.peakY} - ${SLED_HILL_GLSL.baseY}) * (0.5 + 0.5 * cos(3.14159265 * (x - px) / (fx - px)));
  }
  float hill(float x) { return ${HORIZON.toFixed(1)} + 22.0 * sin(x * 0.0031 + 2.0) + 14.0 * sin(x * 0.0071 + 0.7); }
  float mountain(float x) { return 585.0 + 75.0 * sin(x * 0.0019 + 1.3) + 38.0 * sin(x * 0.0051 + 0.4) + 34.0 * (fbm(vec2(x * 0.006, 1.7)) - 0.5); }

  vec3 aurora(vec2 p, float t) {
    vec3 col = vec3(0.0);
    for (int k = 0; k < 2; k++) {
      float fk = float(k);
      float n = fbm(vec2(p.x * 0.0018 + t * 0.018 + fk * 7.0, t * 0.025 + fk * 3.0));
      float yc = 735.0 + fk * 95.0 + 150.0 * (n - 0.5);
      float d = p.y - yc;
      float band = d > 0.0 ? exp(-d / (150.0 + fk * 60.0)) : exp(-d * d / (2.0 * 22.0 * 22.0));
      float rays = 0.45 + 0.55 * pow(noise(vec2(p.x * 0.022 + t * 0.25 + fk * 11.0, fk)), 1.6);
      float breathe = 0.65 + 0.35 * sin(t * 0.21 + p.x * 0.0012 + fk * 2.0);
      vec3 c = mix(vec3(0.22, 1.0, 0.62), vec3(0.15, 0.75, 0.95), smoothstep(0.0, 140.0, d));
      c = mix(c, vec3(0.62, 0.32, 1.0), smoothstep(110.0, 330.0, d));
      col += c * band * rays * breathe * (fk == 0.0 ? 0.55 : 0.3);
    }
    return col;
  }

  void main() {
    vec2 p = vPos;
    float t = uTime;
    float sy = smoothstep(${HORIZON.toFixed(1)}, 1000.0, p.y);
    vec3 col = mix(vec3(0.10, 0.15, 0.34), vec3(0.012, 0.02, 0.075), pow(sy, 0.7));

    // stars
    vec2 cell = floor(p / 16.0);
    float h = hash(cell);
    if (h > 0.9) {
      vec2 sp = (cell + vec2(hash(cell + 3.1), hash(cell + 7.7))) * 16.0;
      float d = length(p - sp);
      float tw = 0.55 + 0.45 * sin(t * (1.0 + 3.0 * hash(cell + 1.3)) + h * 60.0);
      float size = 0.9 + 1.4 * hash(cell + 9.2);
      col += vec3(0.85, 0.9, 1.0) * smoothstep(size, 0.0, d) * tw * smoothstep(520.0, 700.0, p.y) * (h > 0.985 ? 1.6 : 0.8);
    }
    col += aurora(p, t);

    // moon
    vec2 mc = vec2(uW * 0.8, 845.0);
    float md = length(p - mc);
    float crater = fbm((p - mc) * 0.07);
    col += vec3(0.75, 0.8, 1.0) * 0.22 * exp(-md / 70.0);
    col = mix(col, vec3(0.96, 0.95, 0.88) * (0.84 + 0.2 * crater), smoothstep(37.5, 36.0, md));

    // mountains (with snowy upper slopes lit by the aurora)
    float m = mountain(p.x);
    if (p.y < m) {
      float depth = (m - p.y) / 140.0;
      vec3 rock = vec3(0.075, 0.105, 0.23);
      vec3 snow = vec3(0.24, 0.32, 0.55);
      float snowy = smoothstep(0.75, 0.0, depth + 0.35 * (fbm(p * 0.02) - 0.5));
      col = mix(rock, snow, snowy * 0.85);
      col += vec3(0.05, 0.16, 0.12) * smoothstep(1.0, 0.0, depth) * 0.6;
      col = mix(col, vec3(0.13, 0.18, 0.36), 0.35); // haze
    }

    // near snowfield
    float hy = hill(p.x);
    if (p.y < hy) {
      float k = p.y / hy;
      vec3 snowNear = vec3(0.27, 0.36, 0.62), snowFar = vec3(0.2, 0.27, 0.5);
      col = mix(snowNear, snowFar, k);
      col *= 0.92 + 0.16 * fbm(vec2(p.x * 0.004, p.y * 0.012));
      col += vec3(0.25, 0.32, 0.5) * smoothstep(8.0, 0.0, hy - p.y) * 0.25; // rim light
      // glints
      vec2 gc = floor(p / 6.0);
      float g = hash(gc + 17.0);
      if (g > 0.985) col += vec3(0.8, 0.9, 1.0) * pow(0.5 + 0.5 * sin(t * 2.5 + g * 90.0), 8.0) * 0.9;

      // frozen pond
      vec2 pc = vec2(uW * 0.5, 178.0);
      vec2 q = (p - pc) / vec2(uW * 0.27, 88.0);
      float r = length(q);
      if (r < 1.06) {
        vec3 ice = mix(vec3(0.09, 0.17, 0.36), vec3(0.16, 0.27, 0.5), 0.5 + 0.5 * q.y);
        ice += aurora(vec2(p.x, 1180.0 - p.y * 1.4), t) * 0.35;           // aurora reflection
        ice += vec3(0.5, 0.6, 0.85) * 0.12 * smoothstep(0.02, 0.0, abs(fract(q.x * 1.5 - q.y * 3.0 + 0.2) - 0.5) - 0.47);
        ice += vec3(0.6, 0.7, 1.0) * 0.08 * pow(noise(p * vec2(0.01, 0.05)), 3.0);
        float bank = smoothstep(0.92, 1.0, r) * smoothstep(1.06, 1.0, r);
        col = mix(ice, col + vec3(0.12, 0.15, 0.22), smoothstep(0.97, 1.02, r));
        col += vec3(0.4, 0.5, 0.75) * bank * 0.25;
      }
    }

    // the sledding hill (left), rising out of the meadow
    float sr = sledRidge(p.x);
    if (p.x < uW * ${SLED_HILL_GLSL.foot} && p.y < sr) {
      float up = smoothstep(${SLED_HILL_GLSL.baseY} - 40.0, sr, p.y);                // 0 at the meadow, 1 at the ridge
      vec3 hc = mix(vec3(0.25, 0.34, 0.6), vec3(0.34, 0.44, 0.72), up);
      hc *= 0.93 + 0.14 * fbm(vec2(p.x * 0.006, p.y * 0.01));
      hc += vec3(0.3, 0.38, 0.58) * smoothstep(10.0, 0.0, sr - p.y) * 0.35;           // moonlit ridge
      vec2 gc2 = floor(p / 6.0);
      float g2 = hash(gc2 + 41.0);
      if (g2 > 0.985) hc += vec3(0.8, 0.9, 1.0) * pow(0.5 + 0.5 * sin(t * 2.5 + g2 * 90.0), 8.0) * 0.9;
      col = mix(col, hc, smoothstep(${SLED_HILL_GLSL.baseY} - 40.0, ${SLED_HILL_GLSL.baseY} + 30.0, p.y) * smoothstep(${SLED_HILL_GLSL.baseY}, ${SLED_HILL_GLSL.baseY} + 45.0, sr));
    }

    // vignette
    vec2 uv = p / vec2(uW, 1000.0);
    col *= 1.0 - 0.45 * pow(length((uv - 0.5) * vec2(1.1, 1.3)), 2.2);
    col *= uDim;
    gl_FragColor = vec4(lin(col), 1.0);
  }
`;

export const WORLD_VERT = /* glsl */`
  varying vec2 vPos;
  void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vPos = wp.xy; gl_Position = projectionMatrix * viewMatrix * wp; }
`;

// ------------------------------------------------------------------ pine trees (canvas textures)
export function makePine({ w = 256, h = 512, tiers = 7, seed = 1, snow = 1, snowAmt = 1, dark = '#04101a', mid = '#0b2231' } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const cx = w / 2, top = h * 0.03, base = h * 0.93;
  ctx.fillStyle = '#1c1410'; ctx.fillRect(cx - w * 0.035, base - h * 0.08, w * 0.07, h * 0.1);
  const perches = [];
  for (let i = 0; i < tiers; i++) {
    const t0 = i / tiers, t1 = (i + 1.35) / tiers;
    const yTop = top + (base - top) * t0 * 0.95, yBot = Math.min(base, top + (base - top) * t1);
    const half = w * (0.1 + 0.4 * ((i + 1) / tiers)) * (0.9 + 0.2 * rnd());
    const grad = ctx.createLinearGradient(cx - half, 0, cx + half, 0);
    grad.addColorStop(0, dark); grad.addColorStop(0.6, mid); grad.addColorStop(1, dark);
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.moveTo(cx, yTop);
    ctx.quadraticCurveTo(cx - half * 0.45, yBot - (yBot - yTop) * 0.35, cx - half, yBot);
    const teeth = 5 + Math.floor(rnd() * 3);
    for (let k = 1; k <= teeth; k++) {
      const x = cx - half + (2 * half * k) / teeth;
      ctx.lineTo(x - half / teeth, yBot - 10 - rnd() * 12);
      ctx.lineTo(x, yBot + (k === teeth ? 0 : rnd() * 6));
    }
    ctx.quadraticCurveTo(cx + half * 0.45, yBot - (yBot - yTop) * 0.35, cx, yTop);
    ctx.fill();
    if (snow) { // clumps of snow resting along the upper edge of each tier
      const ctrlY = yBot - (yBot - yTop) * 0.35;
      for (const side of [-1, 1]) {
        for (let u = 0.08; u < 0.95; u += 0.035 + rnd() * 0.05) {
          const bx = (1 - u) * (1 - u) * cx + 2 * (1 - u) * u * (cx + side * half * 0.45) + u * u * (cx + side * half * 0.95);
          const by = (1 - u) * (1 - u) * yTop + 2 * (1 - u) * u * ctrlY + u * u * yBot;
          if (rnd() < 1 - 0.7 * snowAmt) continue;
          const r = h * (0.0035 + 0.006 * rnd()) * (0.7 + u * 0.8);
          ctx.fillStyle = `rgba(${190 + rnd() * 30},${208 + rnd() * 25},250,${(0.6 + rnd() * 0.3) * Math.min(1, snowAmt * 1.5)})`;
          ctx.beginPath(); ctx.ellipse(bx - side * r * 0.4, by + r * 0.5, r * 1.6, r, side * 0.5, 0, 7); ctx.fill();
        }
      }
      ctx.fillStyle = 'rgba(185,205,245,0.8)';
      for (let k = 0; k < Math.round(5 * snowAmt); k++) { ctx.beginPath(); ctx.ellipse(cx + (rnd() - 0.5) * half * 1.5, yBot - 2 - rnd() * 4, 4 + rnd() * 7, 2.5, 0, 0, 7); ctx.fill(); }
    }
    if (i > 1) { perches.push([(cx - half * 0.8) / w, 1 - (yBot - 8) / h]); perches.push([(cx + half * 0.8) / w, 1 - (yBot - 8) / h]); }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { tex, perches, aspect: w / h };
}

export function spriteMesh(tex, w, h, order, tint = 0xffffff) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, color: tint }));
  m.renderOrder = order;
  return m;
}

// ------------------------------------------------------------------ the moon's secret
// Every minute or so, "E ♥ S" glints on the moon for a moment, with a few sparkles. Meant to be subtle.
const smooth01 = (u) => { const k = Math.max(0, Math.min(1, u)); return k * k * (3 - 2 * k); };
export class MoonNote {
  constructor(scene) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '500 52px "Avenir Next", "Helvetica Neue", sans-serif';
    ctx.shadowColor = 'rgba(190,215,255,0.8)'; ctx.shadowBlur = 5;
    ctx.fillStyle = 'rgba(235,242,255,0.95)';
    ctx.fillText('E \u2665 S', 128, 66);
    const star = (x, y, r) => { // a four-point sparkle
      ctx.beginPath();
      for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4, rr = k % 2 ? r * 0.22 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill();
    };
    ctx.shadowBlur = 8;
    star(40, 34, 13); star(222, 92, 11); star(206, 28, 8); star(58, 100, 7);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
      map: tex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false }));
    this.mesh.renderOrder = ORDER.bg + 1;
    scene.add(this.mesh);
    this.next = 25 + Math.random() * 30; this.t0 = -1;
  }
  // x, y, r: the moon's centre and radius in world units
  update(t, x, y, r, strength = 0.36) {
    if (this.t0 < 0 && t > this.next) this.t0 = t;
    let a = 0;
    if (this.t0 >= 0) {
      const T = t - this.t0; // fade in over 1.2 s, stay about 4 s, fade out over 1.5 s
      if (T >= 6.7) { this.t0 = -1; this.next = t + 50 + Math.random() * 25; }
      else a = Math.min(smooth01(T / 1.2), smooth01((6.7 - T) / 1.5)) * (0.82 + 0.18 * Math.sin(t * 9)); // with a gentle twinkle
    }
    this.mesh.material.opacity = strength * a;
    this.mesh.visible = a > 0.002;
    this.mesh.position.set(x, y, 0); this.mesh.scale.set(r * 2.3, r * 1.15, 1);
  }
}

// ------------------------------------------------------------------ snowfall
function makeSnow(count, { size = [2, 5], speed = [18, 40], alpha = 0.8, order }) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3), data = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = Math.random(); pos[i * 3 + 1] = Math.random() * 1100; pos[i * 3 + 2] = 0;
    data[i * 4] = size[0] + Math.random() * (size[1] - size[0]);
    data[i * 4 + 1] = speed[0] + Math.random() * (speed[1] - speed[0]);
    data[i * 4 + 2] = Math.random() * 100; data[i * 4 + 3] = 0.4 + Math.random() * 0.6;
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aData', new THREE.BufferAttribute(data, 4));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uW: { value: 1777 }, uPx: { value: 1 }, uAlpha: { value: alpha }, uWind: { value: 8 } },
    vertexShader: /* glsl */`
      uniform float uTime, uW, uPx, uWind;
      attribute vec4 aData;
      varying float vA;
      void main() {
        float y = mod(position.y - uTime * aData.y, 1100.0) - 50.0;
        float x = mod(position.x * (uW + 200.0) + uTime * uWind + sin(uTime * 0.6 + aData.z) * 22.0, uW + 200.0) - 100.0;
        vA = aData.w;
        gl_PointSize = aData.x * uPx;
        gl_Position = projectionMatrix * viewMatrix * vec4(x, y, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uAlpha;
      varying float vA;
      void main() { float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.1, d) * vA * uAlpha; gl_FragColor = vec4(vec3(0.82, 0.88, 1.0) * a, a); }`,
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = order;
  return pts;
}

// ------------------------------------------------------------------ assembly
export class Backdrop {
  constructor(scene) {
    this.scene = scene;
    this.bg = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uW: { value: 1777 }, uDim: { value: 1 } },
      vertexShader: WORLD_VERT, fragmentShader: BG_FRAG, depthTest: false, depthWrite: false,
    }));
    this.bg.renderOrder = ORDER.bg;
    scene.add(this.bg);

    this.bigPine = makePine({ w: 512, h: 1024, tiers: 9, seed: 7 });
    this.bigPine2 = makePine({ w: 512, h: 1024, tiers: 8, seed: 23 });
    this.midPines = [makePine({ seed: 3, tiers: 6 }), makePine({ seed: 11, tiers: 7 }), makePine({ seed: 5, tiers: 5 })];
    this.farPines = [makePine({ seed: 13, tiers: 5, snow: 1, dark: '#0a1528', mid: '#13223f' }), makePine({ seed: 31, tiers: 6, dark: '#0a1528', mid: '#13223f' })];
    this.trees = new THREE.Group();
    scene.add(this.trees);

    this.snowBack = makeSnow(650, { size: [1.5, 3.5], speed: [14, 30], alpha: 0.7, order: ORDER.ground - 1 });
    this.snowFront = makeSnow(110, { size: [5, 10], speed: [40, 70], alpha: 0.55, order: ORDER.frontSnow });
    scene.add(this.snowBack, this.snowFront);
    this.perches = [];
    this.moonNote = new MoonNote(scene);
  }

  // (Re)build everything that depends on the view width.
  layout(W, pxPerUnit) {
    this.W = W;
    this.bg.scale.set(W, 1000, 1); this.bg.position.set(W / 2, 500, 0);
    this.bg.material.uniforms.uW.value = W;
    for (const s of [this.snowBack, this.snowFront]) { s.material.uniforms.uW.value = W; s.material.uniforms.uPx.value = pxPerUnit; }

    this.trees.clear();
    this.perches = [];
    let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    // distant pines along the hill line
    for (let x = -20; x < W + 40; x += 45 + rnd() * 90) {
      const p = this.farPines[Math.floor(rnd() * this.farPines.length)];
      const h = 70 + rnd() * 90;
      if (sledRidge(W, x) > hillY(x) - 4) continue; // hidden behind the sledding hill
      const m = spriteMesh(p.tex, h * p.aspect, h, ORDER.hillTrees, 0x8fa3cc);
      m.position.set(x, hillY(x) - 6 + h / 2 - h * 0.07, 0);
      this.trees.add(m);
    }
    // mid-ground pines (creatures can walk in front of or behind them)
    const spots = [0.13, 0.25, 0.72, 0.84, 0.36, 0.64];
    spots.forEach((fx, i) => {
      const p = this.midPines[i % this.midPines.length];
      const baseY = 290 + rnd() * 110;
      const h = 230 + rnd() * 90 - (baseY - 290) * 0.6;
      const m = spriteMesh(p.tex, h * p.aspect, h, ORDER.ground + (500 - baseY), 0xd5def0);
      m.position.set(W * fx + (rnd() - 0.5) * 60, baseY + h / 2 - h * 0.07, 0);
      this.trees.add(m);
    });
    // two big foreground pines framing the scene; owls perch on these
    const big = [[this.bigPine, W * 0.045, 820], [this.bigPine2, W * 0.962, 760]];
    for (const [p, x, h] of big) {
      const w = h * p.aspect;
      const m = spriteMesh(p.tex, w, h, ORDER.bigTrees);
      const baseY = -40;
      m.position.set(x, baseY + h / 2, 0);
      this.trees.add(m);
      for (const [u, v] of p.perches) {
        const px = x + (u - 0.5) * w, py = baseY + v * h;
        if (px > 40 && px < W - 40 && py > 260 && py < 720) this.perches.push({ x: px, y: py, taken: null });
      }
    }
  }

  update(t, dim = 1) {
    if (this.W) this.moonNote.update(t, this.W * 0.8, 845, 37);
    this.bg.material.uniforms.uTime.value = t;
    this.bg.material.uniforms.uDim.value = dim;
    this.snowBack.material.uniforms.uTime.value = t;
    this.snowFront.material.uniforms.uTime.value = t;
  }
}
