// Particles: arrival sparkles, skate trails, fireworks. One pooled additive point cloud.
import * as THREE from 'three';
import { ORDER } from './scene.js';

const MAX = 24000;

export class Particles {
  constructor(scene) {
    this.pos = new Float32Array(MAX * 3);
    this.col = new Float32Array(MAX * 3);
    this.dat = new Float32Array(MAX * 2); // size, alpha
    this.vel = new Float32Array(MAX * 2);
    this.life = new Float32Array(MAX);
    this.maxLife = new Float32Array(MAX);
    this.drag = new Float32Array(MAX);
    this.grav = new Float32Array(MAX);
    this.size0 = new Float32Array(MAX);
    this.twinkle = new Float32Array(MAX);
    this.free = []; for (let i = MAX - 1; i >= 0; i--) this.free.push(i);
    this.live = new Set();

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aDat', new THREE.BufferAttribute(this.dat, 2).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uPx: { value: 1 } },
      vertexShader: /* glsl */`
        uniform float uPx;
        attribute vec2 aDat;
        attribute vec3 color;
        varying vec3 vC; varying float vA;
        void main() { vC = color; vA = aDat.y; gl_PointSize = aDat.x * uPx; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */`
        varying vec3 vC; varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = (smoothstep(0.5, 0.0, d) * 0.6 + smoothstep(0.18, 0.0, d)) * vA;
          gl_FragColor = vec4(vC * a, a);
        }`,
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = ORDER.fx;
    scene.add(this.points);
  }

  spawn(x, y, vx, vy, r, g, b, { life = 1.5, size = 6, drag = 1.2, grav = 0, twinkle = 0 } = {}) {
    const i = this.free.pop();
    if (i === undefined) return;
    this.live.add(i);
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = 0;
    this.vel[i * 2] = vx; this.vel[i * 2 + 1] = vy;
    this.col[i * 3] = r; this.col[i * 3 + 1] = g; this.col[i * 3 + 2] = b;
    this.life[i] = this.maxLife[i] = life * (0.7 + Math.random() * 0.6);
    this.size0[i] = size; this.drag[i] = drag; this.grav[i] = grav; this.twinkle[i] = twinkle;
  }

  // Radial burst using a list of [r,g,b] colours (0..1, linear-ish).
  burst(x, y, colors, n = 200, { speed = 260, life = 1.8, size = 7, grav = -60, drag = 1.6, twinkle = 0.5, ring = false } = {}) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (ring ? 0.9 + Math.random() * 0.2 : Math.sqrt(Math.random()));
      const c = colors[Math.floor(Math.random() * colors.length)];
      this.spawn(x, y, Math.cos(a) * s, Math.sin(a) * s, c[0], c[1], c[2], { life, size: size * (0.6 + Math.random() * 0.8), grav, drag, twinkle });
    }
  }

  update(dt) {
    for (const i of this.live) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.live.delete(i); this.free.push(i); this.dat[i * 2 + 1] = 0; this.dat[i * 2] = 0; continue; }
      const k = Math.exp(-this.drag[i] * dt);
      this.vel[i * 2] *= k; this.vel[i * 2 + 1] = this.vel[i * 2 + 1] * k + this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 2] * dt; this.pos[i * 3 + 1] += this.vel[i * 2 + 1] * dt;
      const f = this.life[i] / this.maxLife[i];
      let a = Math.min(1, f * 2.5);
      if (this.twinkle[i] && f < 0.6) a *= 0.5 + 0.5 * Math.sin(this.life[i] * 40 + i);
      this.dat[i * 2] = this.size0[i] * (0.4 + 0.6 * f);
      this.dat[i * 2 + 1] = a;
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = g.attributes.aDat.needsUpdate = true;
  }
}

// Expanding glowing ring (arrival portal).
export class Ring {
  constructor(scene) {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: { uT: { value: 1 }, uColor: { value: new THREE.Color(0.6, 0.85, 1) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: /* glsl */`
        uniform float uT; uniform vec3 uColor; varying vec2 vUv;
        void main() {
          float r = length(vUv - 0.5) * 2.0;
          float rad = 0.15 + 0.85 * (1.0 - pow(1.0 - uT, 3.0));
          float a = exp(-pow((r - rad) * 18.0, 2.0)) * (1.0 - uT) * 1.4 + exp(-r * 6.0) * max(0.0, 1.0 - uT * 3.0);
          gl_FragColor = vec4(uColor * a, a);
        }`,
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.mesh.renderOrder = ORDER.fx;
    this.mesh.visible = false;
    this.t = 1; this.dur = 1.6;
    scene.add(this.mesh);
  }
  fire(x, y, size, color) {
    this.mesh.position.set(x, y, 0); this.mesh.scale.set(size, size, 1);
    if (color) this.mesh.material.uniforms.uColor.value.setRGB(...color);
    this.t = 0; this.mesh.visible = true;
  }
  update(dt) {
    if (this.t >= 1) { this.mesh.visible = false; return; }
    this.t = Math.min(1, this.t + dt / this.dur);
    this.mesh.material.uniforms.uT.value = this.t;
  }
}

// Fireworks: rockets that climb and burst. Used for the midnight show.
const FW_COLORS = [
  [[1, 0.35, 0.5], [1, 0.75, 0.85]], [[0.3, 0.8, 1], [0.8, 0.95, 1]], [[1, 0.8, 0.3], [1, 0.95, 0.7]],
  [[0.6, 1, 0.5], [0.9, 1, 0.8]], [[0.75, 0.45, 1], [0.95, 0.8, 1]], [[1, 1, 1], [0.8, 0.9, 1]],
];
export class Fireworks {
  constructor(particles) { this.p = particles; this.rockets = []; }
  launch(x, targetY, colors = FW_COLORS[Math.floor(Math.random() * FW_COLORS.length)], opts = {}) {
    this.rockets.push({ x, y: -10, vx: (Math.random() - 0.5) * 60, vy: 560 + Math.random() * 120, targetY, colors, opts });
  }
  // A shell that bursts in place after a brief spark (for the ceiling, where there's no "ground" to launch from).
  shell(x, y, colors = FW_COLORS[Math.floor(Math.random() * FW_COLORS.length)], opts = {}) {
    this.rockets.push({ x, y, vx: 0, vy: 0, shell: 0.35 + Math.random() * 0.3, colors, opts });
  }

  update(dt) {
    for (const r of this.rockets) {
      if (r.shell !== undefined) {
        r.shell -= dt;
        this.p.spawn(r.x + (Math.random() - 0.5) * 6, r.y + (Math.random() - 0.5) * 6, 0, 0, 1, 0.85, 0.6, { life: 0.3, size: 6 });
        if (r.shell <= 0) {
          r.done = true;
          const big = r.opts.big ? 1.5 : 1;
          this.p.burst(r.x, r.y, r.colors, Math.round(280 * big), { speed: 300 * big, life: 2.2, size: 8, grav: -25, drag: 1.3, twinkle: 1, ring: Math.random() < 0.35 });
          this.p.burst(r.x, r.y, [[1, 1, 1]], 30, { speed: 80, life: 0.6, size: 14, grav: 0 });
        }
        continue;
      }
      r.x += r.vx * dt; r.y += r.vy * dt; r.vy -= 160 * dt;
      this.p.spawn(r.x, r.y, (Math.random() - 0.5) * 20, -40, 1, 0.85, 0.6, { life: 0.5, size: 5, drag: 2 });
      if (r.y >= r.targetY || r.vy < 120) {
        r.done = true;
        const big = r.opts.big ? 1.5 : 1;
        this.p.burst(r.x, r.y, r.colors, Math.round(260 * big), { speed: 300 * big, life: 2.2, size: 8, grav: -70, drag: 1.3, twinkle: 1, ring: Math.random() < 0.3 });
        this.p.burst(r.x, r.y, [[1, 1, 1]], 30, { speed: 80, life: 0.6, size: 14, grav: 0 });
      }
    }
    this.rockets = this.rockets.filter((r) => !r.done);
  }
}
