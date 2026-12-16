// probe: finish intro, report player/camera and what's near the camera
module.exports = async ({ ev, wait, shot }) => {
  await ev('VCAM.start()'); await wait(1500);
  await ev('VCAM.G.intro.t=9.5'); await wait(2500);
  await shot('probe-a');
  console.log(await ev(`(()=>{ const G=VCAM.G, c=G.camera; const THREE_=c.position.constructor; const out={pos:c.position.toArray().map(v=>+v.toFixed(2)), P:VCAM.P.pos.toArray().map(v=>+v.toFixed(2)), yaw:VCAM.P.yaw};
   const near=[]; G.scene.traverse(o=>{ if(!o.isMesh||!o.visible) return; const bb=new (c.position.constructor)(); const b=o.geometry.boundingBox|| (o.geometry.computeBoundingBox(), o.geometry.boundingBox); if(!b) return; const wb=b.clone().applyMatrix4(o.matrixWorld); const d=wb.distanceToPoint(c.position); if(d<0.6) near.push([+d.toFixed(2), o.name||o.parent&&o.parent.name||'', o.geometry.type, wb.min.toArray().map(v=>+v.toFixed(1)).join(','), wb.max.toArray().map(v=>+v.toFixed(1)).join(','), (o.material&&o.material.color)?o.material.color.getHexString():'' ]); }); near.sort((a,b)=>a[0]-b[0]); out.near=near.slice(0,25); return JSON.stringify(out); })()`));
};
