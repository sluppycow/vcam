// v5 grip authoring tool. env SPEC=path.json OUT=path.json, shots via test.cjs prefix.
// Spec per hand: K = middle-knuckle point on the gun (gun-local), f = wrist->knuckle direction, t = pinky->index direction,
// fing = explicit finger rotations [flex,spread] deg; fit = fingers whose flex is searched (within lo/hi bounds per joint) so they wrap
// the surface with no air and no penetration. Then the hand is pushed out of the gun along the measured penetration direction until the
// worst point is <= S.pen mm (default 2.5), re-fitting the fingers each time. The resulting numbers are baked into src/grips.js
// (tools/mkgrips.cjs) and then applied verbatim by the game.
const fs = require('fs');
module.exports = async ({ ev, wait, shot, p }) => {
  const S = JSON.parse(fs.readFileSync(process.env.SPEC, 'utf8')); const M = S.mode; const prim = M === 'shotgun' ? 'shotgun' : 'carbine';
  await ev('localStorage.setItem("vcam.loadout", JSON.stringify({armor:"black",gloves:"black",helmet:"black",primary:"' + prim + '",side:"' + (S.side || 'pistol') + '"}))'); await p.reload(); await p.waitForFunction('window.VCAM && VCAM.ready', { timeout: 60000 });
  await ev('VCAM.start(); VCAM.skipIntro && VCAM.skipIntro()'); await wait(2000);
  const hide = 'VCAM.G.noHud=1; for (const id of ["hud","sub","subs","banner","dispatch","alert"]) { const e=document.getElementById(id); if (e) e.style.display="none"; } document.querySelectorAll(".sub,.subtitle,.banner,.alert,.toast,#mobile,.mob").forEach(e=>e.style.visibility="hidden");';
  await ev('VCAM.P.hp=999; VCAM.W.equipT=0; VCAM.tp(1.8, 6.5, 0.05, -0.05);' + hide); await wait(800); if (M === 'pistol') { await ev('VCAM.press("w2")'); await wait(1200); } await ev('VCAM.W.equipT=0'); await wait(600);
  await ev('(async()=>{ const GM=await import("./src/grips.js"); const {handQuat}=await import("./src/fparms.js"); const W=VCAM.W,g=W.models[W.cur],T=VCAM.THREE,B=W.arms.B; g.updateMatrixWorld(true);' +
  'const tris=[]; g.traverse(o=>{ if(!o.isMesh||o.isSkinnedMesh||!o.visible) return; const ge=o.geometry, pa=ge.attributes.position, ix=ge.index; const n=ix?ix.count:pa.count; const mw=new T.Matrix4().copy(g.matrixWorld).invert().multiply(o.matrixWorld); const gv=i=>new T.Vector3().fromBufferAttribute(pa,ix?ix.getX(i):i).applyMatrix4(mw); for(let i=0;i<n;i+=3){ const t=new T.Triangle(gv(i),gv(i+1),gv(i+2)); const bs=new T.Sphere(); new T.Box3().setFromPoints([t.a,t.b,t.c]).getBoundingSphere(bs); tris.push({t,bs}); } });' +
  'const cp=new T.Vector3(); const dist=(q)=>{ let b=1e9; for(const e of tris){ if(e.bs.center.distanceTo(q)-e.bs.radius>b) continue; e.t.closestPointToPoint(q,cp); const d=cp.distanceTo(q); if(d<b)b=d; } return b; };' +
  'const inside=(q)=>{ const R=new T.Ray(q,new T.Vector3(0.3,0.9,0.31).normalize()); let c=0; const tv=new T.Vector3(); for(const e of tris){ if(R.intersectTriangle(e.t.a,e.t.b,e.t.c,false,tv)) c++; } return c%2===1; };' +
  'const L=(b)=>g.worldToLocal(b.getWorldPosition(new T.Vector3()));' +
  'window.__auth=(S,off)=>{ const G5={}; GM.GRIPS[g.userData.key]=G5; const log=[];' +
  ' for (const s of ["R","L"]) { const h=B["hand"+s]; const H=S[s]; const q=handQuat(h,new T.Vector3(...H.f).normalize(),new T.Vector3(...H.t).normalize()); h.updateMatrixWorld(true);' +
  '  const hw=h.getWorldPosition(new T.Vector3()); const hq=h.getWorldQuaternion(new T.Quaternion()).invert(); const of=B["f_middle01"+s].getWorldPosition(new T.Vector3()).sub(hw).applyQuaternion(hq);' +
  '  const wo=B["thumb02"+s].getWorldPosition(new T.Vector3()).add(B["f_index01"+s].getWorldPosition(new T.Vector3())).multiplyScalar(0.5).sub(hw).applyQuaternion(hq);' +
  '  const pp=H.web? new T.Vector3(...H.web).add(new T.Vector3(...off[s])).sub(wo.clone().applyQuaternion(q)) : new T.Vector3(...H.K).add(new T.Vector3(...off[s])).sub(of.clone().applyQuaternion(q)); G5[s]={p:pp.toArray().map(x=>+x.toFixed(4)),q:q.toArray().map(x=>+x.toFixed(4)),fing:JSON.parse(JSON.stringify(H.fing||{})),pole:H.pole,poleW:H.poleW}; }' +
  ' G5.trig=S.trig; W.arms.solveGrip(g,G5,{}); g.updateMatrixWorld(true); const rr=S.radius||0.0115;' +
  ' for (const s of ["R","L"]) { const H=S[s]; const extra=[]; if(s==="L"){ for(const n of ["f_middle02R","f_middle03R","f_ring02R","f_ring03R","f_pinky02R","f_pinky03R","f_index02R","f_index03R","thumb02R","thumb03R","f_middle01R","f_ring01R","f_pinky01R"]) if(B[n]) extra.push(L(B[n])); }' +
  '  for (const fk of (H.fit||[])) { const fn=fk==="thumb"?"thumb":"f_"+fk; const b1=B[fn+"01"+s],b2=B[fn+"02"+s],b3=B[fn+"03"+s]; const th=fk==="thumb"; const HI=(H.hi&&H.hi[fk])||(th?[70,70,80]:[90,100,80]); const LO=(H.lo&&H.lo[fk])||[0,0,0]; const N=[10,10,6]; let best=null; const sp=(G5[s].fing[fk]&&G5[s].fing[fk][0][1])||0;' +
  '   for(let i=0;i<=N[0];i++)for(let j=0;j<=N[1];j++)for(let k=0;k<=N[2];k++){ const a=[LO[0]+(HI[0]-LO[0])*i/N[0],LO[1]+(HI[1]-LO[1])*j/N[1],LO[2]+(HI[2]-LO[2])*k/N[2]]; GM.fingerQuat(b1,a[0],sp,1,th,b1.quaternion); GM.fingerQuat(b2,a[1],0,2,th,b2.quaternion); GM.fingerQuat(b3,a[2],0,3,th,b3.quaternion); b1.updateMatrixWorld(true);' +
  '    const p1=L(b1),p2=L(b2),p3=L(b3); const ch=b3.children.find(x=>x.isBone); const tl=ch?ch.position.clone():b3.position.clone(); const tip=g.worldToLocal(b3.localToWorld(tl.clone().setLength(tl.length()*(ch?1:0.75)))); const pts=[p1.clone().lerp(p2,0.5),p2,p2.clone().lerp(p3,0.5),p3,p3.clone().lerp(tip,0.5),tip]; const wts=[0.3,0.6,0.8,1,1.2,1.4]; let c=0; const ds=[];' +
  '    for(let m=0;m<pts.length;m++){ let d=dist(pts[m]); if(inside(pts[m])) d=-d; for(const e of extra) d=Math.min(d,e.distanceTo(pts[m])-0.0105); ds.push(d); const pen=Math.max(0,rr-d), gap=Math.max(0,d-rr-0.002); c+=wts[m]*(80*pen*pen+gap*gap); } c+=1e-6*(a[0]+a[1]+a[2]); if(!best||c<best.c) best={c,a,ds}; }' +
  '   const fa=best.a.map(x=>+x.toFixed(1)); G5[s].fing[fk]=[[fa[0],sp],[fa[1],0],[fa[2],0]]; log.push(s+" "+fk+" "+JSON.stringify(fa)+" d(mm)="+best.ds.map(x=>(x*1000).toFixed(0)).join("/")); W.arms.solveGrip(g,G5,{}); } }' +
  ' W.arms.solveGrip(g,G5,{}); const it=B.f_index03R; const ch=it.children.find(x=>x.isBone); const tipR=g.worldToLocal(it.localToWorld(ch?ch.position.clone():it.position.clone().multiplyScalar(0.75))); const webR=L(B.thumb02R).add(L(B.f_index01R)).multiplyScalar(0.5); log.push("R web "+webR.toArray().map(x=>x.toFixed(3)).join(",")+" thumb03L "+L(B.thumb03L).toArray().map(x=>x.toFixed(3)).join(",")); { const fd=L(B.handR).sub(L(B.forearmR)).normalize(); const hd=L(B.f_middle01R).sub(L(B.handR)).normalize(); log.push("R forearm dir "+fd.toArray().map(x=>x.toFixed(2)).join(",")+" hand dir "+hd.toArray().map(x=>x.toFixed(2)).join(",")); } log.push("R index tip "+tipR.toArray().map(x=>x.toFixed(3)).join(",")+" idx02 "+L(B.f_index02R).toArray().map(x=>x.toFixed(3)).join(",")); return JSON.stringify({pose:G5,log,wrist:W.arms.wrist,twist:W.arms.twist,limFix:W.arms.limFix}); }; })()');
  const htxt = fs.readFileSync(__dirname + '/hands.cjs', 'utf8'); const libS = htxt.slice(htxt.indexOf("await ev('(()=>{ const T=VCAM.THREE; window.__lib"), htxt.indexOf('const penFn')); await eval('(async()=>{' + libS + '})()');
  const penSrc = htxt.slice(htxt.indexOf('const penFn = ') + 14, htxt.indexOf('const fitFn')).trim().replace(/;$/, ''); const penFn = eval(penSrc);
  const off = { R: [0, 0, 0], L: [0, 0, 0] }; const target = S.pen || 2.5; let R, pe;
  for (let it = 0; it < (S.iters || 6); it++) {
    R = JSON.parse(await ev('window.__auth(' + JSON.stringify(S) + ',' + JSON.stringify(off) + ')')); await wait(300); pe = await ev(penFn);
    console.log('ITER', it, 'off', JSON.stringify(off), 'PEN R', pe.R.worstMM, pe.R.inside, 'L', pe.L.worstMM, pe.L.inside);
    let moved = false; for (const s of ['R', 'L']) { if (pe[s].worstMM > target && pe[s].inside > 2) { const v = pe[s].push; const n = Math.hypot(...v) || 1; const st = Math.min(S.maxStep || 0.006, pe[s].worstMM / 1000 * 0.6 + 0.0008); for (let i = 0; i < 3; i++) off[s][i] = +(off[s][i] + v[i] / n * st).toFixed(4); moved = true; } } if (!moved) break; }
  console.log('FIT\n' + R.log.join('\n')); console.log('WRIST', JSON.stringify(R.wrist), 'TWIST', JSON.stringify(R.twist), 'LIMFIX', JSON.stringify(R.limFix)); fs.writeFileSync(process.env.OUT, JSON.stringify(R.pose));
  console.log('PEN R worst', pe.R.worstMM, 'mm inside', pe.R.inside, '/', pe.R.n, '| L worst', pe.L.worstMM, 'mm inside', pe.L.inside, '/', pe.L.n, 'BONES', JSON.stringify(pe.R.bones), JSON.stringify(pe.L.bones));
  await ev(hide); await shot('hip');
  await ev('window.__vf=VCAM.W.def.vmFov; VCAM.W.def.vmFov=' + (S.dfov || 0.9));
  for (const k in S.cams || {}) { const c = S.cams[k]; await ev('(()=>{const W=VCAM.W,g=W.models[W.cur],T=VCAM.THREE,c=' + JSON.stringify(c) + '; g.updateMatrixWorld(true); const P=g.localToWorld(new T.Vector3(...c.p)),Q=g.localToWorld(new T.Vector3(...c.t)); VCAM.G.vmDebug={p:P.toArray(),t:Q.toArray()}; })()'); await wait(900); await shot(k); }
  await ev('VCAM.G.vmDebug=null; VCAM.W.def.vmFov=window.__vf');
};
