{
'use strict';
const T = window.TRIP;
/* Trip-specific settings (the generator fills these; the original Kansai plan gets Japan defaults). */
const NS = window.TRIP_NS || 'kt:';                       // localStorage namespace per trip
const SYNC_URL = window.TRIP_SYNC || 'api/state';
const TZ = T.timezone || 'Asia/Tokyo', TZL = T.tzLabel || 'Japan';
const CUR = T.currency || { code: 'JPY', symbol: '¥', name: 'yen' };
const HOME = T.homeCurrency || { code: 'PHP', symbol: '₱', name: 'peso' };
const LANG = T.localLang && T.localLang.name && !/^english$/i.test(T.localLang.name) ? T.localLang : null;
const LANG_TAG = ({ Japanese: 'ja', Korean: 'ko', Chinese: 'zh', Mandarin: 'zh', Thai: 'th', Vietnamese: 'vi', French: 'fr', Spanish: 'es', Italian: 'it', German: 'de', Portuguese: 'pt', Indonesian: 'id', Turkish: 'tr', Greek: 'el', Arabic: 'ar' })[LANG?.name] || '';
const LANG_NAME = LANG ? LANG.name : 'local-language';
const langBadge = () => LANG ? `<span class="badge" lang="${LANG_TAG}">${esc(LANG.label || LANG.name)}</span>` : '';
const keyFor = k => (k === 'theme' ? 'kt:' : NS) + k;   // theme is per phone, not per trip
const $view = document.getElementById('view');
const DAYS = T.days;
const CITIES = [...new Set(DAYS.map(d => d.city).filter(Boolean))];
const MS_DAY = 864e5;

/* ---------- helpers ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SHARED_RE = /^(buy|pack|rate|opts|lug:[A-Za-z0-9_-]{1,40})$/;   // synced between phones
const store = {
  get(k, d) { try { const v = localStorage.getItem(keyFor(k)); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) {
    const prev = SHARED_RE.test(k) ? store.get(k, null) : undefined;
    try { localStorage.setItem(keyFor(k), JSON.stringify(v)); } catch { /* storage unavailable */ }
    if (prev !== undefined) syncQueue(k, prev, v);
  }
};
const rate = () => Number(store.get('rate', T.phpPerYen)) || T.phpPerYen;

/* Optional plan blocks (e.g. Katsuō-ji on Day 5). Stops with opt: shown only when that option is on;
   noOpt: only when it's off. The choice is shared between phones (sync key 'opts'). */
const toMinsRaw = t => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? (+m[1]) * 60 + (+m[2]) : 9999; };
DAYS.forEach(d => { d.allStops = d.stops; });
const optOn = id => !!(store.get('opts', {}) || {})[id];
function applyOptions() {
  for (const d of DAYS) d.stops = d.allStops.filter(s => (!s.opt || optOn(s.opt)) && (!s.noOpt || !optOn(s.noOpt)))
    .map((s, i) => [s, i]).sort((a, b) => toMinsRaw(a[0].t) - toMinsRaw(b[0].t) || a[1] - b[1]).map(x => x[0]);
}
applyOptions();
const yen = n => CUR.symbol + Math.round(n).toLocaleString('en-US');
const php = n => HOME.symbol + Math.round(n * rate()).toLocaleString('en-US');
const range = c => c[0] === c[1] ? yen(c[0]) : `${yen(c[0])}–${Math.round(c[1]).toLocaleString('en-US')}`;
const rangePhp = c => c[0] === c[1] ? php(c[0]) : `${php(c[0])}–${Math.round(c[1] * rate()).toLocaleString('en-US')}`;
/* Google Maps directions use place names, not coordinates: coordinates get reverse-geocoded to a postal
   address, and transit routing needs real stations. Origin left out = "your current location". */
const gmapsDir = (dest, mode = 'transit', origin) => 'https://www.google.com/maps/dir/?api=1'
  + (origin ? '&origin=' + encodeURIComponent(origin) : '') + '&destination=' + encodeURIComponent(dest) + '&travelmode=' + mode;
const llText = ll => `${ll[0]},${ll[1]}`;
/* Where Google should send you for a stop; null = no single destination (e.g. "dinner nearby"). */
function stopDirections(s) {
  if (s.noDir) return null;
  if (s.tr?.fromQ && s.tr?.toQ) return { url: gmapsDir(s.tr.toQ, 'transit', s.tr.fromQ), label: 'Train route' };
  if (s.go) return { url: gmapsDir(s.go.to, s.go.mode || 'transit', s.go.from), label: s.go.mode === 'driving' ? 'Taxi route' : 'Bus route' };
  const h = s.hotel ? T.hotels[s.hotel] : null;
  const q = s.q || h?.q; if (!q) return null;
  return { url: gmapsDir(q, s.mode || 'transit'), label: (s.mode || 'transit') === 'walking' ? 'Walk there' : 'Directions' };
}
/* The name Google should show for a stop on a multi-stop route. */
const stopPlace = s => s.at || s.tr?.fromQ || s.go?.from || s.q || (s.hotel && T.hotels[s.hotel]?.q) || null;
const gmapsSearch = q => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;

/* Destination time "now" */
/* Preview clock: shift "now" to any trip moment (Settings, or ?now=2027-01-07T10:30 in the URL). Per phone only. */
const clockOffset = () => Number(store.get('clock-offset', 0)) || 0;
const tzParts = ms => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  .formatToParts(new Date(ms)).reduce((a, x) => (a[x.type] = x.value, a), {});
const tzOffset = ms => { const p = tzParts(ms); return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - Math.floor(ms / 6e4) * 6e4; };
const jstEpoch = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso || ''); if (!m) return null; const g = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]); return g - tzOffset(g - tzOffset(g)); };
function setPreview(iso) { const t = jstEpoch(iso); store.set('clock-offset', t == null ? 0 : t - Date.now()); }
try { const q = new URLSearchParams(location.search).get('now'); if (q) setPreview(q === 'off' ? '' : q); } catch { /* no query */ }
function jstNow() {
  const p = tzParts(Date.now() + clockOffset());
  return { date: `${p.year}-${p.month}-${p.day}`, mins: (+p.hour) * 60 + (+p.minute) };
}
const toMins = t => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? (+m[1]) * 60 + (+m[2]) : null; };
const dayDiff = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / MS_DAY);
const fmtDate = (iso, opt) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', Object.assign({ timeZone: 'UTC' }, opt));
function todayIndex() { const n = jstNow(); return DAYS.findIndex(d => d.date === n.date); }

/* ---------- icons ---------- */
const ICON = {
  flight: '<path d="M2 16l20-6-20-6 4 6z"/><path d="M6 10h8"/>',
  train: '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M8 21l2-4M16 21l-2-4"/><circle cx="9" cy="14" r=".5"/><circle cx="15" cy="14" r=".5"/>',
  bus: '<rect x="4" y="3" width="16" height="15" rx="2"/><path d="M4 11h16M7 21v-3M17 21v-3"/>',
  taxi: '<path d="M5 17h14l-1.5-6h-11z"/><path d="M9 11l1-3h4l1 3M7 20v-3M17 20v-3"/>',
  walk: '<circle cx="12" cy="4.5" r="2"/><path d="M12 7v6l-3 8M12 13l3 8M8 11l4-3 4 3"/>',
  place: '<path d="M4 8h16M6 8v12M18 8v12M3 5h18M9 20v-6h6v6"/>',
  food: '<path d="M7 3v8a2 2 0 0 0 4 0V3M9 11v10M17 3c-2 0-3 3-3 6s1 4 3 4v8"/>',
  hotel: '<path d="M3 20V8l9-5 9 5v12"/><path d="M8 20v-6h8v6"/>',
  shop: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  pin: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
  loc: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  jp: '<path d="M4 5h16v11H9l-5 4z"/><path d="M9 9h6M12 9v4"/>',
  dl: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
  luggage: '<rect x="6" y="7" width="12" height="13" rx="2"/><path d="M9 7V4h6v3M10 11v5M14 11v5M8 20v1.5M16 20v1.5"/>'
};
const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k] || ICON.place}</svg>`;
const SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
const theme = () => store.get('theme', 'light') === 'dark' ? 'dark' : 'light';
function applyTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'dark' ? '#12151D' : '#1E2330');
  document.querySelectorAll('[data-theme-btn]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.themeBtn === t)));
}
const themeSwitch = () => `<div class="theme" role="group" aria-label="Theme">
  <button type="button" data-theme-btn="light" aria-pressed="${theme() === 'light'}">${SUN}Light</button>
  <button type="button" data-theme-btn="dark" aria-pressed="${theme() === 'dark'}">${MOON}Dark</button></div>`;
applyTheme(theme());
const KIND = { flight: 'Flight', train: 'Train', bus: 'Bus', taxi: 'Taxi / transfer', walk: 'Walk', place: 'Visit', food: 'Eat', hotel: 'Hotel', shop: 'Shop', luggage: 'Luggage delivery' };

/* ---------- weather ---------- */
const WMO = c => c === 0 ? 'Clear' : c <= 2 ? 'Partly cloudy' : c === 3 ? 'Cloudy' : c <= 48 ? 'Fog' : c <= 57 ? 'Drizzle' : c <= 67 ? 'Rain' : c <= 77 ? 'Snow' : c <= 82 ? 'Showers' : c <= 86 ? 'Snow showers' : 'Storm';
const live = store.get('wx', {});
async function loadWeather() {
  const n = jstNow();
  const until = dayDiff(T.start, n.date);
  if (until > 15 || dayDiff(n.date, T.end) > 0) return;             // forecast only within ~16 days
  if (live._at && Date.now() - live._at < 3 * 3600e3) return;
  try {
    await Promise.all(DAYS.map(async d => {
      if (dayDiff(d.date, n.date) < 0) return;
      const u = `https://api.open-meteo.com/v1/forecast?latitude=${d.wx.lat}&longitude=${d.wx.lng}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=${encodeURIComponent(TZ)}&start_date=${d.date}&end_date=${d.date}`;
      const r = await fetch(u); if (!r.ok) return;
      const j = await r.json(); const dl = j.daily;
      live[d.date] = { hi: Math.round(dl.temperature_2m_max[0]), lo: Math.round(dl.temperature_2m_min[0]), txt: WMO(dl.weather_code[0]), rain: dl.precipitation_probability_max[0] };
    }));
    live._at = Date.now(); store.set('wx', live); route();
  } catch { /* offline or blocked: averages stay */ }
}
const wxFor = d => live[d.date] ? Object.assign({ live: true }, live[d.date]) : Object.assign({ live: false }, d.wx);

/* ---------- photos (Wikipedia) ----------
   Wikimedia only serves thumbnails at standard widths (…500, 960, 1280…) since 2025-26, so we ask the
   MediaWiki API for a 960px thumbnail (it rounds to an allowed size) instead of building URLs ourselves. */
