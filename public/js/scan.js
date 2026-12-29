// Scan station: watches the webcam for a template sheet, captures when it's held still, uploads the cut-out.
import { detectSheet, processScan, uploadScan } from './pipeline.js';
import { keepAwake } from './wakelock.js';

const $ = (id) => document.getElementById(id);
const video = $('video'), overlay = $('overlay'), octx = overlay.getContext('2d');
const frame = document.createElement('canvas'), fctx = frame.getContext('2d', { willReadFrequently: true });

const HOLD_MS = 900;          // how long the sheet must stay still
const STILL = 0.012;          // max movement (fraction of frame width) over HOLD_MS
const COOLDOWN_MS = 4500;     // result screen time
let state = 'search';         // search | hold | busy | result | remove
let history = [];             // [{t, sheet}]
let lastKey = null, goneSince = 0, resultUntil = 0;

function say(text, sub = '') { $('msg').innerHTML = text + (sub ? `<small>${sub}</small>` : ''); }

// ------------------------------------------------------------------ camera
// Phones and tablets start on the back camera (point it at the sheet); laptops use their webcam. The preview is
// mirrored only for a camera that faces the person holding the sheet, like a laptop webcam or a phone's selfie
// camera, so it moves like a mirror; the back camera shows the scene as it is. The ⇋ button still flips it.
// ?camera=front or ?camera=back picks a camera. ?kiosk=1 is the walk-up mode the iPad scanner app uses: front
// camera, no buttons, and the camera restarts by itself if it ever drops.
const params = new URLSearchParams(location.search);
const KIOSK = params.has('kiosk');
const WANT = params.get('camera') || (KIOSK ? 'front' : '');
const TOUCH = matchMedia('(pointer: coarse)').matches;
const POINT = WANT === 'back' || (TOUCH && WANT !== 'front'); // guests point the camera at the sheet (vs. hold it up)
const ASK = POINT ? 'Point the camera at a drawing' : 'Hold your drawing up to the camera';
if (KIOSK) document.body.classList.add('kiosk');
if (POINT) document.querySelector('footer .tips').textContent = 'Tip: lay the page flat in good light and fit all four corner squares in the picture.';
else if (TOUCH || KIOSK) document.querySelector('footer .tips').textContent = 'Hold the page by its sides, facing the screen, with all four corner squares showing.';
const setMirror = (on) => { video.classList.toggle('mirror', on); overlay.classList.toggle('mirror', on); };

async function startCamera(deviceId) {
  if (!navigator.mediaDevices?.getUserMedia) {
    const httpsUrl = `https://${location.hostname}:8443${location.pathname}`;
    $('stage').innerHTML = `<div class="error">This browser won't share the camera over plain http.<br>Open <code>${httpsUrl}</code> instead<br>(and click through the “not private” warning, since it's your own laptop).<br><br>Or use the 📷 Photo button below.</div>`;
    say('Camera unavailable');
    return;
  }
  try {
    if (video.srcObject) video.srcObject.getTracks().forEach((t) => t.stop());
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: POINT ? 'environment' : 'user' } }), width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false,
    });
    video.srcObject = stream;
    const track = stream.getVideoTracks()[0], facing = track.getSettings().facingMode;
    track.onended = () => setTimeout(() => startCamera(deviceId), 1000); // the camera dropped out: start it again
    setMirror(facing ? facing === 'user' : !(TOUCH || /back|rear|environment/i.test(track.label)));
    await video.play();
    const devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
    const current = stream.getVideoTracks()[0].getSettings().deviceId;
    $('cams').innerHTML = devices.map((d, i) => `<option value="${d.deviceId}" ${d.deviceId === current ? 'selected' : ''}>${d.label || 'Camera ' + (i + 1)}</option>`).join('');
    $('cams').style.display = devices.length > 1 ? '' : 'none';
    say(ASK, 'all four corner squares need to be visible');
    requestAnimationFrame(loop);
  } catch (e) {
    console.error(e);
    say('Camera blocked', KIOSK ? 'allow camera access for this app in Settings' : 'allow camera access in the address bar, then reload');
    if (KIOSK) setTimeout(() => startCamera(deviceId), 3000);
  }
}
$('cams').onchange = (e) => startCamera(e.target.value);
$('mirrorBtn').onclick = () => setMirror(!video.classList.contains('mirror'));

// ------------------------------------------------------------------ detection loop
let lastDetect = 0;
function loop(now) {
  requestAnimationFrame(loop);
  if (!video.videoWidth || now - lastDetect < 110) return;
  lastDetect = now;
  if (frame.width !== video.videoWidth) {
    frame.width = overlay.width = video.videoWidth;
    frame.height = overlay.height = video.videoHeight;
    $('cam').style.aspectRatio = `${video.videoWidth} / ${video.videoHeight}`;
  }
  fctx.drawImage(video, 0, 0);
  const sheet = detectSheet(frame);
  draw(sheet);
  step(sheet, now);
}

function draw(sheet) {
  octx.clearRect(0, 0, overlay.width, overlay.height);
  if (!sheet.points.length) return;
  const pts = [...sheet.points].sort((a, b) => a.k - b.k);
  octx.lineWidth = overlay.width / 300;
  octx.strokeStyle = state === 'hold' ? 'rgba(159,216,255,.95)' : 'rgba(255,255,255,.6)';
  octx.fillStyle = 'rgba(159,216,255,.9)';
  if (pts.length >= 3) { octx.beginPath(); pts.forEach((p, i) => (i ? octx.lineTo(p.x, p.y) : octx.moveTo(p.x, p.y))); octx.closePath(); octx.stroke(); }
  for (const p of pts) { octx.beginPath(); octx.arc(p.x, p.y, overlay.width / 90, 0, 7); octx.fill(); }
}

