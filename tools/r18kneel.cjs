// KIND, shots: standing vs kneeling, front 3 m and 3/4 view
module.exports = async ({ p, ev, shot, wait }) => {
  const KIND = process.env.KIND || 'commuter'; const isC = KIND === 'commuter';
  await ev('VCAM.start()'); await wait(2500); await ev('VCAM.skipIntro()'); await wait(2000);
  await ev('VCAM.G.people.forEach(p => { if (p.kind === "robber") p.fireCd = 1e9; }); window.R = VCAM.G.people.filter(p => p.kind === "robber"); window.T = R.find(r => /commuter/.test(r.meshes[0].name) === ' + isC + ') || R[0]; window.face = (d, side = 0, h = 1.62) => { const r = T, P = VCAM.P; const f = r.fwd(); const rt = { x: f.z, z: -f.x }; const ox = f.x * Math.cos(side) + rt.x * Math.sin(side), oz = f.z * Math.cos(side) + rt.z * Math.sin(side); P.pos.set(r.pos.x + ox * d, 0, r.pos.z + oz * d); const hp = r.headPos(); const dx = hp.x - P.pos.x, dz = hp.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(hp.y - h, Math.hypot(dx, dz)); }');
  const ok = await ev('/commuter/.test(T.meshes[0].name) === ' + isC); console.log('FOUND', ok); if (!ok) return;
  const D = +(process.env.D || 3.2);
  await ev('T.pers = "compliant"; T.state = "idle"; face(' + D + ', 0.15)'); await wait(1200); await shot('stand');
  console.log('standHead', await ev('T.headPos().y'));
  await ev('T.surrender(); T.fakeSurrender = false;'); await wait(2800);
  await ev('face(' + D + ', 0.15)'); await wait(2800); await shot('kneel');
  console.log('kneelHead', await ev('T.headPos().y'));
  await ev('face(' + D + ', 1.2)'); await wait(2500); await shot('kneel34');
};
