// r17 robber shots. env: KIND=worker|commuter MODE=grab|kneel|stand|all  DIST=csv
module.exports = async ({ p, ev, shot, wait }) => {
  const KIND = process.env.KIND || 'commuter', MODE = process.env.MODE || 'grab';
  await ev('VCAM.start()'); await wait(2500); await ev('VCAM.skipIntro()'); await wait(2000);
  const isC = KIND === 'commuter';
  await ev('VCAM.G.people.forEach(p => { if (p.kind === "robber") p.fireCd = 1e9; }); window.R = VCAM.G.people.filter(p => p.kind === "robber"); window.T = R.find(r => /commuter/.test(r.meshes[0].name) === ' + isC + ') || R[0]; window.face = (d, side = 0, h = 1.62) => { const r = T, P = VCAM.P; const f = r.fwd(); const rt = { x: f.z, z: -f.x }; const ox = f.x * Math.cos(side) + rt.x * Math.sin(side), oz = f.z * Math.cos(side) + rt.z * Math.sin(side); P.pos.set(r.pos.x + ox * d, 0, r.pos.z + oz * d); const hp = r.headPos(); const dx = hp.x - P.pos.x, dz = hp.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(hp.y - h, Math.hypot(dx, dz)); }');
  const ok = await ev('/commuter/.test(T.meshes[0].name) === ' + isC); console.log('FOUND', ok); if (!ok) return;
  const dists = (process.env.DIST || '2.2,3.6').split(',').map(Number);
  if (MODE === 'grab') {
    await ev('{ const r = T; const P = VCAM.P; r.alert = true; P.pos.set(r.pos.x, 0, r.pos.z + 1.4); P.yaw = 0; P.pitch = 0; r.lunge(P); }');
    let i = 0; for (const t of [1200, 1300, 1300]) { await wait(t); await shot('g' + i++); }
  }
  if (MODE === 'kneel') {
    await ev('T.surrender(); T.fakeSurrender = false;'); await wait(2500);
    for (const d of dists) { await ev('face(' + d + ', 0.25)'); await wait(3200); console.log('dbg', d, await ev('JSON.stringify({low: VCAM.G.lowK, dbg: VCAM.G.lowDbg, ads: VCAM.IN.ads, fire: VCAM.IN.fire, sp: VCAM.P.sprinting, rl: VCAM.W.reloadT, eq: VCAM.W.equipT, P: [VCAM.P.pos.x, VCAM.P.pos.z, VCAM.P.yaw, VCAM.P.pitch], R: [T.pos.x, T.pos.z, T.yaw], sur: T.surrendered, cuf: T.cuffed, d: VCAM.P.pos.distanceTo(T.pos)})')); await shot('k' + d); }
    await ev('face(' + dists[0] + ', 0.9, 1.62)'); await wait(600); await shot('kside');
  }
  if (MODE === 'stand') {
    for (const d of dists) { await ev('T.pers = "compliant"; T.state = "idle"; face(' + d + ', 0.15)'); await wait(900); await shot('s' + d); }
  }
};
