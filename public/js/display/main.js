// Projector display: boots the scene, listens for new scans, runs arrivals and the midnight show.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Backdrop, ORDER } from './scene.js';
import { SkyBackdrop } from './sky.js';
import { SCENES, DEFAULT_SCENE } from '../scenes.js';
import { Particles, Ring, Fireworks } from './fx.js';
import { Creature, assetsFromCanvas, loadCanvas, randomSpot, setSceneName } from './creatures.js';
import { byKey, drawMask } from '../templates.js';
import { processScan } from '../pipeline.js';
import { renderSheet, flatSheet } from '../demo.js';
import { keepAwake } from '../wakelock.js';
keepAwake(); // the projector laptop's screen shouldn't dim mid-party

const params = new URLSearchParams(location.search);
const CAP = Number(params.get('cap') || 40);
const $ = (id) => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const easeOutBack = (u) => { const c = 1.7; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); };

// ------------------------------------------------------------------ which scene?
// ?scene=sky pins this screen to one scene; otherwise it follows the choice made in the control panel.
const pinned = SCENES[params.get('scene')] ? params.get('scene') : null;
let settings = { scene: DEFAULT_SCENE };
try { settings = await (await fetch('/api/settings')).json(); } catch { /* offline: use default */ }
const SCENE_NAME = pinned || (SCENES[settings.scene] ? settings.scene : DEFAULT_SCENE);
const SCENE_DEF = SCENES[SCENE_NAME];
const SKY = SCENE_NAME === 'sky';
const inScene = (key) => SCENE_DEF.templates.includes(key);
setSceneName(SCENE_NAME);
document.title = `${SCENE_DEF.label} · Projector`;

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

const world = { scene, W: 1777, creatures: [], sceneName: SCENE_NAME };
world.particles = new Particles(scene);
world.backdrop = SKY ? new SkyBackdrop(scene, world.particles) : new Backdrop(scene);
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

// Top and bottom of a template's artwork (box units), so labels sit just above and below the drawing.
const boundsCache = {};
function contentBounds(tpl) {
  if (boundsCache[tpl.key]) return boundsCache[tpl.key];
  const c = document.createElement('canvas'); c.width = c.height = 175;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.scale(0.25, 0.25); drawMask(ctx, tpl, 0);
  const d = ctx.getImageData(0, 0, 175, 175).data;
  let top = 175, bottom = 0;
  for (let y = 0; y < 175; y++) for (let x = 0; x < 175; x++) if (d[(y * 175 + x) * 4 + 3] > 40) { top = Math.min(top, y); bottom = Math.max(bottom, y); }
  return (boundsCache[tpl.key] = { top: top * 4, bottom: bottom * 4 + 4 });
}

// ------------------------------------------------------------------ arrivals
const arrivals = { queue: [], cur: null };
const flash = $('flash');

