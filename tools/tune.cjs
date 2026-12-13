// tune: load once, apply each override set in CONFIGS (json file) to the equipped weapon, shoot hip + ads. env SIDE=pistol|service
module.exports = async ({ ev, wait, shot, p }) => {
  const side = process.env.SIDE || 'pistol'; const cfgs = JSON.parse(require('fs').readFileSync(process.env.CONFIGS, 'utf8'));
  await ev('localStorage.setItem("vcam.loadout", JSON.stringify({armor:"black",gloves:"black",helmet:"black",primary:"carbine",side:"' + side + '"}))'); await p.reload(); await p.waitForFunction('window.VCAM && VCAM.ready', { timeout: 60000 });
  await ev('VCAM.start(); VCAM.skipIntro && VCAM.skipIntro()'); await wait(2500);
  const hide = 'VCAM.G.noHud=1; for (const id of ["hud","sub","subs","banner","dispatch","alert"]) { const e=document.getElementById(id); if (e) e.style.display="none"; } document.querySelectorAll(".sub,.subtitle,.banner,.alert,.toast,#mobile,.mob").forEach(e=>e.style.visibility="hidden");';
  await ev('VCAM.P.hp=999; VCAM.W.equipT=0; VCAM.tp(1.8, 6.5, 0.05, -0.05);' + hide); await wait(1200);
  await ev('VCAM.press("w2")'); await wait(1500); await ev('VCAM.W.equipT=0');
  for (const c of cfgs) {
    await ev('(()=>{const W=VCAM.W,d=W.def,U=W.models[W.cur].userData,c=' + JSON.stringify(c) + '; for (const k of ["vmFov","vmFovAds","armRoot","armRootAds","shoulderIn"]) if (c[k]!==undefined) d[k]=c[k]; if (c.fL) { U.lh.userData.f.set(...c.fL); U.lh.userData.rest.f.set(...c.fL); } if (c.fR) U.rh.userData.f.set(...c.fR); if (c.hip) U.hip.set(...c.hip).sub(U.grip); if (c.adsD) U.ads.set(-U.sight.x,-U.sight.y,-c.adsD-U.sight.z); })()');
    await ev('VCAM.IN.ads=false'); await wait(1300); await ev(hide); await shot(c.n + '_hip'); console.log(c.n, 'HIP', await ev('JSON.stringify(VCAM.W.arms.wrist)'));
    await ev('VCAM.IN.ads=true'); await wait(1300); await ev(hide); await shot(c.n + '_ads'); console.log(c.n, 'ADS', await ev('JSON.stringify(VCAM.W.arms.wrist)')); await ev('VCAM.IN.ads=false');
  }
};
