// natural-speed intro (no time jumps): shots as the intro clock crosses thresholds, then after it ends
module.exports = async ({ ev, wait, shot }) => {
  await ev('VCAM.start()'); await wait(800); await ev('window.__I = VCAM.G.intro');
  const th = (process.env.TH || '8.2,8.7,9.2').split(',').map(Number); let i = 0, post = 0, tries = 0;
  const info = () => ev('JSON.stringify({t: +__I.t.toFixed(2), done: __I.done, crew: __I.crew && __I.crew.m.position.toArray().map(v=>+v.toFixed(2)), out: __I.crew && __I.crew.out, P: VCAM.P.pos.toArray().map(v=>+v.toFixed(2))})');
  while (tries++ < 900) {
    const s = JSON.parse(await info());
    if (!s.done && i < th.length && s.t >= th[i]) { await shot('nat-' + th[i]); console.log('shot', th[i], JSON.stringify(s)); i++; }
    if (s.done) { await shot('nat-post' + post); console.log('post', post, JSON.stringify(s)); post++; await wait(1500); if (post >= 4) break; }
    else await wait(150);
  }
};
