// triangle / mesh breakdown by name. BASE=... node tools/r18stat.cjs
const puppeteer = require('/tmp/pw/node_modules/puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage(); await p.setViewport({ width: 844, height: 390 }); await p.goto(process.env.BASE + '?q=low');
  await p.waitForFunction('window.VCAM && VCAM.ready', { timeout: 120000, polling: 500 });
  await p.evaluate('VCAM.start()'); await new Promise((r) => setTimeout(r, 3000));
  const res = await p.evaluate(() => {
    const o = {}; let tot = 0, nm = 0;
    VCAM.G.scene.traverse((m) => { if (!m.isMesh) return; const g = m.geometry; const t = (g.index ? g.index.count : g.attributes.position.count) / 3 * (m.isInstancedMesh ? m.count : 1); const k = (m.name || (m.parent && m.parent.name) || 'unnamed').slice(0, 26); o[k] = o[k] || { n: 0, t: 0 }; o[k].n++; o[k].t += t; tot += t; nm++; });
    const a = Object.entries(o).sort((x, y) => y[1].t - x[1].t).slice(0, 16).map(([k, v]) => k + ': ' + v.n + ' meshes ' + Math.round(v.t));
    const gd = VCAM.G.gasDetail ? Object.entries(VCAM.G.gasDetail).map(([k, v]) => k + ':' + (v && v.tris ? Math.round(v.tris) : JSON.stringify(v && v.error || v).slice(0, 60))).join(' ') : 'none';
    return { total: Math.round(tot), meshes: nm, top: a, gas: gd };
  });
  console.log(JSON.stringify(res, null, 1)); await b.close();
})();
