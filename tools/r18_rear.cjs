// normal in-game (HUD on, flashlight on) views of the BearCat rear after the intro. VIEWS=[[name,x,z,yaw,pitch],...]
module.exports = async ({ ev, wait, shot }) => {
  await ev('VCAM.start()'); await wait(1500); await ev('VCAM.skipIntro()'); await wait(1500); await ev('VCAM.P.hp=999');
  const views = JSON.parse(process.env.VIEWS || '[]');
  for (const [n, x, z, yaw, pitch] of views) { await ev('VCAM.tp(' + x + ',' + z + ',' + yaw + ',' + (pitch || 0) + ')'); await wait(+process.env.W || 1600); await shot(n); }
};
