// measure gun mesh extents (gun-local) around points. env MODE=rifle|shotgun|pistol SIDE=pistol|service PTS=json [[x,y,z],...]
module.exports = async ({ ev, wait, p }) => {
  const M = process.env.MODE || 'rifle'; const prim = M === 'shotgun' ? 'shotgun' : 'carbine'; const side = process.env.SIDE || 'pistol';
  await ev('localStorage.setItem("vcam.loadout", JSON.stringify({armor:"black",gloves:"black",helmet:"black",primary:"' + prim + '",side:"' + side + '"}))'); await p.reload(); await p.waitForFunction('window.VCAM && VCAM.ready', { timeout: 60000 });
  await ev('VCAM.start(); VCAM.skipIntro && VCAM.skipIntro()'); await wait(2000);
  await ev('VCAM.P.hp=999; VCAM.W.equipT=0; VCAM.tp(1.8, 6.5, 0.05, -0.05);'); await wait(1000); if (M === 'pistol') { await ev('VCAM.press("w2")'); await wait(1200); }
  const code = '(()=>{const W=VCAM.W,g=W.models[W.cur],T=VCAM.THREE; g.updateMatrixWorld(true); const ms=[]; g.traverse(o=>{if(o.isMesh&&!o.isSkinnedMesh&&o.visible)ms.push(o)}); const R=new T.Raycaster(); R.far=3;' +
  'const cast=(o,d)=>{const O=g.localToWorld(new T.Vector3(...o)),D=new T.Vector3(...d).transformDirection(g.matrixWorld); R.set(O,D); const h=R.intersectObjects(ms,false)[0]; return h? g.worldToLocal(h.point.clone()):null;};' +
  'const out=[]; const pts=' + process.env.PTS + '; const ax=[[1,0,0],[0,1,0],[0,0,1]]; for (const c of pts){ const row=[]; for (let i=0;i<3;i++){ const d=ax[i]; const lo=c.slice(), hi=c.slice(); lo[i]-=0.4; hi[i]+=0.4; const a=cast(lo,d), b=cast(hi,d.map(x=>-x)); row.push("xyz"[i]+":"+(a?a.getComponent(i).toFixed(3):"-")+".."+(b?b.getComponent(i).toFixed(3):"-")); } out.push(c.join(",")+"  "+row.join("  ")); } out.push(JSON.stringify({grip:g.userData.grip,sup:g.userData.sup})); return out.join(" ;; "); })()';
  console.log(await ev(code));
};
