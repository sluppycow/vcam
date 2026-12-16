// raycast from the rear view and list what is hit
module.exports = async ({ ev, wait, shot }) => {
  await ev('VCAM.start()'); await wait(1500); await ev('VCAM.skipIntro()'); await wait(1500); await ev('VCAM.P.hp=999');
  await ev('VCAM.tp(3.4,22.5,1.5708,0)'); await wait(1200);
  console.log(await ev(`(()=>{ const T=VCAM.THREE, G=VCAM.G, rc=new T.Raycaster(); const c=G.camera; G.scene.updateMatrixWorld(true); c.updateMatrixWorld(true); rc.setFromCamera(new T.Vector2(0,0), c); const h=rc.intersectObjects(G.scene.children,true).filter(x=>x.object.isMesh).slice(0,8); return JSON.stringify(h.map(x=>[+x.distance.toFixed(2), x.object.name||x.object.parent.name, x.object.material.type, x.object.material.color&&x.object.material.color.getHexString(), x.object.material.metalness, x.object.material.roughness, x.point.toArray().map(v=>+v.toFixed(2))])); })()`));
  console.log(await ev('JSON.stringify(VCAM.G.intro)'));
};
