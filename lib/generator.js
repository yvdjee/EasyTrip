/* Itinerary generator: inputs → outline → each day in detail → extras → validated plan (same shape the
   viewer app already understands). Also: regenerate chosen days, or the days touched by a hotel change. */
'use strict';
const AI = require('./ai');
const KINDS = ['flight', 'train', 'bus', 'taxi', 'walk', 'place', 'food', 'hotel', 'shop'];
const DAY_CONCURRENCY = Math.max(1, Number(process.env.DAY_CONCURRENCY || 3));

/* ---------- JSON schemas for Claude's "save" tools ---------- */
const S = (props, req = []) => ({ type: 'object', properties: props, required: req });
const str = d => ({ type: 'string', description: d });
const num = d => ({ type: 'number', description: d });
const range = d => ({ type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2, description: d });

const EAT = S({ n: str('Restaurant / stall name exactly as on Google Maps'), what: str('Dishes to order (be specific)'),
  c: range('Budget per person [min, max] in LOCAL currency'), note: str('Optional: queue, reservation, hours, payment') }, ['n', 'what', 'c']);
const STOP = S({
  t: str('Start time HH:MM, 24h, local time'),
  k: { type: 'string', enum: KINDS },
  n: str('Short display name'),
  jp: str('Name in the LOCAL language/script, for showing taxi drivers (omit for English-speaking countries)'),
  q: str('Google-Maps-searchable place name + city (used for directions). Required for places, food, shops, walks'),
  mode: { type: 'string', enum: ['walking', 'transit', 'driving'], description: 'How you reach this stop from the previous one' },
  ll: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2, description: '[lat, lng] — accurate to the building' },
  w: { type: 'array', items: { type: 'string' }, description: 'English Wikipedia article titles for a photo, best first (sights only)' },
  h: str('Opening hours ON THIS DATE (check holidays/closures)'), f: num('Entry fee per adult, local currency (0 = free)'),
  dur: str('Time to allow, e.g. "1.5 h"'), d: str('1–2 sentences: what it is / what to do'),
  climb: str('Walking distance and elevation inside the site, if notable'), leg: str('Walk to the NEXT stop: "Walk 8 min · 600 m"'),
  tip: str('One practical insider tip'), warn: str('Closures, cash-only, reservations, seasonal caveats'),
  hotel: str('Hotel key if this stop is at a hotel (check-in/out)'),
  cost: num('Other transport cost per person for this stop (bus/taxi share), local currency'),
  tr: S({ line: str('Line / service name'), from: str('Boarding station'), to: str('Alighting station'),
    fromQ: str('Boarding station, Google-searchable'), toQ: str('Alighting station, Google-searchable'), toJp: str('Alighting station in local script'),
    plat: str('Platform / track / direction'), dep: str('HH:MM or frequency like "every ~10 min"'), arr: str('Arrival HH:MM or "+25 min"'),
    fare: num('Fare per adult, local currency'), exit: str('Which exit to take at the destination'),
    steps: { type: 'array', items: { type: 'string' }, description: '3–5 concrete step-by-step instructions incl. transfers, signs, ticket type' } },
    ['line', 'from', 'to', 'fromQ', 'toQ', 'plat', 'dep', 'arr', 'fare', 'exit', 'steps']),
  go: S({ from: str('Origin, Google-searchable'), to: str('Destination, Google-searchable'), mode: { type: 'string', enum: ['transit', 'driving', 'walking'] } }, ['from', 'to', 'mode']),
  eat: { type: 'array', items: EAT, description: '2–4 places to eat near this stop with dishes and budget (meal stops and major sights)' }
}, ['t', 'k', 'n']);
const DAY = S({
  date: str('YYYY-MM-DD'), city: str('Main city'), title: str('Short day title'),
  wx: S({ hi: num('Typical high °C for this date'), lo: num('Typical low °C'), txt: str('Typical conditions') }, ['hi', 'lo', 'txt']),
  sun: str('Sunrise/sunset, e.g. "Sunrise 7:05 · sunset 17:04"'), walk: str('Total walking, e.g. "≈ 12 km · 17k steps"'),
  wear: str('What to wear today, specific to weather and activities'), note: str('Optional day-level heads-up (holidays, closures)'),
  stops: { type: 'array', items: STOP, description: 'Chronological. Include every train/bus/taxi leg as its own stop.' }
}, ['date', 'city', 'title', 'wx', 'sun', 'walk', 'wear', 'stops']);

