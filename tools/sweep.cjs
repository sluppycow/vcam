module.exports = async ({ ev, wait, p }) => {
  const side = process.env.SIDE || 'pistol'; const base = {vmFov:0.65,vmFovAds:0.65,hip:[0.03,-0.14,-0.45],armRoot:[0,-0.3,0.2],armRootAds:[0,-0.36,0.2],adsD:0.42};
  await ev('localStorage.setItem("vcam.loadout", JSON.stringify({armor:"black",gloves:"black",helmet:"black",primary:"carbine",side:"' + side + '"}))'); await p.reload(); await p.waitForFunction('window.VCAM && VCAM.ready', { timeout: 60000 });
  await ev('VCAM.start(); VCAM.skipIntro && VCAM.skipIntro()'); await wait(2500);
  await ev('VCAM.P.hp=999; VCAM.W.equipT=0; VCAM.tp(1.8, 6.5, 0.05, -0.05);'); await wait(1000); await ev('VCAM.press("w2")'); await wait(1500); await ev('VCAM.W.equipT=0');
  const apply = (c) => ev('(()=>{const W=VCAM.W,d=W.def,U=W.models[W.cur].userData,c=' + JSON.stringify(c) + '; for (const k of ["vmFov","vmFovAds","armRoot","armRootAds","shoulderIn"]) if (c[k]!==undefined) d[k]=c[k]; if (c.fL) { U.lh.userData.f.set(...c.fL); U.lh.userData.rest.f.set(...c.fL); } if (c.fR) U.rh.userData.f.set(...c.fR); if (c.hip) U.hip.set(...c.hip).sub(U.grip); if (c.adsD) U.ads.set(-U.sight.x,-U.sight.y,-c.adsD-U.sight.z); })()');
  const rd = async (ads) => { await ev('VCAM.IN.ads=' + ads); await wait(900); const w = JSON.parse(await ev('JSON.stringify(VCAM.W.arms.wrist)')); return w.R.raw.join('/') + ' | ' + w.L.raw.join('/'); };
  const list = JSON.parse(process.env.SWEEP);
  for (const v of list) { await apply({ ...base, ...v }); const h = await rd(false), a = await rd(true); await ev('VCAM.IN.ads=false'); console.log(JSON.stringify(v), 'HIP R(flex/dev)|L', h, ' ADS', a); }
};
