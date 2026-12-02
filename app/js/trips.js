/* EasyTrip trip manager (trips.html): list trips, create one, pick the AI, get nearby suggestions,
   change hotels or ask for changes (only affected days are re-planned), watch progress, undo/restore. */
(function () {
'use strict';
const $view = document.getElementById('view');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (iso, o) => iso ? new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', Object.assign({ timeZone: 'UTC', month: 'short', day: 'numeric' }, o)) : '';
const nDays = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1;
const ago = ms => { const m = Math.round((Date.now() - ms) / 6e4); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : fmt(new Date(ms).toISOString().slice(0, 10), { year: 'numeric' }); };
const COLORS = ['#2F6BD8', '#1F8A5B', '#B5532E', '#7A4FC4', '#A07A00', '#0F7C86'];
const live = j => j && (j.status === 'running' || j.status === 'queued');
let info = { ai: false, providers: [], defaultAi: 'claude' };
let poll = null, cur = null;            // cur = trip detail currently shown
let draft = null;                       // new/edit form state
let pending = null;                     // change waiting on the preview screen
let sheet = null;                       // hotel sheet: { i } index into cur.hotels, or { add:true }
const seenJob = new Set(JSON.parse(sessionStorage.getItem('et:seen-jobs') || '[]'));

async function api(path, opt = {}) {
  const r = await fetch('api/' + path, Object.assign({ cache: 'no-store', headers: opt.body ? { 'Content-Type': 'application/json' } : {} }, opt, opt.body ? { body: JSON.stringify(opt.body) } : {}));
  let j = null; try { j = await r.json(); } catch { /* empty */ }
  if (!r.ok) throw new Error(j?.error || 'HTTP ' + r.status);
  return j;
}
function toast(t) {
  let el = document.querySelector('.toast'); if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.append(el); }
  el.textContent = t; el.classList.add('show'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 2800);
}
const prov = id => info.providers.find(p => p.id === id) || { id, name: id, ready: false };
const provName = src => { const m = /^ai:(\w+)/.exec(src || ''); return m ? prov(m[1]).name : src === 'import' ? 'Imported' : src === 'manual' ? 'Uploaded' : src === 'ai' ? 'Claude' : src; };
const aiSelect = (name, sel) => `<select name="${name}" aria-label="AI planner" class="aisel">${info.providers.map(p => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''} ${p.ready ? '' : 'disabled'}>${esc(p.name)}${p.ready ? '' : ' (no key)'}</option>`).join('')}</select>`;
const costHint = id => { const p = prov(id); if (!p.ready) return `${p.name} has no key yet — add it in Settings`;
  const n = draft && draft.start && draft.end ? Math.max(1, nDays(draft.start, draft.end)) : 7; const e = p.estimate;
  const c = e ? e.fixed + e.perDay * n : null; const v = c == null ? '' : c < 0.01 ? 'under $0.01' : '≈ $' + (c < 1 ? c.toFixed(2) : c.toFixed(1));
  return `${v ? v + ' for ' + n + ' days' : ''} · ${p.model}${p.search ? ' · ' + p.depth + ' research' : ' · no web check'} · rough estimate`; };
const badge = t => {
  const j = t.job || t.latestJob;
  if (live(j)) return `<span class="badge r">Generating ${Math.round((j.progress || 0) * 100)}%</span>`;
  if (t.activeVersion) return '<span class="badge g">Ready</span>';
  if (j?.status === 'failed') return '<span class="badge r">Failed</span>';
  return '<span class="badge">Draft</span>';
};
const stripes = spans => { const tot = spans.reduce((a, s) => a + s.nights, 0); return spans.length ? `<div class="stripes">${spans.map((s, i) => `<span style="flex:${s.nights || 1};background:${COLORS[i % COLORS.length]}"></span>`).join('')}<span style="flex:1"></span></div>` : ''; };

/* ---------- 1 · list ---------- */
async function viewList() {
  const { trips } = await api('trips');
  if (trips.some(t => live(t.job))) schedule(viewList, 3000);
  return `
  <header class="hero">
    <div class="spread"><span class="small" style="color:#C9CDD8">EasyTrip</span><a class="aichip" href="#settings">⚙ Settings · AI: ${esc(prov(info.defaultAi).name)}</a></div>
    <h1>Our trips</h1>
    <p class="sub">Say where, when and what you want to see. It plans every day with trains, food, map and budget.</p>
  </header>
  <div class="wrap list">
    ${info.ai ? '' : `<a class="note" href="#settings" style="text-decoration:none;display:block">No AI key yet. <b>Open Settings</b> and paste a Claude, Gemini or DeepSeek API key to start planning.</a>`}
    <a class="btn dark" href="#new" style="align-self:flex-start">＋ New trip</a>
    ${trips.length ? trips.map(t => `
      <div class="card tripcard">
        <div class="spread"><span class="small muted">${esc(fmt(t.start))} – ${esc(fmt(t.end, { year: 'numeric' }))} · ${nDays(t.start, t.end)} days</span>${badge(t)}</div>
        <h3>${esc(t.title)}</h3>
        <span class="small muted">${esc(t.destination)}${t.travellers.length ? ' · ' + esc(t.travellers.join(' & ')) : ''}</span>
        ${stripes(t.hotelSpans || [])}
        ${live(t.job) ? `<div class="prog"><i style="width:${Math.round(t.job.progress * 100)}%"></i></div><span class="small muted">${esc(t.job.message)}</span>` : ''}
        <div class="actions">${t.activeVersion ? `<a class="btn dark" href="index.html?trip=${t.id}#home">Open itinerary</a>` : ''}<a class="btn" href="#trip-${t.id}">Manage</a></div>
      </div>`).join('') : '<div class="card muted">No trips yet. Create your first one.</div>'}
  </div>`;
}

/* ---------- 2 · settings: AI planners & keys ---------- */
const DEPTH_TXT = { off: 'No web search. Cheapest — check opening hours yourself.', light: 'Researches once for the whole trip and reuses it for every day. Best value.',
  normal: 'A few extra searches per day for fresher details.', deep: 'Searches a lot on every day. Most up to date, uses the most tokens.' };
const usd = n => n < 0.01 ? 'under $0.01' : '≈ $' + (n < 1 ? n.toFixed(2) : n.toFixed(1));
const fmtPrice = pr => pr ? ` · $${pr.in}/$${pr.out}` : '';
const modelCache = {};
function modelOptions(p, field) {
  const cur = field === 'model' ? p.model : p.smallModel;
  const list = (modelCache[p.id] && modelCache[p.id].models) || [];
  const rec = p.recommend || {};
  const opts = (field === 'smallModel' ? [`<option value="" ${cur === p.model ? 'selected' : ''}>Same as main model</option>`] : [])
    .concat(list.some(m => m.id === cur) || (field === 'smallModel' && cur === p.model) ? [] : [`<option value="${esc(cur)}" selected>${esc(cur)}</option>`])
    .concat(list.map(m => `<option value="${esc(m.id)}" ${m.id === cur && !(field === 'smallModel' && cur === p.model) ? 'selected' : ''}>${esc(m.name)}${m.id === rec[field] ? ' (recommended)' : ''}${esc(fmtPrice(m.price))}</option>`));
  return opts.join('') + '<option value="__custom">Other (type a model id)…</option>';
}
function provCard(p) {
  const src = p.keySource === 'app' ? 'saved here' : p.keySource === 'env' ? 'from an environment variable' : '';
  const mc = modelCache[p.id];
  const est7 = p.estimate ? p.estimate.fixed + p.estimate.perDay * 7 : null;
  return `
  <form class="card list prov ${p.id === info.defaultAi ? 'on' : ''}" data-prov="${p.id}" autocomplete="off">
    <div class="spread"><b class="serif" style="font-size:19px">${esc(p.name)}</b><span class="badge ${p.ready ? 'g' : ''}">${p.ready ? 'Key set' : 'No key'}</span></div>
    <span class="small muted">${p.search ? 'Web research: ' + esc(p.search) : 'No web search'} · ${esc(p.note)}</span>
    ${p.keyBroken ? '<div class="err">The saved key could not be read (the secret in /data changed). Paste it again.</div>' : ''}
    ${p.keySet ? `<span class="small">Current key <b style="font-family:ui-monospace,monospace">${esc(p.keyHint)}</b> · ${esc(src)}</span>` : ''}
    <label class="f">${p.keySet ? 'Replace key' : 'API key'}<input type="password" name="key" placeholder="${p.keySet ? 'Paste a new key to replace it' : 'Paste your API key'}" autocomplete="new-password" spellcheck="false"></label>
    ${p.ready ? `
    <label class="f">Model <span class="hint">plans the outline and every day${mc && mc.loading ? ' · loading models…' : mc && mc.error ? ' · could not list models' : ''}</span>
      <select name="model">${modelOptions(p, 'model')}</select></label>
    <input name="modelCustom" placeholder="model id, e.g. ${esc(p.defaultModel)}" hidden spellcheck="false">
    <label class="f">Model for small steps <span class="hint">hotel lookup, packing list, nearby suggestions</span>
      <select name="smallModel">${modelOptions(p, 'smallModel')}</select></label>
    <input name="smallModelCustom" placeholder="model id" hidden spellcheck="false">
    ${p.search ? `<div class="list" style="gap:6px"><span class="f" style="margin:0">Research depth</span>
      <div class="seg four">${['off', 'light', 'normal', 'deep'].map(d => `<button type="button" class="${p.depth === d ? 'on' : ''}" data-depth="${d}">${d}</button>`).join('')}</div>
      <input type="hidden" name="depth" value="${esc(p.depth)}"><span class="small muted" data-depth-txt>${esc(DEPTH_TXT[p.depth])}</span></div>` : ''}
    <label class="f">Max requests per minute <span class="hint">0 = no limit. Set this for free-tier keys.</span><input type="number" name="rpm" min="0" max="1000" inputmode="numeric" value="${p.rpm || 0}"></label>
    ${est7 != null ? `<span class="small"><b>${usd(est7)}</b> <span class="muted">for a 7-day trip with these settings (rough estimate)</span></span>` : ''}
    <div class="actions" style="gap:6px">
      ${p.recommend ? `<button class="btn sm" type="button" data-recommend="${p.id}">Use cheapest good setup</button>` : ''}
      ${p.recommend && p.recommend.freeTier ? `<button class="btn sm" type="button" data-freetier="${p.id}">Free-tier key</button>` : ''}
    </div>
    ${p.recommend && p.recommend.freeTier ? `<span class="small muted">${esc(p.recommend.freeTier.hint)}</span>` : ''}` : ''}
    <div data-msg></div>
    <div class="actions">
      <button class="btn dark" type="submit">Save</button>
      <button class="btn" type="button" data-test="${p.id}">Test key</button>
      ${p.keySource === 'app' ? `<button class="btn danger" type="button" data-clear-key="${p.id}">Remove key</button>` : ''}
    </div>
    <div class="spread small">
      ${p.id === info.defaultAi ? '<span class="badge g">Default planner</span>' : `<button class="linkbtn" type="button" data-default-ai="${p.id}" ${p.ready ? '' : 'disabled'}>Make default</button>`}
      <a href="${esc(p.keyUrl)}" target="_blank" rel="noopener">Get a ${esc(p.name)} key ↗</a>
    </div>
  </form>`;
}
async function loadModels() {
  for (const p of info.providers.filter(x => x.ready)) {
    if (modelCache[p.id] && modelCache[p.id].models) continue;
    modelCache[p.id] = { loading: true };
    api('settings/models?id=' + p.id).then(r => { modelCache[p.id] = { models: r.models, error: r.error }; })
      .catch(e => { modelCache[p.id] = { models: [], error: e.message }; })
      .finally(() => { const f = document.querySelector(`[data-prov="${p.id}"]`); if (f && !f.contains(document.activeElement)) f.outerHTML = provCard(prov(p.id)); });
  }
}
function readProv(f) {
  const pick = n => { const v = f.elements[n]?.value; return v === '__custom' ? (f.elements[n + 'Custom']?.value || '').trim() : v; };
  const o = {};
  if (f.elements.model) { o.model = pick('model'); o.smallModel = pick('smallModel') || ''; o.rpm = Number(f.elements.rpm.value) || 0; }
  if (f.elements.depth) o.depth = f.elements.depth.value;
  const k = f.elements.key.value.trim(); if (k) o.key = k;
  if (o.model && o.model === prov(f.dataset.prov).defaultModel) o.model = '';
  return o;
}
function viewSettings() {
  return `
  <div class="wrap list">
    <a class="back" href="#">← All trips</a>
    <h1 class="pg">Settings</h1>
    <h2 class="section-title">AI planners</h2>
    <span class="small muted">Add a key for any planner you want to use. The default is used for new trips; you can still switch per change.</span>
    ${info.providers.map(provCard).join('')}
    <div class="card list small" style="gap:6px">
      <b>Saving tokens</b>
      <span class="muted">Most of the cost is web-search results being read back on every step. “Light” research looks things up once for the whole trip and reuses it per day. A mid-size model (e.g. Sonnet or Flash) is plenty for planning; a small one (e.g. Haiku or Flash-Lite) is fine for the small steps. Changing one hotel or one day only re-plans those days.</span>
    </div>
    <div class="card list small" style="gap:6px">
      <b>About your keys</b>
      <span class="muted">Keys are stored encrypted on the NAS (in the app's /data volume) and are never shown again or sent to the phone — only the last 4 characters. Anyone on your tailnet can use the planners, so keep the app private. A key saved here wins over an environment variable.</span>
    </div>
  </div>`;
}
const refreshInfo = async () => { info = await api('settings'); };
/* ---------- 3 · new / edit trip ---------- */
function newDraft(t) {
  const i = t?.inputs || {};
  return { id: t?.id || null, destination: t?.destination || '', title: t?.title || '', start: t?.start || '', end: t?.end || '',
    travellers: (t?.travellers || ['You', 'Donna']).join(', '), must: (i.mustVisit || []).slice(), interests: i.interests || ['food', 'sights', 'cafés', 'photo spots'],
    foods: (i.foods || ['tsukemen']).join(', '), pace: i.pace || 'balanced', budget: i.budget || 'mid', notes: i.notes || '',
    arrival: i.arrival || {}, departure: i.departure || {}, home: { code: i.homeCurrency || 'PHP', symbol: i.homeSymbol || '₱', name: i.homeCurrencyName || 'peso' },
    hotels: t ? null : [{ name: '', city: '', checkIn: '', checkOut: '', address: '' }], ai: info.defaultAi, sugg: {} };
}
const INTERESTS = ['food', 'sights', 'cafés', 'shopping', 'museums', 'nature', 'nightlife', 'photo spots', 'temples & shrines', 'markets'];
function mustList(d) {
  return d.must.map((m, k) => {
    const sg = d.sugg[m];
    return `<div class="mv">
      <div class="spread"><b>${esc(m)}</b><span class="actions" style="gap:6px"><button type="button" class="btn sm" data-sugg="${k}" ${info.ai ? '' : 'disabled'}>${sg?.loading ? 'Looking…' : sg ? 'Refresh' : 'Suggest nearby'}</button><button type="button" class="btn sm" data-mv-del="${k}" aria-label="Remove ${esc(m)}">✕</button></span></div>
      ${sg?.loading ? `<span class="small muted">${esc(prov(d.ai).name)} is checking what's near ${esc(m)} on your dates…</span>` : ''}
      ${sg?.error ? `<div class="err">${esc(sg.error)}</div>` : ''}
      ${sg?.places ? `<div class="sugg">${sg.places.map((p, j) => { const added = d.must.includes(p.n); return `
        <div class="sg">
          <div class="spread"><b>${esc(p.n)}</b><button type="button" class="btn sm ${added ? 'dark' : ''}" data-sugg-add="${k}:${j}">${added ? '✓ Added' : '＋ Add'}</button></div>
          <span class="small">${esc(p.why)}</span>
          <span class="small muted">${esc([p.best, p.walk].filter(Boolean).join(' · '))}</span>
          ${p.warn ? `<span class="small" style="color:var(--amber)">${esc(p.warn)}</span>` : ''}
          ${p.source ? `<a class="small" href="${esc(p.source)}" target="_blank" rel="noopener">Source</a>` : '<span class="small muted">Not web-checked</span>'}
        </div>`; }).join('')}<span class="small muted">By ${esc(sg.ai)}${sg.searched ? ` · ${sg.searched} searches` : ''}</span></div>` : ''}
    </div>`; }).join('') || '<span class="small muted">Add the places you really want. The rest of each day is planned around them.</span>';
}
function hotelRow(h, k) {
  return `<div class="hrow" data-h="${k}">
    <label class="f">Hotel name<input data-hf="name" value="${esc(h.name)}" placeholder="Hotel name"></label>
    <div class="grid3"><label class="f">City<input data-hf="city" value="${esc(h.city)}"></label>
      <label class="f">Check-in<input type="date" data-hf="checkIn" value="${esc(h.checkIn)}"></label>
      <label class="f">Check-out<input type="date" data-hf="checkOut" value="${esc(h.checkOut)}"></label></div>
    <button type="button" class="btn sm x" data-h-del="${k}">Remove</button></div>`;
}
function viewForm() {
  const d = draft; const edit = !!d.id;
  return `
  <div class="wrap list" style="padding-bottom:170px">
    <a class="back" href="${edit ? '#trip-' + d.id : '#'}">← ${edit ? 'Back to trip' : 'All trips'}</a>
    <h1 class="pg">${edit ? 'Edit trip' : 'New trip'}</h1>
    <form id="tripform" class="list" autocomplete="off">
      <div class="card list">
        <label class="f">Destination<input name="destination" required value="${esc(d.destination)}" placeholder="e.g. Seoul & Busan, South Korea"></label>
        <div class="grid2"><label class="f">First day<input type="date" name="start" required value="${esc(d.start)}"></label><label class="f">Last day<input type="date" name="end" required value="${esc(d.end)}"></label></div>
        <label class="f">Who's going<input name="travellers" value="${esc(d.travellers)}"></label>
        <label class="f">Trip name <span class="hint">optional</span><input name="title" value="${esc(d.title)}"></label>
      </div>
      <div class="card list">
        <b>Must visit</b>
        <div id="mvlist" class="list" style="gap:8px">${mustList(d)}</div>
        <div class="row"><input id="mvnew" placeholder="Add a place…" aria-label="Add a place"><button type="button" class="btn" data-mv-add>Add</button></div>
        <b style="margin-top:6px">Interests</b>
        <div class="chipwrap">${INTERESTS.concat(d.interests.filter(x => !INTERESTS.includes(x))).map(x => `<button type="button" class="chip ${d.interests.includes(x) ? 'on' : ''}" data-int="${esc(x)}">${esc(x)}</button>`).join('')}</div>
        <label class="f">Favourite food<input name="foods" value="${esc(d.foods)}"></label>
        <b style="margin-top:6px">Pace</b>
        <div class="seg">${['relaxed', 'balanced', 'packed'].map(p => `<button type="button" class="${d.pace === p ? 'on' : ''}" data-pace="${p}">${p}</button>`).join('')}</div>
        <label class="f">Budget<select name="budget">${[['budget', 'Budget'], ['mid', 'Mid-range'], ['splurge', 'Splurge']].map(([v, l]) => `<option value="${v}" ${v === d.budget ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="f">Anything else <span class="hint">walking limits, rest days, things to avoid…</span><textarea name="notes">${esc(d.notes)}</textarea></label>
      </div>
      ${d.hotels ? `<div class="card list"><b>Hotels <span class="small muted" style="font-weight:400">· optional — empty nights get a suggestion</span></b><div id="hotels" class="list">${d.hotels.map(hotelRow).join('')}</div><button type="button" class="btn" data-h-add style="align-self:flex-start">＋ Add hotel</button></div>` : ''}
      <details class="card" ${d.arrival.flight || d.departure.flight ? 'open' : ''}><summary>Flights</summary>
        <div class="list"><span class="small muted">Arrival</span>
          <div class="grid3"><label class="f">Flight<input name="aflight" value="${esc(d.arrival.flight || '')}"></label><label class="f">Airport<input name="aairport" value="${esc(d.arrival.airport || '')}"></label><label class="f">Lands<input type="time" name="atime" value="${esc(d.arrival.time || '')}"></label></div>
          <span class="small muted">Departure</span>
          <div class="grid3"><label class="f">Flight<input name="dflight" value="${esc(d.departure.flight || '')}"></label><label class="f">Airport<input name="dairport" value="${esc(d.departure.airport || '')}"></label><label class="f">Takes off<input type="time" name="dtime" value="${esc(d.departure.time || '')}"></label></div></div>
      </details>
      <details class="card"><summary>Home currency · ${esc(d.home.code)}</summary>
        <div class="grid3"><label class="f">Code<input name="hcode" value="${esc(d.home.code)}" maxlength="3"></label><label class="f">Symbol<input name="hsym" value="${esc(d.home.symbol)}" maxlength="4"></label><label class="f">Name<input name="hname" value="${esc(d.home.name)}"></label></div>
      </details>
      <div id="formerr"></div>
    </form>
  </div>
  <div class="bottombar">
    ${edit ? `<button class="btn dark big" type="button" data-save-trip>Save details</button><span class="small muted center">Saving doesn't change the plan. Ask for a re-plan on the trip page.</span>`
      : `<div class="spread small"><span class="muted">Plan with</span>${aiSelect('ai', d.ai)}</div>
         <button class="btn red big" type="button" data-create="gen" ${prov(d.ai).ready ? '' : 'disabled'}>Create &amp; generate itinerary</button>
         <div class="spread"><span class="small muted" id="costhint">${esc(costHint(d.ai))}</span><button class="linkbtn" type="button" data-create="draft">Save as draft</button></div>`}
  </div>`;
}
function readForm() {
  const f = document.getElementById('tripform'); if (!f) return;
  const v = n => f.elements[n]?.value?.trim() || '';
  Object.assign(draft, { destination: v('destination'), title: v('title'), start: v('start'), end: v('end'), travellers: v('travellers'), foods: v('foods'), budget: v('budget') || 'mid', notes: v('notes'),
    arrival: v('aflight') || v('atime') ? { flight: v('aflight'), airport: v('aairport'), time: v('atime') } : {},
    departure: v('dflight') || v('dtime') ? { flight: v('dflight'), airport: v('dairport'), time: v('dtime') } : {},
    home: { code: v('hcode') || 'PHP', symbol: v('hsym') || '₱', name: v('hname') || 'peso' } });
  if (draft.hotels) draft.hotels = [...document.querySelectorAll('#hotels .hrow')].map(r => Object.fromEntries([...r.querySelectorAll('[data-hf]')].map(i => [i.dataset.hf, i.value.trim()])));
  const sel = document.querySelector('.bottombar [name=ai]'); if (sel) draft.ai = sel.value;
}
const list = s => String(s || '').split(/,|\n/).map(x => x.trim()).filter(Boolean);
function draftBody() {
  const d = draft;
  const inputs = { mustVisit: d.must, interests: d.interests, foods: list(d.foods), pace: d.pace, budget: d.budget, notes: d.notes,
    homeCurrency: d.home.code, homeSymbol: d.home.symbol, homeCurrencyName: d.home.name };
  if (d.arrival.flight || d.arrival.time) inputs.arrival = d.arrival;
  if (d.departure.flight || d.departure.time) inputs.departure = d.departure;
  return { destination: d.destination, title: d.title, start: d.start, end: d.end, travellers: list(d.travellers), inputs };
}
const renderMust = () => { const el = document.getElementById('mvlist'); if (el) el.innerHTML = mustList(draft); else if (cur) renderPlaces(); };

/* ---------- 4 · trip page ---------- */
function bands(t) {
  const days = t.dayList; const H = 64, G = 8; const out = [];
  const keyOf = d => { const k = t.hotels.findIndex(h => d.date >= h.checkIn && d.date < h.checkOut); return k; };
  for (let i = 0; i < days.length;) { const k = keyOf(days[i]); let n = 1; while (i + n < days.length && keyOf(days[i + n]) === k) n++; out.push({ k, n }); i += n; }
  return out.map(b => { const h = b.n * H + (b.n - 1) * G; if (b.k < 0) return `<div class="band none" style="height:${h}px"></div>`;
    const ho = t.hotels[b.k]; const on = sheet && sheet.i === b.k;
    return `<button type="button" class="band${on ? ' sel' : ''}" style="height:${h}px;background:${COLORS[b.k % COLORS.length]}" data-band="${b.k}" aria-label="Change hotel: ${esc(ho.name)}"><span>${esc((ho.city || ho.name).toUpperCase().slice(0, 18))}</span></button>`; }).join('');
}
const affected = (t, k) => { const h = t.hotels[k]; return h ? t.dayList.filter(d => d.date >= h.checkIn && d.date <= h.checkOut).map(d => d.i) : []; };
function changeCard(t) {
  const j = t.latestJob;
  if (!j || j.status !== 'done' || seenJob.has(j.id) || Date.now() - (j.finishedAt || 0) > 30 * 60e3) return '';
  const ch = j.usage?.changes || [];
  const prevV = t.versions.filter(v => v.id < j.versionId)[0];
  return `<div class="card list donecard">
    <div class="spread"><b>${esc(j.message)}</b><button type="button" class="linkbtn" data-dismiss="${j.id}" aria-label="Dismiss">✕</button></div>
    ${ch.map(c => `<div class="chg"><b class="small">${esc(c.day)}</b><span class="small was">Before · ${esc(c.was)}</span><span class="small now">After · ${esc(c.now)}</span></div>`).join('')}
    ${prevV && t.activeVersion === j.versionId ? `<button type="button" class="btn sm" data-activate="${prevV.id}" style="align-self:flex-start">Undo (back to v${prevV.id})</button>` : ''}
  </div>`;
}
function jobPanel(j) {
  const steps = j.log.slice(-8);
  return `
  <div class="genhero">
    <span class="small" style="color:#C9CDD8">${esc(j.usage?.providerName ? (j.kind === 'generate' ? 'Researching with ' : 'Re-planning with ') + j.usage.providerName : 'Working')}</span>
    <h1>${esc(j.kind === 'generate' ? 'Planning ' + cur.title : j.kind === 'hotels' ? 'Updating days for the new hotel' : 'Re-planning')}</h1>
    <div class="prog dark"><i style="width:${Math.max(3, Math.round(j.progress * 100))}%"></i></div>
    <span class="small" style="color:#C9CDD8">${Math.round(j.progress * 100)}% · ${esc(j.message)}${j.usage?.costUsd != null ? ` · ≈ $${j.usage.costUsd.toFixed(2)}` : ''}</span>
  </div>
  <div class="wrap list">
    ${steps.map((l, i) => { const last = i === steps.length - 1; return `<div class="card step"><span class="dot ${last ? 'now' : 'done'}">${last ? '…' : '✓'}</span><span class="small">${esc(l.m)}</span></div>`; }).join('')}
    <span class="small muted">You can close this page. It keeps going on the NAS.</span>
    <div class="actions"><a class="btn" href="#">All trips</a><button class="btn danger" type="button" data-cancel="${j.id}">Stop</button></div>
  </div>`;
}
function renderPlaces() {
  const el = document.getElementById('places'); if (!el || !cur) return;
  el.innerHTML = mustList(draft);
}
async function viewTrip(id) {
  const t = cur = await api('trips/' + id);
  const j = t.latestJob;
  if (live(j)) { schedule(() => viewTrip(id), 2500); return jobPanel(j); }
  if (!draft || draft.id !== t.id) { draft = newDraft(t); }
  const has = !!t.activeVersion; const act = t.versions.find(v => v.id === t.activeVersion);
  const foods = (t.inputs.foods || [])[0];
  const sugg = ['Start later on Day 2', 'Less walking', foods ? `Add more ${foods}` : 'More local food'];
  return `
  <header class="hero">
    <a class="small" style="color:#C9CDD8;text-decoration:none" href="#">← All trips</a>
    <div class="spread"><span class="small" style="color:#C9CDD8">${esc(fmt(t.start))} – ${esc(fmt(t.end, { year: 'numeric' }))}${act ? ` · v${act.id} by ${esc(provName(act.source))}` : ''}</span>${badge(t)}</div>
    <h1>${esc(t.title)}</h1>
    ${has ? `<a class="btn light" style="align-self:flex-start" href="index.html?trip=${t.id}#home">Open itinerary</a>` : ''}
  </header>
  <div class="wrap list" style="padding-bottom:150px">
    ${j?.status === 'failed' ? `<div class="err">Last run stopped: ${esc(j.error)}</div>` : ''}
    ${changeCard(t)}
    ${!has ? `<div class="card list"><b>No itinerary yet</b><div class="spread small"><span class="muted">Plan with</span>${aiSelect('genai', info.defaultAi)}</div><button class="btn red" type="button" data-gen-now ${info.ai ? '' : 'disabled'}>Generate itinerary</button></div>` : ''}
    ${has ? `<div class="spread"><h2 class="section-title">Days</h2><span class="small muted">Tap a coloured bar to change that hotel</span></div>
    <div class="daysgrid"><div class="bands">${bands(t)}</div>
      <div class="list" style="gap:8px;min-width:0">${t.dayList.map(d => { const hl = sheet && sheet.i != null && affected(t, sheet.i).includes(d.i);
        return `<a class="dayrow${hl ? ' hl' : ''}" href="index.html?trip=${t.id}#${d.id}"><span class="dn"><small>${esc(fmt(d.date, { weekday: 'short', month: undefined, day: undefined }))}</small><b>${esc(d.date.slice(8).replace(/^0/, ''))}</b></span><span class="dt"><b>${esc(d.title)}</b><span class="small muted">${esc(d.tag)} · ${esc(d.sub)}</span></span></a>`; }).join('')}</div></div>` : ''}
    <button type="button" class="btn" data-hotel-add style="align-self:flex-start">＋ Add or change hotels</button>

    <h2 class="section-title">Places you want</h2>
    <div class="card list"><div id="places" class="list" style="gap:8px">${mustList(draft)}</div>
      <div class="row"><input id="mvnew" placeholder="Add a place…" aria-label="Add a place"><button type="button" class="btn" data-mv-add>Add</button></div>
      <span class="small muted">Saved with the trip. New places are used the next time you re-plan (ask below, e.g. “fit in the new places”).</span></div>

    ${t.versions.length ? `<h2 class="section-title">Versions</h2>
    ${t.versions.slice(0, 12).map(v => `<div class="card spread" style="gap:8px"><span class="small"><b>v${v.id} · ${esc(v.note || v.source)}</b><br><span class="muted">${esc(ago(v.createdAt))} · by ${esc(provName(v.source))}</span></span>${v.id === t.activeVersion ? '<span class="badge g">Active</span>' : `<button class="btn sm" type="button" data-activate="${v.id}">Restore</button>`}</div>`).join('')}` : ''}

    <div class="actions"><a class="btn" href="#edit-${t.id}">Edit trip details</a>${has ? '<button class="btn" type="button" data-ask-whole>Re-plan whole trip…</button>' : ''}</div>
    <details class="card"><summary>Advanced</summary><div class="list" style="gap:8px">
      ${has ? `<a class="btn" href="api/trips/${t.id}/plan" download="trip-${t.id}.json" style="align-self:flex-start">Download plan (JSON)</a>` : ''}
      <label class="btn" style="align-self:flex-start">Upload edited plan<input type="file" accept="application/json,.json" data-upload hidden></label>
      <button class="btn danger" type="button" data-delete style="align-self:flex-start">Delete trip</button></div></details>
  </div>
  ${has ? `<div class="askbar">
    <div class="chipsrow">${sugg.map(s => `<button type="button" class="chip" data-ask="${esc(s)}">${esc(s)}</button>`).join('')}</div>
    <form class="row" data-askform><input name="q" placeholder="Ask for a change…" aria-label="Ask for a change"><button class="send" type="submit" aria-label="Send">↑</button></form>
  </div>` : ''}
  ${sheet ? hotelSheet(t) : ''}`;
}
function hotelSheet(t) {
  const hs = sheet.list;
  return `<div class="sheetbg" data-sheet-close-bg><div class="sheet" role="dialog" aria-modal="true" aria-label="Hotels">
    <div class="spread"><b class="serif" style="font-size:22px">Hotels</b><button type="button" class="linkbtn" data-sheet-close>Close</button></div>
    <div id="hotels" class="list">${hs.map(hotelRow).join('')}</div>
    <button type="button" class="btn sm" data-h-add style="align-self:flex-start">＋ Add hotel</button>
    <span class="small note">Days that start or end at a changed hotel are re-planned. The others stay as they are.</span>
    <div id="hotelerr"></div>
    <div class="spread small"><span class="muted">Re-plan with</span>${aiSelect('hai', info.defaultAi)}</div>
    <button type="button" class="btn red big" data-hotel-preview>Preview changes</button>
    <button type="button" class="btn" data-hotel-save>Save hotels only</button>
  </div></div>`;
}

/* ---------- 5 · preview a change ---------- */
function guessDays(text, t) {
  const q = text.toLowerCase(); const hit = new Set();
  for (const m of q.matchAll(/day\s*(\d+)/g)) { const d = t.dayList.find(x => x.tag.toLowerCase() === 'day ' + m[1]); if (d) hit.add(d.i); }
  if (/arriv|first day|landing/.test(q)) hit.add(0);
  if (/fly home|last day|departure|leaving/.test(q)) hit.add(t.dayList.length - 1);
  ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].forEach((w, k) => { if (new RegExp('\\b' + w + '(day)?\\b').test(q)) t.dayList.forEach(d => { if (new Date(d.date + 'T12:00:00Z').getUTCDay() === k) hit.add(d.i); }); });
  t.dayList.forEach(d => { const c = (d.city || '').toLowerCase(); if (c && q.includes(c)) hit.add(d.i); if (d.places.some(p => p.length > 4 && q.includes(p.toLowerCase()))) hit.add(d.i); });
  for (const m of q.matchAll(/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*(\d{1,2})/g)) t.dayList.forEach(d => { if (fmt(d.date).toLowerCase().startsWith(m[1]) && +fmt(d.date).split(' ')[1] === +m[2]) hit.add(d.i); });
  return [...hit].sort((a, b) => a - b);
}
function viewPreview() {
  const t = cur, p = pending; if (!t || !p) { location.hash = 'trip-' + (t?.id || ''); return ''; }
  const dayBox = d => `<label class="pick"><input type="checkbox" data-pick="${d.i}" ${p.days.includes(d.i) ? 'checked' : ''}><span><b>${esc(d.tag)} · ${esc(fmt(d.date, { weekday: 'short', month: 'short', day: 'numeric' }))}</b><br><span class="small muted">Now: ${esc(d.title)} · ${esc(d.sub)}</span></span></label>`;
  return `
  <div class="wrap list" style="padding-bottom:40px">
    <a class="back" href="#trip-${t.id}">← Back to trip</a>
    <h1 class="pg">Preview changes</h1>
    <div class="bubble">${esc(p.text)}</div>
    ${p.kind === 'whole' ? `<span class="small muted">Every day gets planned again from your trip details, places and hotels. The current plan stays under Versions.</span>
      <label class="f">Anything to change while at it? <span class="hint">optional</span><textarea data-ptext>${esc(p.extra || '')}</textarea></label>`
    : p.kind === 'hotel' ? `<span class="small muted">${p.days.length ? `These ${p.days.length} days start or end at a changed hotel, so their routes, check-in and nearby food will be re-planned:` : 'No days are affected by this change.'}</span>
      ${t.dayList.filter(d => p.days.includes(d.i)).map(d => `<div class="card small"><b>${esc(d.tag)} · ${esc(fmt(d.date, { weekday: 'short', month: 'short', day: 'numeric' }))}</b><br><span class="muted">Now: ${esc(d.title)} · ${esc(d.sub)}</span></div>`).join('')}
      <span class="small muted">Other days stay exactly as they are.</span>`
    : `<span class="small muted">${p.days.length ? 'These days look affected. Adjust if needed — the others stay exactly as they are.' : 'Which days should change? Tick them below.'}</span>
      <div class="list" style="gap:6px">${t.dayList.map(dayBox).join('')}</div>`}
    <div class="spread small"><span class="muted">Re-plan with</span>${aiSelect('pai', p.ai)}</div>
    <div id="preverr"></div>
    <button type="button" class="btn red big" data-apply>${p.kind === 'whole' ? 'Re-plan all ' + t.dayList.length + ' days' : p.kind === 'hotel' ? (p.days.length ? `Save hotels & re-plan ${p.days.length} day${p.days.length > 1 ? 's' : ''}` : 'Save hotels') : `Re-plan ${p.days.length || 'selected'} day${p.days.length === 1 ? '' : 's'}`}</button>
    <a class="btn" href="#trip-${t.id}">Cancel</a>
    <span class="small muted">You'll see a before/after of each changed day when it's done, with Undo.</span>
  </div>`;
}

/* ---------- router ---------- */
function schedule(fn, ms) {
  clearTimeout(poll);
  poll = setTimeout(async () => {
    const a = document.activeElement;
    if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return schedule(fn, ms);
    const y = scrollY; try { $view.innerHTML = await fn(); } catch { /* keep */ } scrollTo(0, y);
  }, ms);
}
async function route(keep) {
  clearTimeout(poll);
  const h = location.hash.slice(1); let m;
  const y = scrollY;
  try {
    if (!/^trip-/.test(h)) sheet = null;
    if (h === 'new') { if (!draft || draft.id) draft = newDraft(null); $view.innerHTML = viewForm(); }
    else if (h === 'ai' || h === 'settings') { await refreshInfo(); $view.innerHTML = viewSettings(); loadModels(); }
    else if ((m = /^edit-(\d+)$/.exec(h))) { const t = await api('trips/' + m[1]); draft = newDraft(t); $view.innerHTML = viewForm(); }
    else if ((m = /^preview-(\d+)$/.exec(h))) { if (!cur || cur.id !== +m[1]) cur = await api('trips/' + m[1]); $view.innerHTML = viewPreview(); }
    else if ((m = /^trip-(\d+)$/.exec(h))) { if (!keep) sheet = null; $view.innerHTML = await viewTrip(m[1]); }
    else { cur = null; $view.innerHTML = await viewList(); }
  } catch (e) { $view.innerHTML = `<div class="wrap list"><a class="back" href="#">← All trips</a><div class="err">${esc(e.message)}</div></div>`; }
  window.scrollTo(0, keep ? y : 0);
}
const rerender = () => route(true);

async function suggestFor(k) {
  const place = draft.must[k]; if (!place) return;
  if (!cur) readForm();
  const src = cur ? { destination: cur.destination, start: cur.start, end: cur.end } : { destination: draft.destination, start: draft.start, end: draft.end };
  if (!src.destination) { toast('Fill in the destination first'); return; }
  draft.sugg[place] = { loading: true }; renderMust();
  const exclude = draft.must.concat(cur ? cur.dayList.flatMap(d => d.places) : []);
  try { const r = await api('suggest', { method: 'POST', body: Object.assign(src, { place, interests: draft.interests, foods: list(draft.foods), exclude, ai: draft.ai }) }); draft.sugg[place] = r; }
  catch (e) { draft.sugg[place] = { error: e.message }; }
  renderMust();
}
async function saveMust() {   // on the trip page, places are saved straight away
  if (!cur) return;
  try { await api('trips/' + cur.id, { method: 'PUT', body: { inputs: Object.assign({}, cur.inputs, { mustVisit: draft.must }) } }); cur.inputs.mustVisit = draft.must.slice(); }
  catch (e) { toast(e.message); }
}
async function startChange(p) {
  const t = cur;
  if (p.kind === 'hotel') {
    const r = await api(`trips/${t.id}/hotels`, { method: 'PUT', body: { hotels: p.hotels, regenerate: p.days.length > 0, ai: p.ai } });
    if (r.warning) throw new Error(r.warning);
    sheet = null; toast(r.job ? 'Re-planning the affected days…' : 'Hotels saved');
  } else if (p.kind === 'whole') {
    await api(`trips/${t.id}/generate`, { method: 'POST', body: { all: true, instructions: p.extra || '', ai: p.ai } });
  } else {
    if (!p.days.length) throw new Error('Tick at least one day');
    await api(`trips/${t.id}/generate`, { method: 'POST', body: { days: p.days, instructions: p.text, ai: p.ai } });
  }
  pending = null; location.hash = 'trip-' + t.id; route();
}
function hotelsFromSheet() {
  return [...document.querySelectorAll('.sheet .hrow')].map((r, k) => Object.assign({ key: sheet.list[k]?.key }, Object.fromEntries([...r.querySelectorAll('[data-hf]')].map(i => [i.dataset.hf, i.value.trim()])))).filter(h => h.name);
}
function hotelDiff(next) {   // days affected = nights of any hotel that is new, renamed or moved, before or after
  const t = cur; const days = new Set();
  const same = (a, b) => a && b && a.name.trim().toLowerCase() === b.name.trim().toLowerCase() && a.checkIn === b.checkIn && a.checkOut === b.checkOut;
  const mark = h => t.dayList.forEach(d => { if (d.date >= h.checkIn && d.date <= h.checkOut) days.add(d.i); });
  next.forEach(h => { const old = t.hotels.find(o => o.key && o.key === h.key); if (!same(old, h)) { mark(h); if (old) mark(old); } });
  t.hotels.forEach(o => { if (!next.some(h => h.key === o.key)) mark(o); });
  return [...days].sort((a, b) => a - b);
}

document.addEventListener('click', async e => {
  const b = e.target.closest('button, [data-sheet-close-bg]'); if (!b) return;
  const t = cur;
  try {
    if (b.matches('[data-sheet-close-bg]') && e.target !== b) return;
    if (b.matches('[data-default-ai]')) { const id = b.dataset.defaultAi; info = await api('settings', { method: 'PUT', body: { defaultAi: id } }); if (draft) draft.ai = id; toast(prov(id).name + ' is the default'); $view.innerHTML = viewSettings(); return; }
    if (b.matches('[data-depth]')) { const f = b.closest('form'); f.elements.depth.value = b.dataset.depth; b.parentElement.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); f.querySelector('[data-depth-txt]').textContent = DEPTH_TXT[b.dataset.depth]; return; }
    if (b.matches('[data-recommend], [data-freetier]')) {
      const id = b.dataset.recommend || b.dataset.freetier; const p = prov(id); const f = b.closest('form'); const r = p.recommend; const list = (modelCache[id] && modelCache[id].models) || [];
      const setSel = (n, v) => { if (!v || !f.elements[n]) return; if (![...f.elements[n].options].some(o => o.value === v)) f.elements[n].insertAdjacentHTML('afterbegin', `<option value="${esc(v)}">${esc(v)}</option>`); f.elements[n].value = v; };
      if (b.dataset.freetier) {
        const lite = list.map(m => m.id).filter(x => /flash-lite/.test(x) && !/preview|exp/.test(x)).sort().pop();
        setSel('model', lite || r.model); f.elements.smallModel.value = ''; f.elements.rpm.value = r.freeTier.rpm;
        f.querySelector(`[data-depth="${r.freeTier.depth}"]`)?.click();
      } else { setSel('model', r.model); if (r.smallModel) setSel('smallModel', r.smallModel); else f.elements.smallModel.value = ''; f.querySelector(`[data-depth="${r.depth}"]`)?.click(); }
      f.querySelector('[data-msg]').innerHTML = '<div class="note">Press Save to keep these settings.</div>'; return; }
    if (b.matches('[data-test]')) { const f = b.closest('form'); const msg = f.querySelector('[data-msg]'); b.disabled = true; msg.innerHTML = '<span class="small muted">Checking…</span>';
      const r = await api('settings/test', { method: 'POST', body: { id: b.dataset.test, key: f.elements.key.value } }); b.disabled = false;
      msg.innerHTML = `<div class="${r.ok ? 'okmsg' : 'err'}">${esc(r.message)}</div>`; return; }
    if (b.matches('[data-clear-key]')) { const id = b.dataset.clearKey; if (!confirm(`Remove the saved ${prov(id).name} key?`)) return;
      info = await api('settings', { method: 'PUT', body: { providers: { [id]: { clearKey: true } } } }); toast('Key removed'); $view.innerHTML = viewSettings(); return; }
    if (b.matches('[data-mv-add]')) { const i = document.getElementById('mvnew'); const v = i.value.trim(); if (!v) return; if (!draft.must.includes(v)) draft.must.push(v); i.value = ''; renderMust(); i.focus(); if (cur) saveMust(); return; }
    if (b.matches('[data-mv-del]')) { draft.must.splice(+b.dataset.mvDel, 1); renderMust(); if (cur) saveMust(); return; }
    if (b.matches('[data-sugg]')) { suggestFor(+b.dataset.sugg); return; }
    if (b.matches('[data-sugg-add]')) { const [k, j] = b.dataset.suggAdd.split(':').map(Number); const p = draft.sugg[draft.must[k]]?.places?.[j]; if (!p) return;
      const at = draft.must.indexOf(p.n); if (at >= 0) draft.must.splice(at, 1); else draft.must.splice(k + 1 + draft.must.slice(k + 1).filter(x => draft.sugg[draft.must[k]]?.places?.some(q => q.n === x)).length, 0, p.n);
      renderMust(); if (cur) saveMust(); return; }
    if (b.matches('[data-int]')) { const v = b.dataset.int; draft.interests = draft.interests.includes(v) ? draft.interests.filter(x => x !== v) : draft.interests.concat([v]); b.classList.toggle('on'); return; }
    if (b.matches('[data-pace]')) { draft.pace = b.dataset.pace; b.parentElement.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); return; }
    if (b.matches('[data-h-add]')) { const box = document.getElementById('hotels'); const k = box.children.length; if (sheet) sheet.list.push({ name: '', city: '', checkIn: t.start, checkOut: t.end }); box.insertAdjacentHTML('beforeend', hotelRow({ name: '', city: '', checkIn: t ? t.start : '', checkOut: t ? t.end : '' }, k)); return; }
    if (b.matches('[data-h-del]')) { const k = +b.dataset.hDel; if (sheet) { sheet.list = hotelsFromSheetAll(); sheet.list.splice(k, 1); rerender(); } else { readForm(); draft.hotels.splice(k, 1); $view.innerHTML = viewForm(); } return; }
    if (b.matches('[data-create]')) {
      readForm(); const body = draftBody(); if (!body.destination || !body.start || !body.end) throw new Error('Destination and dates are required');
      body.hotels = (draft.hotels || []).filter(h => h.name); body.generate = b.dataset.create === 'gen'; body.ai = draft.ai;
      b.disabled = true; const r = await api('trips', { method: 'POST', body }); if (r.warning) toast(r.warning); draft = null; location.hash = 'trip-' + r.trip.id; return; }
    if (b.matches('[data-save-trip]')) { readForm(); await api('trips/' + draft.id, { method: 'PUT', body: draftBody() }); toast('Saved'); location.hash = 'trip-' + draft.id; return; }
    if (b.matches('[data-gen-now]')) { await api(`trips/${t.id}/generate`, { method: 'POST', body: { all: true, ai: document.querySelector('[name=genai]').value } }); route(); return; }
    if (b.matches('[data-band]')) { sheet = { i: +b.dataset.band, list: t.hotels.map(h => Object.assign({}, h)) }; rerender(); return; }
    if (b.matches('[data-hotel-add]')) { sheet = { i: null, list: t.hotels.length ? t.hotels.map(h => Object.assign({}, h)) : [{ name: '', city: '', checkIn: t.start, checkOut: t.end }] }; rerender(); return; }
    if (b.matches('[data-sheet-close], [data-sheet-close-bg]')) { sheet = null; rerender(); return; }
    if (b.matches('[data-hotel-save]')) { const hs = hotelsFromSheet(); await api(`trips/${t.id}/hotels`, { method: 'PUT', body: { hotels: hs } }); sheet = null; toast('Hotels saved · plan unchanged'); route(); return; }
    if (b.matches('[data-hotel-preview]')) { const hs = hotelsFromSheet(); pending = { kind: 'hotel', hotels: hs, days: hotelDiff(hs), ai: document.querySelector('[name=hai]').value, text: 'Hotels: ' + hs.map(h => `${h.name} (${fmt(h.checkIn)} → ${fmt(h.checkOut)})`).join(', ') }; location.hash = 'preview-' + t.id; return; }
    if (b.matches('[data-ask]')) { askFor(b.dataset.ask); return; }
    if (b.matches('[data-ask-whole]')) { pending = { kind: 'whole', text: 'Re-plan the whole trip', ai: info.defaultAi, days: [] }; location.hash = 'preview-' + t.id; return; }
    if (b.matches('[data-apply]')) {
      const sel = document.querySelector('[name=pai]'); if (sel) pending.ai = sel.value;
      const tx = document.querySelector('[data-ptext]'); if (tx) pending.extra = tx.value.trim();
      b.disabled = true; try { await startChange(pending); } catch (err) { b.disabled = false; document.getElementById('preverr').innerHTML = `<div class="err">${esc(err.message)}</div>`; } return; }
    if (b.matches('[data-cancel]')) { await api(`jobs/${b.dataset.cancel}/cancel`, { method: 'POST' }); toast('Stopping…'); setTimeout(route, 900); return; }
    if (b.matches('[data-activate]')) { await api(`trips/${t.id}/versions/${b.dataset.activate}/activate`, { method: 'POST' }); toast('Restored v' + b.dataset.activate); route(true); return; }
    if (b.matches('[data-dismiss]')) { seenJob.add(+b.dataset.dismiss); sessionStorage.setItem('et:seen-jobs', JSON.stringify([...seenJob])); b.closest('.donecard').remove(); return; }
    if (b.matches('[data-delete]')) { if (!confirm('Delete this trip, all its versions and checklists? This cannot be undone.')) return; await api('trips/' + t.id, { method: 'DELETE' }); location.hash = ''; toast('Trip deleted'); }
  } catch (err) { toast(err.message); const el = document.getElementById('formerr') || document.getElementById('hotelerr'); if (el) el.innerHTML = `<div class="err">${esc(err.message)}</div>`; b.disabled = false; }
});
function hotelsFromSheetAll() { return [...document.querySelectorAll('.sheet .hrow')].map((r, k) => Object.assign({ key: sheet.list[k]?.key }, Object.fromEntries([...r.querySelectorAll('[data-hf]')].map(i => [i.dataset.hf, i.value.trim()])))); }
function askFor(text) { pending = { kind: 'days', text, days: guessDays(text, cur), ai: info.defaultAi }; location.hash = 'preview-' + cur.id; }
document.addEventListener('submit', async e => {
  if (e.target.matches('[data-prov]')) {
    e.preventDefault(); const f = e.target; const id = f.dataset.prov; const body = readProv(f); const k = body.key; const msg = f.querySelector('[data-msg]');
    try {
      info = await api('settings', { method: 'PUT', body: { providers: { [id]: body } } });
      if (k) delete modelCache[id];
      if (k && !info.providers.some(p => p.id === info.defaultAi && p.ready)) info = await api('settings', { method: 'PUT', body: { defaultAi: id } });
      $view.innerHTML = viewSettings(); loadModels(); toast(k ? `${prov(id).name} key saved` : 'Saved');
      if (k) { const r = await api('settings/test', { method: 'POST', body: { id } }); const m = document.querySelector(`[data-prov="${id}"] [data-msg]`); if (m) m.innerHTML = `<div class="${r.ok ? 'okmsg' : 'err'}">${esc(r.message)}</div>`; }
    } catch (err) { msg.innerHTML = `<div class="err">${esc(err.message)}</div>`; }
    return;
  }
  if (e.target.matches('[data-askform]')) { e.preventDefault(); const q = e.target.elements.q.value.trim(); if (q) askFor(q); } else e.preventDefault(); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'mvnew') { e.preventDefault(); document.querySelector('[data-mv-add]')?.click(); } });
document.addEventListener('change', async e => {
  if (e.target.matches('[data-pick]')) { const i = +e.target.dataset.pick; pending.days = e.target.checked ? [...new Set(pending.days.concat([i]))].sort((a, b) => a - b) : pending.days.filter(x => x !== i); const btn = document.querySelector('[data-apply]'); if (btn) btn.textContent = `Re-plan ${pending.days.length || 'selected'} day${pending.days.length === 1 ? '' : 's'}`; return; }
  if (e.target.matches('[data-prov] select')) { const c = e.target.form.elements[e.target.name + 'Custom']; if (c) { c.hidden = e.target.value !== '__custom'; if (!c.hidden) c.focus(); } return; }
  if (e.target.matches('#tripform [name=start], #tripform [name=end]')) { readForm(); const h = document.getElementById('costhint'); if (h) h.textContent = costHint(draft.ai); return; }
  if (e.target.matches('.bottombar [name=ai]')) { draft.ai = e.target.value; document.getElementById('costhint').textContent = costHint(draft.ai); const c = document.querySelector('[data-create=gen]'); if (c) c.disabled = !prov(draft.ai).ready; return; }
  if (!e.target.matches('[data-upload]')) return;
  const file = e.target.files[0]; if (!file) return;
  try { const plan = JSON.parse(await file.text()); await api(`trips/${cur.id}/plan`, { method: 'POST', body: { plan: plan.plan || plan, note: 'Uploaded ' + file.name } }); toast('Plan uploaded'); route(); }
  catch (err) { toast(/JSON/.test(err.message) ? 'That file is not valid JSON' : err.message); }
});

window.addEventListener('hashchange', () => route());
api('info').then(i => { info = i; }).catch(() => {}).finally(() => route());
})();
