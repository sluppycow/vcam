module.exports = async ({ ev, wait, shot }) => {
  await ev('VCAM.start()'); await wait(3000); await ev('VCAM.W.equipT=0; VCAM.P.hp=999');
  await ev('(()=>{const rs=VCAM.G.people.filter(q=>q.kind==="robber"); const r=rs.find(q=>q.pos.z<3&&q.pos.z>-4&&q.pos.x>-2.6&&q.pos.x<4)||rs[0]; r.yaw=0; r.stun=99; VCAM.tp(r.pos.x, r.pos.z+2.0, 0, 0.1);})()');
  await wait(3000); await ev('VCAM.P.hp=20'); await wait(300); await shot('robber');
};
