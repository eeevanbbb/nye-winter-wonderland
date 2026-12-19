// "Night Sky" backdrop, made for projecting on a ceiling: you're lying in a snowy forest looking straight up.
// Pine tops reach in from every edge, an auroral corona swirls overhead, snow falls toward you,
// and there's no up or down, so it reads from any side of the room.
import * as THREE from 'three';
import { ORDER, COMMON_GLSL, WORLD_VERT, makePine, spriteMesh } from './scene.js';

const SKY_FRAG = /* glsl */`
  uniform float uTime, uW, uDim;
  varying vec2 vPos;
  ${COMMON_GLSL}

  void main() {
    vec2 p = vPos, c = vec2(uW * 0.5, 500.0);
    float t = uTime;
    float rc = length((p - c) / vec2(uW * 0.5, 500.0));

    // zenith is darkest; the sky brightens toward the treeline at the edges
    vec3 col = mix(vec3(0.012, 0.02, 0.07), vec3(0.07, 0.1, 0.24), smoothstep(0.2, 1.25, rc));

    // Milky Way: a soft diagonal band with dark dust lanes
    vec2 dir = normalize(vec2(1.0, 0.42));
    float d = dot(p - c - vec2(-uW * 0.08, 60.0), vec2(-dir.y, dir.x));
    float along = dot(p - c, dir);
    float band = exp(-d * d / (2.0 * 150.0 * 150.0));
    float dust = fbm(vec2(along * 0.006, d * 0.012) + 4.0);
    col += vec3(0.55, 0.62, 0.85) * band * (0.07 + 0.09 * fbm(p * 0.004)) * (1.0 - 0.75 * smoothstep(0.45, 0.7, dust) * exp(-d * d / (2.0 * 40.0 * 40.0)));

    // stars (denser in the Milky Way)
    vec2 cell = floor(p / 14.0);
    float h = hash(cell);
    if (h > 0.9 - band * 0.06) {
      vec2 sp = (cell + vec2(hash(cell + 3.1), hash(cell + 7.7))) * 14.0;
      float sd = length(p - sp);
      float tw = 0.55 + 0.45 * sin(t * (1.0 + 3.0 * hash(cell + 1.3)) + h * 60.0);
      float size = 0.8 + 1.4 * hash(cell + 9.2);
      col += vec3(0.85, 0.9, 1.0) * smoothstep(size, 0.0, sd) * tw * (h > 0.986 ? 1.7 : 0.75);
    }

    // auroral corona: rays radiating from a point overhead, slowly turning
    vec2 ac = c + vec2(uW * 0.07, 50.0);
    vec2 q = p - ac;
    float r = length(q), ang = atan(q.y, q.x) + t * 0.012;
    float rays = pow(noise(vec2(ang * 7.0 + t * 0.05, t * 0.06)), 2.2) + 0.6 * pow(noise(vec2(ang * 19.0 - t * 0.09, 3.0 + t * 0.03)), 3.0);
    float env = smoothstep(50.0, 230.0, r) * exp(-r / 380.0) * (0.75 + 0.25 * sin(t * 0.2 + ang * 2.0));
    vec3 ac1 = mix(vec3(0.2, 1.0, 0.6), vec3(0.15, 0.7, 0.95), smoothstep(150.0, 380.0, r));
    ac1 = mix(ac1, vec3(0.62, 0.32, 1.0), smoothstep(330.0, 650.0, r));
    col += ac1 * rays * env * 0.95;
    col += vec3(0.25, 0.9, 0.6) * exp(-r / 120.0) * 0.05; // faint glow at the corona's heart

    // a small moon
    vec2 mc = vec2(uW * 0.2, 790.0);
    float md = length(p - mc);
    col += vec3(0.75, 0.8, 1.0) * 0.18 * exp(-md / 60.0);
    col = mix(col, vec3(0.96, 0.95, 0.88) * (0.84 + 0.2 * fbm((p - mc) * 0.08)), smoothstep(29.5, 28.0, md));

    col *= uDim;
    gl_FragColor = vec4(lin(col), 1.0);
  }
`;