const PHOTO_KEY = 'photos-v2';
try { localStorage.removeItem('kt:photos'); } catch { /* old cache held blocked 800px URLs */ }
const photoCache = store.get(PHOTO_KEY, {});
async function lookupPhoto(title) {
  if (photoCache[title] !== undefined) return photoCache[title];
  const u = 'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&redirects=1'
    + '&prop=pageimages|info&piprop=thumbnail&pithumbsize=960&inprop=url&titles=' + encodeURIComponent(title);
  const r = await fetch(u); if (!r.ok) throw new Error('photo lookup');
  const pg = (await r.json()).query?.pages?.[0];
  const res = pg?.thumbnail?.source ? { src: pg.thumbnail.source, page: pg.canonicalurl || '' } : null;
  photoCache[title] = res; store.set(PHOTO_KEY, photoCache); return res;
}
const loadImg = (src, alt) => new Promise((ok, bad) => {
  const img = new Image(); img.alt = alt; img.decoding = 'async'; img.crossOrigin = 'anonymous';  // CORS so the offline cache can tell good from bad
  img.onload = () => ok(img); img.onerror = () => bad(new Error('img')); img.src = src;
});
const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return; io.unobserve(e.target); fillPhoto(e.target);
}), { rootMargin: '300px' }) : null;
/* Try each Wikipedia title in turn; keep the placeholder if none loads. Credit only shows with a real photo. */
async function fillPhoto(el) {
  for (const t of JSON.parse(el.dataset.w)) {
    let p; try { p = await lookupPhoto(t); } catch { return; }          // offline / blocked: keep placeholder
    if (!p) continue;
    try {
      const img = await loadImg(p.src, el.dataset.alt);
      if (!el.isConnected) return;
      img.classList.add('ok'); el.querySelector('.ph')?.remove(); el.prepend(img);
      if (p.page) { const a = document.createElement('a'); a.className = 'credit'; a.href = p.page; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Photo · Wikipedia'; el.append(a); }
      return;
    } catch { photoCache[t] = null; store.set(PHOTO_KEY, photoCache); }   // image refused: try next title
  }
}
function wirePhotos() { document.querySelectorAll('.photo[data-w]').forEach(el => io ? io.observe(el) : fillPhoto(el)); }

/* ---------- views ---------- */
function countdownText() {
  const n = jstNow(); const until = dayDiff(T.start, n.date); const idx = todayIndex();
  if (until > 0) return `${until} day${until === 1 ? '' : 's'} to go`;
  if (idx >= 0) return `Day ${idx + 1} of ${DAYS.length}`;
  return 'Trip complete';
}
/* ---------- live "Now" mode ---------- */
const hhmm = m => `${String(Math.floor(((m % 1440) + 1440) % 1440 / 60)).padStart(2, '0')}:${String(((m % 60) + 60) % 60).padStart(2, '0')}`;
const fmtIn = m => m <= 0 ? 'now' : m < 60 ? `in ${m} min` : `in ${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
const MOVE = new Set(['train', 'bus', 'taxi']);   // "leave by" applies to rides; flights show their own time
function nowInfo() {
  const n = jstNow(); const idx = DAYS.findIndex(d => d.date === n.date); if (idx < 0) return null;
  const d = DAYS[idx];
  const list = d.stops.map((s, i) => ({ s, i, m: toMins(s.t) })).filter(x => x.m != null);
  const cur = [...list].reverse().find(x => x.m <= n.mins) || null;
  const next = list.find(x => x.m > n.mins) || null;
  let leave = null;
  if (next && MOVE.has(next.s.k)) {
    const dep = toMins(next.s.tr?.dep) ?? next.m;                      // "every ~10 min" → use the planned time
    leave = { at: dep - 10, dep };
  }
  return { d, idx, n, cur, next, leave };
}
function nowBannerInner() {
  const x = nowInfo(); if (!x) return '';
  const { d, n, cur, next, leave } = x; const preview = !!clockOffset();
  const nx = next?.s; const dir = nx ? stopDirections(nx) : null; const card = nx ? stopCardData(nx) : null;
  const tomorrow = DAYS[x.idx + 1];
  return `
    <div class="spread"><span class="nb-clock"><span class="dot" aria-hidden="true"></span>Now · ${esc(hhmm(n.mins))} ${esc(TZL)} · ${esc(d.tag)}</span>${preview ? '<a class="badge r" href="#pack" style="text-decoration:none">Preview time</a>' : ''}</div>
    ${cur ? `<span class="small nb-cur">Now: <b>${esc(cur.s.n)}</b></span>` : ''}
    ${nx ? `<a class="nb-next" href="#${d.id}">
        <span class="nb-when">${leave ? `Leave by ${esc(hhmm(leave.at))}` : `Next · ${esc(nx.t)}`}<b class="nb-count">${esc(fmtIn((leave ? leave.at : next.m) - n.mins))}</b></span>
        <b class="nb-title">${esc(nx.n)}</b>
        ${nx.tr ? `<span class="small">${esc(nx.tr.line)} · Platform ${esc(nx.tr.plat)} · dep ${esc(nx.tr.dep)}</span><span class="small nb-exit">Exit: ${esc(nx.tr.exit)}</span>` : ''}
        ${nx.flight && T.flights?.[nx.flight] ? `<span class="small">${esc(T.flights[nx.flight].no)} · ${esc(T.flights[nx.flight].fromT)}</span>` : ''}
      </a>
      <div class="actions">${dir ? `<a class="btn" href="${dir.url}" target="_blank" rel="noopener">${icon(nx.tr ? 'train' : 'pin')}${esc(dir.label)}</a>` : ''}${card ? `<button class="btn" type="button" data-card="s:${x.idx}:${next.i}">${icon('jp')}${nx.tr ? 'Ask staff' : 'Show driver'}</button>` : ''}</div>`
    : `<span class="nb-title">Done for today${tomorrow ? ` — tomorrow starts ${esc(tomorrow.stops[0].t)}: ${esc(tomorrow.stops[0].n)}` : ''}</span>`}`;
}
const nowBanner = () => { const inner = nowBannerInner(); return inner ? `<section class="nowbar" data-now aria-live="polite">${inner}</section>` : ''; };
function tickNow() { const html = nowBannerInner(); document.querySelectorAll('[data-now]').forEach(e => { e.innerHTML = html; }); checkReminders(); }

/* Reminders: a heads-up ~5 min before you need to leave for a train, bus, taxi or flight.
   Works while the app is open or recently used (iPhone: added to the Home Screen). */
const remindersOn = () => !!store.get('reminders', false);
function checkReminders() {
  if (!remindersOn()) return;
  const x = nowInfo(); if (!x || !x.leave || !x.next) return;
  const left = x.leave.at - x.n.mins; if (left > 5 || left < -10) return;
  const key = `fired:${x.d.date}:${x.next.s.t}`; if (store.get(key, false)) return; store.set(key, true);
  const s = x.next.s;
  const title = left <= 0 ? `Leave now: ${s.n}` : `Leave in ${left} min: ${s.n}`;
  const body = s.tr ? `${s.tr.line} · Platform ${s.tr.plat} · dep ${s.tr.dep}` : (s.flight && T.flights?.[s.flight] ? `${T.flights[s.flight].no} · ${T.flights[s.flight].fromT}` : s.t);
  toast(title); try { navigator.vibrate?.([200, 100, 200]); } catch { /* no vibration */ }
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      if (navigator.serviceWorker?.controller) navigator.serviceWorker.ready.then(r => r.showNotification(title, { body, tag: key, icon: 'icon-192.png' }));
      else new Notification(title, { body, tag: key, icon: 'icon-192.png' });
    }
  } catch { /* notifications unavailable */ }
}
async function toggleReminders() {
  if (remindersOn()) { store.set('reminders', false); route(true); return; }
  let ok = true;
  try { if ('Notification' in window && Notification.permission === 'default') ok = (await Notification.requestPermission()) !== 'denied'; } catch { /* in-app only */ }
  store.set('reminders', true); route(true);
  toast(ok ? 'Reminders on' : 'Reminders on (in-app only — notifications blocked)');
}
const remindersCard = () => `<div class="card list" style="gap:8px"><b>Leave-by reminders</b>
  <span class="small muted">A heads-up about 5 minutes before you need to leave for each train, bus, taxi or flight. Works while the app is open or recently used; on iPhone add the app to the Home Screen first.</span>
  <button class="btn ${remindersOn() ? 'dark' : ''}" type="button" data-reminders style="align-self:flex-start">${remindersOn() ? '✓ Reminders on — turn off' : 'Turn on reminders'}</button></div>`;
const previewCard = () => { const off = clockOffset(); const cur = off ? (() => { const n = jstNow(); return `${n.date}T${hhmm(n.mins)}`; })() : `${(DAYS[1] || DAYS[0]).date}T10:30`;
  return `<div class="card list" style="gap:8px"><b>Preview trip time</b>
  <span class="small muted">Try the live "Now" bar before the trip. Only changes this phone.</span>
  <label class="lug-form" style="grid-template-columns:1fr"><span class="small muted">${esc(TZL)} time</span><input type="datetime-local" id="preview-at" min="${T.start}T00:00" max="${T.end}T23:59" value="${esc(cur)}"></label>
  <div class="actions"><button class="btn dark" type="button" data-preview="on">Preview this time</button>${off ? '<button class="btn" type="button" data-preview="off">Back to real time</button>' : ''}</div></div>`; };

/* ---------- budget (computed from the itinerary; excludes airfare & hotels) ---------- */
const feeHint = () => { const n = []; DAYS.forEach(d => d.stops.forEach(s => { if (s.f > 0) n.push([s.f, s.n.split(' · ')[0]]); }));
  return n.sort((a, b) => b[0] - a[0]).slice(0, 3).map(x => x[1]).join(', ') + (n.length > 3 ? '…' : ''); };
const B = T.budget || { pax: 2, meals: {}, dayMeals: {}, luggage: {}, bufferPct: 0, notIncluded: [] };
const dayTransit = d => d.stops.reduce((a, s) => a + (s.tr?.fare || 0) + (s.cost || 0), 0);          // per person
const dayFees = d => d.stops.reduce((a, s) => a + (s.f || 0), 0);                                      // per person
const dayFood = (d, i) => (B.dayMeals[d.id] || ['breakfast', 'lunch', 'dinner', 'snacks']).reduce((a, m) => a + (B.meals[m]?.[i] || 0), 0);
function budgetCalc() {
  const P = B.pax || 2, tri = f => [0, 1, 2].map(f);
  const transport = tri(() => DAYS.reduce((a, d) => a + dayTransit(d), 0) * P);
  const fees = tri(() => DAYS.reduce((a, d) => a + dayFees(d), 0) * P);
  const food = tri(i => DAYS.reduce((a, d) => a + dayFood(d, i), 0) * P);
  const lugRows = (T.luggage || []).filter(L => !L.optional || lugState(L.id).steps.booked).map(L => {
    const bags = lugState(L.id).bags || 2; return { L, bags, v: tri(i => (B.luggage[L.id]?.[i] || 0) * bags) }; });
  const luggage = tri(i => lugRows.reduce((a, r) => a + r.v[i], 0));
  const sub = tri(i => transport[i] + fees[i] + food[i] + luggage[i]);
  const buffer = tri(i => Math.round(sub[i] * (B.bufferPct || 0) / 100 / 100) * 100);
  const total = tri(i => sub[i] + buffer[i]);
  const days = DAYS.map(d => { const t = dayTransit(d) * P, f = dayFees(d) * P, fo = dayFood(d, 1) * P; return { d, t, f, fo, sum: t + f + fo }; });
  return { P, transport, fees, food, luggage, lugRows, buffer, total, days };
}
const round1k = n => Math.round(n / 1000) * 1000;

function viewBudget() {
  const b = budgetCalc();
  const row = (n, v, note) => `<tr><td><b>${esc(n)}</b>${note ? `<br><span class="small muted">${esc(note)}</span>` : ''}</td>${v.map((x, i) => `<td class="amt${i === 1 ? ' mid' : ''}">${esc(yen(x))}</td>`).join('')}</tr>`;
  return `
  <div class="wrap list">
    <a class="small" style="color:var(--blue);font-weight:600;text-decoration:none" href="#pack">← Buy & pack</a>
    <h1 style="font-size:30px">Trip budget</h1>
    <p class="muted" style="margin:0">${b.P} people · ${DAYS.length} days · excludes airfare and hotels</p>
    <div class="budget-hero">
      <span class="small">Likely total for ${b.P}</span>
      <b>${esc(yen(round1k(b.total[1])))}</b>
      <span>≈ ${esc(php(round1k(b.total[1])))}</span>
      <span class="small">Range ${esc(yen(round1k(b.total[0])))} – ${esc(yen(round1k(b.total[2])))} · about ${esc(yen(round1k(b.total[1] / b.P)))} (${esc(php(round1k(b.total[1] / b.P)))}) per person</span>
    </div>
    <div class="card scroll"><table class="budget">
      <thead><tr><th>For ${b.P} people</th><th class="amt">Low</th><th class="amt mid">Likely</th><th class="amt">High</th></tr></thead>
      <tbody>
        ${row('Trains, buses & taxis', b.transport, 'Every fare on the plan, incl. Haruka, Kintetsu Limited Express and Rapi:t')}
        ${row('Tickets & entrance fees', b.fees, feeHint())}
        ${row('Food & drinks', b.food, 'Low: konbini & cheap eats · Likely: the places in this app · High: splurge dinners')}
        ${b.lugRows.length ? row('Luggage delivery', b.luggage, b.lugRows.map(r => `${r.L.title} · ${r.bags} bag${r.bags > 1 ? 's' : ''}`).join(' + ')) : ''}
        ${row(`Buffer (${B.bufferPct}%)`, b.buffer, 'Coin lockers, vending machines, the odd taxi')}
      </tbody>
      <tfoot><tr><td><b>Total</b></td>${b.total.map((x, i) => `<td class="amt${i === 1 ? ' mid' : ''}"><b>${esc(yen(x))}</b></td>`).join('')}</tr>
      <tr><td class="muted">In ${esc(HOME.name)}s</td>${b.total.map((x, i) => `<td class="amt muted${i === 1 ? ' mid' : ''}">${esc(php(x))}</td>`).join('')}</tr></tfoot>
    </table></div>
    <h2 class="section-title">Day by day (likely)</h2>
    <div class="card scroll"><table class="budget">
      <thead><tr><th>Day</th><th class="amt">Transport</th><th class="amt">Tickets</th><th class="amt">Food</th><th class="amt">Total</th></tr></thead>
      <tbody>${b.days.map(x => `<tr><td><a href="#${x.d.id}" style="font-weight:600;text-decoration:none;color:var(--blue)">${esc(x.d.tag)}</a><br><span class="small muted">${esc(fmtDate(x.d.date, { weekday: 'short', month: 'short', day: 'numeric' }))}</span></td>
        <td class="amt">${esc(yen(x.t))}</td><td class="amt">${esc(yen(x.f))}</td><td class="amt">${esc(yen(x.fo))}</td><td class="amt"><b>${esc(yen(x.sum))}</b></td></tr>`).join('')}</tbody>
    </table></div>
    <p class="small muted" style="margin:0">Luggage delivery and the buffer are in the trip total only.</p>
    <h2 class="section-title">Not included</h2>
    <ul class="lug-need">${B.notIncluded.map(n => `<li>${esc(n)}</li>`).join('')}</ul>
    <h2 class="section-title">Tips</h2>
    <ul class="lug-need">
      ${(T.budget.tips || ['Bring about {cash} in cash for the two of you. Many small shops, temples and food stalls are cash-only; trains and konbini take IC cards.', 'Top up each ICOCA/Suica with about {topup} for all the train rides.', 'Prices are estimates from Nov 2026 listings. teamLab tickets change price by date.'])
        .map(t => `<li>${esc(t.replace('{cash}', yen(round1k(b.total[1] * 0.4))).replace('{topup}', yen(Math.ceil(b.transport[1] / b.P / 1000) * 1000)))}</li>`).join('')}
    </ul>
    <p class="small muted">${esc(cap(HOME.name))} figures use your rate in Settings (${rate()} ${esc(HOME.symbol)} per ${esc(CUR.symbol)}). Updates automatically when the plan or your luggage booking changes.</p>
  </div>`;
}

function viewHome() {
  const cities = CITIES.slice(0, 4).map(c => [c, DAYS.find(d => d.city === c && d !== DAYS[0]) || DAYS.find(d => d.city === c)]);
  const anyLive = cities.some(([, d]) => wxFor(d).live);
  const ti = todayIndex();
  return `
  <header class="hero">
    <div class="spread"><span class="small" style="color:#C9CDD8"><a href="trips.html" style="color:inherit">All trips</a> · ${esc(CITIES.join(' · '))}</span><span class="pill red">${esc(countdownText())}</span></div>
    <div class="spread"><h1>${esc(T.title)}</h1>${themeSwitch()}</div>
    <p class="sub">${fmtDate(T.start, { month: 'short', day: 'numeric' })} – ${fmtDate(T.end, { month: 'short', day: 'numeric', year: 'numeric' })} · ${DAYS.length} days · ${esc(T.travellers.join(' & '))}</p>
    <div class="wxgrid">${cities.map(([c, d]) => { const w = wxFor(d); return `<div class="wx"><span>${c}</span><b>${w.hi}° / ${w.lo}°</b><span>${esc(w.txt)}</span></div>`; }).join('')}</div>
    <p class="sub small">${anyLive ? 'Live forecast · Open-Meteo' : 'Seasonal averages — live forecast starts ~2 weeks before the trip'}</p>
  </header>
  <div class="wrap list">
    ${!store.get('offline', null) && dayDiff(jstNow().date, T.end) <= 0 ? `<a class="card spread" style="text-decoration:none;border:2px solid var(--amber)" href="#pack"><span><b>Before you fly: save the trip offline</b><br><span class="small muted">Photos, walking routes & weather for all ${DAYS.length} days</span></span><span class="badge r">Not saved</span></a>` : ''}
    ${!me() ? `<div class="card list" style="gap:8px"><b>Who's using this phone?</b><span class="small muted">So the other phone can see who ticked what.</span>${whoPicker()}</div>` : ''}
    ${nowBanner()}
    <h2 class="section-title">Day by day</h2>
    ${DAYS.map((d, i) => `
      <a class="card daycard${i === ti ? ' today' : ''}" href="#${d.id}">
        <div class="d"><small>${fmtDate(d.date, { weekday: 'short' })}</small><b>${fmtDate(d.date, { day: 'numeric' })}</b></div>
        <div class="t"><b>${esc(d.title)}${(d.options || []).filter(o => optOn(o.id)).map(o => ' + ' + esc(o.title.split(' (')[0])).join('')}</b><span class="small muted">${esc(d.sum || d.stops.filter(s => s.k === 'place').slice(0, 4).map(s => s.n.split(' · ')[0]).join(' · ') || d.stops[0].n)}</span></div>
        <span class="city">${esc(d.city)}</span>
      </a>`).join('')}
    ${(() => { const b = budgetCalc(); return `<a class="card spread" style="text-decoration:none" href="#budget"><span><b>Trip budget for ${b.P}</b><br><span class="small muted">Excl. airfare & hotels · range ${esc(yen(round1k(b.total[0])))}–${esc(yen(round1k(b.total[2])))}</span></span><span style="text-align:right"><b style="font-size:20px;white-space:nowrap">${esc(yen(round1k(b.total[1])))}</b><br><span class="small muted">≈ ${esc(php(round1k(b.total[1])))}</span></span></a>`; })()}
    <a class="card spread" style="text-decoration:none" href="#cards"><span><b>Show-to-staff cards</b><br><span class="small muted">Hotel address, places & phrases in big ${esc(LANG_NAME)} text</span></span>${langBadge()}</a>
    <h2 class="section-title">Flights</h2>
    ${['out', 'ret'].map(k => T.flights?.[k] ? `<a class="card" style="text-decoration:none" href="#${k === 'out' ? DAYS[0].id : DAYS[DAYS.length - 1].id}">${flightBlock(T.flights[k], true)}</a>` : '').join('')}
    <h2 class="section-title">Hotels</h2>
    ${Object.values(T.hotels).map(h => `<div class="card list" style="gap:6px"><b>${esc(h.n)}</b>${h.jp ? `<span class="jp">${esc(h.jp)}</span>` : ''}<span class="small muted">${esc(h.addr)}</span><span class="small">${esc(h.note)}</span>
      <div class="actions"><a class="btn" href="${gmapsDir(h.q || llText(h.ll), 'transit')}" target="_blank" rel="noopener">${icon('pin')}Directions</a>${h.tel ? `<a class="btn" href="tel:${esc(h.tel.replace(/[^+\d]/g, ''))}">Call ${esc(h.tel)}</a>` : ''}</div></div>`).join('')}
  </div>
  <p class="foot">${esc(T.checked)}</p>`;
}

/* ---------- luggage delivery: options + per-phone booking tracker ---------- */
const LUG_STEPS = [['booked', 'Booked online'], ['told', 'Front desk told / bags tagged'], ['dropped', 'Bags handed over'], ['received', 'Bags received']];
const lugPlace = k => k === 'kix' ? 'Kansai Airport (JAL ABC counter)' : (T.hotels[k]?.n || k);
const lugState = id => Object.assign({ svc: '', ref: '', bags: 2, steps: {} }, store.get('lug:' + id, {}));
function lugStatus(id) {
  const st = lugState(id).steps;
  return st.received ? ['Delivered', 'g'] : st.dropped ? ['On its way', ''] : st.booked ? ['Booked', ''] : ['Not booked yet', 'r'];
}
function luggageBlock(L) {
  if (!L) return '';
  const st = lugState(L.id); const [label, cls] = lugStatus(L.id);
  return `
  <div class="lug">
    <div class="lug-route"><span><b>${esc(lugPlace(L.from))}</b> → <b>${esc(lugPlace(L.to))}</b></span><span class="badge ${cls}" data-lug-badge="${esc(L.id)}">${esc(label)}</span></div>
    ${L.optional ? '<p class="small muted" style="margin:0">Optional — only if you want to skip collecting the bags later.</p>' : ''}
    <h4>Before the day</h4>
    <ul class="lug-need">${L.need.map(n => `<li>${esc(n)}</li>`).join('')}</ul>
    <h4>Delivery services</h4>
    ${(() => { const card = o => `
      <div class="lug-opt${o.rec ? ' rec' : ''}">
        <div class="spread"><b>${esc(o.n)}</b>${o.rec ? '<span class="badge g">Recommended</span>' : ''}</div>
        <p class="small" style="margin:0">${esc(o.how)}</p>
        <div class="lug-facts"><div><small>Drop-off</small><b>${esc(o.cutoff)}</b></div><div><small>Arrives</small><b>${esc(o.arrives)}</b></div><div><small>Price</small><b>${esc(o.price)}</b></div></div>
        ${o.warn ? `<p class="small" style="margin:0;color:var(--amber)"><b>Check:</b> ${esc(o.warn)}</p>` : ''}
        ${o.url ? `<a class="btn" href="${esc(o.url)}" target="_blank" rel="noopener">${icon('ext')}Book / details</a>` : ''}
      </div>`;
      const rec = L.options.filter(o => o.rec), rest = L.options.filter(o => !o.rec);
      return rec.map(card).join('') + (rest.length ? `<details class="lug-more"><summary>Other options (${rest.length})</summary>${rest.map(card).join('')}</details>` : ''); })()}
    <h4>Our booking</h4>
    <div class="lug-form">
      <label>Service<select data-lug="${esc(L.id)}" data-f="svc"><option value="">Choose…</option>${L.options.map(o => `<option${st.svc === o.n ? ' selected' : ''}>${esc(o.n)}</option>`).join('')}<option${st.svc === 'Other' ? ' selected' : ''}>Other</option></select></label>
      <label>Booking no.<input data-lug="${esc(L.id)}" data-f="ref" value="${esc(st.ref)}" placeholder="e.g. AP-123456" autocomplete="off"></label>
      <label>Bags<input data-lug="${esc(L.id)}" data-f="bags" type="number" min="1" max="9" inputmode="numeric" value="${esc(st.bags)}"></label>
    </div>
    ${LUG_STEPS.map(([k, t]) => `<label class="check${st.steps[k] ? ' done' : ''}"><input type="checkbox" data-lug="${esc(L.id)}" data-step="${k}"${st.steps[k] ? ' checked' : ''}><span class="t"><b>${esc(t)}</b></span></label>`).join('')}
    <p class="small muted" style="margin:0">Shared with both phones${lastUpdate('lug:' + L.id) ? ' · ' + esc(lastUpdate('lug:' + L.id)) : ''}. Show the booking no. and hotel name to the front desk.</p>
  </div>`;
}

/* ---------- flights ---------- */
function flightBlock(F, compact) {
  if (!F) return '';
  return `
  <div class="pass">
    <div class="pass-top"><span>${esc(F.airline)} · <b>${esc(F.no)}</b></span><span>${esc(fmtDate(F.date, { weekday: 'short', month: 'short', day: 'numeric' }))}</span></div>
    <div class="pass-route">
      <div><b>${esc(F.from)}</b><span>${esc(F.fromCity)}</span><strong>${esc(F.dep)}</strong><small>${esc(F.fromT)}</small></div>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 16l20-6-20-6 4 6z"/></svg>
      <div style="text-align:right"><b>${esc(F.to)}</b><span>${esc(F.toCity)}</span><strong>${esc(F.arr)}</strong><small>${esc(F.toT)} · ${esc(F.arrNote)}</small></div>
    </div>
    ${compact ? '' : `
    <div class="pass-rows">
      <div><small>Be at the airport</small><b>${esc(F.be)}</b></div>
      <div><small>Check-in</small><b>${esc(F.checkin)}</b></div>
    </div>
    <p class="small" style="margin:0;color:var(--amber)"><b>Check:</b> ${esc(F.check)}</p>
    <div class="actions"><a class="btn" href="https://www.flightradar24.com/data/flights/${esc(F.no.toLowerCase())}" target="_blank" rel="noopener">${icon('ext')}Flight status</a>
      <a class="btn" href="https://www.cebupacificair.com/" target="_blank" rel="noopener">${icon('ext')}Cebu Pacific: check in / bags</a></div>`}
  </div>`;
}

function stopCard(s, d, i, state) {
  const h = s.hotel ? T.hotels[s.hotel] : null;
  const ll = s.ll || h?.ll;
  const tr = s.tr;
  const dir = stopDirections(s);
  const badges = [
    s.h ? `<span class="badge g">${esc(s.h)}</span>` : '',
    s.f != null ? `<span class="badge">${s.f ? esc(yen(s.f)) + ' · ' + esc(php(s.f)) : 'Free'}</span>` : '',
    s.dur ? `<span class="badge r">${esc(s.dur)}</span>` : ''
  ].join('');
  return `
  <div class="stop ${state}" id="${d.id}-s${i}">
    <div class="time">${esc(s.t)}</div>
    <div class="body"><div class="card">
      <span class="kind">${icon(s.k)}${KIND[s.k] || ''}</span>
      <h3>${esc(s.n)}${s.jp ? ` <span class="jp">${esc(s.jp)}</span>` : ''}</h3>
      ${s.w ? `<div class="photo" data-w='${esc(JSON.stringify(s.w))}' data-alt="${esc(s.n)}"><span class="ph">${esc(s.jp || s.n)}</span></div>` : ''}
      ${badges ? `<div class="badges">${badges}</div>` : ''}
      ${s.d ? `<p class="desc">${esc(s.d)}</p>` : ''}
      ${h ? `<p class="desc"><b>${esc(h.n)}</b><br><span class="muted small">${esc(h.addr)} · ${esc(h.note)}</span></p>` : ''}
      ${s.flight ? flightBlock(T.flights?.[s.flight]) : ''}
      ${s.lug ? luggageBlock(T.luggage?.find(x => x.id === s.lug)) : ''}
      ${s.lugEnd ? `<a class="badge ${lugStatus(s.lugEnd)[1]}" style="text-decoration:none;align-self:flex-start" href="#pack">Luggage: ${esc(lugStatus(s.lugEnd)[0])}</a>` : ''}
      ${s.climb ? `<div class="climb">${esc(s.climb)}</div>` : ''}
      ${tr ? `
      <div class="train">
        <span class="line">${esc(tr.line)}</span>
        <span class="route">${esc(tr.from)} → ${esc(tr.to)}</span>
        <div class="tgrid">
          <div><small>Departs</small><b>${esc(tr.dep)}</b></div>
          <div><small>Platform</small><b>${esc(tr.plat)}</b></div>
          <div><small>Arrives</small><b>${esc(tr.arr)}${tr.arrPlat ? ' · P' + esc(tr.arrPlat) : ''}</b></div>
        </div>
        <span class="exit">Exit: ${esc(tr.exit)}</span>
        <span class="small">Fare ≈ ${esc(yen(tr.fare))} · ${esc(php(tr.fare))} per person${T.transitPay !== '' ? ' · ' + esc(T.transitPay || 'IC card OK') : ''}</span>
        <details${state === 'now' ? ' open' : ''}><summary>Step-by-step</summary><ol>${tr.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol></details>
      </div>` : ''}
      ${s.tip ? `<p class="tip"><b>Tip:</b> ${esc(s.tip)}</p>` : ''}
      ${s.warn ? `<div class="box amber"><b>Heads-up:</b> ${esc(s.warn)}</div>` : ''}
      ${s.eat ? `<div class="eat"><h4>Where to eat here</h4>${s.eat.map(e => `
        <a class="dish" href="${gmapsSearch(e.n + ' ' + d.city)}" target="_blank" rel="noopener">
          <b>${esc(e.n)}</b><span class="what">${esc(e.what)}</span>
          <span class="cost">${esc(range(e.c))}<small>${esc(rangePhp(e.c))}</small></span>
          ${e.note ? `<span class="note">${esc(e.note)}</span>` : ''}
        </a>`).join('')}<span class="small muted">Per person, approx. Tap a place for photos, reviews & hours on Google Maps.</span></div>` : ''}
      ${ll ? `<div class="actions">${stopCardData(s) ? `<button class="btn" type="button" data-card="s:${DAYS.indexOf(d)}:${i}">${icon('jp')}${s.tr ? 'Ask staff' : 'Show driver'}</button>` : ''}${dir ? `<a class="btn dark" href="${dir.url}" target="_blank" rel="noopener">${icon(s.tr ? 'train' : 'pin')}${dir.label}</a>` : ''}<a class="btn" href="#map-${d.id}">${icon('loc')}On map</a></div>` : ''}
    </div></div>
  </div>
  ${s.leg && i < d.stops.length - 1 ? `<div class="leg">${icon('walk')}${esc(s.leg)}</div>` : ''}`;
}

function viewDay(id) {
  const idx = DAYS.findIndex(d => d.id === id); const d = DAYS[idx];
  if (!d) return viewHome();
  const n = jstNow(); const isToday = n.date === d.date; const isPast = dayDiff(n.date, d.date) > 0;
  const w = wxFor(d);
  const nowI = isToday ? d.stops.findIndex(x => toMins(x.t) != null && toMins(x.t) >= n.mins - 20) : -1;
  const state = i => isPast ? 'past' : !isToday ? '' : i === nowI ? 'now' : (nowI === -1 || i < nowI) ? 'past' : '';
  return `
  <div class="wrap dayhead">
    <nav class="chips" aria-label="Days">${DAYS.map(x => `<a href="#${x.id}" aria-current="${x.id === id}">${esc(fmtDate(x.date, { weekday: 'short', day: 'numeric' }))}</a>`).join('')}</nav>
    <span class="tag">${esc(d.tag)} · ${esc(fmtDate(d.date, { weekday: 'long', month: 'long', day: 'numeric' }))} · ${esc(d.city)}</span>
    <h1>${esc(d.title)}</h1>
    <div class="stats">
      <div class="stat"><small>Weather${w.live ? ' · live' : ' · avg'}</small><b>${w.hi}° / ${w.lo}°</b><span>${esc(w.txt)}${w.rain != null ? ` · ${w.rain}% rain` : ''}</span></div>
      <div class="stat"><small>Walking</small><b>${esc(d.walk.split(' · ')[0])}</b><span>${esc(d.walk.split(' · ')[1] || d.sun)}</span></div>
      <div class="stat"><small>Transit</small><b>${esc(yen(dayTransit(d)))}</b><span>${esc(php(dayTransit(d)))} / person</span></div>
    </div>
    <div class="box blue"><b>Wear:</b> ${esc(d.wear)}<br><span class="muted small">${esc(d.sun)}</span></div>
    ${d.note ? `<div class="box amber">${esc(d.note)}</div>` : ''}
    ${(d.options || []).map(o => { const on = optOn(o.id); return `<div class="card optcard${on ? ' on' : ''}">
      <div class="spread"><span><span class="small muted">${on ? 'Added to ' + esc(d.tag) : 'Optional'}</span><br><b>${esc(o.title)}</b> <span class="jp" lang="${LANG_TAG}">${esc(o.jp || '')}</span></span>
      <button class="btn ${on ? 'dark' : ''}" type="button" data-opt="${esc(o.id)}" aria-pressed="${on}">${on ? '✓ Added' : 'Add to plan'}</button></div>
      <span class="small">${esc(o.desc)}</span><span class="small muted">${esc(o.extra)}</span></div>`; }).join('')}
  </div>
  ${isToday ? `<div class="wrap">${nowBanner()}</div>` : ''}
  <div class="wrap">${routeCard(d)}</div>
  <section class="wrap tl" aria-label="Schedule">${d.stops.map((s, i) => stopCard(s, d, i, state(i))).join('')}</section>
  <div class="wrap actions">${idx > 0 ? `<a class="btn" href="#${DAYS[idx - 1].id}">← ${esc(DAYS[idx - 1].tag)}</a>` : ''}${idx < DAYS.length - 1 ? `<a class="btn dark" href="#${DAYS[idx + 1].id}">${esc(DAYS[idx + 1].tag)} →</a>` : ''}</div>
  <p class="foot">${esc(T.checked)}</p>`;
}

/* ---------- day route card: coloured legs, elevation, Google Maps hand-off ---------- */
const LEG_COLORS = ['#1E3A6B', '#C8552B', '#2E7D5B', '#8A2E52', '#B08A1E', '#3F6FB5', '#6B4AA0', '#4A7A2E'];
const RIDE = new Set(['train', 'bus', 'taxi', 'flight']);
const hav = (a, b) => { const R = 6371e3, r = Math.PI / 180, dLa = (b[0] - a[0]) * r, dLo = (b[1] - a[1]) * r;
  const x = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
const fmtKm = m => m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`;

/* Unique points of the day, in order (stops at the same spot are merged). */
function dayPoints(d) {
  const pts = [];
  d.stops.forEach((s, i) => {
    const ll = s.ll || T.hotels[s.hotel]?.ll; if (!ll) return;
    const last = pts[pts.length - 1];
    const rideType = s.ride || (RIDE.has(s.k) ? s.k : null);
    if (last && hav(last.ll, ll) < 60) { last.names.push(s.n); last.place = last.place || stopPlace(s); last.ride = !!rideType; last.rideType = rideType; return; }
    pts.push({ ll, names: [s.n], i, ride: !!rideType, rideType, t: s.t, place: stopPlace(s) });
  });
  return pts;
}
/* Legs between points: on foot unless leaving a train/bus/taxi stop or longer than 3 km. */
function dayLegs(pts) {
  return pts.slice(1).map((p, k) => { const a = pts[k]; const straight = hav(a.ll, p.ll);
    return { a, b: p, walk: !a.ride && straight < 3000, dist: straight * 1.25, geo: [a.ll, p.ll], color: LEG_COLORS[k % LEG_COLORS.length] }; });
}
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const shortName = n => cap(n.replace(/^(Walk to|Breakfast ·|Lunch (in|at)|Dinner (in)?|Check (in|out)[^·]*·|Back to the)\s*/i, '').split(' · ')[0]);

/* Google Maps directions: up to 10 stops per link, so long days are split into parts. */
function gmapsRoute(pts, mode) {
  const parts = [];
  for (let s = 0; s < pts.length - 1; s += 9) parts.push(pts.slice(s, Math.min(s + 10, pts.length)));
  return parts.map(p => {
    const c = x => x.place || llText(x.ll);
    const wp = p.slice(1, -1).map(c).join('|');
    return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(c(p[0]))}&destination=${encodeURIComponent(c(p[p.length - 1]))}${wp ? '&waypoints=' + encodeURIComponent(wp) : ''}&travelmode=${mode}`;
  });
}

function routeCard(d) {
  const pts = dayPoints(d); if (pts.length < 2) return '';
  const legs = dayLegs(pts);
  const allWalk = legs.every(l => l.walk);
  const links = gmapsRoute(pts, allWalk ? 'walking' : 'driving');
  return `
  <section class="card routecard" aria-label="${esc(d.tag)} route">
    <div class="rc-head"><h2 class="rc-title">${esc(d.tag)} route</h2>
      <div class="rc-links"><a class="rc-link" href="#map-${d.id}">⤢ Zoom</a>
      ${links.map((u, k) => `<a class="rc-link" href="${u}" target="_blank" rel="noopener">Open in Google Maps${links.length > 1 ? ` (part ${k + 1})` : ''} ↗</a>`).join('')}</div></div>
    <div id="rmap" class="rmap" role="img" aria-label="Map of the day's stops"></div>
    <div id="elev" class="elev"><span class="small muted">Elevation loads when online…</span></div>
    <p id="rsum" class="rsum">${esc(summaryText(legs))}</p>
    <ol class="legend">${pts.map((p, k) => `<li><b style="color:${k ? legs[k - 1].color : LEG_COLORS[0]}">${k + 1}</b> ${esc(shortName(p.names[0]))}${k ? `<span class="muted" data-leg="${k - 1}"> · ${legs[k - 1].walk ? fmtKm(legs[k - 1].dist) : 'by ' + legLabel(legs[k - 1])}</span>` : ''}</li>`).join('')}</ol>
    ${!allWalk ? '<p class="small muted" style="margin:0">Solid lines = walking · dotted = train, bus or taxi. Google Maps opens all stops in order; switch to transit there for the train parts.</p>' : ''}
  </section>`;
}
function legLabel(l) { return l.a.rideType === 'flight' ? 'air' : (l.a.rideType || 'train'); }
function summaryText(legs, climb) {
  const w = legs.filter(l => l.walk); const m = w.reduce((a, l) => a + l.dist, 0);
  const rides = legs.length - w.length;
  return `${fmtKm(m)} on foot between stops · ~${Math.round(m / 75)} min${climb ? ` · climbs ${climb.up} m, drops ${climb.down} m` : ''}${rides ? ` · ${rides} ride${rides > 1 ? 's' : ''}` : ''}`;
}

let routeMap = null;
const routeCache = store.get('routes', {});
async function footRoute(a, b) {
  const key = `${a.join(',')};${b.join(',')}`;
  if (routeCache[key]) return routeCache[key];
  const r = await fetch(`https://routing.openstreetmap.de/routed-foot/route/v1/foot/${a[1]},${a[0]};${b[1]},${b[0]}?overview=full&geometries=geojson`);
  if (!r.ok) throw new Error('route');
  const j = await r.json(); const rt = j.routes?.[0]; if (!rt) throw new Error('route');
  const out = { dist: rt.distance, geo: rt.geometry.coordinates.map(c => [c[1], c[0]]) };
  routeCache[key] = out; store.set('routes', routeCache); return out;
}
async function initRouteCard(d) {
  const el = document.getElementById('rmap'); if (!el) return;
  const pts = dayPoints(d); const legs = dayLegs(pts);
  if (routeMap) { routeMap.remove(); routeMap = null; }
  if (window.L) {
    routeMap = L.map(el, { zoomControl: false, attributionControl: true, scrollWheelZoom: false });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(routeMap);
    routeMap.fitBounds(L.latLngBounds(pts.map(p => p.ll)).pad(0.12));
  }
  const lines = legs.map(l => routeMap && L.polyline(l.geo, { color: l.color, weight: l.walk ? 5 : 3, opacity: .9, dashArray: l.walk ? null : '2 8' }).addTo(routeMap));
  pts.forEach((p, k) => routeMap && L.marker(p.ll, { icon: L.divIcon({ className: '', html: `<div class="rpin" style="background:${k ? legs[k - 1].color : LEG_COLORS[0]}"><span>${k + 1}</span></div>`, iconSize: [26, 34], iconAnchor: [13, 32] }) })
    .bindPopup(`<b>${k + 1}. ${esc(p.names.join(' / '))}</b>${p.t ? '<br>' + esc(p.t) : ''}`).addTo(routeMap));

  /* real walking paths */
  let online = true;
  await Promise.all(legs.map(async (l, k) => {
    if (!l.walk) return;
    try { const r = await footRoute(l.a.ll, l.b.ll); l.dist = r.dist; l.geo = r.geo; lines[k]?.setLatLngs(r.geo);
      const s = document.querySelector(`[data-leg="${k}"]`); if (s) s.textContent = ' · ' + fmtKm(r.dist);
    } catch (e) { console.warn("route", l.a.names[0], e.message); online = false; }
  }));
  const sum = document.getElementById('rsum'); if (sum) sum.textContent = summaryText(legs);
  if (!online) return;

  /* elevation along the walking legs (Open-Meteo, ~90 m terrain model) */
  try {
    const prof = await elevationProfile(d, legs); if (!prof) return;
    let up = 0, down = 0; for (let i = 1; i < prof.length; i++) { const dz = prof[i][1] - prof[i - 1][1]; if (dz > 0) up += dz; else down -= dz; }
    if (sum) sum.textContent = summaryText(legs, { up: Math.round(up), down: Math.round(down) });
    drawElevation(prof);
  } catch (e) { console.warn("elevation", e); }
}
/* Elevation samples along the day's walking legs; cached per day + route shape. */
async function elevationProfile(d, legs) {
  const ckey = 'elev:' + d.id + ':' + legs.map(l => l.walk ? Math.round(l.dist) : 0).join('-');
  const cached = store.get(ckey, null); if (cached) return cached;
  const samples = []; let acc = 0;
  legs.filter(l => l.walk).forEach(l => { for (let i = 0; i < l.geo.length; i++) { if (i) acc += hav(l.geo[i - 1], l.geo[i]); samples.push({ ll: l.geo[i], x: acc }); } });
  if (samples.length < 2) return null;
  const total = acc || 1; const N = Math.min(100, samples.length); const pick = [];
  for (let i = 0; i < N; i++) { const target = total * i / (N - 1 || 1); pick.push(samples.reduce((b, s) => Math.abs(s.x - target) < Math.abs(b.x - target) ? s : b)); }
  const r = await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${pick.map(p => p.ll[0].toFixed(5)).join(',')}&longitude=${pick.map(p => p.ll[1].toFixed(5)).join(',')}`);
  if (!r.ok) throw new Error('elevation ' + r.status);
  const j = await r.json(); const prof = pick.map((p, i) => [p.x, j.elevation[i]]); store.set(ckey, prof); return prof;
}
/* Fetch and cache one day's walking routes + elevation without drawing (used by "Download for offline"). */
async function prefetchDay(d) {
  const legs = dayLegs(dayPoints(d));
  for (const l of legs) { if (!l.walk) continue; const r = await footRoute(l.a.ll, l.b.ll); l.dist = r.dist; l.geo = r.geo; }
  await elevationProfile(d, legs);
}
function drawElevation(prof) {
  const box = document.getElementById('elev'); if (!box || prof.length < 2) return;
  const W = box.clientWidth || 320, H = 72, P = 4;
  const xs = prof.map(p => p[0]), zs = prof.map(p => p[1]);
  const x0 = xs[0], x1 = xs[xs.length - 1] || 1, zmin = Math.min(...zs), zmax = Math.max(...zs), zr = Math.max(zmax - zmin, 10);
  const X = x => P + (x - x0) / (x1 - x0 || 1) * (W - 2 * P), Y = z => H - P - (z - zmin) / zr * (H - 2 * P - 14);
  const line = prof.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('');
  box.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Elevation from ${Math.round(zmin)} to ${Math.round(zmax)} metres">
    <path d="${line}L${X(x1)},${H}L${X(x0)},${H}Z" fill="var(--bluesoft)"/><path d="${line}" fill="none" stroke="var(--blue)" stroke-width="2"/>
    <text x="${P + 2}" y="${H - 6}" font-size="11" fill="var(--muted)">${Math.round(zmin)} m</text>
    <text x="${W - P - 2}" y="12" font-size="11" text-anchor="end" fill="var(--muted)">${Math.round(zmax)} m</text></svg>`;
}

let mapObj = null;
function viewMap(id) {
  const d = DAYS.find(x => x.id === id);
  const days = d ? [d] : DAYS;
  const pts = [];
  days.forEach(x => x.stops.forEach((s, i) => { const ll = s.ll || T.hotels[s.hotel]?.ll; if (ll) pts.push({ d: x, s, i, ll }); }));
  setTimeout(() => drawMap(pts, !!d), 0);
  return `
  <div class="wrap"><nav class="chips" aria-label="Map filter"><a href="#map" aria-current="${!d}">All days</a>${DAYS.map(x => `<a href="#map-${x.id}" aria-current="${x.id === id}">${esc(x.tag)}</a>`).join('')}</nav></div>
  <div class="mapwrap"><div id="map" role="region" aria-label="Map"></div>
    <button class="btn locate" id="locate" type="button">${icon('loc')}Where am I</button></div>
  <div class="wrap list maplist">
    <h2 class="section-title">${d ? esc(d.tag + ' · ' + d.title) : 'All stops'}</h2>
    ${pts.map((p, k) => `<a class="card item" href="#${p.d.id}"><span class="num" style="${p.s.k === 'hotel' ? 'background:#1E2330' : ''}">${d ? k + 1 : esc(p.d.tag.replace('Day ', ''))}</span>
      <span style="flex:1"><b>${esc(p.s.n)}</b><br><span class="small muted">${esc(p.s.t)}${p.s.h ? ' · ' + esc(p.s.h) : ''}${p.s.leg ? ' · ' + esc(p.s.leg) : ''}</span></span></a>`).join('')}
    <p class="small muted">Map tiles need internet. If the map is blank, use the Directions buttons — they open Google Maps.</p>
  </div>`;
}
function drawMap(pts, numbered) {
  const el = document.getElementById('map'); if (!el || !window.L) return;
  if (mapObj) { mapObj.remove(); mapObj = null; }
  mapObj = L.map(el, { zoomControl: true, attributionControl: true });
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(mapObj);
  const ll = pts.map(p => p.ll);
  pts.forEach((p, k) => {
    const label = numbered ? String(k + 1) : p.d.tag.replace('Day ', '').slice(0, 2);
    const m = L.marker(p.ll, { icon: L.divIcon({ className: '', html: `<div class="pin${p.s.k === 'hotel' ? ' h' : ''}">${esc(label)}</div>`, iconSize: [28, 28], iconAnchor: [14, 14] }) }).addTo(mapObj);
    const dd = stopDirections(p.s); m.bindPopup(`<b>${esc(p.s.t)} · ${esc(p.s.n)}</b>${dd ? `<br><a href="${dd.url}" target="_blank" rel="noopener">${esc(dd.label)} in Google Maps</a>` : ''}`);
  });
  if (numbered && ll.length > 1) L.polyline(ll, { color: '#C8452B', weight: 4, dashArray: '8 6' }).addTo(mapObj);
  if (ll.length) mapObj.fitBounds(L.latLngBounds(ll).pad(0.15)); else mapObj.setView([34.85, 135.6], 9);
  document.getElementById('locate')?.addEventListener('click', () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(pos => {
      const me = [pos.coords.latitude, pos.coords.longitude];
      L.circleMarker(me, { radius: 9, color: '#fff', weight: 3, fillColor: '#2F6BD8', fillOpacity: 1 }).addTo(mapObj);
      mapObj.setView(me, 16);
    }, () => {}, { enableHighAccuracy: true, timeout: 10000 });
  });
}

const CUISINE = [['Tsukemen', /tsukemen|dipping noodle/i], ['Ramen', /ramen/i], ['Sushi', /sushi|zushi/i], ['Okonomiyaki & takoyaki', /okonomi|takoyaki|modan/i], ['Grill & meat', /yakiniku|wagyu|katsu|beef|eel|unagi/i],
  ['Street food', /stall|market|skewer|tamago|octopus|kushikatsu|butaman/i], ['Tofu, soba & udon', /tofu|yudofu|soba|kamameshi|kaiseki|udon/i],
  ['Sweets & café', /matcha|mochi|latte|coffee|cheese|zenzai|kuzukiri|parfait|donut|tart|daifuku|flat white/i], ['Izakaya', /izakaya|oden|sake|highball/i],
  ['Seafood', /seafood|crab|oyster|prawn|shrimp|lobster|clam|squid/i], ['Pizza & pasta', /pizza|pasta|risotto/i], ['BBQ & grill', /bbq|barbecue|grilled|samgyeop|churrasco/i],
  ['Noodles', /noodle|pho|laksa|pad thai|mee|mian/i], ['Bakery', /bakery|pastry|croissant|bread|pastel|nata/i]];
let eatFilter = 'All', eatCity = 'All', eatQ = '';
function viewEat() {
  const all = [];
  DAYS.forEach(d => d.stops.forEach((s, i) => (s.eat || []).forEach(e => all.push({ e, d, s, i }))));
  const tags = e => CUISINE.filter(([, r]) => r.test(e.what + ' ' + e.n)).map(([t]) => t);
  const list = all.filter(x => (eatCity === 'All' || x.d.city === eatCity) && (eatFilter === 'All' || tags(x.e).includes(eatFilter))
    && (!eatQ || (x.e.n + x.e.what).toLowerCase().includes(eatQ.toLowerCase())));
  return `
  <div class="wrap list">
    <h1 style="font-size:30px">What are we craving?</h1>
    <input class="search" id="q" type="search" placeholder="Search dishes or places" aria-label="Search food" value="${esc(eatQ)}">
    <nav class="chips" aria-label="City">${['All', ...CITIES].map(c => `<button type="button" data-city="${c}" class="${c === eatCity ? 'on' : ''}">${c}</button>`).join('')}</nav>
    <nav class="chips" aria-label="Cuisine">${['All', ...CUISINE.filter(([, r]) => all.some(x => r.test(x.e.what + ' ' + x.e.n))).map(c => c[0])].map(c => `<button type="button" data-cui="${esc(c)}" class="${c === eatFilter ? 'on' : ''}">${esc(c)}</button>`).join('')}</nav>
    <span class="small muted">${list.length} places · budgets per person</span>
    ${list.map(x => `
      <div class="card list" style="gap:8px">
        <a class="dish" style="background:none;padding:0" href="${gmapsSearch(x.e.n + ' ' + x.d.city)}" target="_blank" rel="noopener">
          <b>${esc(x.e.n)}</b><span class="what">${esc(x.e.what)}</span>
          <span class="cost">${esc(range(x.e.c))}<small>${esc(rangePhp(x.e.c))}</small></span>
          ${x.e.note ? `<span class="note">${esc(x.e.note)}</span>` : ''}</a>
        <a class="small" style="color:var(--blue);font-weight:600;text-decoration:none" href="#${x.d.id}">${esc(x.d.tag)} · ${esc(x.s.n)} →</a>
      </div>`).join('') || '<p class="muted">Nothing matches — try another filter.</p>'}
  </div>`;
}

function checklist(key, items, render) {
  const done = store.get(key, {});
  return items.map((it, i) => `<label class="check${done[i] ? ' done' : ''}"><input type="checkbox" data-key="${key}" data-i="${i}"${done[i] ? ' checked' : ''}><span class="t" style="flex:1">${render(it)}</span></label>`).join('');
}
function viewPack() {
  return `
  <div class="wrap list">
    <h1 style="font-size:30px">Must-buy</h1>
    ${checklist('buy', T.mustBuy, b => `<b>${esc(b.n)}</b><br><span class="small muted">${esc(b.where)} · ${esc(range(b.c))} (${esc(rangePhp(b.c))})</span>${b.note ? `<br><span class="small" style="color:var(--redink)">${esc(b.note)}</span>` : ''}`)}
    <a class="card spread" style="text-decoration:none" href="#cards"><span><b>Show-to-staff cards</b><br><span class="small muted">Big ${esc(LANG_NAME)} text for taxis, hotels & stations</span></span>${langBadge()}</a>
    <a class="card spread" style="text-decoration:none" href="#budget"><span><b>Trip budget</b><br><span class="small muted">Transport, tickets, food & luggage for 2</span></span><span class="badge">${esc(yen(round1k(budgetCalc().total[1])))}</span></a>
    <h2 class="section-title">Luggage delivery</h2>
    ${(T.luggage || []).map(L => { const d = DAYS.find(x => x.id === L.day); const [lab, cls] = lugStatus(L.id); const st = lugState(L.id);
      return `<a class="card spread" style="text-decoration:none" href="#${L.day}"><span><b>${esc(L.title)}</b>${L.optional ? ' <span class="small muted">(optional)</span>' : ''}<br><span class="small muted">${esc(d ? d.tag + ' · ' + fmtDate(d.date, { weekday: 'short', month: 'short', day: 'numeric' }) : '')}${st.ref ? ' · #' + esc(st.ref) : ''}${st.svc ? ' · ' + esc(st.svc) : ''}</span></span><span class="badge ${cls}">${esc(lab)}</span></a>`; }).join('')}
    <h2 class="section-title">Packing for ${esc(fmtDate(T.start, { month: 'long' }))}</h2>
    ${checklist('pack', T.packing, p => `<b>${esc(p)}</b>`)}
    <h2 class="section-title">Handy phrases</h2>
    <div class="card"><table>${T.phrases.map(p => `<tr><td>${esc(p[0])}</td><td>${esc(p[1])}</td></tr>`).join('')}</table></div>
    <h2 class="section-title">Emergency</h2>
    <div class="card"><table>${T.emergency.map(p => `<tr><td>${esc(p[0])}</td><td><a href="tel:${esc(p[1].replace(/[^+\d]/g, ''))}">${esc(p[1])}</a></td></tr>`).join('')}</table></div>
    <h2 class="section-title" id="offline">Offline</h2>
    ${offlineCard()}
    <h2 class="section-title">Settings</h2>
    ${remindersCard()}
    ${previewCard()}
    <div class="card list" style="gap:8px"><b>Who's using this phone?</b><span class="small muted">Shown as "Updated by …" on the other phone.</span>${whoPicker()}</div>
    <div class="card list" style="gap:6px"><b>Sync</b><span class="badge" data-sync-status style="align-self:flex-start;white-space:normal"></span><span class="small muted">Must-buy, packing, luggage tracker and ${esc(HOME.name)} rate are shared between both phones. Theme stays per phone.</span><button class="btn" type="button" data-sync-now style="align-self:flex-start">Sync now</button></div>
    <div class="card spread"><span><b>Theme</b><br><span class="small muted">Saved on this phone</span></span>${themeSwitch()}</div>
    <label class="card list" style="gap:6px"><b>${esc(cap(HOME.name))} per ${esc(CUR.name)}</b><span class="small muted">Used for all ${esc(HOME.symbol)} estimates. Check today's rate before the trip.</span>
      <input class="search" id="rate" type="number" step="0.01" min="0.1" max="1" value="${rate()}" inputmode="decimal"></label>

  </div>`;
}

/* ---------- "show the driver / staff" cards ----------
   Big local-language text to hold up to a taxi driver, hotel desk or station staff. */
const CL = Object.assign(LANG?.name === 'Japanese'
  ? { address: 'この住所までお願いします。', addressRo: 'Kono jūsho made onegaishimasu.', station: '{station}まで行きたいです。何番線ですか？', stationRo: '… made ikitai desu. Nan-bansen desu ka?', here: 'ここまでお願いします。', hereRo: 'Koko made onegaishimasu.' }
  : { address: 'Please take me to this address.', station: 'I would like to go to {station}. Which platform?', here: 'Please take me here.' }, T.cardLines || {});
function stopCardData(s) {
  const goHotel = s.go?.to ? Object.keys(T.hotels).find(k => s.go.to.toLowerCase().includes(String(T.hotels[k].n || '').toLowerCase().split(' ').slice(0, 3).join(' '))) : null;
  const h = s.hotel ? T.hotels[s.hotel] : (goHotel ? T.hotels[goHotel] : null);
  if (h) return h.jp ? { label: 'Taxi / hotel', jp: h.jp, line: CL.address, ro: CL.addressRo, addr: h.jpAddr || '', en: h.n + (h.addr ? ' — ' + h.addr : ''), tel: h.tel } : null;
  if (s.tr?.toJp) return { label: 'Station staff', jp: s.tr.toJp, line: CL.station.replace('{station}', s.tr.toJp), ro: CL.stationRo, en: `I'd like to go to ${s.tr.to}. Which platform?` };
  if (s.jp) return { label: 'Taxi', jp: s.jp, line: CL.here, ro: CL.hereRo, en: `Please take me here: ${s.n}` };
  return null;
}
function cardById(id) {
  const [kind, a, b] = String(id).split(':');
  if (kind === 'p') { const c = T.jpCards?.[+a]; return c && { label: c.cat, jp: c.jp, ro: c.ro, en: c.en, phrase: true }; }
  if (kind === 'h') { const h = T.hotels[a]; return h && h.jp ? stopCardData({ hotel: a }) : null; }
  if (kind === 's') { const s = DAYS[+a]?.stops[+b]; return s && stopCardData(s); }
  return null;
}
let wakeLock = null;
function openCard(id) {
  const c = cardById(id); if (!c) return;
  let el = document.getElementById('bigcard');
  if (!el) { el = document.createElement('div'); el.id = 'bigcard'; el.className = 'bigcard'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); document.body.append(el); }
  el.innerHTML = `
    <div class="bc-top"><span>${esc(c.label)}</span><button type="button" class="btn" data-card-close>Close</button></div>
    <div class="bc-body" lang="${LANG_TAG}">
      ${c.phrase ? `<p class="bc-main">${esc(c.jp)}</p>` : `<p class="bc-main">${esc(c.jp)}</p>${c.addr ? `<p class="bc-addr">${esc(c.addr)}</p>` : ''}<p class="bc-line">${esc(c.line)}</p>`}
      ${c.tel ? `<p class="bc-addr">☎ ${esc(c.tel)}</p>` : ''}
    </div>
    <div class="bc-foot"><p>${esc(c.en)}</p>${c.ro ? `<p class="muted">${esc(c.ro)}</p>` : ''}</div>`;
  el.hidden = false; document.body.classList.add('noscroll');
  el.querySelector('[data-card-close]').focus();
  try { navigator.wakeLock?.request('screen').then(l => { wakeLock = l; }).catch(() => {}); } catch { /* not supported */ }
}
function closeCard() {
  const el = document.getElementById('bigcard'); if (!el || el.hidden) return;
  el.hidden = true; document.body.classList.remove('noscroll');
  try { wakeLock?.release(); } catch { /* ignore */ } wakeLock = null;
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeCard(); });

