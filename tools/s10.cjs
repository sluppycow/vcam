module.exports = async ({ ev, wait, shot }) => {
  await ev('VCAM.start()'); await wait(3000); await ev('VCAM.P.hp=999; VCAM.W.equipT=0');
  const r = await ev('(()=>{const r=VCAM.G.people.find(q=>q.kind==="robber"&&!q.dead); const f=r.fwd(); VCAM.tp(r.pos.x+f.x*1.3, r.pos.z+f.z*1.3, r.yaw, 0.12); r.stun=99; return r.pos.x.toFixed(1)+","+r.pos.z.toFixed(1)})()');
  console.log('robber', r); await wait(2500); await shot('robber'); console.log('fps', await ev('VCAM.G.fps.toFixed(1)'));
  await ev('VCAM.tp(1.8, 6.5, 0.05, -0.05); VCAM.W.state[VCAM.W.cur].ammo=12; VCAM.W.equipT=0'); await wait(2500); await shot('hands');
  await ev('VCAM.press("reload")'); await wait(1500); console.log('rl', await ev('!!VCAM.W.rl'));
  for (const k of [0.08, 0.17, 0.3, 0.55, 0.85, 0.95]) { await ev('if (VCAM.W.rl) { VCAM.W.rl.t = VCAM.W.rl.dur*' + k + '; VCAM.W.reloadT = 99; }'); await wait(1500); await shot('rl' + k); }
  await ev('if (VCAM.W.rl) { VCAM.W.reloadT = 0.01; }'); await wait(1500); await ev('VCAM.P.pitch=-1.35'); await wait(2000); await shot('down');
  await ev('VCAM.P.pitch=0; VCAM.IN.ads=true'); await wait(2500); await shot('ads');
};
