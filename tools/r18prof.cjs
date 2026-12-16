// toggle groups of the gas detail off one by one and time a view. BASE=... VIEW=x,z,yaw,pitch node tools/r18prof.cjs
const puppeteer = require('/tmp/pw/node_modules/puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage(); await p.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'); await p.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  await p.goto(process.env.BASE + '?q=low&touch=1'); await p.waitForFunction('window.VCAM && VCAM.ready', { timeout: 120000, polling: 500 });
  const ev = (s) => p.evaluate(s); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await ev('VCAM.start()'); await wait(2500); await ev('VCAM.skipIntro()'); await wait(2000); await ev('VCAM.P.hp=999; VCAM.G.people.forEach(p => { if (p.kind === "robber") p.fireCd = 1e9; })');
  const fps = (ms) => ev('new Promise((ok)=>{ let n=0; const t0=performance.now(); const f=()=>{ n++; if(performance.now()-t0<' + ms + ') requestAnimationFrame(f); else ok(+(n/((performance.now()-t0)/1000)).toFixed(2)); }; requestAnimationFrame(f); })');
  await ev('VCAM.tp(' + process.env.VIEW + ')'); await wait(1000);
  const groups = (process.env.GROUPS || 'shelfstock,coolerstock,wallstock,counterstock,shelftags,clips,cooler_,wallunit,counter_,env_,outside_,gas_wear,gas_pool,gas_halo,gas_lens').split(',');
  const setVis = (g, v) => ev('VCAM.G.scene.traverse(m=>{ if(m.name && m.name.indexOf(' + JSON.stringify(g) + ')===0) m.visible=' + v + '; })');
  console.log('all', await fps(3000));
  for (const g of groups) { await setVis(g, false); await wait(300); console.log('hide ' + g, await fps(2500)); await setVis(g, true); }
  console.log('all', await fps(3000)); await b.close();
})();
