// Projector display: boots the scene, listens for new scans, runs arrivals and the midnight show.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Backdrop, ORDER } from './scene.js';
import { Particles, Ring, Fireworks } from './fx.js';
import { Creature, assetsFromCanvas, loadCanvas, randomSpot } from './creatures.js';
import { TEMPLATES, byKey } from '../templates.js';
import { processScan } from '../pipeline.js';
import { renderSheet, flatSheet } from '../demo.js';

const params = new URLSearchParams(location.search);
const CAP = Number(params.get('cap') || 40);
const $ = (id) => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const easeOutBack = (u) => { const c = 1.7; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); };

// ------------------------------------------------------------------ renderer + world
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(0, 1777, 1000, 0, -10, 10);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.42, 0.45, 0.86);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const world = { scene, W: 1777, creatures: [] };
world.backdrop = new Backdrop(scene);
world.particles = new Particles(scene);
world.ring = new Ring(scene);
world.fireworks = new Fireworks(world.particles);

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h);
  composer.setSize(w, h);
  world.W = 1000 * (w / h);
  camera.right = world.W; camera.updateProjectionMatrix();
  const px = (h * renderer.getPixelRatio()) / 1000;
  world.backdrop.layout(world.W, px);
  world.particles.mat.uniforms.uPx.value = px;
}
addEventListener('resize', resize);
resize();

// ------------------------------------------------------------------ text labels (canvas textures)
function textTexture(text, { size = 64, weight = 500, color = '#e9f2ff', font = '"Avenir Next", "Futura", "Helvetica Neue", sans-serif' } = {}) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  ctx.font = `${weight} ${size}px ${font}`;
  const w = Math.ceil(ctx.measureText(text).width + size), h = Math.ceil(size * 1.6);
  c.width = w; c.height = h;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(140,200,255,0.9)'; ctx.shadowBlur = size * 0.35;
  ctx.fillStyle = color; ctx.fillText(text, w / 2, h / 2);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return { tex, aspect: w / h };
}
function labelMesh({ tex, aspect }, height) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(height * aspect, height), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
  m.renderOrder = ORDER.arrival + 2;
  scene.add(m);
  return m;
}

// ------------------------------------------------------------------ arrivals
const arrivals = { queue: [], cur: null };
const flash = $('flash');

function startArrival(c) {
  const W = world.W;
  const big = c.key === 'owl' ? 600 : c.key === 'deer' ? 560 : 520;
  const cx = W / 2, cyCenter = 575;
  const feetY = cyCenter - ((c.tpl.ground - 350) / 700) * big;
  c.setState('arrive');
  c.x = cx; c.y = feetY; c.size = big; c.sizeMul = 0.001; c.opacity = 1; c.opacityTarget = 1; c.haloAmt = 0.22; c.glow = 0.35;
  const title = labelMesh(textTexture(`A new ${c.tpl.label} has arrived`, { size: 56, weight: 500 }), 46);
  title.position.set(cx, cyCenter + big * (0.5 - 95 / 700) + 26, 0);
  let name = null;
  if (c.nameTex) {
    name = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: c.nameTex, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
    const h = 96; name.scale.set(h * c.nameAspect, h, 1);
    name.renderOrder = ORDER.arrival + 2;
    name.position.set(cx, feetY - 84, 0);
    scene.add(name);
  }
  const by = labelMesh(textTexture(c.nameTex ? 'drawn by' : 'drawn by a mystery artist', { size: 40, weight: 400, color: '#b9cdf0' }), 30);
  by.position.set(cx, feetY - (c.nameTex ? 22 : 50), 0);
  const dest = randomSpot(c.key, W);
  const dur = arrivals.queue.length > 2 ? 5 : 8;
  arrivals.cur = { c, t: 0, dur, title, name, by, dest, from: { x: cx, y: feetY, size: big } };
  world.ring.fire(cx, cyCenter, big * 1.9, c.avg);
  world.particles.burst(cx, cyCenter, c.colors, 450, { speed: 420, life: 2.2, size: 9, grav: -40, drag: 1.8, twinkle: 1 });
  world.particles.burst(cx, cyCenter, [[0.85, 0.93, 1]], 150, { speed: 220, life: 1.6, size: 5, grav: -20, ring: true });
  flash.style.transition = 'none'; flash.style.opacity = 0.35;
  requestAnimationFrame(() => { flash.style.transition = 'opacity 1.2s ease-out'; flash.style.opacity = 0; });
}

