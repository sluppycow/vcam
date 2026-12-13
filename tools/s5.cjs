module.exports = async ({ p, ev, shot, wait }) => {
  await ev('VCAM.start()'); await wait(3000);
  await ev('VCAM.G.people.forEach(p => { if (p.kind === "robber") p.fireCd = 1e9; }); window.R = VCAM.G.people.filter(p => p.kind === "robber"); R[0].surrender(); R[0].fakeSurrender = false;'); await wait(600);
  await ev('{ const P = VCAM.P; P.pos.set(R[0].pos.x, 0, R[0].pos.z + 1.1); P.yaw = 0; P.pitch = -0.4; }'); await wait(400);
  await p.keyboard.down('KeyF'); for (let i = 0; i < 30 && !(await ev('R[0].cuffed')); i++) await wait(500); await p.keyboard.up('KeyF');
  console.log('cuff', await ev('JSON.stringify({ cuffed: R[0].cuffed, xp: VCAM.G.stats.xp, t: VCAM.G.time })'));
  // shoot R[1] without warning
  await ev('{ const r = R[1]; const c = r.chestPos(); const P = VCAM.P; P.pos.set(c.x, 0, c.z + 3); P.yaw = 0; P.pitch = Math.atan2(c.y - 1.62, 3); VCAM.W.equipT = 0; }'); await wait(800);
  await ev('{ const r = R[1]; const c = r.chestPos(); const P = VCAM.P; P.yaw = Math.atan2(-(c.x-P.pos.x), -(c.z-P.pos.z)); P.pitch = Math.atan2(c.y - 1.62, Math.hypot(c.x-P.pos.x, c.z-P.pos.z)); }');
  for (let i = 0; i < 12 && !(await ev('R[1].dead')); i++) { await ev('VCAM.IN.fire = true; VCAM.IN.firePress = true'); await wait(300); await ev('VCAM.IN.fire = false'); await wait(200); }
  console.log('shoot', await ev('JSON.stringify({ dead: R[1].dead, yelled: R[1].yelledAt, shots: VCAM.G.stats.shots, hits: VCAM.G.stats.hits, xp: VCAM.G.stats.xp })'));
  // knife ambush on R[2]
  await ev('{ const r = R[2]; r.surrender(); r.fakeSurrender = true; const P = VCAM.P; P.pos.set(r.pos.x, 0, r.pos.z + 1.5); P.yaw = 0; }'); for (let i = 0; i < 10 && !(await ev('!!VCAM.G.struggle')); i++) await wait(300);
  console.log('struggle', await ev('!!VCAM.G.struggle'));
  for (let i = 0; i < 12; i++) { await p.keyboard.press('Space'); await wait(80); } await wait(1500);
  console.log('mash', await ev('JSON.stringify({ s: !!VCAM.G.struggle, pdead: VCAM.P.dead, rdead: R[2].dead, xp: VCAM.G.stats.xp, ui: document.getElementById("xpTot").textContent })'));
  // yell stats
  await ev('window.cnt = { s: 0, i: 0, h: 0 }; for (let k = 0; k < 400; k++) { const r = R[3]; r.surrendered = false; r.dead = false; r.hesitate = 0; r.canSeePlayer = () => true; r.pos.copy(VCAM.P.pos).add({x:2,y:0,z:0}); r.surrender = function () { this.surrendered = true; }; r.yelled(VCAM.P); if (r.surrendered) cnt.s++; else if (r.hesitate > 0) cnt.h++; else cnt.i++; }');
  console.log('yellOdds', await ev('JSON.stringify(cnt)'));
};