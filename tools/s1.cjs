module.exports = async ({ p, ev, shot, wait, logs }) => {
  await shot('menu');
  await ev('VCAM.start()'); await wait(6000);
  console.log('fps', await ev('VCAM.G.fps'), 'people', JSON.stringify(await ev('VCAM.people()')));
  await shot('storefront');
  await ev('VCAM.tp(0.3, 4.5, 0.15, -0.05)'); await wait(2500); await shot('store');
};