function updateArrival(dt) {
  const a = arrivals.cur;
  if (!a) { if (arrivals.queue.length && !midnight.busy()) startArrival(arrivals.queue.shift()); return; }
  a.t += dt;
  const { c } = a;
  const travel = 1.8, tTravel = a.dur - travel;
  const fadeLabels = a.t < 0.6 ? a.t / 0.6 : a.t > tTravel - 0.4 ? Math.max(0, 1 - (a.t - tTravel + 0.4) / 0.6) : 1;
  for (const m of [a.title, a.name, a.by]) if (m) m.material.opacity = fadeLabels;
  if (a.t < 0.9) c.sizeMul = Math.max(0.001, easeOutBack(a.t / 0.9));
  else c.sizeMul = 1;
  if (a.t > 0.9 && a.t < tTravel) c.glow = Math.max(0, 0.35 - (a.t - 0.9) * 0.5);
  if (a.t >= tTravel) {
    const u = ease(Math.min(1, (a.t - tTravel) / travel));
    const destSize = c.key === 'owl' ? c.tpl.world : c.tpl.world * (0.58 + 0.54 * (1 - Math.min(1, a.dest.y / 440)));
    c.x = a.from.x + (a.dest.x - a.from.x) * u;
    c.y = a.from.y + (a.dest.y - a.from.y) * u;
    c.size = a.from.size + (destSize - a.from.size) * u;
    c.haloAmt = 0.22 + (0.07 - 0.22) * u;
    if (Math.random() < 0.6) { const col = c.colors[Math.floor(Math.random() * c.colors.length)]; world.particles.spawn(c.x, c.y + c.size * 0.4, rand(-30, 30), rand(-30, 30), ...col, { life: 1, size: 6 }); }
    if (u >= 1) {
      for (const m of [a.title, a.name, a.by]) if (m) { scene.remove(m); m.geometry.dispose(); if (m !== a.name) { m.material.map.dispose(); } m.material.dispose(); }
      c.startLife(a.dest);
      c.glow = 0;
      if (c.leaveAfterArrival) c.leave();
      arrivals.cur = null;
      enforceCap();
    }
  }
}

// ------------------------------------------------------------------ creature management
const known = new Set();

function enforceCap() {
  const alive = world.creatures.filter((c) => !c.dead && c.state !== 'leave' && c.state !== 'arrive');
  const excess = alive.length - CAP;
  if (excess > 0) alive.sort((a, b) => a.entry.at - b.entry.at).slice(0, excess).forEach((c) => c.leave());
}

async function addEntry(entry, { arrive = true, image, name } = {}) {
  if (entry.hidden || known.has(entry.id) || !byKey[entry.template]) return;
  known.add(entry.id);
  try {
    const img = image || (await loadCanvas(entry.image));
    const nm = name !== undefined ? name : entry.name ? await loadCanvas(entry.name) : null;
    const c = new Creature(world, entry, assetsFromCanvas(img, nm));
    world.creatures.push(c);
    if (arrive) arrivals.queue.push(c);
    else { c.startLife(); c.opacity = 0; }
    if (!arrive) enforceCap();
  } catch (e) {
    console.error('could not load scan', entry, e);
    known.delete(entry.id);
  }
}

function addDemo(key = TEMPLATES[Math.floor(Math.random() * TEMPLATES.length)].key, arrive = true) {
  const tpl = byKey[key];
  const sheet = renderSheet(tpl, { scale: 1.2 });
  const r = processScan(sheet, flatSheet(sheet, tpl, 1.2));
  addEntry({ id: `demo-${Date.now()}-${Math.random()}`, template: key, at: Date.now(), demo: true }, { arrive, image: r.image, name: r.name });
}

function removeEntry(id) { for (const c of world.creatures) if (c.id === id) c.leave(); }

// ------------------------------------------------------------------ midnight
const midnight = (() => {
  const override = params.get('midnight');
  const now = new Date();
  let target = override ? new Date(override) : new Date(now.getFullYear() + (now.getMonth() === 0 && now.getDate() === 1 ? 0 : 1), 0, 1);
  const YEAR = (override ? new Date(override) : new Date(now.getFullYear() + (now.getMonth() === 0 && now.getDate() === 1 ? 0 : 1), 0, 1)).getFullYear();
  let show = null; // { t }
  let fired = target <= Date.now();
  const el = { clock: $('clock'), count: $('count'), hny: $('hny'), year: $('year') };
  let clockOn = true;

  function begin() {
    show = { t: 0, nextRocket: 0, launches: [], respawned: false };
    el.year.textContent = YEAR;
    el.hny.classList.add('on');
    const list = world.creatures.filter((c) => !c.dead && c.state !== 'arrive' && c.state !== 'leave').sort(() => Math.random() - 0.5);
    const gap = Math.min(0.8, 24 / Math.max(1, list.length));
    list.forEach((c, i) => show.launches.push({ c, at: 1.2 + i * gap }));
    for (let k = 0; k < 6; k++) world.fireworks.launch(rand(0.15, 0.85) * world.W, rand(650, 900), undefined, { big: true });
  }

  function update(dt) {
    const remaining = (target - Date.now()) / 1000;
    // corner clock, last 3 hours
    if (clockOn && remaining > 0 && remaining < 3 * 3600) {
      const s = Math.ceil(remaining), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
      el.clock.textContent = `${YEAR} in ${h ? h + ':' : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(sec).padStart(2, '0')}`;
      el.clock.classList.add('on');
    } else el.clock.classList.remove('on');
    // big countdown
    if (remaining > 0 && remaining <= 10.5) {
      const n = Math.ceil(remaining);
      if (el.count.dataset.n !== String(n)) {
        el.count.dataset.n = n; el.count.textContent = n;
        el.count.classList.remove('pop'); void el.count.offsetWidth; el.count.classList.add('pop');
      }
      el.count.classList.add('on');
    } else el.count.classList.remove('on');
    if (!fired && remaining <= 0) { fired = true; begin(); }

    if (show) {
      show.t += dt;
      for (const l of show.launches) if (!l.done && show.t >= l.at) { l.done = true; l.c.launch(); }
      if (show.t < 60) {
        show.nextRocket -= dt;
        if (show.nextRocket <= 0) {
          show.nextRocket = show.t < 20 ? rand(0.15, 0.5) : rand(0.4, 1.2);
          world.fireworks.launch(rand(0.08, 0.92) * world.W, rand(600, 930), undefined, { big: Math.random() < 0.25 });
        }
      }
      if (show.t > 25) el.hny.classList.remove('on');
      if (show.t > 66 && !show.respawned) {
        show.respawned = true;
        world.creatures.filter((c) => c.state === 'gone').forEach((c, i) => setTimeout(() => c.respawn(), i * 350));
      }
      if (show.t > 80) show = null;
    }
  }
  const dim = () => {
    const remaining = (target - Date.now()) / 1000;
    return remaining > 0 && remaining < 12 ? 0.7 + 0.3 * Math.min(1, Math.max(0, (remaining - 1) / 11)) : 1;
  };
  return {
    update, dim,
    busy: () => !!show && show.t < 66,
    test(seconds = 15) { target = new Date(Date.now() + seconds * 1000); fired = false; show = null; },
    toggleClock() { clockOn = !clockOn; },
    get target() { return target; },
  };
})();

