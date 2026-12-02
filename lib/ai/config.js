/* AI keys and models, set on the Settings page (stored in SQLite) or as environment variables.
   A key saved in the app wins over the env var. Keys are encrypted at rest (AES-256-GCM) with a
   secret kept in DATA_DIR/.secret (or EASYTRIP_SECRET), and are never sent back to the browser. */
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

let db = null, secret = null;
function init(database, dataDir) {
  db = database;
  if (process.env.EASYTRIP_SECRET) { secret = crypto.createHash('sha256').update(process.env.EASYTRIP_SECRET).digest(); return; }
  const f = path.join(dataDir, '.secret');
  try { secret = Buffer.from(fs.readFileSync(f, 'utf8').trim(), 'hex'); } catch { /* first run */ }
  if (!secret || secret.length !== 32) { secret = crypto.randomBytes(32); fs.writeFileSync(f, secret.toString('hex'), { mode: 0o600 }); }
}
const enc = text => { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', secret, iv); const d = Buffer.concat([c.update(text, 'utf8'), c.final()]); return [iv, c.getAuthTag(), d].map(b => b.toString('base64')).join('.'); };
const dec = blob => { try { const [iv, tag, d] = blob.split('.').map(s => Buffer.from(s, 'base64')); const c = crypto.createDecipheriv('aes-256-gcm', secret, iv); c.setAuthTag(tag); return Buffer.concat([c.update(d), c.final()]).toString('utf8'); } catch { return ''; } };

const stored = id => (db && db.getSetting('ai:' + id, null)) || {};
function key(p) { const s = stored(p.id); return (s.key && dec(s.key)) || process.env[p.keyVar] || ''; }
function keyInfo(p) {
  const s = stored(p.id); const app = s.key && dec(s.key); const k = app || process.env[p.keyVar] || '';
  return { keySet: !!k, keySource: app ? 'app' : k ? 'env' : null, keyHint: k ? '••••' + k.slice(-4) : '', keyBroken: !!s.key && !app };
}
function model(p) { return stored(p.id).model || process.env[p.modelVar] || p.defaultModel; }
function smallModel(p) { return stored(p.id).smallModel || model(p); }
const DEPTHS = ['off', 'light', 'normal', 'deep'];
function depth(p) { const d = stored(p.id).depth; return DEPTHS.includes(d) ? d : p.search ? 'light' : 'off'; }
function rpm(p) { const r = Number(stored(p.id).rpm); return r > 0 ? r : 0; }
function save(p, { key: k, clearKey, model: m, smallModel: sm, depth: d, rpm: r }) {
  const s = Object.assign({}, stored(p.id));
  if (clearKey) delete s.key;
  if (typeof k === 'string' && k.trim()) s.key = enc(k.trim());
  if (typeof m === 'string') { if (m.trim()) s.model = m.trim().slice(0, 80); else delete s.model; }
  if (typeof sm === 'string') { if (sm.trim()) s.smallModel = sm.trim().slice(0, 80); else delete s.smallModel; }
  if (DEPTHS.includes(d)) s.depth = d;
  if (r != null) { const n = Math.max(0, Math.min(1000, Math.round(Number(r) || 0))); if (n) s.rpm = n; else delete s.rpm; }
  db.setSetting('ai:' + p.id, s);
}
module.exports = { init, key, keyInfo, model, smallModel, depth, rpm, save, DEPTHS };
