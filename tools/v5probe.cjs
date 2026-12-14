// v5: probe hand/gun geometry. env MODE SIDE
module.exports = async ({ ev, wait, p }) => {
  const M = process.env.MODE || 'rifle'; const prim = M === 'shotgun' ? 'shotgun' : 'carbine'; const side = process.env.SIDE || 'pistol';
  await ev('localStorage.setItem("vcam.loadout", JSON.stringify({armor:"black",gloves:"black",helmet:"black",primary:"' + prim + '",side:"' + side + '"}))'); await p.reload(); await p.waitForFunction('window.VCAM && VCAM.ready', { timeout: 60000 });
  await ev('VCAM.start(); VCAM.skipIntro && VCAM.skipIntro()'); await wait(2000);
  await ev('VCAM.P.hp=999; VCAM.W.equipT=0; VCAM.tp(1.8, 6.5, 0.05, -0.05);'); await wait(800); if (M === 'pistol') { await ev('VCAM.press("w2")'); await p.waitForFunction('VCAM.W.def && VCAM.W.def.slot === "side"', { timeout: 30000 }); /* wait for the actual weapon switch */ await wait(1200); } await ev('VCAM.W.equipT=0'); await wait(800);
  console.log(await ev(require('fs').readFileSync(process.env.CODEFILE,'utf8')));
};
