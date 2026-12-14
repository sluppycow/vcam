// sweep hip pos on any gun: prints rear/front sight NDC + wrist + gun bbox NDC. env MODE SIDE SWEEP=json [{hip:[x,y,z], rot:[..]}]
module.exports = async ({ ev, wait, p, shot }) => {
  const M = process.env.MODE || 'rifle'; const prim = M === 'shotgun' ? 'shotgun' : 'carbine'; const side = process.env.SIDE || 'pistol';
  await ev('localStorage.setItem("vcam.loadout", JSON.stringify({armor:"black",gloves:"black",helmet:"black",primary:"' + prim + '",side:"' + side + '"}))'); await p.reload(); await p.waitForFunction('window.VCAM && VCAM.ready', { timeout: 60000 });
  await ev('VCAM.start(); VCAM.skipIntro && VCAM.skipIntro()'); await wait(2000);
  const hide = 'VCAM.G.noHud=1; for (const id of ["hud","sub","subs","banner","dispatch","alert"]) { const e=document.getElementById(id); if (e) e.style.display="none"; } document.querySelectorAll(".sub,.subtitle,.banner,.alert,.toast,#mobile,.mob").forEach(e=>e.style.visibility="hidden");';
  await ev('VCAM.P.hp=999; VCAM.W.equipT=0; VCAM.tp(1.8, 6.5, 0.05, -0.05);' + hide); await wait(1000); if (M === 'pistol') { await ev('VCAM.press("w2")'); await wait(1200); } await ev('VCAM.W.equipT=0'); await wait(600);
  const chk = '(()=>{const T=VCAM.THREE,W=VCAM.W,vm=VCAM.vmCam,gr=W.models[W.cur]; gr.updateMatrixWorld(true); vm.updateMatrixWorld(true); const U=gr.userData; const rear=gr.localToWorld(U.sight.clone()); const box=new T.Box3().setFromObject(gr); const sz=box.getSize(new T.Vector3()); const L=Math.max(sz.x,sz.y,sz.z)*0.9; const fwd=new T.Vector3(0,0,-1).applyQuaternion(gr.getWorldQuaternion(new T.Quaternion())); const front=rear.clone().addScaledVector(fwd,L); const pr=rear.project(vm), pf=front.project(vm); const bx=new T.Box3().setFromObject(gr); const cs=[]; for (const x of [bx.min.x,bx.max.x]) for (const y of [bx.min.y,bx.max.y]) for (const z of [bx.min.z,bx.max.z]) cs.push(new T.Vector3(x,y,z).project(vm)); const ys=cs.map(c=>c.y), xs=cs.map(c=>c.x); const f=(a)=>a.toFixed(2); return "rear "+f(pr.x)+","+f(pr.y)+" front "+f(pf.x)+","+f(pf.y)+" bboxY "+f(Math.min(...ys))+".."+f(Math.max(...ys))+" X "+f(Math.min(...xs))+".."+f(Math.max(...xs))+" wrist "+JSON.stringify(W.arms.wrist);})()';
  let i = 0; for (const c of JSON.parse(process.env.SWEEP)) {
    await ev('(()=>{const W=VCAM.W,U=W.models[W.cur].userData,c=' + JSON.stringify(c) + '; if(c.hip) U.hip.set(...c.hip).sub(U.grip); })()'); await wait(900);
    console.log(i, JSON.stringify(c), await ev(chk)); if (process.env.SHOTS) { await ev(hide); await shot('s' + i); } i++;
  }
};
