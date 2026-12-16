// node tools/r17_studio.cjs OUT_PREFIX 'car:35:12:6.5:1.0,car:90:5:6.5' [base=http://127.0.0.1:8821]  views are kind:az:el:dist[:ty[:lit]]
const puppeteer = require('/tmp/pw/node_modules/puppeteer-core');
(async () => {
  const [out, spec, base = 'http://127.0.0.1:8821'] = process.argv.slice(2);
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage(); await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 1 }); const logs = [];
  p.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); }); p.on('pageerror', (e) => logs.push('PAGEERR ' + e.message));
  await p.goto(base + '/tools/r17_view.html'); await p.waitForFunction('window.ready', { timeout: 30000 });
  for (const s of spec.split(',')) { const [k, ...r] = s.split(':'); const t = await p.evaluate((k, r) => window.setView(k, ...r.map(Number)), k, r); await p.screenshot({ path: out + s.replace(/:/g, '_') + '.png' }); console.log(s, 'tris', t, JSON.stringify(await p.evaluate(() => window.lastBreak))); }
  if (logs.length) console.log(logs.join('\n')); await b.close();
})();
