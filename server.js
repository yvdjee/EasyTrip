/* EasyTrip server: serves the app, stores trips in SQLite, runs the Claude itinerary generator,
   and syncs shared checklists between phones. Node.js 22.5+ only (built-in node:sqlite), no npm deps.

   API (JSON):
     GET    /api/info                         → { ai, defaultAi, providers }
     GET|PUT /api/settings                    → default AI, keys (write-only), models
     POST   /api/settings/test                → check an API key
     POST   /api/suggest                      → nearby places for one must-visit
     GET    /api/trips                        → list
     POST   /api/trips                        → create { title, destination, start, end, travellers, inputs, hotels, generate }
     GET    /api/trips/:id                    → trip + hotels + versions + latest job
     PUT    /api/trips/:id                    → update title/destination/dates/travellers/inputs
     DELETE /api/trips/:id
     PUT    /api/trips/:id/hotels             → { hotels, regenerate } → { changed, job? }
     POST   /api/trips/:id/generate           → { all:true } | { days:[i], instructions }
     GET    /api/trips/:id/plan[?v=ID]        → plan the viewer renders
     POST   /api/trips/:id/plan               → upload a plan JSON as a new version (manual edits)
     POST   /api/trips/:id/versions/:vid/activate
     GET    /api/jobs/:id     POST /api/jobs/:id/cancel
     GET|POST /api/trips/:id/state            → per-field merged shared state ( /api/state = first trip, old app ) */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const DB = require('./lib/db');
const { seed } = require('./lib/seed');
const { Generator } = require('./lib/generator');
const AI = require('./lib/ai');

const PORT = Number(process.env.PORT) || 80;
const ROOT = path.join(__dirname, 'app');
const DATA_DIR = process.env.DATA_DIR || '/data';

const KEY_RE = /^(buy|pack|rate|opts|lug:[A-Za-z0-9_-]{1,40})$/;   // only these keys are shared
const FIELD_RE = /^[A-Za-z0-9_-]{1,40}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_BODY = 2 * 1024 * 1024;

const db = DB.open(DATA_DIR);
db.failStaleJobs();
seed(db, { appDir: ROOT, dataDir: DATA_DIR });
AI.cfg.init(db, DATA_DIR);
const gen = new Generator({ db });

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
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const bad = msg => { throw new HttpError(400, msg); };

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > MAX_BODY) { reject(new HttpError(413, 'Too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { if (!chunks.length) return resolve({}); try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new HttpError(400, 'Bad JSON')); } });
    req.on('error', reject);
  });
}

function cacheFor(file) {
  if (file.endsWith('sw.js')) return 'no-store';
  if (/\.(html|js|webmanifest)$/.test(file)) return 'no-cache';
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
      if (err2) return fs.readFile(path.join(ROOT, 'index.html'), (e3, idx) => e3 ? send(req, res, 404, Buffer.from('Not found'))
        : send(req, res, 200, idx, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' }));
      send(req, res, 200, data, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': cacheFor(file) });
    });
  });
}

