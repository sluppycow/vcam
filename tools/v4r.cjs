// rifle/shotgun hand close-ups. env MODE=rifle|shotgun
module.exports = async ({ ev, wait, shot, p }) => {
  const M = process.env.MODE || 'rifle'; const prim = M === 'shotgun' ? 'shotgun' : 'carbine';
  await ev('localStorage.setItem("vcam.loadout", JSON.stringify({armor:"black",gloves:"black",helmet:"black",primary:"' + prim + '",side:"pistol"}))'); await p.reload(); await p.waitForFunction('window.VCAM && VCAM.ready', { timeout: 60000 });
  await ev('VCAM.start(); VCAM.skipIntro && VCAM.skipIntro()'); await wait(2500);
  const hide = 'VCAM.G.noHud=1; for (const id of ["hud","sub","subs","banner","dispatch","alert"]) { const e=document.getElementById(id); if (e) e.style.display="none"; } document.querySelectorAll(".sub,.subtitle,.banner,.alert,.toast,#mobile,.mob").forEach(e=>e.style.visibility="hidden");';
  await ev('VCAM.P.hp=999; VCAM.W.equipT=0; VCAM.tp(1.8, 6.5, 0.05, -0.05);' + hide); await wait(1500); await ev('VCAM.W.equipT=0');
  if (process.env.EVAL) await ev(process.env.EVAL);
  await wait(800); await ev(hide); await shot('hip'); console.log('WRIST', await ev('JSON.stringify(VCAM.W.arms.wrist)'));
  const cams = JSON.parse(process.env.CAMS || '{}'); await ev('window.__vf=VCAM.W.def.vmFov; VCAM.W.def.vmFov=' + (process.env.DFOV || 1.2));
  for (const k in cams) { await ev('(()=>{const W=VCAM.W,g=W.models[W.cur],T=VCAM.THREE,c=' + JSON.stringify(cams[k]) + '; g.updateMatrixWorld(true); const P=g.localToWorld(new T.Vector3(...c.p)),Q=g.localToWorld(new T.Vector3(...c.t)); VCAM.G.vmDebug={p:P.toArray(),t:Q.toArray()}; })()'); await wait(700); await shot(k); }
  await ev('VCAM.G.vmDebug=null; VCAM.W.def.vmFov=window.__vf');
};
