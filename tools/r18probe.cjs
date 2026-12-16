module.exports = async ({ p, ev, shot, wait }) => {
  await ev('VCAM.start()'); await wait(2500); await ev('VCAM.skipIntro()'); await wait(1500);
  console.log(await ev('JSON.stringify(VCAM.G.people.filter(p=>p.kind==="robber").slice(0,2).map(r=>{const b=r.meshes.find(o=>/body$/.test(o.name)); b.geometry.computeBoundingBox(); return [b.userData.dbgArm, b.geometry.boundingBox.min.toArray(), b.geometry.boundingBox.max.toArray(), b.scale.toArray()]}))'));
};
