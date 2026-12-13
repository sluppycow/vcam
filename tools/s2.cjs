module.exports = async ({ p, ev, shot, wait, logs }) => {
  await ev('VCAM.start()'); await wait(4000);
  await ev(String.raw`window.face = (tx, ty, tz, dist, side = 0) => { const P = VCAM.P; const rob = { x: tx, z: tz }; const ang = Math.atan2(VCAM.P.pos.x - tx, VCAM.P.pos.z - tz) + side; const x = tx + Math.sin(ang) * dist, z = tz + Math.cos(ang) * dist; P.pos.set(x, 0, z); const dx = tx - x, dz = tz - z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(ty - 1.62, Math.hypot(dx, dz)); };
  window.rob = (i) => VCAM.G.people.filter((p) => p.kind === 'robber' && !p.dead)[i];`);
  // 1 robber close-up with outline
  await ev('{ const r = rob(0); VCAM.P.pos.set(r.pos.x + 0.01, 0, r.pos.z + 4); face(r.pos.x, 1.3, r.pos.z, 3.6); }'); await wait(1500); await shot('robber');
  console.log('robber', JSON.stringify(await ev('{ const r = rob(0); ({ spotted: r.spotted, mask: r.mask.position.toArray().map(v=>+v.toFixed(2)), head: r.B.head ? r.B.head.getWorldPosition(new r.mask.position.constructor()).toArray().map(v=>+v.toFixed(2)) : null, alert: r.alert }) }')));
  // freeze robbers for mechanic tests
  await ev('VCAM.G.people.forEach(p => { if (p.kind === "robber") { p.fireCd = 1e9; } })');
  // 2 lean at aisle end
  await ev('VCAM.tp(-1.6, 3.4, 0.0, 0)'); await wait(400); const c0 = await ev('VCAM.G.camera.position.toArray()');
  await ev('VCAM.IN.leanR = true'); await wait(900); const c1 = await ev('VCAM.G.camera.position.toArray()'); const roll = await ev('VCAM.G.camera.rotation.z'); await shot('lean'); await ev('VCAM.IN.leanR = false');
  await ev('VCAM.IN.leanL = true'); await wait(900); const c2 = await ev('VCAM.G.camera.position.toArray()'); await ev('VCAM.IN.leanL = false');
  console.log('lean', JSON.stringify({ c0, c1, c2, roll }));
  // lean into wall check: stand next to west wall facing north, lean left
  await ev('VCAM.tp(-9.6, 0, 0, 0)'); await ev('VCAM.IN.leanL = true'); await wait(900); console.log('wallLean camX', await ev('VCAM.G.camera.position.x')); await ev('VCAM.IN.leanL = false');
  // 3 door peek & breach (backroom door at 0,-6)
  await ev('VCAM.tp(0.2, -4.9, 0, -0.05)'); await wait(300); await ev('VCAM.press("use")'); await wait(900); console.log('peek', JSON.stringify((await ev('VCAM.doors()'))[0]), 'prompt', await ev('document.getElementById("prompt").textContent')); await shot('peek');
  await ev('VCAM.press("useUp")'); await ev('VCAM.press("breach")'); await wait(250); await shot('breach'); await wait(800); console.log('breach', JSON.stringify((await ev('VCAM.doors()'))[0]));
  // locked office breach from hallway
  await ev('VCAM.tp(-6.4, -7.4, 0, 0)'); await wait(200); await ev('VCAM.press("use")'); await wait(300); console.log('officeUse', await ev('document.getElementById("warn").textContent')); await ev('VCAM.press("useUp")'); await ev('VCAM.press("breach")'); await wait(900); console.log('office', JSON.stringify((await ev('VCAM.doors()'))[3]));
  // 4 yell then force surrender + cuff
  await ev('{ const r = rob(1); face(r.pos.x, 1.2, r.pos.z, 3); }'); await wait(300); await ev('VCAM.press("yell")'); await wait(600); console.log('yell', await ev('document.getElementById("sub").textContent'), JSON.stringify(await ev('{ const r = rob(1); ({ yelledAt: r.yelledAt, roll: r.lastRoll, surrendered: r.surrendered }) }')));
  await ev('{ const r = rob(1); if (!r.surrendered) r.surrender(); }'); await wait(1600); await ev('{ const r = rob(1); face(r.pos.x, 0.9, r.pos.z, 1.0); }'); await wait(500); await shot('surrender'); console.log('cuffPrompt', await ev('document.getElementById("prompt").textContent'), await ev('document.getElementById("spot").textContent'));
  await ev('VCAM.press("use")'); await wait(1400); await ev('VCAM.press("useUp")'); console.log('cuffed', await ev('VCAM.G.people.filter(p=>p.cuffed).length'), 'xp', await ev('VCAM.G.stats.xp'));
  // 5 shoot a robber
  await ev('{ const r = rob(1); r.yelledAt = false; face(r.pos.x, 1.25, r.pos.z, 3.5); VCAM.W.select(0); }'); await wait(700);
  for (let i = 0; i < 6; i++) { await ev('VCAM.IN.fire = true; VCAM.IN.firePress = true'); await wait(140); await ev('VCAM.IN.fire = false'); await wait(80); if (i === 1) await shot('fire'); }
  await wait(500); console.log('afterShoot', JSON.stringify(await ev('({ dead: VCAM.G.people.filter(p=>p.dead).length, shots: VCAM.G.stats.shots, hits: VCAM.G.stats.hits, xp: VCAM.G.stats.xp })')));
  // 6 hostage
  await ev('{ const h = VCAM.G.people.find(p => p.kind === "hostage"); face(h.pos.x, 0.9, h.pos.z, 1.0, 0); }'); await wait(800); await shot('hostage'); console.log('hostageSpot', await ev('document.getElementById("spot").textContent')); await ev('VCAM.press("use")'); await wait(1300); await ev('VCAM.press("useUp")'); console.log('secured', await ev('VCAM.G.stats.rescued'));
  // 7 sway toggle
  await ev('VCAM.G.settings.sway = false'); await ev('VCAM.tp(0, 3, 0, 0); VCAM.IN.my = 1'); await wait(700); const r1 = await ev('VCAM.G.camera.rotation.z'); await ev('VCAM.IN.my = 0; VCAM.G.settings.sway = true'); console.log('swayOffRoll', r1);
  // 8 pistol ADS + reload states
  await ev('VCAM.W.select(1); VCAM.tp(0.3, 4.5, 0.15, -0.05)'); await wait(700); await ev('VCAM.IN.ads = true'); await wait(600); await shot('pistol_ads'); await ev('VCAM.IN.ads = false');
  await ev('VCAM.P.hitsTaken = 6; VCAM.W.state[VCAM.W.cur].ammo = 2; VCAM.W.reload(VCAM.P)'); console.log('reloadState', await ev('VCAM.W.lastReloadState'));
  await wait(1500); await shot('reload4'); await wait(3000); console.log('ammoAfter', await ev('VCAM.W.state[VCAM.W.cur].ammo'));
  await ev('VCAM.P.hitsTaken = 0; VCAM.G.lastShotAt = VCAM.G.time; VCAM.W.state[VCAM.W.cur].ammo = 2; VCAM.W.reload(VCAM.P)'); console.log('reloadState3', await ev('VCAM.W.lastReloadState')); await wait(2500);
  console.log('fps', await ev('VCAM.G.fps'));
  await ev('VCAM.debrief(true)'); await wait(500); await shot('debrief');
};