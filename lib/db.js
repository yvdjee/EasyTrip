/* SQLite storage (Node's built-in node:sqlite, no dependencies).
   Tables:
     trips     — one row per trip: dates, travellers, the user's inputs (JSON), active plan version
     hotels    — where you stay; a change here can trigger a regenerate of the affected days
     versions  — every plan ever generated/imported (JSON), so any version can be restored
     jobs      — generation runs: status, progress, log, token/search usage
     settings  — app-wide choices (default AI)
     state     — shared checklists / luggage tracker / options, per trip, merged per field */
'use strict';
const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS trips (
  id INTEGER PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  destination TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  travellers TEXT NOT NULL DEFAULT '[]',
  inputs TEXT NOT NULL DEFAULT '{}',
  active_version INTEGER,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS hotels (
  id INTEGER PRIMARY KEY,
  trip_id INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  name TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT '',
  check_in TEXT NOT NULL,
  check_out TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  local_name TEXT NOT NULL DEFAULT '',
  local_address TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  lat REAL, lng REAL,
  UNIQUE (trip_id, key)
);
CREATE TABLE IF NOT EXISTS versions (
  id INTEGER PRIMARY KEY,
  trip_id INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  source TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  plan TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY,
  trip_id INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'queued',
  progress REAL NOT NULL DEFAULT 0,
  message TEXT NOT NULL DEFAULT '',
  log TEXT NOT NULL DEFAULT '[]',
  error TEXT,
  usage TEXT NOT NULL DEFAULT '{}',
  version_id INTEGER,
  created_at INTEGER NOT NULL,
  finished_at INTEGER
);
CREATE TABLE IF NOT EXISTS state (
  trip_id INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  k TEXT NOT NULL, f TEXT NOT NULL,
  v TEXT, ts INTEGER NOT NULL, by TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (trip_id, k, f)
);
CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS versions_trip ON versions(trip_id, id);
CREATE INDEX IF NOT EXISTS jobs_trip ON jobs(trip_id, id);
`;

const j = (s, d) => { try { return s == null ? d : JSON.parse(s); } catch { return d; } };
const now = () => Date.now();

function slugify(s) {
  return String(s || 'trip').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'trip';
}

function open(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(path.join(dir, 'easytrip.db'));
  db.exec(SCHEMA);

  const tx = fn => { db.exec('BEGIN'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };

  /* ---------- trips ---------- */
  const tripRow = r => r && ({
    id: r.id, slug: r.slug, title: r.title, destination: r.destination, start: r.start_date, end: r.end_date,
    travellers: j(r.travellers, []), inputs: j(r.inputs, {}), activeVersion: r.active_version, status: r.status,
    createdAt: r.created_at, updatedAt: r.updated_at
  });
  function uniqueSlug(base) {
    let s = slugify(base), n = 1;
    while (db.prepare('SELECT 1 FROM trips WHERE slug = ?').get(s)) s = `${slugify(base)}-${++n}`;
    return s;
  }
  const api = {
    raw: db, tx,
    listTrips() {
      return db.prepare('SELECT * FROM trips ORDER BY start_date DESC, id DESC').all().map(tripRow);
    },
    getTrip(id) { return tripRow(db.prepare('SELECT * FROM trips WHERE id = ?').get(Number(id))); },
    createTrip(t) {
      const ts = now();
      const r = db.prepare(`INSERT INTO trips (slug, title, destination, start_date, end_date, travellers, inputs, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(uniqueSlug(t.slug || t.title || t.destination), t.title, t.destination, t.start, t.end,
        JSON.stringify(t.travellers || []), JSON.stringify(t.inputs || {}), t.status || 'draft', ts, ts);
      return api.getTrip(r.lastInsertRowid);
    },
    updateTrip(id, patch) {
      const cur = api.getTrip(id); if (!cur) return null;
      const n = Object.assign({}, cur, patch);
      db.prepare(`UPDATE trips SET title = ?, destination = ?, start_date = ?, end_date = ?, travellers = ?, inputs = ?, status = ?, active_version = ?, updated_at = ? WHERE id = ?`)
        .run(n.title, n.destination, n.start, n.end, JSON.stringify(n.travellers || []), JSON.stringify(n.inputs || {}), n.status, n.activeVersion ?? null, now(), cur.id);
      return api.getTrip(cur.id);
    },
    deleteTrip(id) { db.prepare('DELETE FROM trips WHERE id = ?').run(Number(id)); },

    /* ---------- hotels ---------- */
    listHotels(tripId) {
      return db.prepare('SELECT * FROM hotels WHERE trip_id = ? ORDER BY check_in, id').all(Number(tripId)).map(h => ({
        id: h.id, key: h.key, name: h.name, city: h.city, checkIn: h.check_in, checkOut: h.check_out, address: h.address,
        localName: h.local_name, localAddress: h.local_address, phone: h.phone, lat: h.lat, lng: h.lng }));
    },
    /* Replace the hotel list; returns which keys changed (name/dates) so callers can regenerate those days. */
    setHotels(tripId, hotels) {
      const before = Object.fromEntries(api.listHotels(tripId).map(h => [h.key, h]));
      const changed = [];
      tx(() => {
        db.prepare('DELETE FROM hotels WHERE trip_id = ?').run(Number(tripId));
        const ins = db.prepare(`INSERT INTO hotels (trip_id, key, name, city, check_in, check_out, address, local_name, local_address, phone, lat, lng)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
        hotels.forEach((h, i) => {
          const key = h.key || `h${i + 1}`;
          const old = before[key];
          const same = old && old.name.trim().toLowerCase() === String(h.name).trim().toLowerCase();
          if (!old || !same || old.checkIn !== h.checkIn || old.checkOut !== h.checkOut) changed.push(key);
          ins.run(Number(tripId), key, h.name, h.city || '', h.checkIn, h.checkOut,
            same ? (h.address || old.address) : (h.address || ''), same ? (h.localName || old.localName) : (h.localName || ''),
            same ? (h.localAddress || old.localAddress) : (h.localAddress || ''), same ? (h.phone || old.phone) : (h.phone || ''),
            same ? (h.lat ?? old.lat) : (h.lat ?? null), same ? (h.lng ?? old.lng) : (h.lng ?? null));
        });
        for (const k of Object.keys(before)) if (!hotels.some((h, i) => (h.key || `h${i + 1}`) === k)) changed.push(k);
      });
      return changed;
    },
    enrichHotel(tripId, key, info) {
      db.prepare(`UPDATE hotels SET address = COALESCE(NULLIF(?, ''), address), local_name = COALESCE(NULLIF(?, ''), local_name),
        local_address = COALESCE(NULLIF(?, ''), local_address), phone = COALESCE(NULLIF(?, ''), phone), lat = COALESCE(?, lat), lng = COALESCE(?, lng)
        WHERE trip_id = ? AND key = ?`).run(info.address || '', info.localName || '', info.localAddress || '', info.phone || '',
        Number.isFinite(info.lat) ? info.lat : null, Number.isFinite(info.lng) ? info.lng : null, Number(tripId), key);
    },

    /* ---------- versions ---------- */
    addVersion(tripId, plan, source, note = '') {
      const r = db.prepare('INSERT INTO versions (trip_id, created_at, source, note, plan) VALUES (?, ?, ?, ?, ?)')
        .run(Number(tripId), now(), source, note, JSON.stringify(plan));
      return Number(r.lastInsertRowid);
    },
    listVersions(tripId) {
      return db.prepare('SELECT id, created_at, source, note, length(plan) AS size FROM versions WHERE trip_id = ? ORDER BY id DESC').all(Number(tripId))
        .map(v => ({ id: v.id, createdAt: v.created_at, source: v.source, note: v.note, size: v.size }));
    },
    getVersion(tripId, vid) {
      const r = db.prepare('SELECT * FROM versions WHERE trip_id = ? AND id = ?').get(Number(tripId), Number(vid));
      return r && { id: r.id, createdAt: r.created_at, source: r.source, note: r.note, plan: j(r.plan, null) };
    },
    activePlan(tripId) {
      const t = api.getTrip(tripId); if (!t || !t.activeVersion) return null;
      return api.getVersion(tripId, t.activeVersion);
    },
    activate(tripId, vid) {
      if (!api.getVersion(tripId, vid)) return null;
      return api.updateTrip(tripId, { activeVersion: Number(vid), status: 'ready' });
    },

    /* ---------- jobs ---------- */
    createJob(tripId, kind, scope) {
      const r = db.prepare('INSERT INTO jobs (trip_id, kind, scope, status, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(Number(tripId), kind, JSON.stringify(scope || {}), 'queued', now());
      return api.getJob(r.lastInsertRowid);
    },
    getJob(id) {
      const r = db.prepare('SELECT * FROM jobs WHERE id = ?').get(Number(id));
      return r && { id: r.id, tripId: r.trip_id, kind: r.kind, scope: j(r.scope, {}), status: r.status, progress: r.progress,
        message: r.message, log: j(r.log, []), error: r.error, usage: j(r.usage, {}), versionId: r.version_id,
        createdAt: r.created_at, finishedAt: r.finished_at };
    },
    updateJob(id, patch) {
      const cur = api.getJob(id); if (!cur) return;
      const n = Object.assign({}, cur, patch);
      if (patch.logLine) n.log = cur.log.concat([{ t: now(), m: patch.logLine }]).slice(-200);
      db.prepare('UPDATE jobs SET status = ?, progress = ?, message = ?, log = ?, error = ?, usage = ?, version_id = ?, finished_at = ? WHERE id = ?')
        .run(n.status, n.progress, n.message, JSON.stringify(n.log), n.error ?? null, JSON.stringify(n.usage || {}), n.versionId ?? null, n.finishedAt ?? null, cur.id);
    },
    latestJob(tripId) {
      const r = db.prepare('SELECT id FROM jobs WHERE trip_id = ? ORDER BY id DESC LIMIT 1').get(Number(tripId));
      return r ? api.getJob(r.id) : null;
    },
    runningJob(tripId) {
      const r = db.prepare("SELECT id FROM jobs WHERE trip_id = ? AND status IN ('queued','running') ORDER BY id DESC LIMIT 1").get(Number(tripId));
      return r ? api.getJob(r.id) : null;
    },
    failStaleJobs() {   // a restart kills running generations; mark them so the UI can offer a retry
      db.prepare("UPDATE jobs SET status = 'failed', error = 'Server restarted during generation — please run it again.', finished_at = ? WHERE status IN ('queued','running')").run(now());
    },

    /* ---------- shared state (sync) ---------- */
    getState(tripId) {
      const out = {};
      for (const r of db.prepare('SELECT k, f, v, ts, by FROM state WHERE trip_id = ?').all(Number(tripId)))
        (out[r.k] ||= {})[r.f] = { v: j(r.v, null), ts: r.ts, by: r.by };
      return out;
    },
    applyState(tripId, changes) {
      let applied = 0;
      const get = db.prepare('SELECT ts FROM state WHERE trip_id = ? AND k = ? AND f = ?');
      const put = db.prepare(`INSERT INTO state (trip_id, k, f, v, ts, by) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT (trip_id, k, f) DO UPDATE SET v = excluded.v, ts = excluded.ts, by = excluded.by`);
      const count = db.prepare('SELECT COUNT(*) AS n FROM state WHERE trip_id = ? AND k = ?');
      tx(() => {
        for (const c of changes) {
          const cur = get.get(Number(tripId), c.k, c.f);
          if (cur && cur.ts >= c.ts) continue;
          if (!cur && count.get(Number(tripId), c.k).n >= 200) continue;
          put.run(Number(tripId), c.k, c.f, JSON.stringify(c.v), c.ts, c.by || ''); applied++;
        }
      });
      return applied;
    },
    /* ---------- settings ---------- */
    getSetting(k, d = null) { const r = db.prepare('SELECT v FROM settings WHERE k = ?').get(k); return r ? j(r.v, d) : d; },
    setSetting(k, v) { db.prepare('INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v').run(k, JSON.stringify(v)); },
    close() { db.close(); }
  };
  return api;
}

module.exports = { open, slugify };
