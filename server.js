/* EasyTrip server: serves the app and a tiny sync API so both phones share
   checklists and the luggage tracker. Node.js only, no dependencies.

   State shape (saved to DATA_DIR/state.json):
     { "<key>": { "<field>": { "v": <value>, "ts": <ms>, "by": "<name>" } } }
   Each field is merged on its own (newest ts wins), so two phones ticking
   different items at the same time never overwrite each other. */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const PORT = Number(process.env.PORT) || 80;
const ROOT = path.join(__dirname, 'app');
const DATA_DIR = process.env.DATA_DIR || '/data';
const FILE = path.join(DATA_DIR, 'state.json');

const KEY_RE = /^(buy|pack|rate|opts|lug:[A-Za-z0-9_-]{1,40})$/;   // only these keys are shared
const FIELD_RE = /^[A-Za-z0-9_-]{1,40}$/;
const MAX_BODY = 256 * 1024;
const MAX_FIELDS = 200;

/* ---------- state ---------- */
let state = {};
try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch { /* read-only is handled on save */ }
try { state = JSON.parse(fs.readFileSync(FILE, 'utf8')) || {}; } catch { state = {}; }

let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const tmp = FILE + '.tmp';
    try { fs.writeFileSync(tmp, JSON.stringify(state)); fs.renameSync(tmp, FILE); }
    catch (e) { console.error('save failed:', e.message); }
  }, 200);
}

function applyChanges(changes) {
  let applied = 0;
  for (const c of changes) {
    if (!c || !KEY_RE.test(String(c.k)) || !FIELD_RE.test(String(c.f))) continue;
    const ts = Number(c.ts); if (!Number.isFinite(ts) || ts <= 0 || ts > Date.now() + 864e5) continue;
    const v = c.v;
    if (!(v === null || ['string', 'number', 'boolean'].includes(typeof v))) continue;  // flat values only
    if (typeof v === 'string' && v.length > 500) continue;
    const bucket = state[c.k] || (state[c.k] = {});
    if (!bucket[c.f] && Object.keys(bucket).length >= MAX_FIELDS) continue;
    const cur = bucket[c.f];
    if (cur && cur.ts >= ts) continue;                                                 // newest wins
    bucket[c.f] = { v, ts, by: String(c.by || '').slice(0, 30) };
    applied++;
  }
  if (applied) save();
  return applied;
}

/* ---------- http helpers ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };
const SECURITY = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' };

function send(req, res, status, body, headers = {}) {
  const h = Object.assign({}, SECURITY, headers);
  const text = /text|javascript|json|svg|manifest/.test(h['Content-Type'] || '');
  if (text && body.length > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    body = zlib.gzipSync(body); h['Content-Encoding'] = 'gzip'; h['Vary'] = 'Accept-Encoding';
  }
  h['Content-Length'] = body.length;
  res.writeHead(status, h); res.end(req.method === 'HEAD' ? undefined : body);
}
const json = (req, res, status, obj) => send(req, res, status, Buffer.from(JSON.stringify(obj)), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });

function cacheFor(file) {
  if (file.endsWith('sw.js')) return 'no-store';
  if (/\.(html|js|webmanifest)$/.test(file)) return 'no-cache';   // always fetch fresh app code & itinerary
  return 'public, max-age=604800';
}

function serveStatic(req, res, urlPath) {
  let rel;
  try { rel = decodeURIComponent(urlPath); } catch { return send(req, res, 400, Buffer.from('Bad request')); }
  let file = path.normalize(path.join(ROOT, rel));
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) return send(req, res, 403, Buffer.from('Forbidden'));
  fs.stat(file, (err, st) => {
    if (!err && st.isDirectory()) file = path.join(file, 'index.html');
    fs.readFile(file, (err2, data) => {
      if (err2) {   // unknown path: hand back the app (hash routing lives in the page)
        return fs.readFile(path.join(ROOT, 'index.html'), (e3, idx) => e3 ? send(req, res, 404, Buffer.from('Not found'))
          : send(req, res, 200, idx, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' }));
      }
      send(req, res, 200, data, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': cacheFor(file) });
    });
  });
}

/* ---------- routes ---------- */
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;

  if (p === '/healthz') return send(req, res, 200, Buffer.from('ok\n'), { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });

  if (p === '/api/state') {
    if (req.method === 'GET') return json(req, res, 200, { ok: true, now: Date.now(), state });
    if (req.method === 'POST') {
      let size = 0; const chunks = [];
      req.on('data', c => { size += c.length; if (size > MAX_BODY) { req.destroy(); } else chunks.push(c); });
      req.on('end', () => {
        let body; try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return json(req, res, 400, { ok: false, error: 'bad json' }); }
        const changes = Array.isArray(body?.changes) ? body.changes.slice(0, 500) : [];
        const applied = applyChanges(changes);
        json(req, res, 200, { ok: true, applied, now: Date.now(), state });
      });
      return;
    }
    return json(req, res, 405, { ok: false, error: 'method not allowed' });
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') return send(req, res, 405, Buffer.from('Method not allowed'));
  serveStatic(req, res, p);
});

server.listen(PORT, () => console.log(`EasyTrip on :${PORT} · data in ${FILE}`));
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => {
  clearTimeout(saveTimer);
  try { fs.writeFileSync(FILE, JSON.stringify(state)); } catch { /* best effort */ }
  process.exit(0);
});
