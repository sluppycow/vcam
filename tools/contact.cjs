// contact report: distance (m) from each hand/finger bone to nearest gun vertex, in gun-local space. env MODE=rifle|shotgun|pistol SIDE=pistol|service
module.exports = async ({ ev, wait, p }) => {
  const M = process.env.MODE || 'rifle'; const prim = M === 'shotgun' ? 'shotgun' : 'carbine'; const side = process.env.SIDE || 'pistol';
  await ev('localStorage.setItem("vcam.loadout", JSON.stringify({armor:"black",gloves:"black",helmet:"black",primary:"' + prim + '",side:"' + side + '"}))'); await p.reload(); await p.waitForFunction('window.VCAM && VCAM.ready', { timeout: 60000 });
  await ev('VCAM.start(); VCAM.skipIntro && VCAM.skipIntro()'); await wait(2000);
  await ev('VCAM.P.hp=999; VCAM.W.equipT=0; VCAM.tp(1.8, 6.5, 0.05, -0.05);'); await wait(1000); if (M === 'pistol') { await ev('VCAM.press("w2")'); await wait(1200); } await ev('VCAM.W.equipT=0'); await wait(1200);
  const code = '(()=>{const W=VCAM.W,g=W.models[W.cur],T=VCAM.THREE; g.updateMatrixWorld(true); const pts=[]; const v=new T.Vector3(); g.traverse(o=>{ if(!o.isMesh||o.isSkinnedMesh||!o.visible||o.userData.noHit) return; const pa=o.geometry.attributes.position; const st=Math.max(1,Math.floor(pa.count/6000)); for(let i=0;i<pa.count;i+=st){ v.fromBufferAttribute(pa,i).applyMatrix4(o.matrixWorld); pts.push(g.worldToLocal(v.clone())); } });' +
  'const near=(q)=>{let b=1e9,bp=null; for(const p of pts){const d=p.distanceToSquared(q); if(d<b){b=d;bp=p;}} return [Math.sqrt(b),bp];}; const B=W.arms.B; const out=[]; const f=(x)=>x.toFixed(3);' +
  'for (const s of ["R","L"]) { const names=["hand"+s,"f_index01"+s,"f_index02"+s,"f_index03"+s,"f_middle02"+s,"f_middle03"+s,"f_ring03"+s,"f_pinky03"+s,"thumb02"+s,"thumb03"+s]; for(const n of names){ const b=B[n]; if(!b) continue; const q=g.worldToLocal(b.getWorldPosition(new T.Vector3())); const [d,bp]=near(q); out.push(n+" pos("+f(q.x)+","+f(q.y)+","+f(q.z)+") d="+f(d)+" nearest("+f(bp.x)+","+f(bp.y)+","+f(bp.z)+")"); } } return out.join(" ;; "); })()';
  console.log((await ev(code)).split(' ;; ').join('\n'));
};
