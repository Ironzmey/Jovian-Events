/* Jovian Events - user interface */
(function () {
  'use strict';
  const E = window.JovEngine;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const MN = (i) => E.MOONS[i].name;
  const DAY = 86400000, MIN = 60000;

  // ------------------------------------------------------------------ settings
  const browserTz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { return 'UTC'; } })();
  const DEF = {
    lat: null, lon: null, tz: browserTz, utc: false, range: 'week', from: '', to: '',
    types: { shadow: true, multi: true, transit: true, occ: true, ecl: true },
    moons: [true, true, true, true], minSimul: 10,
    minAlt: 20, maxSun: -6, minSep: 20, sepUp: true, visMode: 'part', visMin: 15,
    optics: 'diagonal', mount: 'eq', red: false, labels: true, zoom: '1.55', speed: '60', flipH: false, flipV: false,
  };
  let S = Object.assign({}, DEF, safeLoad());
  S.types = Object.assign({}, DEF.types, S.types || {});
  function safeLoad() { try { return JSON.parse(localStorage.getItem('jovev.v1') || '{}'); } catch (e) { return {}; } }
  function save() { try { localStorage.setItem('jovev.v1', JSON.stringify(S)); } catch (e) { /* private mode */ } }

  const CITIES = [
    ['New York', 40.7128, -74.006, 'America/New_York'], ['Chicago', 41.8781, -87.6298, 'America/Chicago'],
    ['Denver', 39.7392, -104.9903, 'America/Denver'], ['Los Angeles', 34.0522, -118.2437, 'America/Los_Angeles'],
    ['San Diego', 32.7157, -117.1611, 'America/Los_Angeles'], ['Phoenix', 33.4484, -112.074, 'America/Phoenix'],
    ['Anchorage', 61.2181, -149.9003, 'America/Anchorage'], ['Honolulu', 21.3069, -157.8583, 'Pacific/Honolulu'],
    ['Toronto', 43.6532, -79.3832, 'America/Toronto'], ['Vancouver', 49.2827, -123.1207, 'America/Vancouver'],
    ['Mexico City', 19.4326, -99.1332, 'America/Mexico_City'], ['São Paulo', -23.5505, -46.6333, 'America/Sao_Paulo'],
    ['Buenos Aires', -34.6037, -58.3816, 'America/Argentina/Buenos_Aires'], ['Santiago', -33.4489, -70.6693, 'America/Santiago'],
    ['London', 51.5074, -0.1278, 'Europe/London'], ['Paris', 48.8566, 2.3522, 'Europe/Paris'], ['Berlin', 52.52, 13.405, 'Europe/Berlin'],
    ['Madrid', 40.4168, -3.7038, 'Europe/Madrid'], ['Rome', 41.9028, 12.4964, 'Europe/Rome'], ['Moscow', 55.7558, 37.6173, 'Europe/Moscow'],
    ['Cairo', 30.0444, 31.2357, 'Africa/Cairo'], ['Johannesburg', -26.2041, 28.0473, 'Africa/Johannesburg'],
    ['Dubai', 25.2048, 55.2708, 'Asia/Dubai'], ['Delhi', 28.6139, 77.209, 'Asia/Kolkata'], ['Bangkok', 13.7563, 100.5018, 'Asia/Bangkok'],
    ['Beijing', 39.9042, 116.4074, 'Asia/Shanghai'], ['Tokyo', 35.6762, 139.6503, 'Asia/Tokyo'], ['Seoul', 37.5665, 126.978, 'Asia/Seoul'],
    ['Sydney', -33.8688, 151.2093, 'Australia/Sydney'], ['Perth', -31.9505, 115.8605, 'Australia/Perth'], ['Auckland', -36.8485, 174.7633, 'Pacific/Auckland'],
  ];

  // ---------------------------------------------------------------- time utils
  const fcache = {};
  function dtf(tz, key, opts) {
    const k = tz + '|' + key;
    if (!fcache[k]) fcache[k] = new Intl.DateTimeFormat('en-GB', Object.assign({ timeZone: tz, hourCycle: 'h23' }, opts));
    return fcache[k];
  }
  function validTz(tz) { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch (e) { return false; } }
  function parts(ms, tz) {
    const o = {};
    dtf(tz, 'p', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(new Date(ms)).forEach((p) => { o[p.type] = p.value; });
    return { y: +o.year, m: +o.month, d: +o.day, hh: +o.hour % 24, mm: +o.minute, ss: +o.second };
  }
  function tzOffset(ms, tz) {
    const p = parts(ms, tz);
    return Date.UTC(p.y, p.m - 1, p.d, p.hh, p.mm, p.ss) - Math.floor(ms / 1000) * 1000;
  }
  function localToMs(y, m, d, hh, mm, tz) {
    const guess = Date.UTC(y, m - 1, d, hh, mm);
    let t = guess - tzOffset(guess, tz);
    t = guess - tzOffset(t, tz);
    return t;
  }
  const curTz = () => (S.utc ? 'UTC' : S.tz);
  const hm = (ms, tz) => dtf(tz || curTz(), 'hm', { hour: '2-digit', minute: '2-digit' }).format(new Date(ms));
  const hms = (ms, tz) => dtf(tz || curTz(), 'hms', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(ms));
  const dayLabel = (ms, tz) => dtf(tz || curTz(), 'day', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(ms));
  const dayKey = (ms, tz) => { const p = parts(ms, tz || curTz()); return p.y * 10000 + p.m * 100 + p.d; };
  const dateStr = (ms, tz) => { const p = parts(ms, tz); return p.y + '-' + String(p.m).padStart(2, '0') + '-' + String(p.d).padStart(2, '0'); };
  function dur(min) {
    min = Math.round(min);
    if (min < 60) return min + ' min';
    const h = Math.floor(min / 60), m = min % 60;
    return h + ' h ' + String(m).padStart(2, '0') + ' m';
  }
  function durSec(ms) {
    const s = Math.round(ms / 1000);
    if (s < 90) return s + ' s';
    return dur(s / 60);
  }
  const compass = (az) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(az / 45) % 8];

  // ---------------------------------------------------------------- state
  let site = null;
  let all = [];            // raw events from the engine
  let shown = [];          // after filters (with info)
  let scanRange = null;
  let sortKey = 't', sortAsc = true;
  let cancelFlag = false, scanning = false;

  // ---------------------------------------------------------------- UI wiring
  function initUI() {
    // cities
    const cs = $('#city');
    cs.innerHTML = '<option value="">Choose a city...</option>' + CITIES.map((c, i) => `<option value="${i}">${c[0]}</option>`).join('');
    // time zones
    try {
      const zones = Intl.supportedValuesOf ? Intl.supportedValuesOf('timeZone') : [];
      $('#tzlist').innerHTML = zones.map((z) => `<option value="${z}">`).join('');
    } catch (e) { /* older browsers */ }

    if (S.lat == null || S.lon == null) {
      const g = CITIES.find((c) => c[3] === S.tz);
      if (g) { S.lat = g[1]; S.lon = g[2]; $('#locMsg').textContent = 'Location guessed from your time zone (' + g[0] + '). Please set your exact position.'; }
      else $('#locMsg').textContent = 'Enter your latitude and longitude, pick a city, or use the button.';
    }
    $('#lat').value = S.lat == null ? '' : S.lat;
    $('#lon').value = S.lon == null ? '' : S.lon;
    $('#tz').value = S.tz;
    $('#utc').checked = S.utc;
    $('#red').checked = S.red; document.body.classList.toggle('red', S.red);

    // moons
    $('#moonSel').innerHTML = E.MOONS.map((m, i) => `<label><input type="checkbox" data-moon="${i}"><span class="mchip m${i}">${m.sym}</span>${m.name}</label>`).join('');
    $$('#moonSel input').forEach((cb) => { cb.checked = S.moons[+cb.dataset.moon]; cb.addEventListener('change', () => { S.moons[+cb.dataset.moon] = cb.checked; refilter(); }); });
    $$('[data-type]').forEach((cb) => { cb.checked = !!S.types[cb.dataset.type]; cb.addEventListener('change', () => { S.types[cb.dataset.type] = cb.checked; refilter(); }); });
    $$('#typePresets button').forEach((b) => b.addEventListener('click', () => {
      const p = b.dataset.preset;
      S.types = p === 'all' ? { shadow: true, multi: true, transit: true, occ: true, ecl: true }
        : p === 'shadows' ? { shadow: true, multi: true, transit: false, occ: false, ecl: false }
        : { shadow: false, multi: true, transit: false, occ: false, ecl: false };
      $$('[data-type]').forEach((cb) => { cb.checked = !!S.types[cb.dataset.type]; });
      refilter();
    }));

    const num = (id, key, redo) => {
      const el = $('#' + id); el.value = S[key];
      el.addEventListener('input', () => { const v = parseFloat(el.value); if (!isNaN(v)) { S[key] = v; (redo || refilter)(); } });
    };
    num('minSimul', 'minSimul'); num('minAlt', 'minAlt'); num('maxSun', 'maxSun'); num('minSep', 'minSep'); num('visMin', 'visMin');
    $('#sepUp').checked = S.sepUp; $('#sepUp').addEventListener('change', (e) => { S.sepUp = e.target.checked; refilter(); });
    $('#visMode').value = S.visMode;
    $('#visMode').addEventListener('change', (e) => { S.visMode = e.target.value; $('#visMinWrap').hidden = S.visMode === 'whole'; refilter(); });
    $('#visMinWrap').hidden = S.visMode === 'whole';
    $$('#sunSeg button').forEach((b) => b.addEventListener('click', () => { S.maxSun = +b.dataset.sun; $('#maxSun').value = S.maxSun; refilter(); }));

    // eyepiece
    $('#optics').value = S.optics; $('#mount').value = S.mount;
    $('#optics').addEventListener('change', (e) => { S.optics = e.target.value; $('#vOptics').value = S.optics; save(); drawViewer(); });
    $('#mount').addEventListener('change', (e) => { S.mount = e.target.value; $('#vMount').value = S.mount; save(); drawViewer(); });

    // location
    const locChanged = () => {
      const la = parseFloat($('#lat').value), lo = parseFloat($('#lon').value);
      if (isFinite(la) && isFinite(lo) && Math.abs(la) <= 90 && Math.abs(lo) <= 180) { S.lat = la; S.lon = lo; makeSite(); refilter(); }
    };
    $('#lat').addEventListener('change', locChanged); $('#lon').addEventListener('change', locChanged);
    cs.addEventListener('change', () => {
      const c = CITIES[+cs.value]; if (!c) return;
      S.lat = c[1]; S.lon = c[2]; S.tz = c[3]; $('#lat').value = c[1]; $('#lon').value = c[2]; $('#tz').value = c[3];
      $('#locMsg').textContent = c[0] + ' selected. Adjust the coordinates for your exact site.';
      makeSite(); refilter(); save();
    });
    $('#tz').addEventListener('change', (e) => {
      if (validTz(e.target.value)) { S.tz = e.target.value; $('#locMsg').textContent = ''; refilter(); } else $('#locMsg').textContent = 'Unknown time zone name. Example: America/Los_Angeles';
    });
    $('#utc').addEventListener('change', (e) => { S.utc = e.target.checked; refilter(); });
    $('#geo').addEventListener('click', () => {
      if (!navigator.geolocation) { $('#locMsg').textContent = 'Geolocation is not available in this browser.'; return; }
      $('#locMsg').textContent = 'Asking for your position...';
      navigator.geolocation.getCurrentPosition((p) => {
        S.lat = +p.coords.latitude.toFixed(4); S.lon = +p.coords.longitude.toFixed(4);
        $('#lat').value = S.lat; $('#lon').value = S.lon; $('#locMsg').textContent = 'Position set from your device.';
        makeSite(); refilter();
      }, (err) => { $('#locMsg').textContent = 'Could not get your position (' + err.message + '). Enter it by hand.'; }, { timeout: 15000, maximumAge: 600000 });
    });

    // range
    $$('#rangeSeg button').forEach((b) => b.addEventListener('click', () => { S.range = b.dataset.range; syncRangeUI(); if (S.range !== 'custom') run(); }));
    $('#dFrom').addEventListener('change', (e) => { S.from = e.target.value; });
    $('#dTo').addEventListener('change', (e) => { S.to = e.target.value; });
    if (!S.from) S.from = dateStr(Date.now(), S.tz);
    if (!S.to) S.to = dateStr(Date.now() + 7 * DAY, S.tz);
    $('#dFrom').value = S.from; $('#dTo').value = S.to;
    syncRangeUI();

    $('#go').addEventListener('click', run);
    $('#cancel').addEventListener('click', () => { cancelFlag = true; });
    $('#red').addEventListener('change', (e) => { S.red = e.target.checked; document.body.classList.toggle('red', S.red); save(); });
    $('#togglePanel').addEventListener('click', () => document.body.classList.toggle('panel-hidden'));
    $('#helpBtn').addEventListener('click', () => $('#help').showModal());
    $$('th[data-sort]').forEach((th) => th.addEventListener('click', () => {
      const k = th.dataset.sort; if (sortKey === k) sortAsc = !sortAsc; else { sortKey = k; sortAsc = true; } render();
    }));
    $('#rows').addEventListener('click', (e) => { const tr = e.target.closest('tr.ev'); if (tr) openViewer(+tr.dataset.idx); });
    $('#csv').addEventListener('click', exportCSV); $('#ics').addEventListener('click', exportICS);
    initViewerUI();
    if (window.matchMedia('(max-width: 860px)').matches) document.body.classList.add('panel-hidden-init');
  }

  function syncRangeUI() {
    $$('#rangeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.range === S.range));
    $('#customDates').style.display = S.range === 'custom' ? '' : 'none';
    save();
  }

  function makeSite() {
    if (S.lat == null || S.lon == null) { site = null; return; }
    site = new E.Site(S.lat, S.lon, 0);
    save();
  }

  // ---------------------------------------------------------------- scanning
  function rangeMs() {
    const tz = S.tz;
    if (S.range === 'custom') {
      const f = (S.from || '').split('-').map(Number), t = (S.to || '').split('-').map(Number);
      if (f.length < 3 || t.length < 3 || f.some(isNaN) || t.some(isNaN)) return null;
      const a = localToMs(f[0], f[1], f[2], 0, 0, tz);
      const b = localToMs(t[0], t[1], t[2], 0, 0, tz) + DAY;
      return b > a ? [a, b] : null;
    }
    const a = Math.floor(Date.now() / (10 * MIN)) * 10 * MIN;
    return [a, a + (S.range === 'week' ? 7 : S.range === 'month' ? 30 : 365) * DAY];
  }

  async function run() {
    if (scanning) return;
    makeSite();
    if (!site) { $('#locMsg').textContent = 'Please enter a valid latitude and longitude first.'; return; }
    if (!validTz(S.tz)) { $('#locMsg').textContent = 'Please enter a valid time zone.'; return; }
    const r = rangeMs();
    if (!r) { $('#summary').textContent = 'Please choose a valid date range.'; return; }
    if (r[1] - r[0] > 800 * DAY) { $('#summary').textContent = 'Please keep the range under about two years.'; return; }
    scanning = true; cancelFlag = false;
    $('#progress').hidden = false; $('#go').disabled = true; $('#barFill').style.width = '0%';
    $('#summary').textContent = 'Scanning Jupiter\'s moons...';
    if (window.matchMedia('(max-width: 860px)').matches) document.body.classList.add('panel-hidden');
    try {
      all = await E.findEvents(r[0], r[1], { onProgress: (p) => { $('#barFill').style.width = (p * 100).toFixed(0) + '%'; }, isCancelled: () => cancelFlag });
      scanRange = r;
      all.forEach((e, k) => { e.idx = k; });
      markMultiMembers();
      refilter();
    } catch (err) {
      $('#summary').textContent = err.message === 'cancelled' ? 'Cancelled.' : 'Error: ' + err.message;
      if (err.message !== 'cancelled') console.error(err);
    } finally {
      scanning = false; $('#progress').hidden = true; $('#go').disabled = false;
    }
  }

  function markMultiMembers() {
    const multis = all.filter((e) => e.type === 'multi');
    all.forEach((e) => { e.partOf = null; });
    all.filter((e) => e.type === 'shadow').forEach((e) => {
      const m = multis.find((x) => x.allMoons.includes(e.moons[0]) && x.cluster[0] < e.tEnd && x.cluster[1] > e.tStart);
      if (m) e.partOf = m;
    });
  }

  // ---------------------------------------------------------------- filtering
  function filters() {
    return { minAlt: S.minAlt, maxSun: S.maxSun, minSep: S.minSep, sepOnlyWhenUp: S.sepUp };
  }
  function passes(e, f) {
    if (!S.types[e.type]) return false;
    if (!e.moons.every((i) => S.moons[i])) return false;
    if (e.type === 'multi' && (e.tEnd - e.tStart) / MIN < S.minSimul) return false;
    if (scanRange && (e.tMid < scanRange[0] || e.tMid > scanRange[1])) return false;
    const v = E.visibility(e, site, f);
    const point = v.point;
    const ok = point || S.visMode === 'whole' ? v.whole : v.longestMin >= S.visMin;
    if (!ok) return null;
    return v;
  }

  function refilter() {
    save();
    if (!site) makeSite();
    if (!site || !all.length) { render(); return; }
    const f = filters();
    const out = [];
    all.forEach((e) => {
      const v = passes(e, f);
      if (!v) return;
      const refT = v.from != null ? (v.from + v.to) / 2 : e.tMid;
      const s = site.sample(refT, false);
      out.push({ e, v, s, refT });
    });
    shown = out;
    render();
  }

  // ---------------------------------------------------------------- table
  const TYPE_ORDER = { multi: 0, shadow: 1, transit: 2, occ: 3, ecl: 4 };
  function eventTitle(e) {
    const m = MN(e.moons[0]);
    switch (e.type) {
      case 'shadow': return m + ' shadow transit';
      case 'multi': return (e.multiplicity === 2 ? 'Double' : e.multiplicity === 3 ? 'Triple' : 'Quadruple') + ' shadow transit';
      case 'transit': return m + ' transit';
      case 'occ': return e.kind === 'D' ? m + ' disappears behind Jupiter' : m + ' reappears from behind Jupiter';
      case 'ecl': return e.kind === 'D' ? m + " enters Jupiter's shadow" : m + " leaves Jupiter's shadow";
    }
    return '';
  }
  const chips = (e) => (e.type === 'multi' ? e.moons : e.moons).map((i) => `<span class="mchip m${i}" title="${MN(i)}">${E.MOONS[i].sym}</span>`).join('');

  function lengthOf(e) {
    if (e.type === 'occ' || e.type === 'ecl') return e.tEnd - e.tStart;
    return e.tEnd - e.tStart;
  }

  function render() {
    const rows = $('#rows');
    const arr = shown.slice();
    const key = {
      t: (x) => x.e.tMid, type: (x) => TYPE_ORDER[x.e.type] * 1e14 + x.e.tMid, dur: (x) => lengthOf(x.e),
      alt: (x) => x.s.jAlt, sun: (x) => x.s.sAlt, sep: (x) => x.s.mSep,
    }[sortKey];
    arr.sort((a, b) => (key(a) - key(b)) * (sortAsc ? 1 : -1));
    shown = arr;
    $$('th[data-sort]').forEach((th) => { th.classList.toggle('sorted', th.dataset.sort === sortKey); th.classList.toggle('asc', th.dataset.sort === sortKey && sortAsc); });

    if (!all.length) { rows.innerHTML = ''; $('#csv').disabled = $('#ics').disabled = true; return; }
    const counts = {};
    arr.forEach((x) => { counts[x.e.type] = (counts[x.e.type] || 0) + 1; });
    const label = { multi: 'multiple shadow', shadow: 'shadow', transit: 'transit', occ: 'occultation', ecl: 'eclipse' };
    const bits = Object.keys(label).filter((k) => counts[k]).map((k) => `${counts[k]} ${label[k]}`);
    $('#summary').innerHTML = arr.length
      ? `<b>${arr.length}</b> events${bits.length ? ' (' + bits.join(', ') + ')' : ''} &middot; ${dayLabel(scanRange[0])} &ndash; ${dayLabel(scanRange[1] - 1)} &middot; ${S.utc ? 'UT' : S.tz.replace(/_/g, ' ')}`
      : 'No events match your filters. Try lowering the altitude limits, raising the Sun limit, or widening the date range.';
    $('#csv').disabled = $('#ics').disabled = !arr.length;

    const tz = curTz();
    let html = '', lastDay = null;
    const byTime = sortKey === 't';
    arr.slice(0, 3000).forEach((x, idx) => {
      const e = x.e;
      if (byTime) {
        const dk = dayKey(e.tStart);
        if (dk !== lastDay) { html += `<tr class="day"><td colspan="6">${dayLabel(e.tStart)}</td></tr>`; lastDay = dk; }
      }
      const window = e.type === 'shadow' || e.type === 'multi' || e.type === 'transit';
      let when, sub = '';
      if (window) {
        const endNote = dayKey(e.tEnd) !== dayKey(e.tStart) ? ' <small style="display:inline">+1d</small>' : '';
        when = `${hm(e.tStart)} &ndash; ${hm(e.tEnd)}${endNote}`;
        if (!x.v.whole && x.v.from != null) sub = `<small>visible ${hm(x.v.from)}&ndash;${hm(x.v.to)}</small>`;
      } else {
        when = hm(e.tMid);
        sub = e.type === 'ecl' ? `<small>fade ${hm(e.tStart)}&ndash;${hm(e.tEnd)}</small>` : (e.c[0] || e.c[3] ? `<small>${hm(e.tStart)}&ndash;${hm(e.tEnd)}</small>` : '');
      }
      let tags = '';
      if (e.type === 'multi') tags += `<span class="tag multi">${e.moons.map((i) => E.MOONS[i].sym).join('+')}</span>`;
      if (e.partOf) tags += `<span class="tag multi" title="Overlaps with another shadow">${e.partOf.multiplicity === 2 ? 'double' : 'triple'}</span>`;
      if (e.type === 'shadow' && !e.full) tags += '<span class="tag part">grazing</span>';
      let sub2 = '';
      if (e.type === 'multi') sub2 = `<span class="sub">${e.moons.map(MN).join(' + ')}</span>`;
      const L = lengthOf(e);
      const lenTxt = window ? dur(L / MIN) : (e.type === 'ecl' ? 'fade ' + durSec(L) : (L > 1000 ? 'fade ' + durSec(L) : '-'));
      const alt = x.s.jAlt, altCls = alt >= 45 ? 'good' : alt >= 25 ? '' : 'warnc';
      const moonTxt = `${Math.round(x.s.mSep)}&deg;${x.s.mAlt < 0 ? ' <small style="display:inline">down</small>' : ''}`;
      const mob = `<span class="sub mob">${lenTxt === '-' ? '' : lenTxt + ' &middot; '}Jupiter <span class="${altCls}">${Math.round(alt)}&deg; ${compass(x.s.jAz)}</span> &middot; Moon ${Math.round(x.s.mSep)}&deg;</span>`;
      html += `<tr class="ev" data-idx="${idx}">
        <td class="when">${when}${sub}</td>
        <td class="evt">${chips(e)}<span class="name">${eventTitle(e)}</span>${tags}${sub2}${mob}</td>
        <td class="num mhide">${lenTxt}</td>
        <td class="num mhide ${altCls}">${Math.round(alt)}&deg; ${compass(x.s.jAz)}</td>
        <td class="num wide">${Math.round(x.s.sAlt)}&deg;</td>
        <td class="num wide">${moonTxt}</td></tr>`;
    });
    rows.innerHTML = html || `<tr><td colspan="6" class="empty">Nothing to show.</td></tr>`;
  }

  // ---------------------------------------------------------------- export
  function download(name, text, mime) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: mime }));
    a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  const isoUT = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
  function exportCSV() {
    const q = (s) => '"' + String(s).replace(/"/g, '""') + '"';
    const head = ['Event', 'Moons', 'Start (UT)', 'Mid / time (UT)', 'End (UT)', 'Start (local)', 'End (local)', 'Length (min)', 'Jupiter alt (deg)', 'Jupiter az (deg)', 'Sun alt (deg)', 'Moon sep (deg)'];
    const lines = [head.join(',')];
    const loc = (ms) => dateStr(ms, S.tz) + ' ' + hm(ms, S.tz);
    shown.slice().sort((a, b) => a.e.tMid - b.e.tMid).forEach((x) => {
      const e = x.e;
      lines.push([q(eventTitle(e)), q(e.moons.map(MN).join('+')), isoUT(e.tStart), isoUT(e.tMid), isoUT(e.tEnd), loc(e.tStart), loc(e.tEnd),
        ((e.tEnd - e.tStart) / MIN).toFixed(1), x.s.jAlt.toFixed(1), x.s.jAz.toFixed(0), x.s.sAlt.toFixed(1), x.s.mSep.toFixed(0)].join(','));
    });
    download('jupiter-moon-events.csv', lines.join('\r\n'), 'text/csv');
  }
  function exportICS() {
    const z = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
    const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Jovian Events//EN', 'CALSCALE:GREGORIAN'];
    shown.forEach((x) => {
      const e = x.e;
      let a = e.tStart, b = e.tEnd;
      if (b - a < 10 * MIN) { a = e.tMid - 5 * MIN; b = e.tMid + 5 * MIN; }
      out.push('BEGIN:VEVENT', 'UID:jovev-' + Math.round(e.tMid / 1000) + '-' + e.moons.join('') + e.type + (e.kind || '') + '@jovian-events',
        'DTSTAMP:' + z(Date.now()), 'DTSTART:' + z(a), 'DTEND:' + z(b),
        'SUMMARY:Jupiter: ' + eventTitle(e),
        'DESCRIPTION:' + `Jupiter ${Math.round(x.s.jAlt)} deg up, Sun ${Math.round(x.s.sAlt)} deg, Moon ${Math.round(x.s.mSep)} deg away.`,
        'END:VEVENT');
    });
    out.push('END:VCALENDAR');
    download('jupiter-moon-events.ics', out.join('\r\n'), 'text/calendar');
  }

  // ================================================================ VIEWER
  const V = { x: null, t: 0, tMin: 0, tMax: 0, playing: false, last: 0, raf: 0, tex: null, texKey: '', contacts: [], idx: -1 };
  const MOON_COL = ['#f0d36a', '#ece9e2', '#bba98f', '#9a8f80'];
  let cv, ctx;

  function initViewerUI() {
    cv = $('#cv'); ctx = cv.getContext('2d');
    $('#vClose').addEventListener('click', () => { if (history.state && history.state.viewer) history.back(); else closeViewer(); });
    window.addEventListener('popstate', () => { if (!$('#viewer').hidden) closeViewer(true); });
    $('#vPrev').addEventListener('click', () => stepEvent(-1)); $('#vNext').addEventListener('click', () => stepEvent(1));
    $('#vSlider').addEventListener('input', (e) => { V.t = V.tMin + (+e.target.value) * 1000; pause(); drawViewer(); });
    $('#vPlay').addEventListener('click', () => (V.playing ? pause() : play()));
    const jump = (min) => () => { pause(); V.t = Math.max(V.tMin, Math.min(V.tMax, V.t + min * MIN)); drawViewer(); };
    $('#vBack10').addEventListener('click', jump(-10)); $('#vBack1').addEventListener('click', jump(-1));
    $('#vFwd1').addEventListener('click', jump(1)); $('#vFwd10').addEventListener('click', jump(10));
    $('#vSpeed').value = S.speed; $('#vSpeed').addEventListener('change', (e) => { S.speed = e.target.value; save(); });
    $('#vZoom').value = S.zoom; $('#vZoom').addEventListener('change', (e) => { S.zoom = e.target.value; save(); drawViewer(); });
    $('#vLabels').checked = S.labels; $('#vLabels').addEventListener('change', (e) => { S.labels = e.target.checked; save(); drawViewer(); });
    $('#vFlipH').checked = S.flipH; $('#vFlipH').addEventListener('change', (e) => { S.flipH = e.target.checked; save(); drawViewer(); });
    $('#vFlipV').checked = S.flipV; $('#vFlipV').addEventListener('change', (e) => { S.flipV = e.target.checked; save(); drawViewer(); });
    $('#vOptics').value = S.optics; $('#vOptics').addEventListener('change', (e) => { S.optics = e.target.value; $('#optics').value = S.optics; save(); drawViewer(); });
    $('#vMount').value = S.mount; $('#vMount').addEventListener('change', (e) => { S.mount = e.target.value; $('#mount').value = S.mount; save(); drawViewer(); });
    $('#vContacts').addEventListener('click', (e) => { const li = e.target.closest('li'); if (li) { pause(); V.t = +li.dataset.t; drawViewer(); } });
    window.addEventListener('resize', () => { if (!$('#viewer').hidden) drawViewer(); });
    document.addEventListener('keydown', (e) => {
      if ($('#viewer').hidden) return;
      if (e.key === 'Escape') $('#vClose').click();
      else if (e.key === ' ') { e.preventDefault(); V.playing ? pause() : play(); }
      else if (e.key === 'ArrowLeft') jump(e.shiftKey ? -10 : -1)();
      else if (e.key === 'ArrowRight') jump(e.shiftKey ? 10 : 1)();
    });
  }

  function openViewer(idx) {
    const x = shown[idx]; if (!x) return;
    V.idx = idx; V.x = x;
    const e = x.e;
    let a, b;
    if (e.type === 'multi') { a = e.cluster[0] - 12 * MIN; b = e.cluster[1] + 12 * MIN; }
    else if (e.tEnd - e.tStart < 2 * MIN) { a = e.tMid - 25 * MIN; b = e.tMid + 25 * MIN; }
    else { a = e.tStart - 12 * MIN; b = e.tEnd + 12 * MIN; }
    if (e.type === 'occ' || e.type === 'ecl') { a = Math.min(a, e.tMid - 20 * MIN); b = Math.max(b, e.tMid + 20 * MIN); }
    V.tMin = a; V.tMax = b; V.t = e.tMid;
    const sl = $('#vSlider'); sl.min = 0; sl.max = Math.round((b - a) / 1000); sl.step = 5;
    V.contacts = contactsFor(e);
    $('#vTitle').innerHTML = chips(e) + ' ' + eventTitle(e) + ' &middot; ' + dayLabel(e.tMid);
    $('#vOptics').value = S.optics; $('#vMount').value = S.mount;
    if ($('#viewer').hidden) { history.pushState({ viewer: 1 }, ''); }
    $('#viewer').hidden = false; document.body.style.overflow = 'hidden';
    pause(); V.tex = null; drawViewer();
  }
  function closeViewer(fromPop) {
    pause(); $('#viewer').hidden = true; document.body.style.overflow = '';
    if (!fromPop && history.state && history.state.viewer) history.back();
  }
  function stepEvent(d) {
    const n = V.idx + d; if (n >= 0 && n < shown.length) openViewer(n);
  }
  function play() {
    if (V.t >= V.tMax) V.t = V.tMin;
    V.playing = true; V.last = performance.now(); $('#vPlay').innerHTML = '&#10073;&#10073; Pause';
    const loop = (now) => {
      if (!V.playing) return;
      const dt = Math.min(0.1, (now - V.last) / 1000); V.last = now;
      V.t += dt * (+S.speed) * 1000;
      if (V.t >= V.tMax) { V.t = V.tMax; pause(); }
      drawViewer();
      if (V.playing) V.raf = requestAnimationFrame(loop);
    };
    V.raf = requestAnimationFrame(loop);
  }
  function pause() { V.playing = false; cancelAnimationFrame(V.raf); $('#vPlay').innerHTML = '&#9654; Play'; }

  function contactsFor(e) {
    const L = [];
    const add = (label, t) => { if (t != null && isFinite(t)) L.push({ label, t }); };
    const m = MN(e.moons[0]);
    if (e.type === 'shadow' || e.type === 'transit') {
      const sh = e.type === 'shadow'; const [c1, c2, c3, c4] = e.c;
      add(sh ? 'Shadow edge touches limb (start)' : m + ' touches limb (start)', c1);
      if (c2 != null) add(sh ? 'Shadow centre on limb (ingress)' : m + ' centre on limb', (c1 + c2) / 2);
      add(sh ? 'Shadow completely on the disk' : m + ' completely on the disk', c2);
      add(sh ? 'Shadow starts to leave' : m + ' starts to leave', c3);
      if (c3 != null) add(sh ? 'Shadow centre on limb (egress)' : m + ' centre on limb (exit)', (c3 + c4) / 2);
      add(sh ? 'Shadow edge leaves limb (end)' : m + ' leaves the disk (end)', c4);
    } else if (e.type === 'multi') {
      add('All shadows on the disk together: begins', e.tStart);
      add('All shadows on the disk together: ends', e.tEnd);
      e.parts.forEach((p) => add(p.set.map((i) => E.MOONS[i].sym).join('+') + ' together', p.a));
      all.filter((o) => o.type === 'shadow' && e.allMoons.includes(o.moons[0]) && o.tEnd > e.cluster[0] && o.tStart < e.cluster[1]).forEach((o) => {
        add(MN(o.moons[0]) + ' shadow starts', o.c[0]); add(MN(o.moons[0]) + ' shadow ends', o.c[3]);
      });
    } else if (e.type === 'occ') {
      if (e.kind === 'D') { add(m + ' touches the limb', e.c[0]); add(m + ' centre at limb (disappears)', e.tMid); add(m + ' completely hidden', e.c[1]); add(m + ' reappears (R)', e.partner); }
      else { add(m + ' disappeared (D)', e.partner); add(m + ' starts to reappear', e.c[2]); add(m + ' centre at limb (reappears)', e.tMid); add(m + ' completely clear', e.c[3]); }
    } else if (e.type === 'ecl') {
      if (e.kind === 'D') { add(m + ' enters the penumbra, starts to dim', e.c[0]); add(m + ' half-light edge (disappears)', e.tMid); add(m + ' fully in the dark', e.c[1]); add(m + ' leaves the shadow (R)', e.partner); }
      else { add(m + ' entered the shadow (D)', e.partner); add(m + ' starts to brighten', e.c[0]); add(m + ' half-light edge (reappears)', e.tMid); add(m + ' fully lit again', e.c[1]); }
    }
    L.sort((a, b) => a.t - b.t);
    return L;
  }

  // ---- band colours (schematic)
  const BANDS = [[-90, [150, 140, 125]], [-60, [170, 155, 135]], [-45, [160, 140, 115]], [-38, [205, 190, 160]], [-33, [150, 120, 95]], [-28, [200, 180, 150]],
    [-22, [225, 205, 170]], [-19, [160, 105, 75]], [-12, [150, 95, 65]], [-7, [168, 118, 84]], [-4, [232, 215, 180]], [4, [235, 218, 182]], [7, [232, 213, 178]],
    [8, [165, 105, 74]], [14, [150, 95, 65]], [17, [172, 118, 82]], [20, [222, 203, 168]], [24, [212, 192, 158]], [27, [150, 125, 100]], [31, [200, 180, 150]],
    [36, [205, 185, 155]], [40, [150, 125, 100]], [45, [165, 145, 120]], [60, [160, 145, 125]], [90, [145, 135, 120]]];
  function bandColor(lat) {
    for (let i = 1; i < BANDS.length; i++) {
      if (lat <= BANDS[i][0]) {
        const a = BANDS[i - 1], b = BANDS[i], f = (lat - a[0]) / (b[0] - a[0]);
        return [a[1][0] + f * (b[1][0] - a[1][0]), a[1][1] + f * (b[1][1] - a[1][1]), a[1][2] + f * (b[1][2] - a[1][2])];
      }
    }
    return BANDS[BANDS.length - 1][1];
  }

  // Render Jupiter once, pole up / equator horizontal, for sub-Earth latitude B (deg)
  function makeTexture(B, sx, sy) {
    const T = 512, c = document.createElement('canvas'); c.width = c.height = T;
    const g = c.getContext('2d'), img = g.createImageData(T, T), d = img.data;
    const half = T / 2 - 2, rp = E.RP / E.RE, rr = 1 / (rp * rp);
    const sB = Math.sin(B * Math.PI / 180), cB = Math.cos(B * Math.PI / 180);
    const A_ = cB * cB + sB * sB * rr, k = rr - 1, sz = Math.sqrt(Math.max(0, 1 - sx * sx - sy * sy));
    for (let py = 0; py < T; py++) {
      const ys = -(py + 0.5 - T / 2) / half;
      for (let px = 0; px < T; px++) {
        const x = (px + 0.5 - T / 2) / half;
        const C = ys * ys * (sB * sB + cB * cB * rr) - (1 - x * x);
        const Bq = ys * sB * cB * k;
        const disc = Bq * Bq - A_ * C;
        if (disc < 0) continue;
        const t = (-Bq + Math.sqrt(disc)) / A_;
        const X0 = x, Y0 = -ys * sB + t * cB, Z0 = ys * cB + t * sB;
        const nz0 = Z0 * rr, nl = Math.sqrt(X0 * X0 + Y0 * Y0 + nz0 * nz0);
        const n0 = X0 / nl, n1 = Y0 / nl, n2 = nz0 / nl;
        const mu = Math.max(0, n1 * cB + n2 * sB);
        const lat = Math.atan2(nz0, Math.hypot(X0, Y0)) * 180 / Math.PI;
        const lon = Math.atan2(X0, Y0);
        const col = bandColor(lat);
        const pert = 1 + 0.05 * Math.sin(6 * lon + 9 * Math.sin(lat * 0.11)) + 0.03 * Math.sin(17 * lon - 0.4 * lat);
        const light = n0 * sx + (-n1 * sB + n2 * cB) * sy + mu * sz;
        const term = Math.min(1, Math.max(0.12, (light + 0.03) / 0.14));
        const I = (0.16 + 0.84 * Math.pow(mu, 0.55)) * term * pert;
        const o = (py * T + px) * 4;
        d[o] = Math.min(255, col[0] * I); d[o + 1] = Math.min(255, col[1] * I); d[o + 2] = Math.min(255, col[2] * I); d[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return { canvas: c, T, half };
  }

  function orientation(sc) {
    const U = S.mount === 'altaz' && sc.zenith ? sc.zenith : [0, 1];
    const ux = U[0], uy = U[1];
    let mx, my;
    if (S.optics === 'atlas') { mx = [-uy, ux]; my = [ux, uy]; }
    else if (S.optics === 'newton') { mx = [uy, -ux]; my = [-ux, -uy]; }
    else { mx = [uy, -ux]; my = [ux, uy]; }
    if (S.flipH) mx = [-mx[0], -mx[1]];
    if (S.flipV) my = [-my[0], -my[1]];
    return { mx, my };
  }
  function describeView() {
    const up = S.mount === 'altaz' ? 'zenith' : 'N';
    const o = S.optics === 'atlas' ? 'Sky chart' : S.optics === 'newton' ? 'Newtonian' : 'Refractor + diagonal';
    let t = o + ' &middot; ' + (S.mount === 'altaz' ? 'alt-az (zenith up)' : 'equatorial (north up)');
    if (S.flipH || S.flipV) t += ' &middot; extra flip ' + (S.flipH ? '&harr;' : '') + (S.flipV ? '&varr;' : '');
    return t;
  }

  function drawViewer() {
    if ($('#viewer').hidden || !V.x) return;
    const wrap = cv.parentElement, dpr = window.devicePixelRatio || 1;
    const W = Math.max(200, Math.round(wrap.clientWidth * dpr)), H = Math.max(200, Math.round(wrap.clientHeight * dpr));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    V.t = Math.max(V.tMin, Math.min(V.tMax, V.t));
    $('#vSlider').value = Math.round((V.t - V.tMin) / 1000);
    const sc = E.sceneAt(V.t, site);
    const { mx, my } = orientation(sc);
    const zoomRE = +S.zoom, scale = (Math.min(W, H) / 2) / (zoomRE * E.RE);
    const cx = W / 2, cy = H / 2;
    const P = (pE, pN) => [cx + scale * (mx[0] * pE + mx[1] * pN), cy - scale * (my[0] * pE + my[1] * pN)];

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#04060c'; ctx.fillRect(0, 0, W, H);

    // limb polygon (also used for clipping)
    const q = [sc.pole[1], -sc.pole[0]], w = sc.pole;
    const limb = [];
    for (let i = 0; i < 180; i++) {
      const th = (i / 180) * 2 * Math.PI, u = sc.a * Math.cos(th), v = sc.b * Math.sin(th);
      limb.push(P(u * q[0] + v * w[0], u * q[1] + v * w[1]));
    }
    const limbPath = () => { ctx.beginPath(); limb.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); };

    const drawMoon = (m, ghost) => {
      const [X, Y] = P(m.x, m.y), r = Math.max(2.5 * dpr, m.r * scale);
      ctx.beginPath(); ctx.arc(X, Y, r, 0, 2 * Math.PI);
      if (ghost) { ctx.setLineDash([3 * dpr, 3 * dpr]); ctx.strokeStyle = MOON_COL[m.i]; ctx.lineWidth = 1.2 * dpr; ctx.stroke(); ctx.setLineDash([]); }
      else if (m.eclipsed) { ctx.fillStyle = '#1c1c20'; ctx.fill(); ctx.strokeStyle = '#5a5a66'; ctx.lineWidth = 1 * dpr; ctx.stroke(); }
      else { ctx.fillStyle = MOON_COL[m.i]; ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 1 * dpr; ctx.stroke(); }
      if (S.labels) {
        ctx.font = `${12 * dpr}px system-ui, sans-serif`; ctx.fillStyle = MOON_COL[m.i]; ctx.textBaseline = 'alphabetic';
        ctx.fillText(m.sym + (m.eclipsed ? ' (eclipsed)' : m.hidden ? ' (behind)' : ''), X + r + 3 * dpr, Y - r - 2 * dpr);
      }
    };

    // moons behind the planet first
    sc.moons.filter((m) => m.z <= 0).forEach((m) => drawMoon(m, false));

    // planet
    const sunE = sc.sunSky[0], sunN = sc.sunSky[1];
    const sx = sunE * q[0] + sunN * q[1], sy = sunE * w[0] + sunN * w[1];
    const key = [Math.round(sc.B * 20), Math.round(sx * 300), Math.round(sy * 300)].join('|');
    if (!V.tex || V.texKey !== key) { V.tex = makeTexture(sc.B, sx, sy); V.texKey = key; }
    const kpp = E.RE / V.tex.half;
    const Sq = [scale * (mx[0] * q[0] + mx[1] * q[1]), -scale * (my[0] * q[0] + my[1] * q[1])];
    const Sw = [scale * (mx[0] * w[0] + mx[1] * w[1]), -scale * (my[0] * w[0] + my[1] * w[1])];
    ctx.save();
    ctx.setTransform(kpp * Sq[0], kpp * Sq[1], -kpp * Sw[0], -kpp * Sw[1], cx, cy);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(V.tex.canvas, -V.tex.T / 2, -V.tex.T / 2);
    ctx.restore();

    // shadows (clipped to the disk)
    ctx.save(); limbPath(); ctx.clip();
    sc.moons.forEach((m) => {
      if (!m.shadow || m.shadow.length < 3) return;
      ctx.beginPath(); m.shadow.forEach((p, i) => { const s = P(p[0], p[1]); i ? ctx.lineTo(s[0], s[1]) : ctx.moveTo(s[0], s[1]); }); ctx.closePath();
      ctx.fillStyle = 'rgba(4,3,3,0.9)'; ctx.fill();
      ctx.lineWidth = 2.2 * dpr; ctx.strokeStyle = 'rgba(4,3,3,0.3)'; ctx.stroke();
      if (S.labels) {
        const c = m.shadow.reduce((a, p) => [a[0] + p[0] / m.shadow.length, a[1] + p[1] / m.shadow.length], [0, 0]);
        const s = P(c[0], c[1]);
        ctx.font = `${11 * dpr}px system-ui, sans-serif`; ctx.fillStyle = MOON_COL[m.i]; ctx.fillText(m.sym, s[0] + 6 * dpr, s[1] - 6 * dpr);
      }
    });
    ctx.restore();
    ctx.save(); limbPath(); ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1 * dpr; ctx.stroke(); ctx.restore();

    // moons in front, and ghost rings for hidden ones
    sc.moons.filter((m) => m.z > 0).forEach((m) => drawMoon(m, false));
    sc.moons.filter((m) => m.z <= 0 && m.hidden).forEach((m) => drawMoon(m, true));

    // compass
    const cxC = 44 * dpr, cyC = H - 44 * dpr, Lc = 28 * dpr;
    const dirOf = (e, n) => { const dx = mx[0] * e + mx[1] * n, dy = -(my[0] * e + my[1] * n), l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
    const arrow = (d, label, col) => {
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.6 * dpr;
      ctx.beginPath(); ctx.moveTo(cxC, cyC); ctx.lineTo(cxC + d[0] * Lc, cyC + d[1] * Lc); ctx.stroke();
      ctx.font = `bold ${12 * dpr}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, cxC + d[0] * (Lc + 10 * dpr), cyC + d[1] * (Lc + 10 * dpr));
    };
    arrow(dirOf(0, 1), 'N', '#6aa8ff'); arrow(dirOf(1, 0), 'E', '#f0b45a');
    if (S.mount === 'altaz' && sc.zenith) arrow(dirOf(sc.zenith[0], sc.zenith[1]), 'Z', '#7fe0a0');
    ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
    ctx.font = `${11 * dpr}px system-ui, sans-serif`; ctx.fillStyle = 'rgba(223,230,247,.65)';
    ctx.fillText(Math.round(sc.jAngDiam * 10) / 10 + '″ disk', W - 82 * dpr, H - 10 * dpr);

    updateInfo(sc);
  }

  function moonStatus(m) {
    const p = [];
    if (m.hidden) p.push('behind Jupiter'); else if (m.behind) p.push('at the limb, behind');
    if (m.inFront) p.push(m.flags & E.TR_FULL ? 'in front of the disk' : 'at the limb, in front');
    if (m.eclipsed) p.push("in Jupiter's shadow");
    if (m.shadowOnDisk) p.push(m.shadowFull ? 'shadow on the disk' : 'shadow at the limb');
    return p.length ? p.join('; ') : '<span style="color:var(--dim)">clear of the disk</span>';
  }

  function updateInfo(sc) {
    const e = V.x.e;
    $('#vTime').innerHTML = `<b>${hms(V.t)}</b> ${S.utc ? 'UT' : S.tz.split('/').pop().replace(/_/g, ' ')} &nbsp;&middot;&nbsp; ${hms(V.t, 'UTC')} UT<br><span class="hint">${describeView()}</span>`;
    // contacts
    const near = V.contacts.reduce((b, c, i) => (Math.abs(c.t - V.t) < Math.abs((V.contacts[b] || c).t - V.t) ? i : b), 0);
    $('#vContacts').innerHTML = V.contacts.map((c, i) => `<li data-t="${c.t}" class="${Math.abs(c.t - V.t) < 45000 ? 'now' : ''}"><span>${c.label}</span><span>${hms(c.t).slice(0, 8)}</span></li>`).join('');
    // moons table
    $('#vMoons').innerHTML = sc.moons.map((m) => {
      const xr = m.x / E.RE, yr = m.y / E.RE;
      return `<tr><td><span class="mchip m${m.i}">${m.sym}</span>${m.name}</td><td>${moonStatus(m)}</td><td class="num" style="color:var(--dim)">${Math.abs(xr).toFixed(1)} Rj ${xr >= 0 ? 'E' : 'W'}, ${Math.abs(yr).toFixed(1)} ${yr >= 0 ? 'N' : 'S'}</td></tr>`;
    }).join('');
    const o = sc.obs;
    $('#vSky').innerHTML = o
      ? `Jupiter <b>${o.jAlt.toFixed(0)}&deg;</b> ${compass(o.jAz)} (az ${o.jAz.toFixed(0)}&deg;) &middot; Sun <b>${o.sAlt.toFixed(0)}&deg;</b><br>`
        + `Earth's Moon ${o.mSep.toFixed(0)}&deg; away, ${o.mAlt >= 0 ? 'up at ' + o.mAlt.toFixed(0) + '&deg;' : 'below the horizon'}, ${Math.round(o.mIllum * 100)}% lit<br>`
        + `Jupiter ${sc.jAngDiam.toFixed(1)}&Prime; across, tilt towards Earth ${sc.B.toFixed(1)}&deg;, phase angle ${sc.phase.toFixed(1)}&deg;`
      : '';
    const vis = V.x.v;
    $('#vNote').textContent = (e.type === 'shadow' || e.type === 'transit' || e.type === 'multi') && vis && !vis.whole && vis.from != null
      ? `From your location the event is observable between ${hm(vis.from)} and ${hm(vis.to)} (${dur((vis.to - vis.from) / MIN)}).` : '';
  }

  // ---------------------------------------------------------------- boot
  function boot() {
    initUI();
    makeSite();
    if (site) run();
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  window.__jov = { get shown() { return shown; }, openViewer, run, S, V };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
