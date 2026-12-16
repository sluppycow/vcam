// intro frames at fixed times: TS=1.0,3.0,... STEPS=tools/r17_intro.cjs node tools/test.cjs 844 390 1 /tmp/x/pre_
// SIM=1 freezes the game loop's intro clock and advances it with fixed 0.05 s steps, so frames are deterministic (needed to see the walking teammate)
module.exports = async ({ ev, wait, shot }) => {
  await ev('VCAM.start()'); await wait(1500);
  if (process.env.SIM) await ev('(()=>{ const I = VCAM.G.intro; window.__U = I.update.bind(I); I.update = () => false; })()');
  for (const t of (process.env.TS || '1.0,3.0,5.0,6.8,7.6,8.6,9.4').split(',')) {
    if (process.env.SIM) await ev('(()=>{ let n = 0; const I = VCAM.G.intro; while (I && I.t < ' + t + ' && n++ < 400) window.__U(0.05); })()');
    else await ev('VCAM.G.intro && (VCAM.G.intro.t=' + t + ')');
    await wait(+process.env.W || 1800); await shot('intro-' + t);
  }
  console.log('intro t', await ev('VCAM.G.intro ? VCAM.G.intro.t : -1'));
};