/* ---------- validation ---------- */
const str = (x, max = 200) => typeof x === 'string' ? x.trim().slice(0, max) : '';
function cleanTripInput(b, cur = {}) {
  const t = {
    title: str(b.title ?? cur.title, 80), destination: str(b.destination ?? cur.destination, 120),
    start: str(b.start ?? cur.start, 10), end: str(b.end ?? cur.end, 10),
    travellers: (Array.isArray(b.travellers) ? b.travellers : cur.travellers || []).map(v => str(v, 30)).filter(Boolean).slice(0, 8),
    inputs: b.inputs && typeof b.inputs === 'object' ? sanitizeInputs(b.inputs) : (cur.inputs || {})
  };
  if (!t.destination) bad('Destination is required');
  if (!DATE_RE.test(t.start) || !DATE_RE.test(t.end)) bad('Dates must be YYYY-MM-DD');
  const days = (new Date(t.end) - new Date(t.start)) / 864e5 + 1;
  if (!(days >= 1 && days <= 21)) bad('Trips can be 1–21 days');
  if (!t.title) t.title = `${t.destination} trip`;
  return t;
}
function sanitizeInputs(i) {
  const list = (x, n = 30, m = 120) => (Array.isArray(x) ? x : String(x || '').split(/\n|,/)).map(v => str(v, m)).filter(Boolean).slice(0, n);
  const leg = x => x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).filter(([, v]) => typeof v === 'string').map(([k, v]) => [k.slice(0, 20), str(v, 80)]).slice(0, 15)) : undefined;
  const out = { mustVisit: list(i.mustVisit, 40), interests: list(i.interests), foods: list(i.foods),
    pace: ['relaxed', 'balanced', 'packed'].includes(i.pace) ? i.pace : 'balanced', budget: ['budget', 'mid', 'splurge'].includes(i.budget) ? i.budget : 'mid',
    notes: str(i.notes, 2000), homeCountry: str(i.homeCountry, 60) || 'Philippines', homeCurrency: str(i.homeCurrency, 3).toUpperCase() || 'PHP',
    homeSymbol: str(i.homeSymbol, 4) || '₱', homeCurrencyName: str(i.homeCurrencyName, 20) || 'peso' };
  if (leg(i.arrival)) out.arrival = leg(i.arrival);
  if (leg(i.departure)) out.departure = leg(i.departure);
  return out;
}
function cleanHotels(list, trip) {
  if (!Array.isArray(list)) bad('hotels must be a list');
  const keys = new Set();
  return list.slice(0, 12).filter(h => h && str(h.name)).map((h, i) => {
    let key = str(h.key, 30).replace(/[^A-Za-z0-9_-]/g, '') || `h${i + 1}`; while (keys.has(key)) key += 'x'; keys.add(key);
    const o = { key, name: str(h.name, 120), city: str(h.city, 60), checkIn: str(h.checkIn, 10), checkOut: str(h.checkOut, 10), address: str(h.address, 300) };
    if (!DATE_RE.test(o.checkIn) || !DATE_RE.test(o.checkOut) || o.checkOut <= o.checkIn) bad(`Hotel "${o.name}": check-out must be after check-in`);
    if (o.checkIn < trip.start || o.checkOut > trip.end) bad(`Hotel "${o.name}": dates must be within the trip`);
    if (Number.isFinite(h.lat) && Number.isFinite(h.lng)) { o.lat = h.lat; o.lng = h.lng; }
    return o;
  });
}
function cleanChanges(changes) {
  return (Array.isArray(changes) ? changes.slice(0, 500) : []).filter(c => {
    if (!c || !KEY_RE.test(String(c.k)) || !FIELD_RE.test(String(c.f))) return false;
    const ts = Number(c.ts); if (!Number.isFinite(ts) || ts <= 0 || ts > Date.now() + 864e5) return false;
    if (!(c.v === null || ['string', 'number', 'boolean'].includes(typeof c.v))) return false;
    return !(typeof c.v === 'string' && c.v.length > 500);
  }).map(c => ({ k: c.k, f: c.f, v: c.v, ts: Number(c.ts), by: String(c.by || '').slice(0, 30) }));
}
function validPlan(p) {
  return p && typeof p === 'object' && Array.isArray(p.days) && p.days.length && p.days.every(d => d && Array.isArray(d.stops) && typeof d.id === 'string');
}

/* ---------- views ---------- */
const publicPlan = p => { if (!p) return null; const o = Object.assign({}, p); delete o._outline; return o; };
function tripSummary(t) {
  const plan = t.activeVersion ? db.getVersion(t.id, t.activeVersion)?.plan : null;
  const job = db.latestJob(t.id);
  return Object.assign({}, t, { days: plan?.days?.length || 0, stops: plan?.days?.reduce((n, d) => n + d.stops.length, 0) || 0,
    country: plan?.country, generatedBy: plan?.generatedBy || null, hotelSpans: db.listHotels(t.id).map(h => ({ key: h.key, nights: Math.max(0, Math.round((Date.parse(h.checkOut) - Date.parse(h.checkIn)) / 864e5)) })),
    job: job && { id: job.id, status: job.status, progress: job.progress, message: job.message } });
}
function tripDetail(id) {
  const t = db.getTrip(id); if (!t) throw new HttpError(404, 'No such trip');
  const plan = db.activePlan(id)?.plan;
  return Object.assign(tripSummary(t), { hotels: db.listHotels(id), versions: db.listVersions(id).slice(0, 30), latestJob: db.latestJob(id),
    dayList: (plan?.days || []).map((d, i) => ({ i, id: d.id, date: d.date, city: d.city, title: d.title, tag: d.tag,
      sub: d.stops.filter(x => ['place', 'shop', 'food'].includes(x.k)).slice(0, 3).map(x => x.n.split(' · ')[0]).join(' · ') || d.stops[0]?.n || '',
      places: d.stops.filter(x => ['place', 'shop', 'food'].includes(x.k)).map(x => x.n.split(' · ')[0]) })) });
}

