module.exports = async ({ p, ev, shot, wait }) => {
  await ev('VCAM.start()'); await wait(2500); await ev('VCAM.skipIntro()'); await wait(2000);
  await ev('VCAM.G.people.forEach(p => { if (p.kind === "robber") p.fireCd = 1e9; }); window.R = VCAM.G.people.filter(p => p.kind === "robber"); window.T = R.find(r => /worker/.test(r.meshes[0].name));');
  console.log('FOUND', await ev('!!T')); if (!(await ev('!!T'))) return;
  await ev('{ const r = T; const P = VCAM.P; r.alert = true; P.pos.set(r.pos.x, 0, r.pos.z + 1.4); P.yaw = 0; P.pitch = 0; r.lunge(P); }');
  await wait(2500); await shot('h0');
  await ev('T.meshes.forEach(o => { if (/suit/.test(o.name)) o.visible = false; })'); await wait(500); await shot('h1');
};