// ------------------------------------------------------------------ spotlight: periodically show who drew what
let spotlightT = 20;
function updateSpotlight(dt) {
  spotlightT -= dt;
  if (spotlightT > 0) return;
  spotlightT = rand(14, 26);
  const pool = world.creatures.filter((c) => c.nameMesh && !c.dead && !['arrive', 'leave', 'launch', 'gone'].includes(c.state));
  if (pool.length) pool[Math.floor(Math.random() * pool.length)].showName(6);
}

// ------------------------------------------------------------------ live connection
function connect() {
  const es = new EventSource('/events');
  const dot = $('conn');
  es.onopen = () => dot.classList.add('ok');
  es.onerror = () => dot.classList.remove('ok');
  es.addEventListener('scan', (e) => addEntry(JSON.parse(e.data), { arrive: true }));
  es.addEventListener('hide', (e) => removeEntry(JSON.parse(e.data).id));
  es.addEventListener('command', (e) => runCommand(JSON.parse(e.data)));
}

function runCommand(cmd) {
  if (cmd.cmd === 'demo') for (let i = 0; i < (cmd.n || 1); i++) setTimeout(() => addDemo(cmd.template, cmd.arrive !== false), i * 150);
  if (cmd.cmd === 'midnight') midnight.test(cmd.seconds || 15);
  if (cmd.cmd === 'clear') world.creatures.forEach((c) => c.leave());
  if (cmd.cmd === 'reload') location.reload();
}

async function loadExisting() {
  try {
    const all = await (await fetch('/api/scans')).json();
    const visible = all.filter((s) => !s.hidden).slice(-CAP);
    visible.forEach((s, i) => setTimeout(() => addEntry(s, { arrive: false }), i * 120));
  } catch (e) { console.warn('no existing scans', e); }
}

// ------------------------------------------------------------------ keyboard
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'f') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  if (k === 'd') addDemo(undefined, !e.shiftKey);
  if (k === 'm') midnight.test(15);
  if (k === 'c') midnight.toggleClock();
  if (k === 'x') world.creatures.forEach((c) => c.leave());
  if (k === 'h' || k === '?') $('help').classList.toggle('on');
  if (k === 'escape') $('help').classList.remove('on');
});
addEventListener('click', () => $('hint').classList.add('gone'), { once: true });
setTimeout(() => $('hint').classList.add('gone'), 12000);

// ------------------------------------------------------------------ main loop
const timer = new THREE.Timer();
let arrivalDim = 1;
function frame() {
  timer.update();
  const dt = Math.min(0.05, timer.getDelta());
  const t = timer.getElapsed();
  const a = arrivals.cur;
  arrivalDim += ((a && a.t < a.dur - 1.2 ? 0.72 : 1) - arrivalDim) * Math.min(1, dt * 2.5);
  world.backdrop.update(t, midnight.dim() * arrivalDim);
  midnight.update(dt);
  updateArrival(dt);
  updateSpotlight(dt);
  for (const c of world.creatures) c.update(dt);
  world.creatures = world.creatures.filter((c) => !c.dead);
  world.fireworks.update(dt);
  world.particles.update(dt);
  world.ring.update(dt);
  composer.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
connect();
loadExisting();
const demoN = Number(params.get('demo') || 0);
for (let i = 0; i < demoN; i++) setTimeout(() => addDemo(TEMPLATES[i % 4].key, false), i * 100);
window.__world = world; // handy for debugging in the console
