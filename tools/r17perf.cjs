// avg frame ms over 6 s. env SCEN=play|grab
module.exports = async ({ p, ev, wait }) => {
  await ev('VCAM.start()'); await wait(2500); await ev('VCAM.skipIntro()'); await wait(2500);
  await ev('VCAM.G.people.forEach(p => { if (p.kind === "robber") p.fireCd = 1e9; }); window.R = VCAM.G.people.filter(p => p.kind === "robber"); window.T = R[0];');
  if (process.env.SCEN === 'grab') await ev('{ const r = T; const P = VCAM.P; r.alert = true; P.pos.set(r.pos.x, 0, r.pos.z + 1.4); P.yaw = 0; r.lunge(P); }');
  else await ev('{ const r = T, P = VCAM.P; r.pos.set(P.pos.x - 1, 0, P.pos.z - 3.5); r.yaw = 0; }');
  await wait(2500);
  const ms = await ev('new Promise((res) => { let n = 0, t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 > 6000) res((performance.now() - t0) / n); else requestAnimationFrame(f); }; requestAnimationFrame(f); })');
  console.log('PERF', process.env.SCEN, ms.toFixed(1));
};
