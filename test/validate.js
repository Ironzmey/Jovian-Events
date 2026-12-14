// Validation against published event times. Run: node test/validate.js
const E = require('../engine.js');
const fmt = (ms) => ms == null ? '   --   ' : new Date(ms).toISOString().replace('T', ' ').slice(5, 19);
const NAMES = E.MOONS.map((m) => m.name);

(async () => {
  // ---- speed
  let t = Date.UTC(2026, 11, 13);
  const t0 = Date.now();
  for (let i = 0; i < 2000; i++) E.flagsAt(t + i * 300000);
  console.log(`flagsAt: ${((Date.now() - t0) / 2000 * 1000).toFixed(1)} us per step`);

  // ---- 2015-01-24 triple shadow transit
  console.log('\n== 2015-01-24 (S&T: Callisto 3:11-8:00, Io 4:35-6:52, Europa 6:28-9:22, all three 6:28-6:52 UT)');
  let ev = await E.findEvents(Date.UTC(2015, 0, 24), Date.UTC(2015, 0, 25));
  ev.filter((e) => ['shadow', 'multi'].includes(e.type)).forEach((e) => {
    const c = e.c || [];
    console.log(e.type.padEnd(7), e.moons.map((i) => NAMES[i]).join('+').padEnd(22),
      'C1', fmt(c[0]), 'C2', fmt(c[1]), 'C3', fmt(c[2]), 'C4', fmt(c[3]),
      e.type === 'multi' ? `x${e.multiplicity} simult ${fmt(e.tStart)} - ${fmt(e.tEnd)}` : '');
  });

  // ---- Dec 2026
  console.log('\n== 2026-12-08 (Astronomy.com EST: Europa shadow appears 1:15, Io 3:29, Europa leaves 4:09, Io leaves 5:45  => UT +5h)');
  ev = await E.findEvents(Date.UTC(2026, 11, 8), Date.UTC(2026, 11, 9));
  ev.filter((e) => e.type === 'shadow' || e.type === 'multi').forEach((e) => {
    const c = e.c || [];
    console.log(e.type.padEnd(7), e.moons.map((i) => NAMES[i]).join('+').padEnd(10), 'C1', fmt(c[0]), 'C2', fmt(c[1]), 'C3', fmt(c[2]), 'C4', fmt(c[3]));
  });

  // ---- Jan 2026 (UGR table, UT)
  console.log('\n== 2026-01-01..04 (UGR: Europa sh 1 Jan 03:02-05:52; Io occ ends 1 Jan 19:17; Callisto ecl begins 1 Jan 21:15; Callisto occ ends 2 Jan 03:10; Europa ecl begins 2 Jan 21:13; Europa occ ends 3 Jan 00:26; Europa sh ends 4 Jan 19:11)');
  ev = await E.findEvents(Date.UTC(2026, 0, 1), Date.UTC(2026, 0, 5));
  ev.forEach((e) => {
    const nm = e.moons.map((i) => NAMES[i]).join('+');
    if (e.type === 'shadow') console.log('shadow ', nm.padEnd(9), 'C1', fmt(e.c[0]), 'C4', fmt(e.c[3]));
    else if (e.type === 'occ' || e.type === 'ecl') console.log(e.type.padEnd(7), nm.padEnd(9), e.kind, 'mid', fmt(e.tMid), 'start', fmt(e.tStart), 'end', fmt(e.tEnd));
    else if (e.type === 'multi') console.log('MULTI  ', nm, fmt(e.tStart), fmt(e.tEnd));
  });

  // ---- year scan timing
  const t1 = Date.now();
  ev = await E.findEvents(Date.UTC(2026, 11, 13), Date.UTC(2027, 11, 13));
  const dt = (Date.now() - t1) / 1000;
  const cnt = {}; ev.forEach((e) => { cnt[e.type] = (cnt[e.type] || 0) + 1; });
  console.log(`\nOne-year scan: ${dt.toFixed(1)} s, events:`, cnt);
  ev.filter((e) => e.type === 'multi').forEach((e) => console.log('  multi x' + e.multiplicity, e.moons.map((i) => NAMES[i]).join('+'), fmt(e.tStart), '-', fmt(e.tEnd), ((e.tEnd - e.tStart) / 60000).toFixed(0) + ' min'));
})();