const SAVE_OUTLINE = { name: 'save_outline', description: 'Save the trip outline. Call exactly once when research is done.', input_schema: S({
  title: str('Trip title'), country: str('Main country'), timezone: str('IANA timezone, e.g. Asia/Tokyo'), tzLabel: str('Short label, e.g. "Japan"'),
  currency: S({ code: str('ISO code'), symbol: str('Symbol'), name: str('e.g. yen') }, ['code', 'symbol', 'name']),
  rateHomePerLocal: num('Units of the HOME currency per 1 unit of local currency (today, approx.)'),
  localLang: S({ name: str('e.g. Japanese'), label: str('Name of the language in its own script, e.g. 日本語') }, ['name', 'label']),
  hotels: { type: 'array', items: S({ key: str('Keep given keys'), name: str(''), city: str(''), checkIn: str('YYYY-MM-DD'), checkOut: str('YYYY-MM-DD'),
    address: str('Street address (English)'), localName: str('Name in local script'), localAddress: str('Full address in local script, with postcode'),
    phone: str('International format'), lat: num(''), lng: num(''), suggested: { type: 'boolean', description: 'true if you picked it because none was given' } },
    ['key', 'name', 'city', 'checkIn', 'checkOut', 'lat', 'lng']) },
  days: { type: 'array', items: S({ date: str('YYYY-MM-DD'), city: str(''), title: str(''), hotel: str('Hotel key for this night (or departure day)'),
    plan: str('What happens this day: key sights in order incl. which must-visits go here, transport between areas, arrival/departure logistics'),
    facts: str('Verified facts this day will need, from your research: opening hours/closures on this date, fees, train lines + stations + exits + fares, 2–4 restaurant names near the sights with dishes and prices. Compact; reused when the day is detailed.') },
    ['date', 'city', 'title', 'hotel', 'plan', 'facts']) },
  meals: S({ breakfast: range('[low, likely, high] would be 3 numbers; give [low, high]'), lunch: range(''), dinner: range(''), snacks: range('') }),
  emergency: { type: 'array', items: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 2 }, description: '[label, number] incl. police, ambulance, tourist hotline, traveller\'s embassy' },
  notes: str('Anything important about this destination/season the traveller must know')
}, ['title', 'country', 'timezone', 'tzLabel', 'currency', 'rateHomePerLocal', 'localLang', 'hotels', 'days', 'meals', 'emergency']) };

const SAVE_DAY = { name: 'save_day', description: 'Save the fully detailed day. Call exactly once.', input_schema: DAY };

const SAVE_EXTRAS = { name: 'save_extras', description: 'Save the trip extras. Call exactly once.', input_schema: S({
  mustBuy: { type: 'array', items: S({ n: str(''), where: str('Where + which day'), c: range('Price range, local currency'), note: str('') }, ['n', 'where', 'c']) },
  packing: { type: 'array', items: { type: 'string' }, description: '10–15 items specific to destination, season and plan' },
  phrases: { type: 'array', items: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 2 }, description: '[English, romanised local] ×6' },
  jpCards: { type: 'array', items: S({ cat: { type: 'string', enum: ['Taxi', 'Hotel', 'Food', 'Getting around', 'Help'] }, en: str(''), jp: str('Local script'), ro: str('Romanised') }, ['cat', 'en', 'jp']),
    description: '12–15 show-to-staff phrase cards in the local language (skip if English is the local language)' },
  notIncluded: { type: 'array', items: { type: 'string' } },
  moneyTips: { type: 'array', items: { type: 'string' }, description: '2–3 money tips for this destination. You may use {cash} (suggested cash to carry) and {topup} (transit card top-up) placeholders.' },
  transitPay: str('Very short note on paying for trains/buses, e.g. "IC card OK", "T-money OK", "Contactless OK". Empty if not applicable'),
  cardLines: S({ address: str('"Please take me to this address." in local script'), addressRo: str('Romanised'),
    station: str('"I want to go to {station}. Which platform?" in local script — keep the {station} placeholder'), stationRo: str('Romanised'),
    here: str('"Please take me here." in local script'), hereRo: str('Romanised') }, ['address', 'station', 'here'])
}, ['mustBuy', 'packing', 'phrases', 'jpCards', 'notIncluded', 'moneyTips', 'cardLines']) };

const SAVE_SUGGEST = { name: 'save_suggestions', description: 'Save the nearby suggestions. Call exactly once.', input_schema: S({
  anchor: str('The place the travellers named, as Google Maps knows it'),
  places: { type: 'array', items: S({ n: str('Place name as on Google Maps'), why: str('One sentence: why it is worth it for these travellers'),
    best: str('Best time to go on these dates, e.g. "Sunset ~18:40", "Before 09:00", "Weekends only"'), walk: str('From the anchor, e.g. "8 min walk" or "2 stops by subway"'),
    kind: { type: 'string', enum: ['sight', 'food', 'cafe', 'shop', 'view', 'nature', 'market', 'night'] },
    lat: num(''), lng: num(''), source: str('URL where you verified it (empty if not verified)'), warn: str('Closures or caveats on these dates') }, ['n', 'why', 'best', 'walk', 'kind']), description: '4–6 places within ~20 minutes of the anchor' }
}, ['anchor', 'places']) };

/* ---------- prompts ---------- */
const SYSTEM = `You are an expert travel planner building a day-by-day itinerary for an app the travellers use on their phones during the trip.
Research with web search before deciding: opening hours and closures ON THE ACTUAL DATES (public holidays, winter hours), entry fees, train/bus lines, platforms, exits and fares, travel times, and well-reviewed places to eat near each stop. Prefer official and recent sources.
Rules:
- Be concrete and correct. Never invent restaurants, platforms or prices: if you could not verify a detail, say "check on the day" in the text instead of guessing.
- Realistic pacing: include every transfer as its own stop with times that add up; respect opening hours; no backtracking across the city.
- Every place gets accurate coordinates (ll) and a Google-searchable name (q). Trains get fromQ/toQ station names that Google Maps resolves.
- Food: 2–4 options near meal stops and major sights, with specific dishes and a per-person budget in local currency. Favour the travellers' favourite foods.
- Money in the LOCAL currency. Times are 24h local time.
- When done, call the save tool exactly once with the complete result. Do not write the itinerary as prose.`;

