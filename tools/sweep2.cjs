// sweep armRoot / anchors on any gun, print wrist raw angles. env MODE SIDE SWEEP=json list of {armRoot,armRootAds,palmR,palmL}
module.exports = async ({ ev, wait, p }) => {
  const M = process.env.MODE || 'rifle'; const prim = M === 'shotgun' ? 'shotgun' : 'carbine'; const side = process.env.SIDE || 'pistol';
  await ev('localStorage.setItem("vcam.loadout", JSON.stringify({armor:"black",gloves:"black",helmet:"black",primary:"' + prim + '",side:"' + side + '"}))'); await p.reload(); await p.waitForFunction('window.VCAM && VCAM.ready', { timeout: 60000 });
  await ev('VCAM.start(); VCAM.skipIntro && VCAM.skipIntro()'); await wait(2000);
  await ev('VCAM.P.hp=999; VCAM.W.equipT=0; VCAM.tp(1.8, 6.5, 0.05, -0.05);'); await wait(1000); if (M === 'pistol') { await ev('VCAM.press("w2")'); await wait(1200); } await ev('VCAM.W.equipT=0'); await wait(600);
  for (const v of JSON.parse(process.env.SWEEP)) {
    await ev('(()=>{const W=VCAM.W,d=W.def,U=W.models[W.cur].userData,c=' + JSON.stringify(v) + '; if(c.armRoot) d.armRoot=c.armRoot; if(c.fL){U.lh.userData.f.set(...c.fL); U.lh.userData.rest.f.set(...c.fL);} if(c.fR){U.rh.userData.f.set(...c.fR);} if(c.palmR) U.rh.position.set(...c.palmR); if(c.palmL){U.lh.position.set(...c.palmL); U.lhRest.p.copy(U.lh.position);} })()'); await wait(700);
    const w = JSON.parse(await ev('JSON.stringify(VCAM.W.arms.wrist)')); console.log(JSON.stringify(v), 'R', w.R.raw.join('/'), 'L', w.L.raw.join('/'));
  }
};
