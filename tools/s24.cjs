module.exports = async ({ ev, wait }) => {
  await ev('VCAM.start()'); await wait(2500);
  console.log(await ev('(()=>{const T=VCAM.THREE; const o=VCAM.A.models.service_pistol.scene; o.updateMatrixWorld(true); const bb=new T.Box3().setFromObject(o); const nodes={}; o.traverse(q=>{ if(q.name){ const b=new T.Box3().setFromObject(q); if(!b.isEmpty()) nodes[q.name]=[b.getCenter(new T.Vector3()).toArray().map(v=>+v.toFixed(3)), b.getSize(new T.Vector3()).toArray().map(v=>+v.toFixed(3))]; } }); return JSON.stringify({min:bb.min.toArray(),max:bb.max.toArray(),nodes}); })()'));
};
