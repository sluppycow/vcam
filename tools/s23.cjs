module.exports = async ({ ev, wait, shot, p }) => {
  await ev('localStorage.setItem("vcam.loadout", JSON.stringify({armor:"black",gloves:"black",helmet:"black",primary:"shotgun",side:"service"}))'); await p.reload(); await p.waitForFunction('window.VCAM && VCAM.ready', { timeout: 60000 });
  await ev('VCAM.start()'); await wait(3000); await ev('VCAM.P.hp=999; VCAM.W.equipT=0; VCAM.tp(1.8, 6.5, 0.05, -0.05)'); await wait(2500); await ev('VCAM.P.hp=20'); await shot('sg');
  await ev('VCAM.W.state[VCAM.W.cur].ammo=3; VCAM.press("reload")'); await wait(1500); await ev('if (VCAM.W.rl) { VCAM.W.rl.t = VCAM.W.rl.dur*0.4; VCAM.W.reloadT = 99; }'); await wait(1500); await shot('sgrl');
  await ev('VCAM.press("w2")'); await wait(1500); await ev('VCAM.W.equipT=0'); await wait(1500); await shot('svc');
};
