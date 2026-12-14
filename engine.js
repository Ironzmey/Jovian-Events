/*
 * Jovian Events engine
 * ---------------------------------------------------------------------------
 * Finds shadow transits, moon transits, occultations, eclipses and multiple
 * shadow transits of Jupiter's Galilean moons, plus observer visibility.
 *
 * Built on astronomy-engine (MIT, Don Cross), which implements the L1.2
 * theory of the Galilean satellites. All geometry is done in the J2000
 * equatorial frame, Jupiter-centred, in kilometres.
 *
 * Works in the browser (global JovEngine, needs global Astronomy) and in
 * Node (require('./engine.js'), needs the astronomy-engine package).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('astronomy-engine'));
  else root.JovEngine = factory(root.Astronomy);
}(typeof self !== 'undefined' ? self : this, function (A) {
  'use strict';

  // ---------------------------------------------------------------- constants
  const AU_KM = 149597870.7;
  const C_AU_DAY = 173.1446326846693;       // speed of light, AU/day
  const J2000_MS = 946728000000;            // 2000-01-01T12:00:00Z
  const DAY_MS = 86400000;
  const D2R = Math.PI / 180;
  const RE = 71492;                          // Jupiter equatorial radius, km (1 bar)
  const RP = 66854;                          // Jupiter polar radius, km
  const K_FLAT = 1 / RP - 1 / RE;
  const SHADOW_SAMPLES_SCAN = 24;            // points on the shadow outline while scanning
  const SHADOW_SAMPLES_DRAW = 72;            // ... and when drawing

  const MOONS = [
    { key: 'io',       name: 'Io',       sym: 'I', radius: 1821.6 },
    { key: 'europa',   name: 'Europa',   sym: 'E', radius: 1560.8 },
    { key: 'ganymede', name: 'Ganymede', sym: 'G', radius: 2634.1 },
    { key: 'callisto', name: 'Callisto', sym: 'C', radius: 2410.3 },
  ];

  // Per-moon state bits
  const SH_ANY = 1, SH_FULL = 2, TR_ANY = 4, TR_FULL = 8,
        OC_ANY = 16, OC_FULL = 32, OC_CTR = 64, EC_CTR = 128,
        EC_PEN = 256, EC_UMB = 512;
  const BITS = [SH_ANY, SH_FULL, TR_ANY, TR_FULL, OC_ANY, OC_FULL, OC_CTR, EC_CTR, EC_PEN, EC_UMB];
  const SUN_RADIUS_KM = 695700;

  // ------------------------------------------------------------- vector maths
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = (a) => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
  const unit = (a) => { const n = len(a); return [a[0] / n, a[1] / n, a[2] / n]; };

  function poleVector(tc) {
    // IAU Jupiter pole, centuries from J2000
    const ra = (268.056595 - 0.006499 * tc) * D2R;
    const de = (64.495303 + 0.002413 * tc) * D2R;
    return [Math.cos(de) * Math.cos(ra), Math.cos(de) * Math.sin(ra), Math.sin(de)];
  }

  // Normalised squared distance for a point (x,y) in the sky plane w.r.t. an
  // ellipse with semi-axes a (along q) and b (along w).
  function ell(x, y, q, w, a, b) {
    const u = (x * q[0] + y * q[1]) / a;
    const v = (x * w[0] + y * w[1]) / b;
    return u * u + v * v;
  }

  // ------------------------------------------------------------- geometry
  /**
   * Full Jupiter-system geometry as seen from Earth at UTC time `ms`.
   * Positions are light-time corrected so the result is what an observer
   * sees at `ms`.
   */
  function geometry(ms) {
    const ut = (ms - J2000_MS) / DAY_MS;
    const time = new A.AstroTime(ut);
    const gv = A.GeoVector(A.Body.Jupiter, time, false);
    const dist = Math.sqrt(gv.x * gv.x + gv.y * gv.y + gv.z * gv.z);
    const tau = time.AddDays(-dist / C_AU_DAY);
    const mo = A.JupiterMoons(tau);
    const hv = A.HelioVector(A.Body.Jupiter, tau);
    const hd = Math.sqrt(hv.x * hv.x + hv.y * hv.y + hv.z * hv.z);

    const e = [-gv.x / dist, -gv.y / dist, -gv.z / dist];   // Jupiter -> Earth
    const s = [-hv.x / hd, -hv.y / hd, -hv.z / hd];         // Jupiter -> Sun
    const P = poleVector(tau.tt / 36525);

    // Sky-plane basis at Jupiter (East, North), depth axis = e (towards Earth)
    const lhat = [-e[0], -e[1], -e[2]];
    const East = unit(cross([0, 0, 1], lhat));
    const North = cross(lhat, East);

    // Silhouette of the oblate planet as seen from Earth
    const sinB = dot(P, e);
    const bk = Math.sqrt(RE * RE * sinB * sinB + RP * RP * (1 - sinB * sinB));
    const pe = dot(P, East), pn = dot(P, North);
    const pl = Math.hypot(pe, pn);
    const wk = [pe / pl, pn / pl];             // apparent pole direction (E,N)
    const qk = [wk[1], -wk[0]];                // apparent equator direction

    // Shadow cylinder / sun-plane basis
    const sinBs = dot(P, s);
    const bs = Math.sqrt(RE * RE * sinBs * sinBs + RP * RP * (1 - sinBs * sinBs));
    const ps = dot(P, s);
    const ws = unit([P[0] - ps * s[0], P[1] - ps * s[1], P[2] - ps * s[2]]);
    const qs = cross(s, ws);

    const mp = [mo.io, mo.europa, mo.ganymede, mo.callisto].map((v) => [v.x * AU_KM, v.y * AU_KM, v.z * AU_KM]);
    const tanSun = SUN_RADIUS_KM / (hd * AU_KM);   // Sun's angular radius as seen from Jupiter

    return { ms, time, tau, dist, e, s, P, East, North, sinB, bk, wk, qk, sinBs, bs, ws, qs, mp, tanSun };
  }

  // Ray (origin c, unit direction d) against Jupiter's spheroid. Returns hit
  // point (or null). `vis` tells whether that point faces the Earth.
  function rayHit(G, c, d) {
    const P = G.P;
    const cp = dot(c, P) * K_FLAT, dp = dot(d, P) * K_FLAT;
    const c0 = c[0] / RE + cp * P[0], c1 = c[1] / RE + cp * P[1], c2 = c[2] / RE + cp * P[2];
    const d0 = d[0] / RE + dp * P[0], d1 = d[1] / RE + dp * P[1], d2 = d[2] / RE + dp * P[2];
    const a = d0 * d0 + d1 * d1 + d2 * d2;
    const b = c0 * d0 + c1 * d1 + c2 * d2;
    const cc = c0 * c0 + c1 * c1 + c2 * c2 - 1;
    const disc = b * b - a * cc;
    if (disc < 0) return null;
    const t = (-b - Math.sqrt(disc)) / a;
    if (t <= 0) return null;
    const h = [c[0] + t * d[0], c[1] + t * d[1], c[2] + t * d[2]];
    // outward normal ~ T(T(h))
    const hp = dot(h, P) * K_FLAT;
    const u0 = h[0] / RE + hp * P[0], u1 = h[1] / RE + hp * P[1], u2 = h[2] / RE + hp * P[2];
    const up = (u0 * P[0] + u1 * P[1] + u2 * P[2]) * K_FLAT;
    const n0 = u0 / RE + up * P[0], n1 = u1 / RE + up * P[1], n2 = u2 / RE + up * P[2];
    const vis = (n0 * G.e[0] + n1 * G.e[1] + n2 * G.e[2]) > 0;
    return { h, vis };
  }

  // Point on the shadow outline of moon i at angle th (radians)
  function outlinePoint(G, i, th) {
    const m = G.mp[i], r = MOONS[i].radius, c = Math.cos(th) * r, sn = Math.sin(th) * r;
    return [m[0] + c * G.qs[0] + sn * G.ws[0], m[1] + c * G.qs[1] + sn * G.ws[1], m[2] + c * G.qs[2] + sn * G.ws[2]];
  }
  const NEG_S = (G) => [-G.s[0], -G.s[1], -G.s[2]];

  function shadowVisibleAt(G, i, th, dir) {
    const r = rayHit(G, outlinePoint(G, i, th), dir);
    return r && r.vis ? r : null;
  }

  function shadowCount(G, i, N) {
    const dir = NEG_S(G);
    let cnt = 0;
    for (let k = 0; k < N; k++) {
      if (shadowVisibleAt(G, i, (2 * Math.PI * k) / N, dir)) cnt++;
    }
    return cnt;
  }

  // Bit flags for moon i (see SH_ANY ... EC_CTR)
  function moonFlags(G, i, N) {
    const m = G.mp[i], r = MOONS[i].radius;
    const sx = dot(m, G.East), sy = dot(m, G.North), z = dot(m, G.e);
    let f = 0;
    const fo = ell(sx, sy, G.qk, G.wk, RE + r, G.bk + r);
    if (fo <= 1) {
      const fi = ell(sx, sy, G.qk, G.wk, RE - r, G.bk - r);
      if (z > 0) {
        f |= TR_ANY; if (fi <= 1) f |= TR_FULL;
      } else {
        f |= OC_ANY; if (fi <= 1) f |= OC_FULL;
        if (ell(sx, sy, G.qk, G.wk, RE, G.bk) <= 1) f |= OC_CTR;
      }
    }
    const ds = dot(m, G.s), u = dot(m, G.qs), v = dot(m, G.ws);
    if (ds < 0) {
      // Jupiter's shadow: EC_CTR = moon centre inside the geometric (half-light) shadow;
      // EC_PEN = moon's disk touches the penumbra; EC_UMB = moon's disk entirely in umbra.
      if ((u * u) / (RE * RE) + (v * v) / (G.bs * G.bs) <= 1) f |= EC_CTR;
      const w = -ds * G.tanSun;
      const pa = RE + w + r, pb = G.bs + w + r;
      if ((u * u) / (pa * pa) + (v * v) / (pb * pb) <= 1) {
        f |= EC_PEN;
        const ua = RE - w - r, ub = G.bs - w - r;
        if (ua > 0 && (u * u) / (ua * ua) + (v * v) / (ub * ub) <= 1) f |= EC_UMB;
      }
    } else {
      const a = RE + r, b = G.bs + r;
      if ((u * u) / (a * a) + (v * v) / (b * b) <= 1) {
        const cnt = shadowCount(G, i, N);
        if (cnt > 0) f |= SH_ANY;
        if (cnt === N) f |= SH_FULL;
      }
    }
    return f;
  }

  function flagsAt(ms) {
    const G = geometry(ms);
    return [0, 1, 2, 3].map((i) => moonFlags(G, i, SHADOW_SAMPLES_SCAN));
  }

  // --------------------------------------------------------------- scanning
  const tick = () => new Promise((r) => setTimeout(r, 0));

  /**
   * Scan [startMs, endMs] for all Jupiter-moon phenomena. Observer
   * independent. Resolves to a list of events (see assemble()).
   */
  async function findEvents(startMs, endMs, opts) {
    opts = opts || {};
    const step = (opts.stepMin || 5) * 60000;
    const pad = 12 * 3600000;
    const t0 = startMs - pad, t1 = endMs + pad;
    const onProgress = opts.onProgress || (() => {});
    const cancelled = opts.isCancelled || (() => false);

    const iv = [0, 1, 2, 3].map(() => BITS.map(() => []));     // finished intervals
    const open = [0, 1, 2, 3].map(() => BITS.map(() => undefined));

    let tPrev = t0;
    let fPrev = flagsAt(t0);
    for (let i = 0; i < 4; i++) BITS.forEach((b, k) => { if (fPrev[i] & b) open[i][k] = -Infinity; });

    let n = 0;
    const total = (t1 - t0) / step;
    for (let t = t0 + step; ; t += step) {
      const tc = Math.min(t, t1);
      const f = flagsAt(tc);
      for (let i = 0; i < 4; i++) {
        const diff = f[i] ^ fPrev[i];
        if (!diff) continue;
        BITS.forEach((b, k) => {
          if (!(diff & b)) return;
          const nowOn = (f[i] & b) !== 0;
          const tr = bisect(tPrev, tc, i, b, nowOn);
          if (nowOn) open[i][k] = tr;
          else { iv[i][k].push([open[i][k] === undefined ? -Infinity : open[i][k], tr]); open[i][k] = undefined; }
        });
      }
      fPrev = f; tPrev = tc;
      if (++n % 400 === 0) {
        if (cancelled()) throw new Error('cancelled');
        onProgress(Math.min(1, (tc - t0) / (t1 - t0)));
        await tick();
      }
      if (tc >= t1) break;
    }
    for (let i = 0; i < 4; i++) BITS.forEach((b, k) => { if (open[i][k] !== undefined) iv[i][k].push([open[i][k], Infinity]); });
    onProgress(1);
    return assemble(iv, startMs, endMs, total);
  }

  function bisect(a, b, i, bit, targetState) {
    // state at a is !targetState, at b is targetState
    let lo = a, hi = b;
    for (let it = 0; it < 15; it++) {
      const mid = (lo + hi) / 2;
      const st = (moonFlags(geometry(mid), i, SHADOW_SAMPLES_SCAN) & bit) !== 0;
      if (st === targetState) hi = mid; else lo = mid;
    }
    return (lo + hi) / 2;
  }

  // ------------------------------------------------------------ event assembly
  const K = { SH_ANY: 0, SH_FULL: 1, TR_ANY: 2, TR_FULL: 3, OC_ANY: 4, OC_FULL: 5, OC_CTR: 6, EC_CTR: 7, EC_PEN: 8, EC_UMB: 9 };
  const fin = (x) => Number.isFinite(x);

  function assemble(iv, startMs, endMs) {
    const ev = [];
    const within = (a, b) => b >= startMs && a <= endMs;

    for (let i = 0; i < 4; i++) {
      // Shadow transits and moon transits: windows with four contacts
      [[K.SH_ANY, K.SH_FULL, 'shadow'], [K.TR_ANY, K.TR_FULL, 'transit']].forEach(([ka, kf, type]) => {
        iv[i][ka].forEach(([c1, c4]) => {
          if (!fin(c1) || !fin(c4) || !within(c1, c4)) return;
          let c2 = null, c3 = null;
          iv[i][kf].forEach(([a, b]) => { if (a >= c1 && b <= c4 && fin(a) && fin(b)) { if (c2 === null || (b - a) > (c3 - c2)) { c2 = a; c3 = b; } } });
          ev.push({ type, moons: [i], tStart: c1, tEnd: c4, tMid: (c1 + c4) / 2, c: [c1, c2, c3, c4],
                    full: c2 === null ? null : [c2, c3] });
        });
      });

      // Occultations: disappearance (D) and reappearance (R) at limb crossing
      iv[i][K.OC_CTR].forEach(([d, r]) => {
        if (!fin(d) || !fin(r)) return;
        let c1 = null, c4 = null, c2 = null, c3 = null;
        iv[i][K.OC_ANY].forEach(([a, b]) => { if (a <= d && b >= r) { c1 = a; c4 = b; } });
        iv[i][K.OC_FULL].forEach(([a, b]) => { if (a <= r && b >= d && fin(a) && fin(b)) { c2 = a; c3 = b; } });
        const hidden = c2 !== null && c3 !== null;
        if (within(d, d)) ev.push({ type: 'occ', kind: 'D', moons: [i], tStart: c1 === null ? d : c1, tEnd: hidden ? c2 : d, tMid: d, c: [c1, c2, null, null], hiddenFrom: hidden ? c2 : null, hiddenTo: hidden ? c3 : null, partner: r });
        if (within(r, r)) ev.push({ type: 'occ', kind: 'R', moons: [i], tStart: hidden ? c3 : r, tEnd: c4 === null ? r : c4, tMid: r, c: [null, null, c3, c4], hiddenFrom: hidden ? c2 : null, hiddenTo: hidden ? c3 : null, partner: d });
      });

      // Eclipses by Jupiter's shadow: disappearance / reappearance
      // tMid = moon centre crosses the half-light shadow edge; tStart/tEnd bracket the fade
      // (penumbra first touched ... moon completely in umbra, and the reverse for R).
      iv[i][K.EC_CTR].forEach(([d, r]) => {
        if (!fin(d) || !fin(r)) return;
        let p1 = d, p4 = r, u2 = d, u3 = r;
        iv[i][K.EC_PEN].forEach(([a, b]) => { if (a <= d && b >= r && fin(a) && fin(b)) { p1 = a; p4 = b; } });
        iv[i][K.EC_UMB].forEach(([a, b]) => { if (a >= d && b <= r && fin(a) && fin(b)) { u2 = a; u3 = b; } });
        if (within(d, d)) ev.push({ type: 'ecl', kind: 'D', moons: [i], tStart: p1, tEnd: u2, tMid: d, c: [p1, u2], partner: r });
        if (within(r, r)) ev.push({ type: 'ecl', kind: 'R', moons: [i], tStart: u3, tEnd: p4, tMid: r, c: [u3, p4], partner: d });
      });
    }

    // Multiple shadow transits: moments when >=2 shadows are each FULLY on the disk
    const edges = [];
    for (let i = 0; i < 4; i++) iv[i][K.SH_FULL].forEach(([a, b]) => { if (fin(a) && fin(b)) { edges.push([a, 1, i]); edges.push([b, -1, i]); } });
    edges.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    const active = new Set();
    const segs = [];
    let last = null;
    edges.forEach(([t, d, i]) => {
      if (last !== null && active.size >= 2 && t > last) segs.push({ a: last, b: t, set: [...active].sort() });
      if (d > 0) active.add(i); else active.delete(i);
      last = t;
    });
    // group touching segments into clusters
    const clusters = [];
    segs.forEach((sg) => {
      const c = clusters[clusters.length - 1];
      if (c && Math.abs(sg.a - c.b) < 1000) { c.segs.push(sg); c.b = sg.b; } else clusters.push({ a: sg.a, b: sg.b, segs: [sg] });
    });
    clusters.forEach((c) => {
      const maxN = Math.max(...c.segs.map((s) => s.set.length));
      const peak = c.segs.filter((s) => s.set.length === maxN).sort((x, y) => (y.b - y.a) - (x.b - x.a))[0];
      if (!within(peak.a, peak.b)) return;
      const union = [...new Set(c.segs.flatMap((s) => s.set))].sort();
      ev.push({ type: 'multi', multiplicity: maxN, moons: peak.set, allMoons: union,
                tStart: peak.a, tEnd: peak.b, tMid: (peak.a + peak.b) / 2, c: [], full: [peak.a, peak.b],
                cluster: [c.a, c.b], parts: c.segs.map((s) => ({ a: s.a, b: s.b, set: s.set })) });
    });

    // For multi events attach each member's own transit window
    ev.sort((x, y) => x.tMid - y.tMid || x.moons[0] - y.moons[0]);
    ev.forEach((e, k) => { e.id = k; });
    return ev;
  }

  // ------------------------------------------------------- observer / sky
  function gastDeg(ms) {
    return A.SiderealTime(new A.AstroTime((ms - J2000_MS) / DAY_MS)) * 15;
  }

  function altAzFromEqd(v, latRad, lstDeg) {
    const L = lstDeg * D2R, cl = Math.cos(L), sl = Math.sin(L);
    const a = v[0] * cl + v[1] * sl, b = -v[0] * sl + v[1] * cl;
    const sp = Math.sin(latRad), cp = Math.cos(latRad);
    const up = cp * a + sp * v[2], north = -sp * a + cp * v[2];
    return { alt: Math.asin(Math.max(-1, Math.min(1, up))) / D2R, az: ((Math.atan2(b, north) / D2R) + 360) % 360 };
  }

  // Bennett/Saemundsson refraction (degrees) for a true altitude (degrees)
  function refraction(h) {
    if (h < -1) return 0;
    return (1.02 / Math.tan((h + 10.3 / (h + 5.11)) * D2R)) / 60;
  }

  class Site {
    constructor(lat, lon, elev) {
      this.lat = lat; this.lon = lon; this.elev = elev || 0;
      this.latRad = lat * D2R;
      this.obs = new A.Observer(lat, lon, this.elev);
      this.cache = { j: new Map(), s: new Map(), m: new Map() };
      this.slot = { j: 30 * 60000, s: 30 * 60000, m: 10 * 60000 };
      this.body = { j: A.Body.Jupiter, s: A.Body.Sun, m: A.Body.Moon };
    }
    _slotVec(which, k) {
      const c = this.cache[which];
      let v = c.get(k);
      if (!v) {
        const t = new A.AstroTime((k * this.slot[which] - J2000_MS) / DAY_MS);
        const q = A.Equator(this.body[which], t, this.obs, true, true).vec;
        v = unit([q.x, q.y, q.z]);
        c.set(k, v);
      }
      return v;
    }
    vec(which, ms) {
      const st = this.slot[which], k = Math.floor(ms / st), f = (ms - k * st) / st;
      const a = this._slotVec(which, k), b = this._slotVec(which, k + 1);
      return unit([a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1]), a[2] + f * (b[2] - a[2])]);
    }
    lst(ms) { return gastDeg(ms) + this.lon; }
    /** Sky information at one instant */
    sample(ms, needIllum) {
      const lst = this.lst(ms);
      const j = this.vec('j', ms), s = this.vec('s', ms), m = this.vec('m', ms);
      const ja = altAzFromEqd(j, this.latRad, lst), sa = altAzFromEqd(s, this.latRad, lst), ma = altAzFromEqd(m, this.latRad, lst);
      const sep = Math.acos(Math.max(-1, Math.min(1, dot(j, m)))) / D2R;
      const out = { jAltTrue: ja.alt, jAlt: ja.alt + refraction(ja.alt), jAz: ja.az, sAlt: sa.alt, mAlt: ma.alt, mSep: sep };
      if (needIllum) out.mIllum = A.Illumination(A.Body.Moon, new A.AstroTime((ms - J2000_MS) / DAY_MS)).phase_fraction;
      return out;
    }
    /** Unit vector (E,N) in Jupiter's sky plane pointing to the zenith */
    zenithSky(ms, G) {
      const lst = this.lst(ms) * D2R, cp = Math.cos(this.latRad);
      const zq = new A.Vector(cp * Math.cos(lst), cp * Math.sin(lst), Math.sin(this.latRad), new A.AstroTime((ms - J2000_MS) / DAY_MS));
      const rot = A.Rotation_EQD_EQJ(zq.t);
      const z = A.RotateVector(rot, zq);
      const zz = [z.x, z.y, z.z];
      const zE = dot(zz, G.East), zN = dot(zz, G.North), l = Math.hypot(zE, zN);
      return [zE / l, zN / l];
    }
  }

  // Sample an event window for observability. Cached on the event.
  const SAMPLE_MIN = 3;
  function sampleEvent(ev, site) {
    const key = site.lat + ',' + site.lon + ',' + site.elev;
    if (ev._skey === key) return ev._samples;
    const a = ev.tStart, b = ev.tEnd;
    const pt = ev.type === 'ecl' || ev.type === 'occ' || (b - a) < 1000;   // judged at one instant
    const times = [];
    if (pt) times.push(ev.tMid);
    else {
      const step = SAMPLE_MIN * 60000;
      for (let t = a; t < b; t += step) times.push(t);
      times.push(b);
    }
    const out = { t: times, jAlt: [], jAz: [], sAlt: [], mAlt: [], mSep: [] };
    times.forEach((t) => {
      const s = site.sample(t, false);
      out.jAlt.push(s.jAlt); out.jAz.push(s.jAz); out.sAlt.push(s.sAlt); out.mAlt.push(s.mAlt); out.mSep.push(s.mSep);
    });
    ev._skey = key; ev._samples = out;
    return out;
  }

  /**
   * Visibility of an event under filters:
   *   minAlt (deg), maxSun (deg), minSep (deg), sepOnlyWhenUp (bool)
   * Returns { visMin, longestMin, whole, from, to, ok(flags) } with times in ms.
   */
  function visibility(ev, site, f) {
    const sm = sampleEvent(ev, site);
    const okAt = (k) => sm.jAlt[k] >= f.minAlt && sm.sAlt[k] <= f.maxSun &&
      (f.minSep <= 0 || (f.sepOnlyWhenUp && sm.mAlt[k] < 0) || sm.mSep[k] >= f.minSep);
    const n = sm.t.length;
    if (n === 1) { const ok = okAt(0); return { visMin: ok ? 1 : 0, longestMin: ok ? 1 : 0, whole: ok, from: ok ? sm.t[0] : null, to: ok ? sm.t[0] : null, point: true }; }
    let best = 0, bestFrom = null, bestTo = null, total = 0, runStart = null, whole = true;
    for (let k = 0; k < n; k++) {
      const ok = okAt(k);
      if (!ok) whole = false;
      if (ok && runStart === null) runStart = k;
      if ((!ok || k === n - 1) && runStart !== null) {
        const endK = ok ? k : k - 1;
        const dur = sm.t[endK] - sm.t[runStart];
        total += dur;
        if (dur >= best) { best = dur; bestFrom = sm.t[runStart]; bestTo = sm.t[endK]; }
        runStart = null;
      }
    }
    return { visMin: total / 60000, longestMin: best / 60000, whole, from: bestFrom, to: bestTo, point: false };
  }

  // ------------------------------------------------------------ viewer scene
  /**
   * Everything the disk viewer needs at time ms. All lengths in km;
   * sky coordinates are (E, N) offsets from Jupiter's centre.
   */
  function sceneAt(ms, site) {
    const G = geometry(ms);
    const dir = NEG_S(G);
    const moons = MOONS.map((M, i) => {
      const m = G.mp[i], r = M.radius;
      const x = dot(m, G.East), y = dot(m, G.North), z = dot(m, G.e);
      const flags = moonFlags(G, i, SHADOW_SAMPLES_DRAW);
      const ds = dot(m, G.s);
      const fo = ell(x, y, G.qk, G.wk, RE + r, G.bk + r);
      const inDiskArea = fo <= 1;
      const o = { i, name: M.name, sym: M.sym, r, x, y, z, flags,
                  inFront: !!(flags & TR_ANY), behind: !!(flags & OC_ANY), hidden: !!(flags & OC_FULL),
                  eclipsed: !!(flags & EC_CTR), shadowOnDisk: !!(flags & SH_ANY), shadowFull: !!(flags & SH_FULL),
                  distRj: Math.hypot(x, y) / RE, inDiskArea, ds };
      o.shadow = (flags & SH_ANY) ? shadowPolygon(G, i, dir) : null;
      return o;
    });
    const jAngDiam = (2 * RE / (G.dist * AU_KM)) / (Math.PI / 180 / 3600);
    const phase = Math.acos(Math.max(-1, Math.min(1, dot(G.e, G.s)))) / D2R;
    const out = {
      ms, moons, a: RE, b: G.bk, pole: G.wk, B: Math.asin(G.sinB) / D2R, jAngDiam, phase,
      dist: G.dist, poleSkyPA: Math.atan2(G.wk[0], G.wk[1]) / D2R,
      // direction of the Sun in the sky plane (E,N): shows which limb is brighter
      sunSky: [dot(G.s, G.East), dot(G.s, G.North)],
      zenith: site ? site.zenithSky(ms, G) : null,
      sinB: G.sinB,
    };
    if (site) out.obs = site.sample(ms, true);
    return out;
  }

  // Visible outline of a moon's shadow on the disk: list of [E,N] points (km)
  function shadowPolygon(G, i, dir) {
    const N = SHADOW_SAMPLES_DRAW;
    const hits = [];
    for (let k = 0; k < N; k++) hits.push(shadowVisibleAt(G, i, (2 * Math.PI * k) / N, dir));
    if (hits.every((h) => !h)) return null;
    const pts = [];
    const toSky = (h) => [dot(h, G.East), dot(h, G.North)];
    for (let k = 0; k < N; k++) {
      const k2 = (k + 1) % N;
      if (hits[k]) pts.push(toSky(hits[k].h));
      if (!!hits[k] !== !!hits[k2]) {
        // refine the boundary between sample k and k2
        let lo = (2 * Math.PI * k) / N, hi = (2 * Math.PI * (k + 1)) / N;
        const loVis = !!hits[k];
        for (let it = 0; it < 14; it++) {
          const mid = (lo + hi) / 2;
          const h = shadowVisibleAt(G, i, mid, dir);
          if (!!h === loVis) lo = mid; else hi = mid;
        }
        const th = loVis ? lo : hi;
        const hb = shadowVisibleAt(G, i, th, dir);
        if (hb) pts.push(toSky(hb.h));
      }
    }
    return pts;
  }

  return {
    MOONS, RE, RP, AU_KM, J2000_MS, DAY_MS,
    geometry, moonFlags, flagsAt, findEvents, Site, sampleEvent, visibility, sceneAt,
    refraction, SH_ANY, SH_FULL, TR_ANY, TR_FULL, OC_ANY, OC_FULL, OC_CTR, EC_CTR,
  };
}));
