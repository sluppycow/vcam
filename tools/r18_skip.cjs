// intro skip check: MOB=1 taps #bSkip, otherwise presses Space. AT=8.0 skips mid-cutscene (while the officer is jogging) instead of at the start.
module.exports = async ({ ev, wait, p }) => {
  await ev('VCAM.start()'); await wait(2000);
  const at = +(process.env.AT || 0);
  if (at > 0) { await ev('(()=>{ const I = VCAM.G.intro; window.__U = I.update.bind(I); I.update = () => false; while (I.t < ' + at + ') window.__U(0.05); I.update = window.__U; })()'); await wait(800); }
  const before = await ev('VCAM.G.intro ? +VCAM.G.intro.t.toFixed(2) : -1');
  if (process.env.MOB) await p.tap('#bSkip'); else await p.keyboard.press('Space');
  await wait(+process.env.SW || 1500);
  console.log((process.env.MOB ? 'TOUCH' : 'PC') + ' skip at t=' + before + ' ->', await ev('JSON.stringify({intro: !!VCAM.G.intro, playing: VCAM.G.playing, p: VCAM.P.pos.toArray().map(v=>+v.toFixed(1)), bodyCls: document.body.className})'));
};
