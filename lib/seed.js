/* First start: import the hand-built Kansai trip (app/js/data.js) as trip #1, plus the
   checklists/luggage tracker that were synced before the database existed (state.json). */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function loadLegacyPlan(file) {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file, timeout: 2000 });
  return sandbox.window.TRIP;
}

/* Settings the viewer needs for any destination; the Kansai file predates them. */
function withDefaults(plan) {
  return Object.assign({
    country: 'Japan', timezone: 'Asia/Tokyo', tzLabel: 'Japan',
    currency: { code: 'JPY', symbol: '¥', name: 'yen' },
    homeCurrency: { code: 'PHP', symbol: '₱', name: 'peso' },
    localLang: { name: 'Japanese', label: '日本語' }
  }, plan);
}

function seed(db, { appDir, dataDir, log = console.log }) {
  if (db.listTrips().length) return null;
  const file = path.join(appDir, 'js', 'data.js');
  if (!fs.existsSync(file)) return null;
  const plan = withDefaults(loadLegacyPlan(file));
  plan.legacyStorage = true;   // phones keep their pre-database checklists (see boot.js)

  const trip = db.createTrip({
    slug: 'kansai-2027', title: plan.title || 'Kansai trip', destination: 'Kyoto, Nara & Osaka, Japan',
    start: plan.start, end: plan.end, travellers: plan.travellers || [], status: 'ready',
    inputs: {
      destination: 'Kyoto, Nara & Osaka, Japan', start: plan.start, end: plan.end, travellers: plan.travellers || [],
      homeCurrency: 'PHP', pace: 'balanced', budget: 'mid',
      interests: ['temples & shrines', 'food', 'shopping'], foods: ['tsukemen'],
      mustVisit: ['Fushimi Inari', 'Kiyomizu-dera', 'Arashiyama Bamboo Grove', 'teamLab Biovortex Kyoto', 'Nara Park & Todai-ji', 'Osaka Castle', 'Dotonbori', 'Namba Yasaka Shrine'],
      arrival: { flight: plan.flights?.out?.no || '', airport: 'Kansai International Airport (KIX)', time: plan.flights?.out?.arr || '' },
      departure: { flight: plan.flights?.ret?.no || '', airport: 'Kansai International Airport (KIX)', time: plan.flights?.ret?.dep || '' },
      notes: 'Imported from the original hand-built Kansai app.'
    }
  });

  const hotelDates = { kyoto: ['2027-01-06', '2027-01-09', 'Kyoto'], osaka: ['2027-01-09', '2027-01-12', 'Osaka'] };
  db.setHotels(trip.id, Object.entries(plan.hotels || {}).map(([key, h]) => ({
    key, name: h.n, city: hotelDates[key]?.[2] || '', checkIn: hotelDates[key]?.[0] || plan.start, checkOut: hotelDates[key]?.[1] || plan.end,
    address: h.addr || '', localName: h.jp || '', localAddress: h.jpAddr || '', phone: h.tel || '', lat: h.ll?.[0], lng: h.ll?.[1]
  })));

  const vid = db.addVersion(trip.id, plan, 'import', 'Original Kansai app');
  db.activate(trip.id, vid);

  // checklists/luggage synced by the pre-database server
  const legacy = path.join(dataDir, 'state.json');
  if (fs.existsSync(legacy)) {
    try {
      const st = JSON.parse(fs.readFileSync(legacy, 'utf8')) || {};
      const changes = [];
      for (const [k, fields] of Object.entries(st)) for (const [f, r] of Object.entries(fields || {})) changes.push({ k, f, v: r.v, ts: r.ts, by: r.by });
      const n = db.applyState(trip.id, changes);
      fs.renameSync(legacy, legacy + '.imported');
      log(`imported ${n} shared checklist entries from state.json`);
    } catch (e) { log('state.json import skipped: ' + e.message); }
  }
  log(`seeded trip #${trip.id} "${trip.title}"`);
  return trip;
}

module.exports = { seed, withDefaults, loadLegacyPlan };