const STYLE_HINT = `Detail level to match (an existing day from another trip, abridged):
{"date":"2027-01-07","city":"Kyoto","title":"Fushimi Inari & Higashiyama","wx":{"hi":9,"lo":1,"txt":"Clear, cold mornings"},"sun":"Sunrise 7:05 · sunset 17:04","walk":"≈ 12 km · 17k steps","wear":"Thermal top + leggings, knit sweater, down jacket…","stops":[
{"t":"06:45","k":"train","n":"Keihan Main Line → Fushimi-Inari","ll":[35.0089,135.772],"tr":{"line":"Keihan Main Line (local / semi-express)","from":"Sanjo","to":"Fushimi-Inari","fromQ":"Keihan Sanjo Station, Kyoto","toQ":"Fushimi-Inari Station, Kyoto","toJp":"伏見稲荷駅（京阪）","plat":"Southbound","dep":"every ~10 min","arr":"+10 min","fare":220,"exit":"Station exit → turn left, walk east up the shrine street","steps":["Tap your IC card at the gate.","Take any southbound train for Yodoyabashi / Osaka.","Express trains SKIP Fushimi-Inari — take a local or semi-express.","Walk 5 min east to the big torii."]}},
{"t":"07:00","k":"place","n":"Fushimi Inari Taisha","jp":"伏見稲荷大社","q":"Fushimi Inari Taisha","mode":"walking","w":["Fushimi_Inari-taisha"],"ll":[34.9671,135.7727],"h":"Open 24 h","f":0,"dur":"2–2.5 h","d":"Thousands of vermilion torii gates up Mt Inari…","climb":"Walk ≈ 4 km · ↑ 233 m climb · lots of stairs","tip":"Before 8 AM the lower gates are almost empty.","eat":[{"n":"Nezameya","what":"Inari sushi, unagi-don","c":[1000,2500],"note":"Shrine street, opens ~10:00."}]}]}`;

const tripBrief = (trip, hotels) => JSON.stringify({
  destination: trip.destination, dates: `${trip.start} to ${trip.end}`, travellers: trip.travellers,
  homeCurrency: trip.inputs.homeCurrency || 'PHP', homeCountry: trip.inputs.homeCountry || 'Philippines',
  arrival: trip.inputs.arrival || null, departure: trip.inputs.departure || null,
  hotels: hotels.map(h => ({ key: h.key, name: h.name, city: h.city, checkIn: h.checkIn, checkOut: h.checkOut, address: h.address || undefined })),
  mustVisit: trip.inputs.mustVisit || [], interests: trip.inputs.interests || [], favouriteFoods: trip.inputs.foods || [],
  pace: trip.inputs.pace || 'balanced', budget: trip.inputs.budget || 'mid', notes: trip.inputs.notes || ''
}, null, 1);