function startArrival(c) {
  const W = world.W;
  const big = { owl: 600, deer: 560, goose: 620, snowflake: 560, lantern: 500, bigfoot: 640, bear: 580, otter: 560 }[c.key] || 520;
  const cx = W / 2, cyCenter = 575;
  const feetY = cyCenter - ((c.tpl.ground - 350) / 700) * big;
  c.setState('arrive');
  c.x = cx; c.y = feetY; c.size = big; c.sizeMul = 0.001; c.opacity = 1; c.opacityTarget = 1; c.haloAmt = 0.22; c.glow = 0.35;
  const bounds = contentBounds(c.tpl);
  const topY = cyCenter + ((350 - bounds.top) / 700) * big, bottomY = cyCenter - ((bounds.bottom - 350) / 700) * big;
  // A re-scanned sheet: the old version streams into the portal as sparkles and the new one takes its place.
  let dest = randomSpot(c.key, W);
  const old = c.upgradeOf && !c.upgradeOf.dead ? c.upgradeOf : null;
  if (old) {
    const qi = arrivals.queue.indexOf(old);
    if (qi >= 0) arrivals.queue.splice(qi, 1);
    const visible = qi < 0 && old.opacity > 0.3 && !['away', 'gone', 'launch', 'leave', 'recede', 'wait'].includes(old.state);
    if (visible) {
      dest = { x: old.x, y: old.y };
      for (let k = 0; k < 220; k++) {
        const px = old.x + rand(-0.35, 0.35) * old.size, py = old.y + rand(0, 0.85) * old.size, life = rand(0.75, 1.05);
        const col = old.colors[Math.floor(Math.random() * old.colors.length)];
        world.particles.spawn(px, py, (cx - px) / life, (cyCenter - py) / life, col[0], col[1], col[2], { life, size: rand(5, 10), drag: 0, grav: 0, twinkle: 1 });
      }
      world.particles.burst(old.x, old.y + old.size * 0.4, [[1, 1, 1]], 40, { speed: 120, life: 0.6, size: 10 });
    }
    old.dispose();
  }
  const upgraded = latestOnly() && (c.entry.version || 1) > 1;
  const title = labelMesh(textTexture(upgraded ? `This ${c.tpl.label} just got an upgrade!` : `A new ${c.tpl.label} has arrived`, { size: 56, weight: 500 }), 46);
  title.position.set(cx, topY + 34, 0);
  let name = null;
  if (c.nameTex) {
    name = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: c.nameTex, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
    const h = 96; name.scale.set(h * c.nameAspect, h, 1);
    name.renderOrder = ORDER.arrival + 2;
    name.position.set(cx, bottomY - 84, 0);
    scene.add(name);
  }
  const by = labelMesh(textTexture(c.nameTex ? 'drawn by' : 'drawn by a mystery artist', { size: 40, weight: 400, color: '#b9cdf0' }), 30);
  by.position.set(cx, bottomY - (c.nameTex ? 22 : 50), 0);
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
    const destSize = c.sizeAt(a.dest);
    c.x = a.from.x + (a.dest.x - a.from.x) * u;
    c.y = a.from.y + (a.dest.y - a.from.y) * u;
    c.size = a.from.size + (destSize - a.from.size) * u;
    c.haloAmt = 0.22 + (c.baseHalo - 0.22) * u;
    if (Math.random() < 0.6) { const col = c.colors[Math.floor(Math.random() * c.colors.length)]; world.particles.spawn(c.x, c.y + c.size * 0.4, rand(-30, 30), rand(-30, 30), ...col, { life: 1, size: 6 }); }
    if (u >= 1) {
      for (const m of [a.title, a.name, a.by]) if (m) { scene.remove(m); m.geometry.dispose(); if (m !== a.name) { m.material.map.dispose(); } m.material.dispose(); }
      c.startLife(a.dest);
      c.glow = 0;
      if (c.leaveAfterArrival) c.leave({ fade: c.leaveAfterArrival === 'fade' });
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

async function addEntry(entry, { arrive = true, image, name, upgradeOf = null } = {}) {
  if (entry.hidden || known.has(entry.id) || !byKey[entry.template] || !inScene(entry.template)) return;
  known.add(entry.id);
  try {
    const img = image || (await loadCanvas(entry.image));
    const nm = name !== undefined ? name : entry.name ? await loadCanvas(entry.name) : null;
    const c = new Creature(world, entry, assetsFromCanvas(img, nm));
    c.upgradeOf = upgradeOf;
    world.creatures.push(c);
    if (arrive) arrivals.queue.push(c);
    else {
      c.startLife(); c.opacity = 0;
      if (c.key === 'bigfoot') { c.goAway(); c.timer = rand(20, 120); } // Bigfoot is rarely seen
    }
    if (!arrive) enforceCap();
  } catch (e) {
    console.error('could not load scan', entry, e);
    known.delete(entry.id);
  }
}

function addDemo(key, arrive = true) {
  if (!key || !inScene(key)) key = SCENE_DEF.templates[Math.floor(Math.random() * SCENE_DEF.templates.length)];
  const tpl = byKey[key];
  const sheet = renderSheet(tpl, { scale: 1.2 });
  const r = processScan(sheet, flatSheet(sheet, tpl, 1.2));
  addEntry({ id: `demo-${Date.now()}-${Math.random()}`, template: key, at: Date.now(), demo: true }, { arrive, image: r.image, name: r.name });
}

// Clear everything off the display. The server remembers when, so a reload doesn't bring them back
// (new scans still arrive; "Bring back all drawings" in the control panel undoes it).
function clearAll() {
  for (const c of arrivals.queue) c.dispose();
  arrivals.queue.length = 0;
  world.creatures.forEach((c) => c.leave({ fade: true }));
}

// Undo a clear: everyone who isn't already on screen fades back in.
function restoreAll() {
  settings.clearedAt = 0;
  const onScreen = new Set(world.creatures.filter((c) => !c.dead && c.state !== 'leave').map((c) => c.id));
  for (const id of [...known]) if (!onScreen.has(id)) known.delete(id);
  loadExisting();
}

// Which saved scans belong on screen: visible, in this scene, not cleared, and (in "latest only" mode)
// just the newest version of each printed sheet.
const latestOnly = () => settings.revisions !== 'all';
function wantedScans(all) {
  let list = all.filter((s) => !s.hidden && inScene(s.template) && (s.at || 0) > (settings.clearedAt || 0));
  if (latestOnly()) {
    const newest = {};
    for (const s of list) if (s.sheet) newest[s.sheet] = s;
    list = list.filter((s) => !s.sheet || newest[s.sheet] === s);
  }
  return list.slice(-CAP);
}

// A new scan arrived. If it's the same sheet as a creature already here, it upgrades that creature.
function onScan(entry) {
  let old = null;
  if (latestOnly() && entry.sheet) old = world.creatures.find((c) => !c.dead && c.entry.sheet === entry.sheet && c.state !== 'leave');
  addEntry(entry, { arrive: true, upgradeOf: old });
}

// Bring the screen in line with the saved scans after a hide / show / delete in the gallery.
async function resync() {
  try {
    const want = wantedScans(await (await fetch('/api/scans')).json());
    const ids = new Set(want.map((s) => s.id));
    for (const c of world.creatures) {
      if (c.dead || c.entry.demo || ids.has(c.id) || arrivals.queue.includes(c) || ['arrive', 'leave'].includes(c.state)) continue;
      c.leave({ fade: true });
    }
    const here = new Set(world.creatures.filter((c) => !c.dead && c.state !== 'leave').map((c) => c.id));
    for (const id of [...known]) if (!here.has(id) && !String(id).startsWith('demo-')) known.delete(id);
    want.forEach((s, i) => setTimeout(() => addEntry(s, { arrive: false }), i * 120));
  } catch (e) { console.warn('resync failed', e); }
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
    const list = world.creatures.filter((c) => !c.dead && c.key !== 'penguin' && !['arrive', 'leave', 'away', 'recede', 'wait'].includes(c.state)).sort(() => Math.random() - 0.5);
    const gap = Math.min(0.8, 24 / Math.max(1, list.length));
    list.forEach((c, i) => show.launches.push({ c, at: 1.2 + i * gap }));
    world.creatures.filter((c) => c.key === 'penguin' && !c.dead).forEach((c) => c.party()); // the penguins put on party hats and dance
    for (let k = 0; k < 6; k++) firework(true);
  }

  // Rockets from the ground on the wall; shells bursting all over the sky on the ceiling.
  function firework(big) {
    if (SKY) world.fireworks.shell(rand(0.08, 0.92) * world.W, rand(90, 910), undefined, { big });
    else world.fireworks.launch(rand(0.08, 0.92) * world.W, rand(600, 930), undefined, { big });
  }

  function update(dt) {
    const remaining = (target - Date.now()) / 1000;
    // corner clock, last 3 hours
    if (clockOn && remaining > 60 && remaining < 3 * 3600) { // the big countdown takes over for the last minute
      const s = Math.ceil(remaining), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
      el.clock.textContent = `${YEAR} in ${h ? h + ':' : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(sec).padStart(2, '0')}`;
      el.clock.classList.add('on');
    } else el.clock.classList.remove('on');
    // big countdown
    if (remaining > 0 && remaining <= 60) {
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
          firework(Math.random() < 0.25);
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

// ------------------------------------------------------------------ crowd: with lots of drawings, some wander off-screen for a while
const CROWD = Number(params.get('crowd') || (SKY ? 15 : 18));
let crowdT = 6;
function updateCrowd(dt) {
  if (midnight.busy()) return;
  for (const c of world.creatures) if (c.state === 'away' && c.timer < 0) c.comeBack();
  crowdT -= dt;
  if (crowdT > 0) return;
  const visible = world.creatures.filter((c) => !c.dead && !c.roaming && !['away', 'leave', 'recede', 'gone', 'arrive', 'launch', 'wait'].includes(c.state));
  const excess = visible.length - CROWD;
  crowdT = excess > 6 ? rand(1, 2.5) : rand(3, 7); // much too crowded: thin out faster
  if (excess <= 0) return;
  const pool = visible.filter((c) => c.lastBack === undefined || c.pose.t - c.lastBack > 25);
  const pick = pool[Math.floor(Math.random() * pool.length)];
  if (pick) pick.wanderOff();
}

// ------------------------------------------------------------------ spotlight: periodically show who drew what
let spotlightT = 20;
function updateSpotlight(dt) {
  spotlightT -= dt;
  if (spotlightT > 0) return;
  spotlightT = rand(14, 26);
  const pool = world.creatures.filter((c) => c.nameMesh && !c.dead && !['arrive', 'leave', 'launch', 'gone', 'away', 'recede', 'wait', 'melt'].includes(c.state));
  if (pool.length) pool[Math.floor(Math.random() * pool.length)].showName(6);
}

// ------------------------------------------------------------------ live connection
function connect() {
  const es = new EventSource('/events');
  const dot = $('conn');
  es.onopen = () => dot.classList.add('ok');
  es.onerror = () => dot.classList.remove('ok');
  es.addEventListener('scan', (e) => onScan(JSON.parse(e.data)));
  es.addEventListener('hide', (e) => { removeEntry(JSON.parse(e.data).id); resync(); });
  es.addEventListener('show', () => resync());
  es.addEventListener('command', (e) => runCommand(JSON.parse(e.data)));
  es.addEventListener('settings', (e) => {
    const s = JSON.parse(e.data);
    if ((!pinned && s.scene !== SCENE_NAME) || (s.revisions || 'latest') !== (settings.revisions || 'latest')) location.reload();
  });
}

function runCommand(cmd) {
  if (cmd.cmd === 'demo') for (let i = 0; i < (cmd.n || 1); i++) setTimeout(() => addDemo(cmd.template, cmd.arrive !== false), i * 150);
  if (cmd.cmd === 'midnight') midnight.test(cmd.seconds || 15);
  if (cmd.cmd === 'clear') clearAll();
  if (cmd.cmd === 'restore') restoreAll();
  if (cmd.cmd === 'reload') location.reload();
}

async function loadExisting() {
  try {
    const all = await (await fetch('/api/scans')).json();
    const visible = wantedScans(all);
    visible.forEach((s, i) => setTimeout(() => addEntry(s, { arrive: false }), i * 120));
  } catch (e) { console.warn('no existing scans', e); }
}

// ------------------------------------------------------------------ keyboard
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'f') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  if (k === 'd') addDemo(undefined, !e.shiftKey);
  if (k === 'm') midnight.test(65);
  if (k === 'c') midnight.toggleClock();
  if (k === 'x') fetch('/api/command', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cmd: 'clear' }) }).catch(clearAll);
  if (k === 'b') fetch('/api/command', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cmd: 'restore' }) }).catch(restoreAll);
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
  world.backdrop.update(t, midnight.dim() * arrivalDim, dt);
  midnight.update(dt);
  updateArrival(dt);
  updateSpotlight(dt);
  updateCrowd(dt);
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
for (let i = 0; i < demoN; i++) setTimeout(() => addDemo(SCENE_DEF.templates[i % SCENE_DEF.templates.length], false), i * 100);
$('hint').textContent = `${SCENE_DEF.label}${pinned ? ' (pinned)' : ''} · Press F for fullscreen · H for help`;
world.camera = camera;
window.__world = world; // handy for debugging in the console
