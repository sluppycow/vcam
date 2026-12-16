// reproduce the frame-9.4 slabs, then hide suspects one by one
module.exports = async ({ ev, wait, shot }) => {
  await ev('VCAM.start()'); await wait(1500); await ev('window.__I = VCAM.G.intro; VCAM.G.intro.t = 9.4'); await wait(2500); await shot('x0');
  await ev('(()=>{ const m=__I.crew; m.m.visible=false; if(m.carrier) m.carrier.visible=false; if(m.helmet) m.helmet.visible=false; if(m.gun) m.gun.visible=false; })()'); await wait(1200); await shot('x1');
  await ev('__I.truck.visible=false'); await wait(1200); await shot('x2');
  await ev('VCAM.G.fpbody && (VCAM.G.fpbody.visible=false); VCAM.G.arsenal && (VCAM.G.arsenal.root.visible=false)'); await wait(1200); await shot('x3');
  console.log(await ev('JSON.stringify({crew:{p:__I.crew.m.position.toArray(),out:__I.crew.out,d:__I.crew.d}, trk:__I.truck.position.toArray(), fp: VCAM.G.fpbody&&VCAM.G.fpbody.visible, scene: VCAM.G.scene.children.length})'));
};
