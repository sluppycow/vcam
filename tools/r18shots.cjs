// r18 gas station shots / perf. iPhone Safari UA, touch, DPR 3, 844x390, LOW.
// usage: BASE=http://127.0.0.1:8871/index.html node tools/r18shots.cjs OUTPREFIX [shots|perf] [viewfilter]
const puppeteer = require('/tmp/pw/node_modules/puppeteer-core');
const VIEWS = {
  entrance: [0, 8.2, 0, -0.02], doorway: [0, 5.0, 0, -0.05],
  aisle1: [-1.1, 3.0, 0, -0.06], aisle2: [2.3, 3.0, 0, -0.06],
  shelfL: [-1.55, 0.2, 1.5708, -0.12], shelfR: [-0.1, -0.2, -1.5708, -0.22], shelfBag: [-1.75, 1.2, 1.5708, -0.28],
  cooler: [8.0, -0.5, -1.5708, 0.0], coolerClose: [8.5, 0.3, -1.4, -0.05],
  counter: [-4.6, 3.0, 1.2, -0.25], counterBehind: [-8.6, 0.3, -1.45, -0.05], counterFront: [-5.2, 1.5, 1.5708, -0.25],
  ceiling: [0, 1.0, 0, 0.45], floorMat: [0.3, 3.9, 0.2, -0.55],
  pumps: [-1.4, 10.5, 3.3, -0.05], pumpClose: [-3, 13.0, 3.14, -0.1], canopy: [0, 9.0, 2.9, 0.12],
  forecourt: [-9, 10, 4.0, 0.0], backdoor: [-3.5, -5.2, 3.14, -0.05],
  coffee: [-6.6, -2.4, 1.95, -0.15], atm: [-7.0, 5.0, 1.5708, -0.05], posters: [8.0, -1.6, 0.0, 0.12], outsideFront: [9.0, 14.0, -0.33, 0.0], storefront: [-4.0, 11.0, 0.0, 0.05], gondolaEnd: [0.6, 5.0, 0.0, -0.2], coffeeClose: [-8.6, -4.9, 1.5708, -0.28], counterClose: [-5.55, 1.7, 1.5708, -0.5], atmClose: [-8.7, 5.15, 1.5708, -0.1], pumpHose: [0.2, 15.9, 1.5708, -0.2]
};
const STATS = '(()=>{ let meshes=0, tris=0, inst=0; VCAM.G.scene.traverse((o)=>{ if(!o.isMesh||!o.visible) return; meshes++; const g=o.geometry; const t=(g.index?g.index.count:g.attributes.position.count)/3; tris+=t*(o.isInstancedMesh?o.count:1); if(o.isInstancedMesh) inst++; }); const a=window.__dc; return new Promise((ok)=>{ requestAnimationFrame(()=>{ const b=window.__dc; requestAnimationFrame(()=>{ ok({meshes, inst, tris:Math.round(tris), drawsPerFrame: window.__dc-b}); }); }); }); })()';
(async () => {
  const [out, mode = 'shots', filt = ''] = process.argv.slice(2);
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage();
  await p.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1');
  await p.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: +(process.env.DPR || 3) });
  await p.evaluateOnNewDocument(() => { window.__dc = 0; for (const C of [WebGL2RenderingContext, WebGLRenderingContext]) for (const f of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = C.prototype[f]; C.prototype[f] = function () { window.__dc++; return o.apply(this, arguments); }; } });
  const logs = []; p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text()); }); p.on('pageerror', (e) => logs.push('PAGEERR ' + e.message));
  await p.goto(process.env.BASE + '?q=' + (process.env.Q || 'low') + '&touch=1');
  await p.waitForFunction('window.VCAM && VCAM.ready', { timeout: 120000, polling: 500 });
  const ev = (s) => p.evaluate(s); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await ev('VCAM.start()'); await wait(2500); await ev('VCAM.skipIntro()'); await wait(2000);
  await ev('VCAM.P.hp=999; VCAM.G.people.forEach(p => { if (p.kind === "robber") p.fireCd = 1e9; })');
  const fps = async (ms) => ev('new Promise((ok)=>{ let n=0; const t0=performance.now(); const f=()=>{ n++; if(performance.now()-t0<' + ms + ') requestAnimationFrame(f); else ok(+(n/((performance.now()-t0)/1000)).toFixed(2)); }; requestAnimationFrame(f); })');
  if (mode === 'perf') {
    const res = {}; for (const k of ['entrance', 'aisle1', 'shelfBag', 'cooler', 'counter', 'pumps']) { const v = VIEWS[k]; await ev('VCAM.tp(' + v.join(',') + ')'); await wait(1200); res[k] = await fps(3500); const st = await ev(STATS); res[k] += '/' + st.drawsPerFrame + 'dc'; }
    const info = JSON.stringify(await ev(STATS));
    console.log('PERF ' + JSON.stringify(res) + ' ' + info);
  } else {
    for (const [k, v] of Object.entries(VIEWS)) { if (filt && !filt.split(',').includes(k)) continue; await ev('VCAM.tp(' + v.join(',') + ')'); await wait(900); await p.screenshot({ path: out + k + '.png' }); }
    console.log('STATS ' + JSON.stringify(await ev(STATS)));
  }
  console.log('LOGS ' + logs.slice(0, 20).join(' | ')); await b.close();
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