/* ---------- validation: make sure the viewer never sees malformed data ---------- */
const isNum = x => typeof x === 'number' && Number.isFinite(x);
const hhmm = t => { const m = /^(\d{1,2}):(\d{2})/.exec(String(t || '')); return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null; };
const s = (x, max = 600) => (typeof x === 'string' ? x.trim().slice(0, max) : undefined) || undefined;
function cleanStop(x) {
  if (!x || !s(x.n)) return null;
  const o = { t: hhmm(x.t) || '—', k: KINDS.includes(x.k) ? x.k : 'place', n: s(x.n, 120) };
  for (const f of ['jp', 'q', 'h', 'dur', 'd', 'climb', 'leg', 'tip', 'warn', 'hotel']) if (s(x[f])) o[f] = s(x[f]);
  if (['walking', 'transit', 'driving'].includes(x.mode)) o.mode = x.mode;
  if (Array.isArray(x.ll) && isNum(x.ll[0]) && isNum(x.ll[1]) && Math.abs(x.ll[0]) <= 90 && Math.abs(x.ll[1]) <= 180) o.ll = [x.ll[0], x.ll[1]];
  if (Array.isArray(x.w)) { const w = x.w.map(v => s(v, 120)).filter(Boolean).slice(0, 3); if (w.length) o.w = w.map(t => t.replace(/ /g, '_')); }
  if (isNum(x.f) && x.f >= 0) o.f = x.f;
  if (isNum(x.cost) && x.cost > 0) o.cost = x.cost;
  if (x.tr && s(x.tr.line)) {
    const t = x.tr; o.tr = { line: s(t.line), from: s(t.from) || '', to: s(t.to) || '', fromQ: s(t.fromQ) || s(t.from) || '', toQ: s(t.toQ) || s(t.to) || '',
      plat: s(t.plat) || 'check the board', dep: s(t.dep) || '—', arr: s(t.arr) || '—', fare: isNum(t.fare) ? t.fare : 0, exit: s(t.exit) || '—',
      steps: (Array.isArray(t.steps) ? t.steps : []).map(v => s(v, 300)).filter(Boolean).slice(0, 8) };
    if (s(t.toJp)) o.tr.toJp = s(t.toJp);
    if (o.k !== 'train' && o.k !== 'bus') o.k = 'train';
  }
  if (x.go && s(x.go.from) && s(x.go.to)) o.go = { from: s(x.go.from), to: s(x.go.to), mode: ['transit', 'driving', 'walking'].includes(x.go.mode) ? x.go.mode : 'transit' };
  if (Array.isArray(x.eat)) {
    const e = x.eat.filter(r => r && s(r.n) && s(r.what)).slice(0, 6).map(r => {
      const c = Array.isArray(r.c) ? r.c.filter(isNum) : []; const lo = c[0] ?? 0, hi = c[1] ?? lo;
      return Object.assign({ n: s(r.n, 120), what: s(r.what, 200), c: [Math.min(lo, hi), Math.max(lo, hi)] }, s(r.note) ? { note: s(r.note, 200) } : {});
    });
    if (e.length) o.eat = e;
  }
  return o;
}
function cleanDay(x, date, fallbackCity) {
  const stops = (Array.isArray(x?.stops) ? x.stops : []).map(cleanStop).filter(Boolean)
    .map((v, i) => [v, i]).sort((a, b) => (a[0].t > b[0].t) - (a[0].t < b[0].t) || a[1] - b[1]).map(v => v[0]);
  if (!stops.length) throw new Error(`Day ${date} came back empty`);
  const first = stops.find(v => v.ll)?.ll || [0, 0];
  const wx = x.wx || {};
  return { date, city: s(x.city, 60) || fallbackCity || '', title: s(x.title, 80) || 'Day plan',
    wx: { hi: isNum(wx.hi) ? Math.round(wx.hi) : 15, lo: isNum(wx.lo) ? Math.round(wx.lo) : 8, txt: s(wx.txt, 60) || 'Seasonal average', lat: first[0], lng: first[1] },
    sun: s(x.sun, 80) || '', walk: s(x.walk, 60) || '', wear: s(x.wear) || '', ...(s(x.note) ? { note: s(x.note) } : {}), stops };
}

/* ---------- pipeline ---------- */
const datesBetween = (a, b) => { const out = []; for (let d = new Date(a + 'T12:00:00Z'); d <= new Date(b + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1)) out.push(d.toISOString().slice(0, 10)); return out; };
async function pool(items, n, fn) { let i = 0; const out = []; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } })); return out; }
const costOf = (u, P) => ((u.input_tokens + u.cache_creation_input_tokens * 1.25) * P.in + u.cache_read_input_tokens * (P.cacheRead ?? P.in / 10) + u.output_tokens * P.out) / 1e6 + u.searches * (P.search || 0);
const money = n => n < 0.01 ? 'under $0.01' : '≈ $' + n.toFixed(2);

const md = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });
const nightsTxt = h => { const n = Math.round((Date.parse(h.checkOut) - Date.parse(h.checkIn)) / 864e5); return n + (n === 1 ? ' night' : ' nights'); };
function hotelsForPlan(hotels) {
  const out = {};
  for (const h of hotels) out[h.key] = { n: h.name, q: [h.name, h.address].filter(Boolean).join(', ') || h.name, ll: isNum(h.lat) && isNum(h.lng) ? [h.lat, h.lng] : undefined,
    jp: h.localName || '', jpAddr: h.localAddress || '', addr: h.address || '', tel: h.phone || '', note: `${nightsTxt(h)} · ${md(h.checkIn)} → ${md(h.checkOut)}` };
  return out;
}
function tagDays(days, trip) {
  if (days.every(d => d.tag)) { days.forEach((d, i) => { d.id = `day-${i}`; }); return days; }
  days.forEach((d, i) => { d.id = `day-${i}`; d.tag = i === 0 && trip.inputs.arrival?.time ? 'Arrive' : i === days.length - 1 && trip.inputs.departure?.time ? 'Fly home' : `Day ${i}`; });
  if (days[0]?.tag !== 'Arrive') days.forEach((d, i) => { if (d.tag.startsWith('Day')) d.tag = `Day ${i + 1}`; });
  return days;
}
function flightsFrom(trip) {
  const f = {}; const a = trip.inputs.arrival, d = trip.inputs.departure;
  if (a?.flight) f.out = { no: a.flight, airline: a.airline || '', date: trip.start, from: a.from || '', fromCity: a.fromCity || '', fromT: a.fromTerminal || '', to: a.airport || '', toCity: '', toT: a.terminal || '', dep: a.depTime || '', arr: a.time || '', arrNote: 'local time', be: '', checkin: 'Check your booking', check: 'Times from your inputs — confirm against the booking.' };
  if (d?.flight) f.ret = { no: d.flight, airline: d.airline || '', date: trip.end, from: d.airport || '', fromCity: '', fromT: d.terminal || '', to: d.to || '', toCity: d.toCity || '', toT: '', dep: d.time || '', arr: d.arrTime || '', arrNote: 'home time', be: '', checkin: 'Check your booking', check: 'Times from your inputs — confirm against the booking.' };
  return Object.keys(f).length ? f : undefined;
}

