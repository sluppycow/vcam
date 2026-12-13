module.exports = async ({ p, ev, shot, wait }) => {
  await ev('VCAM.start()'); await wait(3000);
  await ev('VCAM.G.people.forEach(p => { if (p.kind === "robber") p.fireCd = 1e9; }); window.r = VCAM.G.people.find(p => p.kind === "robber"); r.surrender(); r.fakeSurrender = false;'); await wait(800);
  await ev('{ const P = VCAM.P; P.pos.set(r.pos.x, 0, r.pos.z + 1.1); P.yaw = 0; P.pitch = -0.4; }'); await wait(600);
  console.log('A', await ev('JSON.stringify({ playing: VCAM.G.playing, prompt: document.getElementById("prompt").textContent, d: VCAM.P.pos.distanceTo(r.pos), rp: r.pos.toArray() })'));
  await p.keyboard.down('KeyF'); await wait(1500); console.log('B', await ev('JSON.stringify({ hold: document.getElementById("hold").style.opacity, w: document.querySelector("#hold i").style.width, cuffed: r.cuffed, playing: VCAM.G.playing, prompt: document.getElementById("prompt").textContent, d: VCAM.P.pos.distanceTo(r.pos) })')); await wait(2500); await p.keyboard.up('KeyF');
  console.log('C', await ev('JSON.stringify({ cuffed: r.cuffed, xp: VCAM.G.stats.xp })'));
};