function viewCards() {
  const cats = [...new Set((T.jpCards || []).map(c => c.cat))];
  const btn = (id, title, sub) => `<button type="button" class="card cardbtn" data-card="${esc(id)}"><span lang="${LANG_TAG}" class="cb-jp">${esc(title)}</span><span class="small muted">${esc(sub)}</span></button>`;
  return `
  <div class="wrap list">
    <a class="small" style="color:var(--blue);font-weight:600;text-decoration:none" href="#pack">← Buy & pack</a>
    <h1 style="font-size:30px">Show-to-staff cards</h1>
    <p class="muted" style="margin:0">Tap a card for big ${esc(LANG_NAME)} text to show a taxi driver, hotel desk or station staff. Works offline.</p>
    <h2 class="section-title">Hotels</h2>
    ${Object.entries(T.hotels).map(([k, h]) => h.jp ? btn('h:' + k, h.jp, h.n) : `<div class="card small muted">${esc(h.n)} — no local-script name yet (regenerate the hotel in Trips to get a taxi card).</div>`).join('')}
    ${cats.map(c => `<h2 class="section-title">${esc(c)}</h2>${T.jpCards.map((p, i) => p.cat === c ? btn('p:' + i, p.jp, p.en) : '').join('')}`).join('')}
    <h2 class="section-title">Places & stations</h2>
    ${DAYS.map((d, di) => { const items = d.stops.map((s, si) => { const cd = stopCardData(s); return cd && !s.hotel ? btn(`s:${di}:${si}`, cd.jp, `${d.tag} · ${s.n}`) : ''; }).join('');
      return items ? `<h3 class="cb-day">${esc(d.tag)} · ${esc(fmtDate(d.date, { weekday: 'short', month: 'short', day: 'numeric' }))}</h3>${items}` : ''; }).join('')}
  </div>`;
}

