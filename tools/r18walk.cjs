// walkability: straight-line paths through the store must not hit the collision boxes (player radius 0.3); spawn spots must be free.
const puppeteer = require('/tmp/pw/node_modules/puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage(); await p.setViewport({ width: 844, height: 390 }); await p.goto(process.env.BASE + '?q=low');
  await p.waitForFunction('window.VCAM && VCAM.ready', { timeout: 120000, polling: 500 });
  await p.evaluate('VCAM.start()'); await new Promise((r) => setTimeout(r, 3000));
  const res = await p.evaluate(async () => {
    const st = await import('./src/state.js'); const out = { bad: [] };
    const free = (x, z, r) => !st.blocked(x, z, r);
    const seg = (a, b, r) => { let n = 0; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let t = 0; t <= 1.0001; t += 0.5 / L) { if (!free(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, r)) n++; } return n; };
    const spots = { rob: [[-1.1, -1.5], [2.3, 1.8], [6.8, -4.6], [-8.3, -1.6], [7.8, 2.6], [5, -7.3], [-4.5, -7.3]], hos: [[5.2, -4.0], [-8.6, 2.3]] };
    for (const k in spots) for (const s of spots[k]) if (!free(s[0], s[1], 0.3)) out.bad.push(k + ' spawn blocked ' + s);
    const paths = { 'entrance->aisle1': [[0, 5.4], [-1.1, 2.9], [-1.1, -3.6]], 'entrance->aisle2': [[0, 5.4], [2.3, 2.9], [2.3, -3.6]], 'entrance->aisle3': [[0, 5.4], [5.7, 3.0], [5.7, -3.6]], 'entrance->counter': [[0, 5.4], [-5.2, 3.0], [-5.2, -1.5]], 'entrance->cooler': [[0, 5.4], [8.0, 4.4], [8.0, -4.6]], 'store->backroom door': [[0, 5.4], [0, -4.5], [0, -5.4]], 'aisle1 -> aisle2 north': [[-1.1, -4.2], [2.3, -4.2], [5.7, -4.2]], 'west corridor': [[-5.2, -1.5], [-5.2, -4.4], [-8.0, -3.0]], 'clerk area': [[-5.2, -1.4], [-8.5, -1.4], [-8.5, 2.3]], 'north wall walk': [[-1.5, -4.3], [6.0, -4.3]] };
    for (const k in paths) { const P = paths[k]; let n = 0; for (let i = 0; i + 1 < P.length; i++) n += seg(P[i], P[i + 1], 0.3); out[k] = n === 0 ? 'clear' : 'BLOCKED x' + n; if (n) out.bad.push(k); }
    out.boxes = st.G.boxes.length; return out;
  });
  console.log(JSON.stringify(res, null, 1)); await b.close();
})();
