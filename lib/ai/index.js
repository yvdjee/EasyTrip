'use strict';
const cfg = require('./config');
const PROVIDERS = [require('./claude').provider, require('./gemini').provider, require('./deepseek').provider];
const byId = id => PROVIDERS.find(p => p.id === id);

/* Web searches allowed per step, by research depth. "light" researches once in the outline and reuses
   those facts for every day, which is where most of the token savings come from. */
const DEPTH = {
  off: { outline: 0, day: 0, extras: 0, hotel: 0, suggest: 0 },
  light: { outline: 6, day: 1, extras: 0, hotel: 2, suggest: 2 },
  normal: { outline: 8, day: 4, extras: 2, hotel: 3, suggest: 3 },
  deep: { outline: 10, day: 8, extras: 4, hotel: 4, suggest: 4 }
};
const searchesFor = (p, step) => p.search ? DEPTH[cfg.depth(p)][step] : 0;

/* Rough cost estimate (USD) so the UI can show "≈ $x" before generating. Search results are the big
   input-token cost: each one adds several thousand tokens that are re-read on following turns. */
function estimate(p) {
  const d = DEPTH[p.search ? cfg.depth(p) : 'off'];
  const big = p.priceFor(cfg.model(p)), small = p.priceFor(cfg.smallModel(p));
  const c = (pr, inTok, outTok, s) => (inTok * pr.in + outTok * pr.out) / 1e6 + s * (pr.search || 0);
  const perDay = c(big, 9000 + d.day * 12000, 7000, d.day);
  const fixed = c(big, 8000 + d.outline * 12000, 6000, d.outline) + c(small, 5000 + d.extras * 12000, 3500, d.extras);
  return { perDay: +perDay.toFixed(4), fixed: +fixed.toFixed(4) };
}

const list = () => PROVIDERS.map(p => Object.assign({ id: p.id, name: p.name, model: p.model, smallModel: cfg.smallModel(p), defaultModel: p.defaultModel,
  depth: cfg.depth(p), rpm: cfg.rpm(p), ready: p.ready, search: p.search, note: p.note, keyVar: p.keyVar, keyUrl: p.keyUrl,
  recommend: p.recommend, price: p.priceFor(p.model), estimate: estimate(p) }, cfg.keyInfo(p)));

/* Models the key can use, straight from the provider (cached for an hour). */
const cache = {};
async function models(p) {
  const k = cfg.key(p); if (!k) return [];
  const c = cache[p.id];
  if (c && c.k === k.slice(-8) && Date.now() - c.t < 3600e3) return c.list;
  const list = (await p.listModels(k)).map(m => Object.assign(m, p.id === 'claude' ? { price: p.priceFor(m.id) } : {}));
  if (list.length) cache[p.id] = { k: k.slice(-8), t: Date.now(), list };
  return list;
}

module.exports = { PROVIDERS, byId, list, models, cfg, DEPTH, searchesFor };
