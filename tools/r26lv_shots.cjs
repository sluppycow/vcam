const puppeteer = require('/tmp/pw/node_modules/puppeteer-core');
const fs = require('fs');
const OUT = '/workspace/vcam-r26-levels/notes/shots'; fs.mkdirSync(OUT, { recursive: true });
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// shots: name, level, x, z, lookX, lookZ
const SHOTS = {
  motel: [
    ['m-entry', 1.0, 14.5, -4, 0],
    ['m-court', -2.5, 11.0, -8, -4],
    ['m-sign', -6.0, 16.5, -12.6, 17.6],
    ['m-sign2', -19.0, 17.6, -12.6, 17.6],
    ['m-office', -10.2, 9.3, -15, 9.3],
    ['m-r101', -9.9, -7.75, -16, -8.5],
    ['m-r104', -7.15, -5.9, -6.5, -12],
    ['m-r106', 5.25, -6.0, 6.5, -12],
    ['m-ice', 17.6, -3.2, 17.6, -9],
  ],
  bank: [
    ['b-entry', 0, 15.2, 0, 8],
    ['b-vest', 0, 8.6, 0, 2],
    ['b-lobby', 0.5, 6.0, 1, -2],
    ['b-teller', 1.0, 0.6, 1, -3],
    ['b-manager', -10.6, 5.1, -15, 6],
    ['b-corr', 2.6, -8.5, 9, -8.5],
    ['b-ante', 9.9, -11.5, 10, -18],
    ['b-vault', 10.0, -14.6, 10, -19.5],
  ],
};
(async () => {
  const mode = process.argv[2] || 'iphone';
  const lv = process.argv[3] || 'motel';
  const vp = mode === 'iphone' ? { width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1280, height: 720, deviceScaleFactor: 1 };
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage();
  await page.setViewport(vp); if (mode === 'iphone') await page.setUserAgent(UA);
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  await page.goto('http://localhost:8726/?q=low&nointro&level=' + lv + '&look=color', { waitUntil: 'load' });
  await page.waitForFunction('window.VCAM && window.VCAM.ready', { timeout: 120000 });
  await page.evaluate(() => { try { localStorage.setItem('vcam.look', 'color'); } catch (e) {} });
  await page.click('#bPlay');
  await page.waitForFunction('window.VCAM.P', { timeout: 60000 });
  await sleep(11000);
  const info = await page.evaluate(async () => {
    const V = window.VCAM, G = V.G;
    const st = await import('./src/state.js');
    const people = G.people.map((p) => ({ kind: p.kind, x: +p.pos.x.toFixed(2), z: +p.pos.z.toFixed(2), blocked: st.blocked(p.pos.x, p.pos.z, 0.3) }));
    const doors = G.doors.map((d) => ({ name: d.name, x: d.cx, z: d.cz, locked: d.locked, axis: d.axis }));
    return { level: V.level, people, doors, boxes: G.boxes.length, solids: G.solids.length, lights: G.scene.children.filter((c) => c.isLight).length };
  });
  for (const [name, x, z, lx, lz] of SHOTS[lv]) {
    await page.evaluate((x, z, lx, lz) => { const P = VCAM.P; P.pos.x = x; P.pos.z = z; P.yaw = Math.atan2(-(lx - x), -(lz - z)); P.pitch = -0.02; }, x, z, lx, lz);
    await sleep(2200); console.error(name, JSON.stringify(await page.evaluate(() => [VCAM.P.pos.x, VCAM.P.pos.z, VCAM.P.yaw, VCAM.G.camera.position.toArray(), VCAM.G.camera.rotation.toArray().slice(0,3)])));
    await page.screenshot({ path: OUT + '/' + name + '-' + mode + '.jpg', type: 'jpeg', quality: 88 });
  }
  // door tests
  const doorRes = await page.evaluate(() => {
    const G = VCAM.G, P = VCAM.P; const out = [];
    for (const d of G.doors) {
      const n = d.normal();
      const px = d.cx + n.x * 1.0, pz = d.cz + n.z * 1.0;
      const wasLocked = d.locked;
      const r1 = d.open({ x: px, z: pz });
      let r2 = null; if (wasLocked) r2 = d.kick({ x: px, z: pz });
      out.push({ name: d.name, wasLocked, open: r1, kick: r2, state: d.state });
    }
    return out;
  });
  await sleep(1500);
  info.doorRes = doorRes;
  info.errs = errs;
  console.log(JSON.stringify(info));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
