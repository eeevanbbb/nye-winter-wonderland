// NYE Winter Wonderland: a local server for the projector display, the scan station and the printables.
// Run: npm start   (HTTP on :8080, HTTPS on :8443 so other laptops/phones may use their camera)
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { SCENES, DEFAULT_SCENE } from './public/js/scenes.js';
import { SERIAL, byKey } from './public/js/templates.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const HTTP_PORT = Number(process.env.PORT || 8080);
const HTTPS_PORT = Number(process.env.HTTPS_PORT || 8443);
const SCANS = path.join(ROOT, 'scans');
const INDEX = path.join(SCANS, 'index.json');
fs.mkdirSync(SCANS, { recursive: true });
const PRINTED = path.join(ROOT, 'printed'); // PDFs made on the print page, and the log of which sheet numbers they contain
fs.mkdirSync(PRINTED, { recursive: true });
const PRINT_LOG = path.join(PRINTED, 'printed-sheets.json');

const MOUNTS = [
  ['/vendor/three/', path.join(ROOT, 'node_modules/three/')],
  ['/vendor/aruco/', path.join(ROOT, 'node_modules/js-aruco2/src/')],
  ['/vendor/pdfjs/', path.join(ROOT, 'node_modules/pdfjs-dist/build/')],
  ['/scans/', SCANS + '/'],
  ['/printed/', PRINTED + '/'],
  ['/', path.join(ROOT, 'public/')],
];
const PAGES = { '/': '/index.html', '/display': '/display.html', '/scan': '/scan.html', '/print': '/print.html', '/gallery': '/gallery.html', '/test': '/test.html' };
const TYPES = { '.pdf': 'application/pdf', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' };

// ------------------------------------------------------------------ scan index
let scans = [];
try { scans = JSON.parse(fs.readFileSync(INDEX, 'utf8')); } catch { scans = []; }
const saveIndex = () => fs.writeFileSync(INDEX, JSON.stringify(scans, null, 1));
const SETTINGS = path.join(SCANS, 'settings.json');
const SERIALS = path.join(SCANS, 'serials.json'); // next sheet number to print, per template
function allocateSerials(want) {
  let next = {};
  try { next = JSON.parse(fs.readFileSync(SERIALS, 'utf8')); } catch { /* first print */ }
  const out = {};
  for (const [key, n] of Object.entries(want)) {
    if (!byKey[key] || !(n > 0)) continue;
    out[key] = [];
    for (let i = 0; i < Math.min(500, n | 0); i++) { out[key].push((next[key] || 0) % SERIAL.count); next[key] = (next[key] || 0) + 1; }
  }
  fs.writeFileSync(SERIALS, JSON.stringify(next));
  return out;
}
const readPrintLog = () => { try { return JSON.parse(fs.readFileSync(PRINT_LOG, 'utf8')); } catch { return []; } };
let settings = { scene: DEFAULT_SCENE, revisions: 'latest' }; // revisions: 'latest' (a re-scanned sheet replaces its creature) | 'all'
try { settings = { ...settings, ...JSON.parse(fs.readFileSync(SETTINGS, 'utf8')) }; } catch { /* first run */ }

// ------------------------------------------------------------------ live events (Server-Sent Events)
const clients = new Set();
function broadcast(type, data) {
  const msg = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) res.write(msg);
}
setInterval(() => { for (const res of clients) res.write(': ping\n\n'); }, 20000);

// ------------------------------------------------------------------ helpers
function readBody(req, limit = 25e6, raw = false) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { const b = Buffer.concat(chunks); resolve(raw ? b : b.toString('utf8')); });
    req.on('error', reject);
  });
}
const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
const dataUrlToBuffer = (s) => (typeof s === 'string' && s.startsWith('data:image/png;base64,') ? Buffer.from(s.slice(22), 'base64') : null);

function serveStatic(req, res, urlPath) {
  for (const [prefix, dir] of MOUNTS) {
    if (!urlPath.startsWith(prefix)) continue;
    const file = path.normalize(path.join(dir, decodeURIComponent(urlPath.slice(prefix.length))));
    if (!file.startsWith(dir)) break;
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) { res.writeHead(404); res.end('Not found'); return; }
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
      fs.createReadStream(file).pipe(res);
    });
    return;
  }
  res.writeHead(404); res.end('Not found');
}