/* A plan made outside the generator (the original Kansai app, or an upload) has no outline: derive one. */
function outlineFromPlan(p, hotels) {
  return { currency: p.currency, localLang: p.localLang, meals: p.budget?.meals && Object.fromEntries(Object.entries(p.budget.meals).map(([k, v]) => [k, [v[0], v[v.length - 1]]])),
    country: p.country, timezone: p.timezone, tzLabel: p.tzLabel, rateHomePerLocal: p.phpPerYen, emergency: p.emergency, hotels,
    days: p.days.map(d => { const hk = (d.stops.find(s => s.hotel) || {}).hotel; const h = hotels.find(x => d.date >= x.checkIn && d.date < x.checkOut);
      return { date: d.date, city: d.city, title: d.title, hotel: h?.key || hk || '', plan: d.stops.filter(s => ['place', 'shop', 'food'].includes(s.k)).map(s => `${s.t} ${s.n}`).join('; ') }; }) };
}

class Generator {
  constructor({ db }) { this.db = db; this.running = new Map(); }
  get ready() { return AI.PROVIDERS.some(p => p.ready); }
  defaultAi() { const d = this.db.getSetting('defaultAi'); const p = AI.byId(d); return p?.ready ? p.id : (AI.PROVIDERS.find(x => x.ready) || AI.byId(d) || AI.PROVIDERS[0]).id; }
  setDefault(id) { if (!AI.byId(id)) throw new Error('Unknown AI'); this.db.setSetting('defaultAi', id); }
  info() { const def = this.defaultAi(); const p = AI.byId(def); return { ai: this.ready, defaultAi: def, model: p.model, providers: AI.list() }; }

