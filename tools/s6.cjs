module.exports = async ({ p, ev, shot, wait }) => {
  await ev('document.getElementById("bCust").click()'); await wait(3000); await shot('05-iphone-customize');
  await ev('document.querySelector("[data-k=armor][data-v=coyote]").click(); document.querySelector("[data-k=gloves][data-v=coyote]").click(); document.querySelector("[data-k=primary][data-v=shotgun]").click()'); await wait(1500); await shot('cust2');
  console.log('lo', await ev('localStorage.getItem("vcam.loadout")'));
  await ev('document.getElementById("custDone").click()'); await ev('VCAM.start()'); await wait(3000);
  await ev('VCAM.G.people.forEach(p => { if (p.kind === "robber") p.fireCd = 1e9; }); { const h = VCAM.G.people.find(p => p.kind === "hostage"); const c = h.chestPos(); const P = VCAM.P; P.pos.set(c.x + 2.2, 0, c.z + 1.0); P.yaw = Math.atan2(2.2, 1.0); P.pitch = Math.atan2(c.y - 1.62, 2.4); }'); await wait(9000); await shot('04-iphone-hud');
  console.log('spot', await ev('document.getElementById("spot").textContent'), 'wpn', await ev('VCAM.W.def.name'));
};