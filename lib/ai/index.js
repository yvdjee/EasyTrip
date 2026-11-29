'use strict';
const PROVIDERS = [require('./claude').provider, require('./gemini').provider, require('./deepseek').provider];
const byId = id => PROVIDERS.find(p => p.id === id);
const list = () => PROVIDERS.map(p => ({ id: p.id, name: p.name, model: p.model, ready: p.ready, search: p.search, note: p.note, keyVar: p.keyVar, price: p.price }));
module.exports = { PROVIDERS, byId, list };
