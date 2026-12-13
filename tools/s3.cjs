module.exports = async ({ p, ev, shot, wait, logs }) => {
  const mob = (await ev('document.body.classList.contains("touch")'));
  await ev('VCAM.start()'); await wait(5000);
  await ev('window.face = (tx, ty, tz, dist) => { const P = VCAM.P; const ang = Math.atan2(P.pos.x - tx, P.pos.z - tz); const x = tx + Math.sin(ang) * dist, z = tz + Math.cos(ang) * dist; P.pos.set(x, 0, z); const dx = tx - x, dz = tz - z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(ty - 1.62, Math.hypot(dx, dz)); }; window.rob = (i) => VCAM.G.people.filter((p) => p.kind === "robber" && !p.dead)[i]; VCAM.G.people.forEach(p => { if (p.kind === "robber") p.fireCd = 1e9; });');
  if (!mob) {
    await shot('01-storefront');
    await ev('VCAM.tp(-1.1, 3.6, -0.12, -0.06)'); await wait(600); const c0 = await ev('VCAM.G.camera.position.x');
    await p.keyboard.down('KeyE'); await wait(1500); const c1 = await ev('VCAM.G.camera.position.x'); const roll = await ev('VCAM.G.camera.rotation.z'); await shot('02-lean-aisle'); await p.keyboard.up('KeyE');
    await ev('VCAM.tp(-9.65, 0, 0, 0)'); await wait(300); await p.keyboard.down('KeyQ'); await wait(1200); const wx = await ev('VCAM.G.camera.position.x'); await p.keyboard.up('KeyQ');
    console.log('lean', JSON.stringify({ c0, c1, roll, wallX: wx }));
    await ev('VCAM.tp(0.15, -4.6, 0, -0.03)'); await wait(500); await p.keyboard.press('KeyF'); await wait(1500); console.log('peek', JSON.stringify((await ev('VCAM.doors()'))[0]));
    await p.keyboard.press('KeyB'); await wait(350); await shot('03-backroom-breach'); await wait(1000); console.log('breach', JSON.stringify((await ev('VCAM.doors()'))[0]));
    // yell + cuff
    await ev('{ const r = rob(1); face(r.pos.x, 1.2, r.pos.z, 3); }'); await wait(300); await p.keyboard.press('KeyG'); await wait(800); console.log('yell', JSON.stringify(await ev('{ const r = rob(1); ({ yelledAt: r.yelledAt, roll: r.lastRoll, surrendered: r.surrendered }) }')));
    await ev('{ const r = rob(1); if (!r.surrendered) r.surrender(); r.fakeSurrender = false; }'); await wait(1500); await ev('{ const r = rob(1); face(r.pos.x, 0.9, r.pos.z, 1.2); }'); await wait(500);
    await p.keyboard.down('KeyF'); await wait(3500); await p.keyboard.up('KeyF'); console.log('cuffed', await ev('VCAM.G.people.filter(p=>p.cuffed).length'), 'xp', await ev('VCAM.G.stats.xp'));
    // shoot an unwarned robber
    await ev('{ const r = rob(2); r.yelledAt = false; const c = r.chestPos(); face(c.x, c.y, c.z, 3.0); }'); await wait(1200); await ev('{ const r = rob(2); const c = r.chestPos(); face(c.x, c.y, c.z, 3.0); }'); await wait(200);
    for (let i = 0; i < 8; i++) { await p.mouse.down(); await wait(120); await p.mouse.up(); await wait(120); }
    await wait(800); console.log('shoot', JSON.stringify(await ev('({ dead: VCAM.G.people.filter(p=>p.dead).length, shots: VCAM.G.stats.shots, hits: VCAM.G.stats.hits, xp: VCAM.G.stats.xp, pops: document.getElementById("xpPops").textContent })')));
    // knife ambush (forced) -> mash success
    await ev('{ const r = rob(2); r.surrender(); r.fakeSurrender = true; face(r.pos.x, 1.0, r.pos.z, 2.6); }'); await wait(800); await ev('{ const r = rob(2); face(r.pos.x, 1.0, r.pos.z, 1.6); }'); await wait(800); console.log('struggle', await ev('!!VCAM.G.struggle'));
    await shot('knife'); for (let i = 0; i < 10; i++) { await p.keyboard.press('Space'); await wait(60); } await wait(800); console.log('afterMash', JSON.stringify(await ev('({ s: !!VCAM.G.struggle, dead: VCAM.P.dead, xp: VCAM.G.stats.xp })')));
    await ev('VCAM.G.settings.sway = false'); console.log('fps', await ev('VCAM.G.fps'));
    await ev('VCAM.debrief(true)'); await wait(400); await shot('debrief');
  } else {
    await ev('{ const h = VCAM.G.people.find(p => p.kind === "hostage"); VCAM.tp(-4.2, 3.4, 1.2, -0.1); }'); await wait(1500);
    await p.touchscreen.tap(700, 300); await wait(300); await shot('04-iphone-hud');
    await ev('VCAM.tp(-0.6, 3.3, -0.25, -0.05)'); await wait(1200); await shot('iphone-aisle');
    console.log('touch ui', JSON.stringify(await ev('[...document.querySelectorAll(".tb")].map(b => { const r = b.getBoundingClientRect(); return b.id + ":" + Math.round(r.left) + "," + Math.round(r.top) + "," + Math.round(r.width); })')));
    await ev('VCAM.pause()'); await wait(400); await shot('iphone-pause');
  }
};