  /* scope: { all:true, instructions? } | { days:[i…], instructions } | { hotels:true, changed } ; scope.ai picks the provider */
  start(tripId, scope) {
    const p = AI.byId(scope.ai || this.defaultAi());
    if (!p) throw new Error('Unknown AI provider.');
    if (!p.ready) throw new Error(`${p.name} has no API key yet — add one in Trips → Settings.`);
    scope = Object.assign({}, scope, { ai: p.id });
    if (this.db.runningJob(tripId)) throw new Error('A generation is already running for this trip.');
    const job = this.db.createJob(tripId, scope.all ? 'generate' : scope.hotels ? 'hotels' : 'days', scope);
    const ctrl = new AbortController(); this.running.set(job.id, ctrl);
    this.run(job.id, tripId, scope, ctrl.signal).finally(() => this.running.delete(job.id));
    return job;
  }
  /* Quick, synchronous: places near one the travellers named that suit their dates and time of day. */
  async suggest({ destination, start, end, place, interests = [], foods = [], exclude = [], ai }) {
    const P = AI.byId(ai || this.defaultAi());
    if (!P?.ready) throw new Error(`${P ? P.name : 'The AI'} has no API key yet — add one in Trips → Settings.`);
    const small = AI.cfg.smallModel(P);
    const r = await P.runForTool({ system: SYSTEM, model: small, saveTool: SAVE_SUGGEST, maxSearches: AI.searchesFor(P, 'suggest'), maxTokens: 6000, prompt:
      `The travellers want to visit "${place}" during a trip to ${destination} (${start} to ${end}). Suggest 4–6 places within about 20 minutes of it that are worth adding, ` +
      `chosen for the season and these dates (opening days, seasonal events, sunset times) and for the time of day that pairs well with "${place}". ` +
      `Their interests: ${interests.join(', ') || 'general sightseeing'}; favourite food: ${foods.join(', ') || 'anything local'}. Mix sights with at least one food or café stop. ` +
      `Do not suggest any of these (already planned): ${exclude.slice(0, 40).join('; ') || 'none'}.` });
    const isNum = x => typeof x === 'number' && Number.isFinite(x);
    const places = (r.input.places || []).filter(x => x && s(x.n)).slice(0, 8).map(x => ({ n: s(x.n, 120), why: s(x.why, 300) || '', best: s(x.best, 80) || '', walk: s(x.walk, 60) || '',
      kind: s(x.kind, 12) || 'sight', ll: isNum(x.lat) && isNum(x.lng) ? [x.lat, x.lng] : null, source: /^https?:\/\//.test(x.source || '') ? s(x.source, 400) : '', warn: s(x.warn, 200) || '' }));
    return { anchor: s(r.input.anchor, 120) || place, places, ai: P.name, model: small, searched: P.search ? r.usage.searches : 0, costUsd: +costOf(r.usage, P.priceFor(small)).toFixed(4) };
  }
  cancel(jobId) { const c = this.running.get(Number(jobId)); if (c) c.abort(); return !!c; }

  async run(jobId, tripId, scope, signal) {
    const db = this.db; const usage = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, searches: 0 };
    const P = AI.byId(scope.ai); const MODEL = P.model; const SMALL = AI.cfg.smallModel(P); let cost = 0;
    const depth = P.search ? AI.cfg.depth(P) : 'off';
    const meta = () => ({ costUsd: +cost.toFixed(4), model: MODEL, smallModel: SMALL, depth, provider: P.id, providerName: P.name });
    const add = (u, model) => { for (const k of Object.keys(usage)) usage[k] += u[k] || 0; cost += costOf(u, P.priceFor(model || MODEL)); db.updateJob(jobId, { usage: Object.assign({}, usage, meta()) }); };
    const log = m => db.updateJob(jobId, { logLine: m, message: m });
    const step = (p, m) => db.updateJob(jobId, { progress: p, message: m, logLine: m });
    const call = async (label, opts) => { const r = await P.runForTool(Object.assign({ system: SYSTEM, log: m => log(`${label}: ${m}`), signal }, opts)); add(r.usage, opts.model); return r.input; };
    try {
      db.updateJob(jobId, { status: 'running' });
      let trip = db.getTrip(tripId);
      const prev = db.activePlan(tripId)?.plan || null;
      let outline = prev?._outline || (prev && !scope.all ? outlineFromPlan(prev, db.listHotels(tripId)) : null);
      let plan;

      if (scope.all || !outline) {
        step(0.03, `Researching the destination and planning the outline with ${P.name}…`);
        const hotels = db.listHotels(tripId);
        outline = await call('Outline', { saveTool: SAVE_OUTLINE, maxSearches: AI.searchesFor(P, 'outline'), maxTokens: 32000, prompt:
          `Plan the outline for this trip. One entry in "days" for every date from ${trip.start} to ${trip.end} (${datesBetween(trip.start, trip.end).length} days).\n` +
          `Group areas sensibly, place every must-visit on the best day (check closed days!), and plan arrival/departure days around the flights.\n` +
          `For each day also fill "facts" with what you verified, so each day can be detailed later without searching again.\n` +
          (scope.instructions ? `The travellers asked for: "${String(scope.instructions).slice(0, 600)}"\n` : '') +
          `Hotels: keep the given ones (with their keys) and look up their exact address, local-script name/address, phone and coordinates. If no hotel is given for some nights, suggest a well-located one and set suggested=true.\n\nTRIP:\n${tripBrief(trip, hotels)}` });
        const keys = new Set();
        const hl = (outline.hotels || []).filter(h => h && s(h.name)).map((h, i) => {
          let key = (s(h.key) || `h${i + 1}`).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 30) || `h${i + 1}`; while (keys.has(key)) key += 'x'; keys.add(key);
          return { key, name: s(h.name, 120), city: s(h.city, 60) || '', checkIn: s(h.checkIn, 10) || trip.start, checkOut: s(h.checkOut, 10) || trip.end,
            address: s(h.address) || '', localName: s(h.localName) || '', localAddress: s(h.localAddress) || '', phone: s(h.phone, 40) || '',
            lat: isNum(h.lat) ? h.lat : null, lng: isNum(h.lng) ? h.lng : null };
        });
        // The travellers' own hotels keep their name, city and dates; the AI only adds details, and fills nights nobody booked.
        const given = hotels.map(h => Object.assign({}, h));
        for (const h of hl) {
          const g = given.find(x => x.key === h.key) || given.find(x => x.name.trim().toLowerCase() === h.name.trim().toLowerCase());
          if (g) { for (const f of ['address', 'localName', 'localAddress', 'phone', 'lat', 'lng']) if (!g[f] && h[f] != null && h[f] !== '') g[f] = h[f]; continue; }
          const free = d => !given.some(x => d >= x.checkIn && d < x.checkOut);
          const nightsFree = h.checkIn < h.checkOut ? datesBetween(h.checkIn, h.checkOut).slice(0, -1).filter(free) : [];
          if (nightsFree.length) {   // clip a suggestion to the nights that are still open
            const last = new Date(nightsFree[nightsFree.length - 1] + 'T12:00:00Z'); last.setUTCDate(last.getUTCDate() + 1);
            given.push(Object.assign(h, { checkIn: nightsFree[0], checkOut: last.toISOString().slice(0, 10), key: given.some(x => x.key === h.key) ? h.key + 's' : h.key }));
          }
        }
        given.sort((a, b) => a.checkIn < b.checkIn ? -1 : 1);
        if (given.length) db.setHotels(tripId, given);
        const dates = datesBetween(trip.start, trip.end);
        outline.days = dates.map(d => (outline.days || []).find(x => x?.date === d) || { date: d, city: '', title: 'Free day', hotel: '', plan: 'Free day near the hotel.' });
      } else if (scope.hotels) {
        step(0.05, 'Looking up the new hotel…');
        const hotels = db.listHotels(tripId);
        const changed = hotels.filter(h => (scope.changed || []).includes(h.key));
        if (changed.length) {
          const r = await call('Hotel', { saveTool: { name: 'save_hotels', description: 'Save the hotel details. Call once.', input_schema: S({ hotels: SAVE_OUTLINE.input_schema.properties.hotels }, ['hotels']) },
            model: SMALL, maxSearches: AI.searchesFor(P, 'hotel'), maxTokens: 8000, prompt: `Look up each hotel's exact street address, local-script name and full local address with postcode, phone and coordinates. Keep the keys.\n${JSON.stringify(changed.map(h => ({ key: h.key, name: h.name, city: h.city, checkIn: h.checkIn, checkOut: h.checkOut })))}` });
          for (const h of r.hotels || []) if (h?.key) db.enrichHotel(tripId, h.key, h);
        }
        outline = Object.assign({}, outline, { hotels: db.listHotels(tripId) });
      }

      // which days to (re)build
      const all = outline.days.map((_, i) => i);
      let todo = scope.all || !prev ? all : (scope.days || []).filter(i => i >= 0 && i < outline.days.length);
      if (scope.hotels) {
        const hotels = db.listHotels(tripId); const ch = hotels.filter(h => (scope.changed || []).includes(h.key));
        todo = all.filter(i => { const d = outline.days[i].date; return ch.some(h => d >= h.checkIn && d <= h.checkOut) || (prev?.days?.[i]?.stops || []).some(x => (scope.changed || []).includes(x.hotel)); });
        outline.days.forEach(d => { const h = hotels.find(x => d.date >= x.checkIn && d.date < x.checkOut) || hotels.find(x => d.date === x.checkOut); if (h) d.hotel = h.key; });
      }
      if (!todo.length) throw new Error('Nothing to regenerate for that change.');

      trip = db.getTrip(tripId);
      const hotels = db.listHotels(tripId);
      const hotelInfo = hotels.map(h => ({ key: h.key, name: h.name, address: h.address, ll: [h.lat, h.lng], checkIn: h.checkIn, checkOut: h.checkOut }));
      let done = 0; const base = scope.all ? 0.15 : 0.1, span = scope.all ? 0.65 : 0.85;
      step(base, `Planning ${todo.length} day${todo.length > 1 ? 's' : ''} in detail…`);
      const built = await pool(todo, AI.cfg.rpm(P) && AI.cfg.rpm(P) <= 10 ? 1 : DAY_CONCURRENCY, async i => {
        const od = outline.days[i];
        const dayS = AI.searchesFor(P, 'day');
        const day = await call(`Day ${i + 1}`, { saveTool: SAVE_DAY, system: SYSTEM + '\n\n' + STYLE_HINT, maxSearches: dayS, maxTokens: 48000, prompt:
          `Build ${od.date} (day ${i + 1} of ${outline.days.length}) in full detail.\nThis day: ${JSON.stringify(od)}\n` +
          `Whole-trip outline (for context, don't repeat other days' sights): ${JSON.stringify(outline.days.map(d => ({ date: d.date, city: d.city, title: d.title })))}\n` +
          `Hotels: ${JSON.stringify(hotelInfo)}\nStart from / end at the hotel for this night unless it is a travel day. Local currency: ${outline.currency?.code}.\n` +
          (scope.instructions ? `The travellers asked for this change: "${String(scope.instructions).slice(0, 600)}"\n` : '') +
          (prev && !scope.all && prev.days?.[i] ? `Current version of this day (improve it; keep what still fits): ${JSON.stringify(prev.days[i]).slice(0, 12000)}\n` : '') +
          (od.facts ? `Researched facts for this day (use them; ${dayS ? `search only for anything essential that is missing, at most ${dayS} search${dayS > 1 ? 'es' : ''}` : 'you cannot search, so write "check on the day" for anything unverified'}): ${String(od.facts).slice(0, 4000)}\n` : '') +
          `\nTRIP:\n${tripBrief(trip, hotels)}` });
        done++; step(base + span * done / todo.length, `Day ${i + 1} ready (${done}/${todo.length})`);
        const cd = cleanDay(day, od.date, od.city); if (!scope.all && prev?.days?.[i]?.tag) cd.tag = prev.days[i].tag;
        return [i, cd];
      });

      let extras = prev && !scope.all ? { mustBuy: prev.mustBuy, packing: prev.packing, phrases: prev.phrases, jpCards: prev.jpCards, notIncluded: prev.budget?.notIncluded,
        moneyTips: prev.budget?.tips, transitPay: prev.transitPay, cardLines: prev.cardLines } : null;
      const days = all.map(i => built.find(b => b[0] === i)?.[1] || (prev?.days?.[i] ? Object.assign({}, prev.days[i]) : null)).filter(Boolean);
      if (!extras) {
        step(0.85, 'Adding must-buys, packing list and phrase cards…');
        extras = await call('Extras', { saveTool: SAVE_EXTRAS, model: SMALL, maxSearches: AI.searchesFor(P, 'extras'), maxTokens: 16000, prompt:
          `Create the extras for this trip: must-buy souvenirs (tie each to a day/place in the plan; flag items the traveller's home country restricts, e.g. meat products), a packing list for the season, 6 handy phrases, 12–15 show-to-staff cards in ${outline.localLang?.name || 'the local language'} (include one for a hotel desk about luggage, one for "Two people, please", ordering their favourite food), and what the budget doesn't include.\n` +
          `Plan summary: ${JSON.stringify(days.map(d => ({ date: d.date, city: d.city, title: d.title, places: d.stops.filter(x => x.k === 'place' || x.k === 'shop').map(x => x.n) })))}\nTRIP:\n${tripBrief(trip, hotels)}` });
      }

      const meals = outline.meals || prev?.budget?.meals || {};
      const m3 = r => Array.isArray(r) && r.length >= 2 ? [r[0], Math.round((r[0] + r[r.length - 1]) / 2), r[r.length - 1]] : [1000, 2000, 3500];
      plan = {
        title: s(trip.title) || outline.title, start: trip.start, end: trip.end, travellers: trip.travellers.length ? trip.travellers : ['You'],
        country: outline.country || prev?.country, timezone: outline.timezone || prev?.timezone || 'UTC', tzLabel: outline.tzLabel || prev?.tzLabel || 'Local',
        currency: outline.currency || prev?.currency, homeCurrency: trip.inputs.homeCurrency ? { code: trip.inputs.homeCurrency, symbol: trip.inputs.homeSymbol || trip.inputs.homeCurrency, name: trip.inputs.homeCurrencyName || trip.inputs.homeCurrency } : (prev?.homeCurrency || { code: 'PHP', symbol: '₱', name: 'peso' }),
        localLang: outline.localLang || prev?.localLang, phpPerYen: isNum(outline.rateHomePerLocal) ? outline.rateHomePerLocal : (prev?.phpPerYen || 1),
        checked: `Generated ${new Date().toISOString().slice(0, 10)} by ${P.name} (${MODEL})${P.search ? ' with web research' : ' without web search'}. Confirm anything critical on the day.`,
        generatedBy: { provider: P.id, name: P.name, model: MODEL },
        flights: (!scope.all && prev?.flights) || flightsFrom(trip) || prev?.flights, hotels: hotelsForPlan(hotels), days: tagDays(days, trip),
        luggage: prev?.luggage, mustBuy: extras.mustBuy || [], packing: extras.packing || [], phrases: extras.phrases || [], jpCards: extras.jpCards || [],
        emergency: outline.emergency || prev?.emergency || [],
        ...(extras.transitPay !== undefined ? { transitPay: extras.transitPay } : {}), ...(extras.cardLines ? { cardLines: extras.cardLines } : {}),
        budget: { pax: Math.max(1, trip.travellers.length || 2), meals: { breakfast: m3(meals.breakfast), lunch: m3(meals.lunch), dinner: m3(meals.dinner), snacks: m3(meals.snacks) },
          dayMeals: (!scope.all && prev?.budget?.dayMeals) || {}, luggage: prev?.budget?.luggage || {}, bufferPct: 10, notIncluded: extras.notIncluded || prev?.budget?.notIncluded || ['Airfare and hotels'], ...(extras.moneyTips?.length ? { tips: extras.moneyTips } : {}) },
        _outline: { days: outline.days, currency: outline.currency, localLang: outline.localLang, meals: outline.meals, country: outline.country, timezone: outline.timezone, tzLabel: outline.tzLabel, rateHomePerLocal: outline.rateHomePerLocal, emergency: outline.emergency }
      };
      if (plan.days.length && !Object.keys(plan.budget.dayMeals).length) { plan.budget.dayMeals[plan.days[0].id] = ['dinner', 'snacks']; plan.budget.dayMeals[plan.days[plan.days.length - 1].id] = ['breakfast', 'lunch', 'snacks']; }
      if (prev?.legacyStorage) plan.legacyStorage = true;

      const note = scope.all ? 'Generated' : scope.hotels ? 'Hotel change: regenerated affected days' : `Regenerated ${todo.map(i => `day ${i + 1}`).join(', ')}${scope.instructions ? ` — "${String(scope.instructions).slice(0, 80)}"` : ''}`;
      const summ = d => d ? `${d.title}: ${d.stops.filter(x => ['place', 'shop', 'food'].includes(x.k)).slice(0, 3).map(x => x.n.split(' · ')[0]).join(', ')}` : '—';
      const changes = (scope.all ? [] : todo).map(i => ({ day: `${plan.days[i]?.tag || 'Day ' + (i + 1)} · ${plan.days[i]?.date}`, was: summ(prev?.days?.[i]), now: summ(plan.days[i]) }));
      const vid = db.addVersion(tripId, plan, 'ai:' + P.id, note);
      db.activate(tripId, vid);
      db.updateJob(jobId, { usage: Object.assign({}, usage, meta(), { changes }) });
      const tok = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : Math.round(n / 1000) + 'K';
      db.updateJob(jobId, { status: 'done', progress: 1, message: `Done with ${P.name}${P.search ? ` · ${usage.searches} searches` : ''} · ${tok(usage.input_tokens + usage.cache_read_input_tokens + usage.cache_creation_input_tokens)} in / ${tok(usage.output_tokens)} out · ${money(cost)}`, logLine: 'Saved new version', versionId: vid, finishedAt: Date.now() });
    } catch (e) {
      const msg = e.name === 'AbortError' ? 'Cancelled' : (e.message || String(e));
      db.updateJob(jobId, { status: e.name === 'AbortError' ? 'cancelled' : 'failed', error: msg, message: msg, logLine: 'Stopped: ' + msg, finishedAt: Date.now() });
      if (!db.activePlan(tripId)) db.updateTrip(tripId, { status: 'draft' });
    }
  }
}

module.exports = { Generator, cleanDay, cleanStop, SAVE_OUTLINE, SAVE_DAY, SAVE_EXTRAS };
