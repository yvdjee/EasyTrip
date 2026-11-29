'use strict';
const PROVIDERS = [require('./claude').provider, require('./gemini').provider, require('./deepseek').provider];
const byId = id => PROVIDERS.find(p => p.id === id);
const cfg = require('./config');
const list = () => PROVIDERS.map(p => Object.assign({ id: p.id, name: p.name, model: p.model, defaultModel: p.defaultModel, ready: p.ready, search: p.search, note: p.note,
  keyVar: p.keyVar, keyUrl: p.keyUrl, price: p.price }, cfg.keyInfo(p)));
module.exports = { PROVIDERS, byId, list, cfg };
