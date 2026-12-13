module.exports = async ({ ev, wait, shot, p }) => {
  const sh = async (n) => { await ev('VCAM.P.hp=20'); await wait(300); await shot(n); await ev('VCAM.P.hp=999'); };
  await ev('VCAM.start()');
  if (!process.env.NOINTRO) { for (let i = 0; i < 80; i++) { await wait(1000); const t = await ev('VCAM.G.intro ? VCAM.G.intro.t : -1'); if (t > (+process.env.IT || 2.6) || t < 0) break; } await sh('truck'); if (process.env.MOB) await p.tap('#bSkip'); else await p.keyboard.press('Space'); await wait(2000); }
  else await wait(3000);
  await ev('VCAM.P.hp=999; VCAM.W.equipT=0; VCAM.tp(1.8, 6.5, 0.05, -0.05)'); await wait(2500); await sh('rifle');
  if (process.env.MOB) return;
  await ev('VCAM.press("w2")'); await wait(1500); await ev('VCAM.W.equipT=0'); await wait(1500); await sh('pistol');
  await ev('VCAM.press("w1")'); await wait(1500); await ev('VCAM.W.equipT=0; VCAM.W.state[VCAM.W.cur].ammo=10'); await wait(800); await ev('VCAM.press("reload")'); await wait(1200);
  for (const k of [0.3, 0.6]) { await ev('if (VCAM.W.rl) { VCAM.W.rl.t = VCAM.W.rl.dur*' + k + '; VCAM.W.reloadT = 99; }'); await wait(1600); await sh('rl' + k); }
  await ev('if (VCAM.W.rl) VCAM.W.reloadT = 0.01'); await wait(1200); await ev('VCAM.P.pitch=-1.3'); await wait(1800); await sh('down');
};