/* ---------- download for offline ----------
   Saves every place photo, each day's walking routes + elevation and the latest forecast, and asks the
   browser to keep them. OpenStreetMap tiles are NOT bulk-downloaded (their usage policy forbids it);
   map areas you've already viewed stay cached, and pins + routes still draw offline. */
const offline = { running: false, done: 0, total: 0 };
async function pool(tasks, n, tick) {
  let i = 0; const out = [];
  await Promise.all(Array.from({ length: n }, async () => { while (i < tasks.length) { const k = i++; try { out[k] = await tasks[k](); } catch { out[k] = 'fail'; } tick(); } }));
  return out;
}
async function downloadOffline() {
  if (offline.running) return;
  offline.running = true;
  try { await navigator.storage?.persist?.(); } catch { /* not supported */ }
  const seen = new Set(), photoTasks = [];
  DAYS.forEach(d => d.stops.forEach(s => {
    if (!s.w) return; const key = s.w.join('|'); if (seen.has(key)) return; seen.add(key);
    photoTasks.push(async () => {
      for (const t of s.w) {
        const p = await lookupPhoto(t); if (!p) continue;
        const r = await fetch(p.src, { mode: 'cors' });               // goes through the service worker → cached
        if (r.ok) { await r.blob(); return 'photo'; }
        photoCache[t] = null; store.set(PHOTO_KEY, photoCache);
      }
      return 'none';
    });
  }));
  const dayTasks = DAYS.map(d => async () => { await prefetchDay(d); return 'day'; });
  const wxTask = async () => { live._at = 0; await loadWeather(); return live._at ? 'wx' : 'wx-later'; };
  const tasks = [...photoTasks, ...dayTasks, wxTask];
  offline.total = tasks.length; offline.done = 0; renderOffline();
  const res = await pool(tasks, 4, () => { offline.done++; renderOffline(); });
  const info = { at: Date.now(), photos: res.filter(r => r === 'photo').length, photoTotal: photoTasks.length,
    days: res.filter(r => r === 'day').length, failed: res.filter(r => r === 'fail').length, wx: res.includes('wx') };
  store.set('offline', info); offline.running = false; renderOffline();
  toast(info.failed ? `Saved — ${info.failed} item${info.failed > 1 ? 's' : ''} missing, try again on Wi-Fi` : 'Trip saved for offline');
}
function offlineStatus() {
  if (offline.running) {
    const pct = offline.total ? Math.round(offline.done / offline.total * 100) : 0;
    return `<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div>
      <span class="small">Saving… ${offline.done} of ${offline.total}</span>`;
  }
  const info = store.get('offline', null);
  const swOk = !!navigator.serviceWorker?.controller;
  return `${info ? `<span class="badge ${info.failed ? 'r' : 'g'}" style="align-self:flex-start;white-space:normal">Saved ${esc(new Date(info.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</span>
      <span class="small">${info.photos}/${info.photoTotal} photos · ${info.days}/${DAYS.length} day routes & elevation · weather ${info.wx ? '✓' : 'from ~2 weeks before the trip'}</span>`
    : '<span class="badge r" style="align-self:flex-start">Not downloaded yet</span>'}
    <button class="btn dark" type="button" data-offline-go style="align-self:flex-start">${icon('dl')}${info ? 'Update download' : 'Download for offline'}</button>
    <span class="small muted">About 5–10 MB. Best on Wi-Fi the night before you fly, and again before Day 1 for the latest weather.</span>
    ${swOk ? '' : '<span class="small" style="color:var(--amber)"><b>Note:</b> full offline mode needs the https://…ts.net link, added to the Home Screen.</span>'}
    <span class="small muted">Street maps aren't bulk-downloaded (OpenStreetMap doesn't allow it). Offline, the app still shows pins and walking routes. For full offline street maps, install <a href="https://organicmaps.app/" target="_blank" rel="noopener">Organic Maps</a> and download ${esc(CITIES.join(', '))}.</span>`;
}
function renderOffline() { document.querySelectorAll('[data-offline]').forEach(e => { e.innerHTML = offlineStatus(); }); }
const offlineCard = () => `<div class="card list" style="gap:8px"><b>Download for offline</b><div class="list" style="gap:8px" data-offline>${offlineStatus()}</div></div>`;

/* ---------- sync between phones (server.js /api/state) ----------
   Shared values are flattened to fields; each field carries its own timestamp so two phones can tick
   different items at once. Works offline: changes queue on the phone and go up when back online. */
const flat = v => { if (v === null || typeof v !== 'object') return { _: v }; const o = {};
  for (const [a, b] of Object.entries(v)) { if (b && typeof b === 'object') for (const [c, d] of Object.entries(b)) o[a + '__' + c] = d; else o[a] = b; } return o; };
const unflat = o => { const ks = Object.keys(o); if (ks.length === 1 && ks[0] === '_') return o._; const r = {};
  for (const [a, b] of Object.entries(o)) { const i = a.indexOf('__'); if (i > 0) (r[a.slice(0, i)] ||= {})[a.slice(i + 2)] = b; else r[a] = b; } return r; };
const rawGet = k => { try { const v = localStorage.getItem(keyFor(k)); return v == null ? null : JSON.parse(v); } catch { return null; } };
const rawSet = (k, v) => { try { localStorage.setItem(keyFor(k), JSON.stringify(v)); } catch { /* full */ } };
const sync = { status: 'starting', last: 0, meta: rawGet('sync-meta') || {}, queue: rawGet('sync-queue') || [], timer: null, pending: false };
const me = () => rawGet('me') || '';
function syncQueue(k, prev, next) {
  const a = flat(prev ?? {}), b = flat(next ?? {}), now = Date.now();
  for (const f of Object.keys(b)) {
    if (a[f] === b[f]) continue;
    const v = b[f]; if (!(v === null || ['string', 'number', 'boolean'].includes(typeof v))) continue;
    sync.queue = sync.queue.filter(c => !(c.k === k && c.f === f));
    sync.queue.push({ k, f, v, ts: now, by: me() });
    (sync.meta[k] ||= {})[f] = { ts: now, by: me() };
  }
  rawSet('sync-queue', sync.queue); rawSet('sync-meta', sync.meta);
  clearTimeout(sync.timer); sync.timer = setTimeout(syncNow, 400);
  renderSyncStatus();
}
function applyRemote(state) {
  let changed = false, who = '';
  for (const [k, fields] of Object.entries(state || {})) {
    if (!SHARED_RE.test(k) || !fields || typeof fields !== 'object') continue;
    const local = flat(rawGet(k) ?? {}); let touched = false;
    for (const [f, rec] of Object.entries(fields)) {
      const mine = sync.meta[k]?.[f]?.ts || 0;
      if (!rec || !(rec.ts > mine)) continue;
      local[f] = rec.v; (sync.meta[k] ||= {})[f] = { ts: rec.ts, by: rec.by || '' }; touched = true;
      if (rec.by && rec.by !== me()) who = rec.by;
    }
    if (touched) { rawSet(k, unflat(local)); changed = true; }
  }
  if (changed) { rawSet('sync-meta', sync.meta); refreshAfterSync(who); }
}
async function syncNow() {
  if (sync.busy) { sync.pending = true; return; }
  sync.busy = true;
  try {
    const sending = sync.queue.slice();
    const r = sending.length
      ? await fetch(SYNC_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ changes: sending }), cache: 'no-store' })
      : await fetch(SYNC_URL, { cache: 'no-store' });
    if (!r.ok) throw new Error('http ' + r.status);
    const j = await r.json(); if (!j || !j.ok) throw new Error('bad reply');
    if (sending.length) { sync.queue = sync.queue.filter(c => !sending.includes(c)); rawSet('sync-queue', sync.queue); }
    applyRemote(j.state); sync.status = 'ok'; sync.last = Date.now();
  } catch {
    sync.status = (sync.status === 'starting' || sync.status === 'local') && !sync.last ? 'local' : 'offline';
  } finally {
    sync.busy = false; renderSyncStatus();
    if (sync.pending) { sync.pending = false; syncNow(); }
  }
}
let deferredRefresh = false;
const isTyping = () => { const el = document.activeElement; return !!el && (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && !/^(checkbox|radio|button)$/.test(el.type))); };
function refreshAfterSync(who) {
  if (who) toast(`Updated by ${who}`);
  if (isTyping()) { deferredRefresh = true; return; }   // don't yank a field mid-typing (checkboxes are fine)
  const y = window.scrollY; route(true); window.scrollTo(0, y);
}
document.addEventListener('focusout', () => setTimeout(() => {
  if (deferredRefresh && !isTyping()) { deferredRefresh = false; const y = window.scrollY; route(true); window.scrollTo(0, y); }
}, 300));
function syncLabel() {
  const n = sync.queue.length;
  if (sync.status === 'local') return ['Not connected to the trip server — changes stay on this phone', 'r'];
  if (sync.status === 'offline') return [`Offline${n ? ` — ${n} change${n > 1 ? 's' : ''} waiting` : ''}; will sync when back online`, 'r'];
  if (sync.status === 'starting') return ['Connecting…', ''];
  if (n) return [`Syncing ${n} change${n > 1 ? 's' : ''}…`, ''];
  return [`Synced with ${me() ? (T.travellers.filter(t => t !== me()).join(' & ') || 'the other phone') : 'the other phone'} · ${new Date(sync.last).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`, 'g'];
}
function renderSyncStatus() { const [t, c] = syncLabel(); document.querySelectorAll('[data-sync-status]').forEach(e => { e.textContent = t; e.className = 'badge ' + c; }); }
function lastUpdate(k) {
  let best = null; for (const rec of Object.values(sync.meta[k] || {})) if (rec?.ts && (!best || rec.ts > best.ts)) best = rec;
  return best && best.by ? `Last change by ${best.by} · ${new Date(best.ts).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : '';
}
let toastTimer;
function toast(msg) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}
const whoPicker = () => `<div class="theme who" role="group" aria-label="Who is using this phone">${T.travellers.map(n => `<button type="button" data-me="${esc(n)}" aria-pressed="${me() === n}">${esc(n)}</button>`).join('')}</div>`;

/* ---------- router ---------- */
function route(keepScroll) {
  applyOptions();
  let h = (location.hash || '#home').slice(1);
  if (h === 'today') { const i = todayIndex(); h = DAYS[i >= 0 ? i : (dayDiff(jstNow().date, T.end) > 0 ? DAYS.length - 1 : 0)].id; }
  let html, tab;
  if (h.startsWith('map')) { html = viewMap(h.replace(/^map-?/, '')); tab = 'map'; }
  else if (h.startsWith('day-')) { html = viewDay(h); tab = 'day'; }
  else if (h === 'eat') { html = viewEat(); tab = 'eat'; }
  else if (h === 'pack') { html = viewPack(); tab = 'pack'; }
  else if (h === 'budget') { html = viewBudget(); tab = 'pack'; }
  else if (h === 'cards') { html = viewCards(); tab = 'pack'; }
  else { html = viewHome(); tab = 'home'; }
  if (tab !== 'map' && mapObj) { mapObj.remove(); mapObj = null; }
  if (routeMap) { routeMap.remove(); routeMap = null; }
  $view.innerHTML = html;
  document.querySelectorAll('.tabs a').forEach(a => { if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  document.querySelector('.chips [aria-current=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  wirePhotos();
  if (tab === 'day') { const dd = DAYS.find(x => x.id === h); if (dd) initRouteCard(dd); }
  if (keepScroll) { renderSyncStatus(); return; }
  if (tab === 'day') {
    const now = document.querySelector('.stop.now');
    if (now) setTimeout(() => now.scrollIntoView({ block: 'start' }), 50); else window.scrollTo(0, 0);
  } else window.scrollTo(0, 0);
  renderSyncStatus();
}

document.addEventListener('click', e => {
  const cb = e.target.closest('[data-card]'); if (cb) { openCard(cb.dataset.card); return; }
  if (e.target.closest('[data-card-close]') || e.target.id === 'bigcard') { closeCard(); return; }
  const mb = e.target.closest('[data-me]');
  if (mb) { rawSet('me', mb.dataset.me); route(true); toast(`This phone: ${mb.dataset.me}`); return; }
  if (e.target.closest('[data-sync-now]')) { syncNow(); return; }
  if (e.target.closest('[data-offline-go]')) { downloadOffline(); return; }
  if (e.target.closest('[data-reminders]')) { toggleReminders(); return; }
  const ob = e.target.closest('[data-opt]');
  if (ob) { const o = Object.assign({}, store.get('opts', {}) || {}); o[ob.dataset.opt] = !o[ob.dataset.opt]; store.set('opts', o);
    const day = DAYS.find(d => (d.options || []).some(x => x.id === ob.dataset.opt)); const opt = day?.options.find(x => x.id === ob.dataset.opt);
    const y = window.scrollY; route(true); window.scrollTo(0, y); toast(`${opt ? opt.title.split(' (')[0] : 'Option'} ${o[ob.dataset.opt] ? 'added to' : 'removed from'} ${day ? day.tag : 'the plan'}`); return; }
  const pv = e.target.closest('[data-preview]');
  if (pv) { setPreview(pv.dataset.preview === 'on' ? document.getElementById('preview-at')?.value : ''); toast(pv.dataset.preview === 'on' ? 'Previewing trip time' : 'Back to real time'); location.hash = 'home'; route(); return; }
  const tb = e.target.closest('[data-theme-btn]');
  if (tb) { store.set('theme', tb.dataset.themeBtn); applyTheme(tb.dataset.themeBtn); return; }
  const c = e.target.closest('[data-city],[data-cui]'); if (!c) return;
  if (c.dataset.city) eatCity = c.dataset.city; else eatFilter = c.dataset.cui;
  route();
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.key) { const s = store.get(t.dataset.key, {}); s[t.dataset.i] = t.checked; store.set(t.dataset.key, s); t.closest('.check').classList.toggle('done', t.checked); }
  if (t.dataset.lug) {
    const st = lugState(t.dataset.lug);
    if (t.dataset.step) { st.steps[t.dataset.step] = t.checked; t.closest('.check')?.classList.toggle('done', t.checked); }
    else st[t.dataset.f] = t.dataset.f === 'bags' ? Math.max(1, Math.min(9, parseInt(t.value, 10) || 1)) : t.value.trim();
    store.set('lug:' + t.dataset.lug, st);
    const [lab, cls] = lugStatus(t.dataset.lug);
    document.querySelectorAll(`[data-lug-badge="${t.dataset.lug}"]`).forEach(b => { b.textContent = lab; b.className = 'badge ' + cls; });
  }
  if (t.id === 'rate') { const v = parseFloat(t.value); if (v > 0) { store.set('rate', v); } }
});
let qTimer;
document.addEventListener('input', e => {
  if (e.target.id !== 'q') return;
  clearTimeout(qTimer); qTimer = setTimeout(() => { eatQ = e.target.value; const pos = e.target.selectionStart; route(); const q = document.getElementById('q'); if (q) { q.focus(); q.setSelectionRange(pos, pos); } }, 250);
});
window.addEventListener('hashchange', route);
route();
loadWeather();
if (!rawGet('sync-init')) {   // first run with sync: share what this phone already has
  for (let i = 0; i < localStorage.length; i++) { const full = localStorage.key(i); if (!full?.startsWith(NS)) continue; const k = full.slice(NS.length); if (SHARED_RE.test(k)) syncQueue(k, null, rawGet(k)); }
  rawSet('sync-init', true);
}
syncNow();
setInterval(() => { if (document.visibilityState === 'visible') syncNow(); }, 20000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow(); });
window.addEventListener('online', syncNow);
setInterval(() => { if (/^#(home|today|day-)/.test(location.hash || '#home') && !isTyping()) { const y = window.scrollY; route(true); window.scrollTo(0, y); } }, 5 * 60e3);
setInterval(tickNow, 30000); tickNow();

/* offline support when deployed */
try { if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') navigator.serviceWorker?.register('sw.js').catch(() => {}); } catch { /* not allowed here */ }
}
