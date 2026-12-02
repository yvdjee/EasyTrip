/* Picks the trip to show, loads its plan from the server (cached on the phone for offline use),
   then starts the viewer (app.js). Trip choice: ?trip=ID → last opened → the trip happening now/next. */
(function () {
  'use strict';
  var LS = window.localStorage;
  var get = function (k) { try { return JSON.parse(LS.getItem(k)); } catch (e) { return null; } };
  var put = function (k, v) { try { LS.setItem(k, JSON.stringify(v)); } catch (e) { /* full */ } };
  var params = new URLSearchParams(location.search);
  var view = document.getElementById('view');
  var msg = function (html) { view.innerHTML = '<div class="wrap list" style="padding-top:40px">' + html + '</div>'; };

  function start(id, plan) {
    window.TRIP = plan;
    window.TRIP_ID = id;
    window.TRIP_NS = plan.legacyStorage ? 'kt:' : 'et:' + id + ':';
    window.TRIP_SYNC = id ? 'api/trips/' + id + '/state' : 'api/state';
    document.title = plan.title || 'EasyTrip';
    var s = document.createElement('script'); s.src = 'js/app.js'; document.body.appendChild(s);
  }
  function legacyFallback() {   // no server (e.g. opened as static files): use the bundled Kansai plan
    var s = document.createElement('script'); s.src = 'js/data.js';
    s.onload = function () { start(0, window.TRIP); };
    s.onerror = function () { msg('<h1>Offline</h1><p class="muted">Open the app once while online to save your trip on this phone.</p>'); };
    document.body.appendChild(s);
  }
  function pick(trips) {
    var today = new Date().toISOString().slice(0, 10);
    var ready = trips.filter(function (t) { return t.activeVersion; });
    var now = ready.filter(function (t) { return t.start <= today && t.end >= today; })[0];
    var next = ready.filter(function (t) { return t.end >= today; }).sort(function (a, b) { return a.start < b.start ? -1 : 1; })[0];
    return (now || next || ready[0] || {}).id;
  }
  async function load(id) {
    var cached = get('et:plan:' + id);
    try {
      var r = await fetch('api/trips/' + id + '/plan', { cache: 'no-store' });
      if (r.status === 404) { location.replace('trips.html#trip-' + id); return; }   // no itinerary yet
      if (!r.ok) throw new Error('http ' + r.status);
      var j = await r.json();
      put('et:plan:' + id, j.plan); put('et:last-trip', id);
      start(id, j.plan);
    } catch (e) {
      if (cached) start(id, cached); else legacyFallback();
    }
  }

  var want = Number(params.get('trip')) || null;
  if (want) { load(want); return; }
  var last = get('et:last-trip');
  if (last && get('et:plan:' + last)) {
    // show the last trip right away; the list is only needed when there is none
    load(last); return;
  }
  fetch('api/trips', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(); return r.json(); }).then(function (j) {
    var id = pick(j.trips || []);
    if (id) load(id); else location.replace('trips.html');
  }).catch(legacyFallback);
})();
