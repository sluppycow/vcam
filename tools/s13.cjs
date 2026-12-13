module.exports = async ({ ev, wait, shot }) => {
  await ev('VCAM.start()'); await wait(3000); await ev('VCAM.W.equipT=0; if (VCAM.P.flash) VCAM.IN.flashPress = true; VCAM.tp(-1.1, 4.2, 0.0, -1.2)'); await wait(3000); await ev('VCAM.P.hp=20'); await shot('down');
};
