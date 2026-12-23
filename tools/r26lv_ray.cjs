const puppeteer = require('/tmp/pw/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const lv = process.argv[2];
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage(); await page.setViewport({ width: 844, height: 390 });
  await page.goto('http://localhost:8726/?q=low&nointro&level=' + lv, { waitUntil: 'load' });
  await page.waitForFunction('window.VCAM && window.VCAM.ready', { timeout: 120000 });
  await page.click('#bPlay'); await page.waitForFunction('window.VCAM.P', { timeout: 60000 }); await sleep(3000);
  const pts = JSON.parse(process.argv[3]);
  const out = await page.evaluate((pts) => {
    const T = VCAM.THREE, G = VCAM.G; G.scene.updateMatrixWorld(true);
    const res = [];
    for (const [x, z, lx, lz] of pts) {
      const o = new T.Vector3(x, 1.62, z); const d = new T.Vector3(lx - x, 0, lz - z).normalize();
      const rc = new T.Raycaster(o, d, 0.01, 60);
      const hits = rc.intersectObjects(G.scene.children, true).filter((h) => h.object.isMesh && h.object.visible).slice(0, 4).map((h) => { const m = h.object; const bb = new T.Box3().setFromObject(m); return { d: +h.distance.toFixed(2), type: m.geometry.type, mat: m.material.type, col: m.material.color && m.material.color.getHexString(), op: m.material.opacity, bb: [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z].map((v) => +v.toFixed(1)) }; });
      res.push({ from: [x, z], hits });
    }
    return res;
  }, pts);
  console.log(JSON.stringify(out, null, 0));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