/* ---------- routes ---------- */
async function api(req, res, p, url) {
  const m = req.method;
  const seg = p.split('/').filter(Boolean).slice(1);   // after "api"
  if (seg[0] === 'info' && m === 'GET') return json(req, res, 200, gen.info());
  if (seg[0] === 'settings' && !seg[1] && m === 'GET') return json(req, res, 200, gen.info());
  if (seg[0] === 'settings' && !seg[1] && m === 'PUT') {
    const b = await readBody(req);
    for (const [id, v] of Object.entries(b.providers && typeof b.providers === 'object' ? b.providers : {})) {
      const p = AI.byId(id); if (!p || !v || typeof v !== 'object') bad('Unknown AI: ' + id);
      if (v.key != null && (typeof v.key !== 'string' || v.key.length > 400 || /\s/.test(v.key.trim()))) bad(`${p.name}: that doesn't look like an API key`);
      for (const f of ['model', 'smallModel']) if (v[f] != null && (typeof v[f] !== 'string' || !/^[\w.:/-]{0,80}$/.test(v[f].trim()))) bad(`${p.name}: invalid model name`);
      if (v.depth != null && !AI.cfg.DEPTHS.includes(v.depth)) bad('Unknown research depth');
      AI.cfg.save(p, { key: v.key, clearKey: !!v.clearKey, model: v.model, smallModel: v.smallModel, depth: v.depth, rpm: v.rpm });
    }
    try { if (b.defaultAi) gen.setDefault(String(b.defaultAi)); } catch (e) { bad(e.message); }
    return json(req, res, 200, gen.info());
  }
  if (seg[0] === 'settings' && seg[1] === 'models' && m === 'GET') {
    const p = AI.byId(url.searchParams.get('id') || ''); if (!p) bad('Unknown AI');
    try { return json(req, res, 200, { models: await AI.models(p) }); }
    catch (e) { return json(req, res, 200, { models: [], error: e.message }); }
  }
  if (seg[0] === 'settings' && seg[1] === 'test' && m === 'POST') {
    const b = await readBody(req); const p = AI.byId(String(b.id || '')); if (!p) bad('Unknown AI');
    const k = typeof b.key === 'string' && b.key.trim() ? b.key.trim() : AI.cfg.key(p);
    if (!k) return json(req, res, 200, { ok: false, message: 'No key to test yet.' });
    try { await p.test(k); return json(req, res, 200, { ok: true, message: `${p.name} accepted the key.` }); }
    catch (e) { return json(req, res, 200, { ok: false, message: e.message.replace(k, '…') }); }
  }
  if (seg[0] === 'suggest' && m === 'POST') {
    const b = await readBody(req);
    const place = str(b.place, 120); if (!place) bad('Which place?');
    const q = { destination: str(b.destination, 120), start: str(b.start, 10), end: str(b.end, 10), place, ai: str(b.ai, 20) || undefined,
      interests: (Array.isArray(b.interests) ? b.interests : []).map(v => str(v, 40)).slice(0, 12), foods: (Array.isArray(b.foods) ? b.foods : []).map(v => str(v, 40)).slice(0, 12),
      exclude: (Array.isArray(b.exclude) ? b.exclude : []).map(v => str(v, 80)).slice(0, 60) };
    if (!q.destination) bad('Destination is required');
    try { return json(req, res, 200, await gen.suggest(q)); }
    catch (e) { throw new HttpError(/API key/.test(e.message) ? 503 : 502, e.message); }
  }

  if (seg[0] === 'state') {            // old single-trip app (cached on phones) → first legacy trip
    const t = db.listTrips().find(x => db.activePlan(x.id)?.plan?.legacyStorage) || db.listTrips().at(-1);
    if (!t) throw new HttpError(404, 'No trips');
    seg.splice(0, 1, 'trips', String(t.id), 'state');
  }
  if (seg[0] === 'jobs' && seg[1]) {
    const job = db.getJob(seg[1]); if (!job) throw new HttpError(404, 'No such job');
    if (seg[2] === 'cancel' && m === 'POST') return json(req, res, 200, { ok: gen.cancel(job.id) });
    if (m === 'GET') return json(req, res, 200, job);
  }
  if (seg[0] !== 'trips') throw new HttpError(404, 'Not found');

  if (!seg[1]) {
    if (m === 'GET') return json(req, res, 200, { trips: db.listTrips().map(tripSummary), ai: gen.ready });
    if (m === 'POST') {
      const b = await readBody(req);
      const t = cleanTripInput(b);
      const hotels = b.hotels ? cleanHotels(b.hotels, t) : [];
      const trip = db.createTrip(t);
      if (hotels.length) db.setHotels(trip.id, hotels);
      let job = null, warning;
      if (b.generate) { try { job = gen.start(trip.id, { all: true, ai: str(b.ai, 20) || undefined }); } catch (e) { warning = e.message; } }
      return json(req, res, 201, { trip: tripDetail(trip.id), job, warning });
    }
  }
  const id = Number(seg[1]);
  if (!db.getTrip(id)) throw new HttpError(404, 'No such trip');
  const sub = seg[2];

  if (!sub) {
    if (m === 'GET') return json(req, res, 200, tripDetail(id));
    if (m === 'PUT') { const cur = db.getTrip(id); db.updateTrip(id, cleanTripInput(await readBody(req), cur)); return json(req, res, 200, tripDetail(id)); }
    if (m === 'DELETE') { if (db.runningJob(id)) throw new HttpError(409, 'Stop the running generation first'); db.deleteTrip(id); return json(req, res, 200, { ok: true }); }
  }
  if (sub === 'hotels' && m === 'PUT') {
    const b = await readBody(req); const trip = db.getTrip(id);
    const changed = db.setHotels(id, cleanHotels(b.hotels, trip));
    let job = null, warning;
    if (b.regenerate && changed.length) { try { job = gen.start(id, Object.assign(db.activePlan(id) ? { hotels: true, changed } : { all: true }, { ai: str(b.ai, 20) || undefined })); } catch (e) { warning = e.message; } }
    return json(req, res, 200, { changed, job, warning, trip: tripDetail(id) });
  }
  if (sub === 'generate' && m === 'POST') {
    const b = await readBody(req);
    const scope = b.all ? { all: true, instructions: str(b.instructions, 600) } : { days: (Array.isArray(b.days) ? b.days : []).map(Number).filter(Number.isInteger).slice(0, 21), instructions: str(b.instructions, 600) };
    scope.ai = str(b.ai, 20) || undefined;
    if (!scope.all && !scope.days.length) bad('Pick at least one day');
    try { return json(req, res, 202, { job: gen.start(id, scope) }); }
    catch (e) { throw new HttpError(/API key/.test(e.message) ? 503 : 409, e.message); }
  }
  if (sub === 'plan') {
    if (m === 'GET') {
      const v = url.searchParams.get('v');
      const ver = v ? db.getVersion(id, v) : db.activePlan(id);
      if (!ver) throw new HttpError(404, 'This trip has no itinerary yet');
      return json(req, res, 200, { tripId: id, version: ver.id, plan: publicPlan(ver.plan) });
    }
    if (m === 'POST') {
      const b = await readBody(req); const plan = b.plan || b;
      if (!validPlan(plan)) bad('That does not look like an EasyTrip plan (needs days[] with id and stops[])');
      const prev = db.activePlan(id)?.plan;
      if (prev?._outline && !plan._outline) plan._outline = prev._outline;
      if (prev?.legacyStorage) plan.legacyStorage = true;
      const vid = db.addVersion(id, plan, 'manual', str(b.note, 120) || 'Uploaded edit');
      db.activate(id, vid);
      return json(req, res, 201, { version: vid });
    }
  }
  if (sub === 'versions' && seg[3] && seg[4] === 'activate' && m === 'POST') {
    if (!db.activate(id, seg[3])) throw new HttpError(404, 'No such version');
    return json(req, res, 200, tripDetail(id));
  }
  if (sub === 'state') {
    if (m === 'GET') return json(req, res, 200, { ok: true, now: Date.now(), state: db.getState(id) });
    if (m === 'POST') {
      const b = await readBody(req);
      const applied = db.applyState(id, cleanChanges(b?.changes));
      return json(req, res, 200, { ok: true, applied, now: Date.now(), state: db.getState(id) });
    }
  }
  throw new HttpError(405, 'Method not allowed');
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  if (p === '/healthz') return send(req, res, 200, Buffer.from('ok\n'), { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
  if (p.startsWith('/api/')) {
    // same-origin only for writes (simple CSRF guard; the app is only reachable on the tailnet anyway)
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      const o = req.headers.origin; if (o && new URL(o).host !== req.headers.host) return json(req, res, 403, { ok: false, error: 'Cross-origin request blocked' });
    }
    return api(req, res, p, url).catch(e => {
      const status = e instanceof HttpError ? e.status : 500;
      if (status === 500) console.error(e);
      json(req, res, status, { ok: false, error: status === 500 ? 'Server error: ' + e.message : e.message });
    });
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(req, res, 405, Buffer.from('Method not allowed'));
  serveStatic(req, res, p);
});

server.listen(PORT, () => console.log(`EasyTrip on :${PORT} · data in ${DATA_DIR} · AI: ${gen.info().providers.map(p => p.name + (p.ready ? ' ✓' : ' ✗')).join(', ')}`));
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { try { db.close(); } catch { /* */ } process.exit(0); });
