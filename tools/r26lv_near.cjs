const puppeteer = require('/tmp/pw/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const lv = process.argv[2];
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage(); await page.setViewport({ width: 844, height: 390 });
  await page.goto('http://localhost:8726/?q=low&nointro&level=' + lv, { waitUntil: 'load' });
  await page.waitForFunction('window.VCAM && window.VCAM.ready', { timeout: 120000 });
  await page.click('#bPlay'); await page.waitForFunction('window.VCAM.P', { timeout: 60000 }); await sleep(3000);
  const c = JSON.parse(process.argv[3]); const rad = +(process.argv[4] || 6);
  const out = await page.evaluate((c, rad) => {
    const T = VCAM.THREE, G = VCAM.G; G.scene.updateMatrixWorld(true); const res = [];
    G.scene.traverse((m) => { if (!m.isMesh) return; const bb = new T.Box3().setFromObject(m); const ctr = bb.getCenter(new T.Vector3()); if (Math.hypot(ctr.x - c[0], ctr.z - c[1]) > rad) return; const sz = bb.getSize(new T.Vector3());
      res.push([m.geometry.type, m.material.color ? m.material.color.getHexString() : '', 'c', [ctr.x, ctr.y, ctr.z].map((v) => +v.toFixed(2)), 's', [sz.x, sz.y, sz.z].map((v) => +v.toFixed(2)), m.visible ? '' : 'hidden', m.parent === G.scene ? '' : 'child'].join(' ')); });
    return res;
  }, c, rad);
  console.log(out.join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