// Snow falling toward you: flakes start tiny near the centre of view and grow as they approach.
function makeApproachingSnow(count) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3), data = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    pos[i * 3] = Math.cos(a); pos[i * 3 + 1] = Math.sin(a); pos[i * 3 + 2] = Math.random(); // dir, start radius
    data[i * 4] = Math.random();                 // phase
    data[i * 4 + 1] = 0.035 + Math.random() * 0.05; // speed
    data[i * 4 + 2] = Math.random() * 100;       // wobble seed
    data[i * 4 + 3] = 0.5 + Math.random() * 0.5; // brightness
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aData', new THREE.BufferAttribute(data, 4));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uW: { value: 1777 }, uPx: { value: 1 } },
    vertexShader: /* glsl */`
      uniform float uTime, uW, uPx;
      attribute vec4 aData;
      varying float vA;
      void main() {
        float ph = fract(aData.x + uTime * aData.y);
        vec2 c = vec2(uW * 0.5, 500.0);
        float r = 30.0 + position.z * 380.0 + ph * ph * 900.0;
        vec2 p = c + position.xy * r * vec2(uW / 1000.0, 1.0) * 0.8 + vec2(sin(uTime * 0.7 + aData.z), cos(uTime * 0.5 + aData.z)) * 8.0;
        vA = aData.w * smoothstep(0.0, 0.2, ph) * (1.0 - smoothstep(0.82, 1.0, ph));
        gl_PointSize = (1.2 + ph * ph * ph * 15.0) * uPx;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying float vA;
      void main() { float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.12, d) * vA * 0.75; gl_FragColor = vec4(vec3(0.82, 0.88, 1.0) * a, a); }`,
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = ORDER.frontSnow;
  return pts;
}

export class SkyBackdrop {
  constructor(scene, particles) {
    this.scene = scene;
    this.particles = particles;
    this.bg = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uW: { value: 1777 }, uDim: { value: 1 } },
      vertexShader: WORLD_VERT, fragmentShader: SKY_FRAG, depthTest: false, depthWrite: false,
    }));
    this.bg.renderOrder = ORDER.bg;
    scene.add(this.bg);
    this.pines = [
      makePine({ w: 384, h: 1024, tiers: 10, seed: 41, dark: '#030b12', mid: '#081a26' }),
      makePine({ w: 384, h: 1024, tiers: 9, seed: 7, dark: '#030b12', mid: '#081a26' }),
      makePine({ w: 384, h: 1024, tiers: 11, seed: 19, dark: '#030b12', mid: '#081a26' }),
    ];
    this.trees = new THREE.Group();
    scene.add(this.trees);
    this.snow = makeApproachingSnow(500);
    scene.add(this.snow);
    this.perches = []; // no branches to land on up here
    this.meteors = [];
    this.nextMeteor = 6;
  }

  layout(W, pxPerUnit) {
    this.W = W;
    this.bg.scale.set(W, 1000, 1); this.bg.position.set(W / 2, 500, 0);
    this.bg.material.uniforms.uW.value = W;
    this.snow.material.uniforms.uW.value = W; this.snow.material.uniforms.uPx.value = pxPerUnit;
    this.trees.clear();
    // Pine tops pointing in toward the middle from all around the edge, like looking up from the forest floor.
    let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const c = { x: W / 2, y: 500 }, n = 22;
    for (let i = 0; i < n; i++) {
      const th = (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.25;
      const p = this.pines[i % this.pines.length];
      const L = 210 + rnd() * 150;
      const base = { x: c.x + Math.cos(th) * (W / 2 + 90), y: c.y + Math.sin(th) * 600 };
      const dx = c.x - base.x, dy = c.y - base.y, dl = Math.hypot(dx, dy);
      const m = spriteMesh(p.tex, L * p.aspect, L, ORDER.bigTrees, 0x5d6c94);
      m.position.set(base.x + (dx / dl) * L * 0.45, base.y + (dy / dl) * L * 0.45, 0);
      m.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
      this.trees.add(m);
    }
  }

  update(t, dim = 1, dt = 0.016) {
    this.bg.material.uniforms.uTime.value = t;
    this.bg.material.uniforms.uDim.value = dim;
    this.snow.material.uniforms.uTime.value = t;
    // occasional shooting star
    this.nextMeteor -= dt;
    if (this.nextMeteor < 0) {
      this.nextMeteor = 7 + Math.random() * 14;
      const a = Math.random() * Math.PI * 2, sp = 900 + Math.random() * 500;
      this.meteors.push({ x: this.W * (0.25 + Math.random() * 0.5), y: 250 + Math.random() * 500, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.55 + Math.random() * 0.4 });
    }
    for (const m of this.meteors) {
      m.life -= dt; m.x += m.vx * dt; m.y += m.vy * dt;
      for (let k = 0; k < 3; k++) this.particles.spawn(m.x - m.vx * dt * k / 3, m.y - m.vy * dt * k / 3, 0, 0, 0.85, 0.92, 1, { life: 0.45, size: 5, drag: 0 });
    }
    this.meteors = this.meteors.filter((m) => m.life > 0);
  }
}
