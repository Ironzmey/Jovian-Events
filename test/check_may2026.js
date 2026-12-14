const E = require('../engine.js');
const fmt = (ms) => ms == null ? '--' : new Date(ms).toISOString().replace('T',' ').slice(5,19);
(async () => {
  const ev = await E.findEvents(Date.UTC(2026,4,15,18), Date.UTC(2026,4,16,12));
  ev.filter(e => e.type==='shadow'||e.type==='multi').forEach(e => {
    const nm = e.moons.map(i=>E.MOONS[i].name).join('+');
    if (e.type==='shadow') {
      const [c1,c2,c3,c4]=e.c;
      console.log('shadow', nm.padEnd(9), 'ingress centre', fmt((c1+c2)/2), ' egress centre', fmt((c3+c4)/2), ' (C1', fmt(c1), 'C4', fmt(c4)+')');
    } else console.log('MULTI ', nm, fmt(e.tStart), '-', fmt(e.tEnd));
  });
  console.log('\nAstronomy.com Sky Today (converted to UT): Ganymede appears 05-16 01:58; Europa appears 03:20; Ganymede ends 05:26; Europa ends 06:12');
})();