// ------------------------------------------------------------------ request handler
async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    if (p === '/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
      res.write('retry: 2000\n\n');
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    if (p === '/api/info') return json(res, 200, { ips: lanIPs(), httpPort: HTTP_PORT, httpsPort: HTTPS_PORT });
    if (p === '/api/scans' && req.method === 'GET') return json(res, 200, scans);
    if (p === '/api/settings' && req.method === 'GET') return json(res, 200, settings);
    if (p === '/api/settings' && req.method === 'POST') {
      const body = JSON.parse(await readBody(req));
      if (body.scene && !SCENES[body.scene]) return json(res, 400, { error: 'unknown scene' });
      if (body.revisions && !['latest', 'all'].includes(body.revisions)) return json(res, 400, { error: 'revisions must be latest or all' });
      settings = { ...settings, ...(body.scene ? { scene: body.scene } : {}), ...(body.revisions ? { revisions: body.revisions } : {}) };
      fs.writeFileSync(SETTINGS, JSON.stringify(settings, null, 1));
      broadcast('settings', settings);
      console.log(`🎬 scene: ${SCENES[settings.scene].label}, re-scans: ${settings.revisions === 'all' ? 'all versions' : 'latest only'}`);
      return json(res, 200, { ...settings, displays: clients.size });
    }
    // Print batches: hand out fresh sheet numbers for { owl: 5, deer: 3, ... }, log them, then store the PDF.
    if (p === '/api/print-batches' && req.method === 'GET') return json(res, 200, readPrintLog());
    if (p === '/api/print-batch' && req.method === 'POST') {
      const want = JSON.parse(await readBody(req));
      const sheets = allocateSerials(want);
      const total = Object.values(sheets).reduce((a, l) => a + l.length, 0);
      if (!total) return json(res, 400, { error: 'nothing to print' });
      const now = new Date();
      const batch = `sheets-${now.toISOString().slice(0, 19).replace('T', '_').replace(/:/g, '-')}`;
      const log = readPrintLog();
      log.push({ batch, created: now.toISOString(), total, sheets, pdf: null });
      fs.writeFileSync(PRINT_LOG, JSON.stringify(log, null, 1));
      console.log(`🖨  print batch ${batch}: ${total} sheets`);
      return json(res, 200, { batch, sheets });
    }
    const pdfMatch = p.match(/^\/api\/print-batch\/(sheets-[\w-]+)\.pdf$/);
    if (pdfMatch && req.method === 'PUT') {
      const log = readPrintLog(), entry = log.find((b) => b.batch === pdfMatch[1]);
      if (!entry) return json(res, 404, { error: 'unknown batch' });
      const pdf = await readBody(req, 400e6, true);
      if (pdf.subarray(0, 5).toString() !== '%PDF-') return json(res, 400, { error: 'not a PDF' });
      const file = path.join(PRINTED, `${entry.batch}.pdf`);
      fs.writeFileSync(file, pdf);
      entry.pdf = `printed/${entry.batch}.pdf`;
      fs.writeFileSync(PRINT_LOG, JSON.stringify(log, null, 1));
      console.log(`🖨  saved ${entry.pdf} (${(pdf.length / 1e6).toFixed(1)} MB)`);
      return json(res, 200, { ...entry, file });
    }
    if (p === '/api/scan' && req.method === 'POST') {
      const body = JSON.parse(await readBody(req));
      const img = dataUrlToBuffer(body.image);
      if (!img || typeof body.template !== 'string') return json(res, 400, { error: 'bad scan' });
      const id = `${new Date().toISOString().replace(/[:.]/g, '-')}-${body.template}`;
      fs.writeFileSync(path.join(SCANS, `${id}.png`), img);
      const name = dataUrlToBuffer(body.name);
      if (name) fs.writeFileSync(path.join(SCANS, `${id}-name.png`), name);
      const raw = dataUrlToBuffer(body.raw);
      if (raw) fs.writeFileSync(path.join(SCANS, `${id}-page.png`), raw);
      const entry = { id, template: body.template, image: `/scans/${id}.png`, name: name ? `/scans/${id}-name.png` : null, page: raw ? `/scans/${id}-page.png` : null, at: Date.now(), demo: !!body.demo };
      // Same printed sheet scanned again? Then this is a new version of that drawing.
      if (Number.isInteger(body.serial) && body.serial >= 0 && body.serial < SERIAL.count) {
        entry.sheet = `${body.template}:${body.serial}`;
        const prev = scans.filter((x) => x.sheet === entry.sheet).pop();
        entry.version = prev ? (prev.version || 1) + 1 : 1;
        if (prev) entry.prev = prev.id;
      }
      scans.push(entry); saveIndex();
      broadcast('scan', entry);
      console.log(entry.version > 1 ? `✨ ${entry.template} re-scanned: version ${entry.version}` : `✨ new ${entry.template} scanned (${scans.length} total)`);
      return json(res, 200, entry);
    }
    if (p === '/api/hide' && req.method === 'POST') {
      const { id, hidden = true } = JSON.parse(await readBody(req));
      const s = scans.find((x) => x.id === id);
      if (!s) return json(res, 404, { error: 'unknown id' });
      s.hidden = !!hidden; saveIndex();
      broadcast(s.hidden ? 'hide' : 'show', s);
      return json(res, 200, s);
    }
    if (p === '/api/delete' && req.method === 'POST') { // permanent: removes the entry and its image files
      const { id } = JSON.parse(await readBody(req));
      const i = scans.findIndex((x) => x.id === id);
      if (i < 0) return json(res, 404, { error: 'unknown id' });
      const [s] = scans.splice(i, 1);
      saveIndex();
      for (const url of [s.image, s.name, s.page]) {
        if (!url) continue;
        const file = path.join(SCANS, path.basename(url)); // basename: never touch anything outside scans/
        fs.rm(file, { force: true }, () => {});
      }
      broadcast('hide', s); // displays remove it the same way as a hide
      console.log(`🗑  deleted ${s.id}`);
      return json(res, 200, { ok: true });
    }
    if (p === '/api/command' && req.method === 'POST') {
      const cmd = JSON.parse(await readBody(req));
      if (cmd.cmd === 'clear' || cmd.cmd === 'restore') {
        settings = { ...settings, clearedAt: cmd.cmd === 'clear' ? Date.now() : 0 };
        fs.writeFileSync(SETTINGS, JSON.stringify(settings, null, 1));
      }
      broadcast('command', cmd);
      return json(res, 200, { ok: true, displays: clients.size });
    }
    serveStatic(req, res, PAGES[p] || p);
  } catch (e) {
    console.error(e);
    json(res, 500, { error: String(e.message || e) });
  }
}

