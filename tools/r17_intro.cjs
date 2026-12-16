// intro frames at fixed times: TS=1.0,3.0,... node tools/test.cjs 844 390 1 /tmp/x/pre_   (STEPS=tools/r17_intro.cjs)
module.exports = async ({ ev, wait, shot }) => {
  await ev('VCAM.start()'); await wait(1500);
  for (const t of (process.env.TS || '1.0,3.0,5.0,6.8,7.6,8.6,9.4').split(',')) {
    await ev('VCAM.G.intro && (VCAM.G.intro.t=' + t + ')'); await wait(+process.env.W || 1800); await shot('intro-' + t);
  }
  console.log('intro t', await ev('VCAM.G.intro ? VCAM.G.intro.t : -1'));
};
