const puppeteer = require('/tmp/pw/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const mode = process.argv[2] || 'iphone';
  const vp = mode === 'iphone' ? { width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1280, height: 720 };
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage(); await page.setViewport(vp);
  const errs = []; page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); page.on('pageerror', (e) => errs.push('pageerror ' + e.message));
  const out = { mode };
  // menu + coop overflow on this viewport
  await page.goto('http://localhost:8726/?q=low', { waitUntil: 'load' });
  await page.waitForFunction('window.VCAM && window.VCAM.ready', { timeout: 120000 }); await sleep(1200);
  const ov = (sel) => page.evaluate((sel) => { const b = [...document.querySelectorAll(sel)]; return { n: b.length, minH: Math.min(...b.map((x) => x.getBoundingClientRect().height)), minW: Math.round(Math.min(...b.map((x) => x.getBoundingClientRect().width))), overflowX: document.documentElement.scrollWidth > innerWidth, clipped: b.some((x) => x.scrollWidth > x.clientWidth + 1), off: b.some((x) => { const r = x.getBoundingClientRect(); return r.right > innerWidth || r.left < 0; }) }; }, sel);
  out.menu = await ov('#lvlSel .lv');
  await page.screenshot({ path: '/workspace/vcam-r26-levels/notes/shots/menu-' + mode + '.jpg', type: 'jpeg', quality: 88 });
  await page.click('#bCoop'); await sleep(600); await page.click('#bCoopHost'); await sleep(2500);
  out.coop = await ov('#coopLvls .clv');
  await page.screenshot({ path: '/workspace/vcam-r26-levels/notes/shots/coop-' + mode + '.jpg', type: 'jpeg', quality: 88 });
  for (const lv of ['motel', 'bank']) {
    await page.goto('http://localhost:8726/?q=low&nointro&level=' + lv, { waitUntil: 'load' });
    await page.waitForFunction('window.VCAM && window.VCAM.ready', { timeout: 120000 });
    await page.click('#bPlay'); await page.waitForFunction('window.VCAM.P', { timeout: 60000 }); await sleep(3000);
    const r = await page.evaluate(async () => {
      const G = VCAM.G, P = VCAM.P; const st = await import('./src/state.js'); const LV = await import('./src/levels.js');
      const lvl = LV.getLevel(G.levelId);
      const spawns = (lvl.spawns || []).map((s) => ({ s, blocked: st.blocked(s[0], s[1], 0.3) }));
      // open all doors (breach locked ones until they open)
      const doorRes = G.doors.map((d) => { const n = d.normal(); const p = { x: d.cx + n.x, z: d.cz + n.z }; let res = d.open(p); let kicks = 0; while (d.locked && kicks < 6) { res = d.kick(p); kicks++; } return { name: d.name, res, kicks, open: Math.abs(d.target) > 1.2 }; });
      for (let i = 0; i < 60; i++) for (const d of G.doors) d.update(0.05);
      // grid flood fill from spawn
      const step = 0.25; const X0 = -30, X1 = 30, Z0 = -28, Z1 = 31;
      const nx = Math.round((X1 - X0) / step), nz = Math.round((Z1 - Z0) / step);
      const free = new Uint8Array(nx * nz);
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = X0 + i * step, z = Z0 + j * step; free[i * nz + j] = st.blocked(x, z, 0.3) ? 0 : 1; }
      const idx = (x, z) => Math.round((x - X0) / step) * nz + Math.round((z - Z0) / step);
      const seen = new Uint8Array(nx * nz); const s0 = idx(P.pos.x, P.pos.z); const q = [s0]; seen[s0] = 1;
      while (q.length) { const c = q.pop(); const i = Math.floor(c / nz), j = c % nz; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= nz) continue; const k = a * nz + b; if (!seen[k] && free[k]) { seen[k] = 1; q.push(k); } } }
      const reach = (x, z) => { for (let di = -2; di <= 2; di++) for (let dj = -2; dj <= 2; dj++) { const k = idx(x, z) + di * nz + dj; if (seen[k]) return true; } return false; };
      const people = G.people.map((p) => ({ kind: p.kind, x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2), blocked: st.blocked(p.pos.x, p.pos.z, 0.3), reach: reach(p.pos.x, p.pos.z) }));
      const doors = G.doors.map((d) => ({ name: d.name, reach: reach(d.cx, d.cz) }));
      let freeCount = 0, seenCount = 0; for (let k = 0; k < free.length; k++) { freeCount += free[k]; seenCount += seen[k]; }
      return { spawns, doorRes, people, doors, freeCount, seenCount, counts: { robbers: G.people.filter((p) => p.kind === 'robber').length, hostages: G.people.filter((p) => p.kind === 'hostage').length } };
    });
    out[lv] = r;
  }
  out.errs = errs;
  console.log(JSON.stringify(out));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