// ------------------------------------------------------------------ networking + TLS
function lanIPs() {
  return Object.values(os.networkInterfaces()).flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
}

function ensureCert() {
  const dir = path.join(ROOT, 'certs');
  const key = path.join(dir, 'key.pem'), cert = path.join(dir, 'cert.pem'), stamp = path.join(dir, 'ips.txt');
  const ips = lanIPs().sort().join(',');
  fs.mkdirSync(dir, { recursive: true });
  const current = fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === ips && fs.existsSync(key) && fs.existsSync(cert);
  if (!current) {
    const san = ['DNS:localhost', 'IP:127.0.0.1', ...lanIPs().map((ip) => `IP:${ip}`)].join(',');
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '60',
      '-subj', '/CN=NYE Winter Wonderland', '-addext', `subjectAltName=${san}`], { stdio: 'ignore' });
    fs.writeFileSync(stamp, ips);
  }
  return { key: fs.readFileSync(key), cert: fs.readFileSync(cert) };
}

http.createServer(handle).listen(HTTP_PORT, '0.0.0.0');
let httpsOk = false;
try {
  https.createServer(ensureCert(), handle).listen(HTTPS_PORT, '0.0.0.0');
  httpsOk = true;
} catch (e) {
  console.warn('⚠️  Could not start HTTPS (is openssl installed?):', e.message);
}

// Keep the Mac awake while the server runs: no sleeping, no dimming, no screensaver (until you stop it with
// Ctrl+C). caffeinate exits by itself when this process does. Set NO_CAFFEINATE=1 to skip.
let awake = false;
if (process.platform === 'darwin' && !process.env.NO_CAFFEINATE) {
  try {
    const c = spawn('caffeinate', ['-d', '-i', '-m', '-u', '-w', String(process.pid)], { stdio: 'ignore' });
    c.on('error', () => {});
    awake = true;
  } catch { /* not available */ }
}

// Announce the scan station on the wifi (Bonjour), so the iPad app finds this laptop by itself.
let bonjour = null;
if (httpsOk && process.platform === 'darwin') {
  try {
    const ips = lanIPs();
    bonjour = spawn('dns-sd', ['-R', 'NYE Winter Wonderland', '_nyescan._tcp', 'local', String(HTTPS_PORT), `ip=${ips[0] || ''}`, `ips=${ips.join(',')}`, `port=${HTTPS_PORT}`, 'path=/scan'], { stdio: 'ignore' });
    bonjour.on('error', () => { bonjour = null; });
  } catch { bonjour = null; }
}
const stopChildren = () => { try { bonjour?.kill(); } catch {} };
process.on('exit', stopChildren);
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { stopChildren(); process.exit(0); });

const ip = lanIPs()[0] || 'localhost';
console.log(`
❄️  NYE Winter Wonderland is running

  Projector display   http://localhost:${HTTP_PORT}/display
  Printable templates http://localhost:${HTTP_PORT}/print
  Control panel       http://localhost:${HTTP_PORT}/
  Gallery             http://localhost:${HTTP_PORT}/gallery
${httpsOk ? `
  Scan station (on another laptop on this wifi):
                      https://${ip}:${HTTPS_PORT}/scan
                      (click through the "not private" warning once: it's your own laptop)
                      (a phone or iPad works too: it uses the back camera)
                      (the iPad scanner app finds this laptop by itself)` : ''}
${awake ? '  ☕ Keeping this Mac awake while the server runs (Ctrl+C to stop).\n' : ''}`);
