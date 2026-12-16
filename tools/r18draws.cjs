// draw calls per frame at a few views, and how many belong to the r18 gas-detail meshes (by name prefix). BASE=...
const puppeteer = require('/tmp/pw/node_modules/puppeteer-core');
const VIEWS = { entrance: [0, 8.2, 0, -0.02], aisle1: [-1.1, 3.0, 0, -0.06], shelfBag: [-1.75, 1.2, 1.5708, -0.28], cooler: [8.0, -0.5, -1.5708, 0.0], counter: [-4.6, 3.0, 1.2, -0.25], pumps: [-1.4, 10.5, 3.3, -0.05] };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage(); await p.setViewport({ width: 844, height: 390 });
  await p.evaluateOnNewDocument(() => { window.__dc = 0; for (const C of [WebGL2RenderingContext]) for (const f of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = C.prototype[f]; C.prototype[f] = function () { window.__dc++; return o.apply(this, arguments); }; } });
  await p.goto(process.env.BASE + '?q=low'); await p.waitForFunction('window.VCAM && VCAM.ready', { timeout: 120000, polling: 500 });
  const ev = (s) => p.evaluate(s); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await ev('VCAM.start()'); await wait(2500); await ev('VCAM.skipIntro()'); await wait(1500); await ev('VCAM.P.hp=999');
  const dc = () => ev('new Promise((ok)=>{ requestAnimationFrame(()=>{ const a=window.__dc; requestAnimationFrame(()=>{ ok(window.__dc-a); }); }); })');
  for (const [k, v] of Object.entries(VIEWS)) {
    await ev('VCAM.tp(' + v.join(',') + ')'); await wait(1500); const all = await dc();
    await ev('window.__hid=[]; VCAM.G.scene.traverse(m=>{ if(m.isMesh && m.name && /^(shelfstock|coolerstock|wallstock|counterstock|shelftags|clips|cooler_|wallunit|counter_|env_|outside_|gas_)/.test(m.name) && m.visible){ m.visible=false; __hid.push(m);} })'); await wait(400); const base = await dc(); await ev('__hid.forEach(m=>m.visible=true)');
    console.log(k, 'draws', all, 'without r18 meshes', base, '=> r18 share', all - base);
  }
  await b.close();
})();