function setRing(f) {
  $('ring').classList.toggle('on', f > 0);
  $('ringfg').setAttribute('stroke-dashoffset', String(314 * (1 - f)));
}

function step(sheet, now) {
  const has = !!sheet.template;
  if (state === 'busy') return;
  if (state === 'result') {
    if (now < resultUntil) return;
    $('result').classList.remove('on');
    state = 'remove';
  }
  if (state === 'remove') {
    // Wait until that sheet is taken away (or a different one appears) so we don't scan it twice.
    if (has && sheet.template.key === lastKey) { goneSince = 0; say('Take your drawing away', 'next artist, step up!'); return; }
    if (!goneSince) goneSince = now;
    if (now - goneSince < 700 && !(has && sheet.template.key !== lastKey)) return;
    state = 'search';
  }
  if (!has) {
    history = [];
    setRing(0);
    say(sheet.all > 0 ? 'Almost! Show all four corners' : ASK, sheet.all > 0 ? (TOUCH ? 'fit all four corner squares in the picture' : 'hold it by the sides so your fingers don’t cover the squares') : 'all four corner squares need to be visible');
    state = 'search';
    return;
  }
  history.push({ t: now, sheet });
  history = history.filter((h) => now - h.t <= HOLD_MS + 200 && h.sheet.template.key === sheet.template.key);
  const oldest = history[0];
  const span = now - oldest.t;
  const moved = Math.max(...sheet.points.map((p) => {
    const q = oldest.sheet.points.find((o) => o.k === p.k);
    return q ? Math.hypot(p.x - q.x, p.y - q.y) : Infinity;
  })) / frame.width;
  if (moved > STILL) { history = [{ t: now, sheet }]; }
  const progress = Math.min(1, (now - history[0].t) / HOLD_MS);
  state = 'hold';
  setRing(progress);
  say('Hold still…', `scanning your ${sheet.template.label.toLowerCase()}`);
  if (progress >= 1 && span >= HOLD_MS * 0.8) capture(sheet);
}

async function capture(sheet) {
  state = 'busy';
  setRing(0);
  const flash = $('flash');
  flash.style.transition = 'none'; flash.style.opacity = 0.85;
  requestAnimationFrame(() => { flash.style.transition = 'opacity .6s'; flash.style.opacity = 0; });
  say('Got it!', 'sending it into the winter wonderland…');
  try {
    // Re-detect on this exact frame for the most accurate corners.
    const fresh = detectSheet(frame, 1920);
    const use = fresh.template && fresh.template.key === sheet.template.key && fresh.points.length >= sheet.points.length ? fresh : sheet;
    if (use.serial === null || use.serial === undefined) use.serial = fresh.serial ?? sheet.serial ?? null;
    const result = processScan(frame, use);
    const entry = await uploadScan(result);
    showResult(result, entry);
    lastKey = result.template.key;
  } catch (e) {
    console.error(e);
    say('Hmm, that didn’t work', 'try again: hold it flat and still');
    state = 'search';
  }
}

function showResult(result, entry = {}) {
  const box = $('resultImg'); box.innerHTML = '';
  box.append(result.image);
  $('resultText').textContent = entry.version > 1
    ? `Welcome back! Your ${result.template.label.toLowerCase()} is getting an upgrade`
    : `Your ${result.template.label.toLowerCase()} is on its way`;
  $('result').classList.add('on');
  say('✨');
  state = 'result';
  resultUntil = performance.now() + COOLDOWN_MS;
  goneSince = 0;
}

// ------------------------------------------------------------------ photo fallback (also works on phones)
$('file').onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  e.target.value = '';
  let c;
  try {
    c = f.type === 'application/pdf' || /\.pdf$/i.test(f.name) ? await pdfToCanvas(f) : await imageToCanvas(f);
  } catch (err) { console.error(err); say('Couldn’t open that file', String(err.message || err)); return; }
  const sheet = detectSheet(c, 1600);
  if (!sheet.template) { say('Couldn’t find the corner squares', 'take the photo straight on, with all four corners in view'); return; }
  state = 'busy';
  try {
    const result = processScan(c, sheet);
    const entry = await uploadScan(result);
    showResult(result, entry);
    lastKey = null;
  } catch (err) { console.error(err); say('Upload failed', String(err.message || err)); state = 'search'; }
};

async function imageToCanvas(f) {
  say('Reading photo…');
  const bmp = await createImageBitmap(f);
  const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
  c.getContext('2d', { willReadFrequently: true }).drawImage(bmp, 0, 0);
  return c;
}

// Render page 1 of a PDF (e.g. a digitally coloured template) at ~180 dpi.
async function pdfToCanvas(f) {
  say('Reading PDF…');
  const pdfjs = await import('/vendor/pdfjs/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs';
  const doc = await pdfjs.getDocument({ data: await f.arrayBuffer() }).promise;
  const page = await doc.getPage(1);
  const viewport = page.getViewport({ scale: 2.5 });
  const c = document.createElement('canvas'); c.width = Math.round(viewport.width); c.height = Math.round(viewport.height);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, canvas: c, viewport }).promise;
  return c;
}

// ------------------------------------------------------------------ server connection indicator
const es = new EventSource('/events');
es.onopen = () => { $('dot').classList.add('ok'); $('conn').textContent = 'connected to the wall'; };
es.onerror = () => { $('dot').classList.remove('ok'); $('conn').textContent = 'reconnecting…'; };

startCamera();
keepAwake();
if (KIOSK) document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !(video.srcObject?.getVideoTracks()[0]?.readyState === 'live')) startCamera();
});
