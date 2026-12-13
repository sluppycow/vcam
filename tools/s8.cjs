module.exports = async ({ ev, wait, shot, p }) => {
  await ev('VCAM.start()'); await wait(7000); console.log('intro t', await ev('VCAM.G.intro && VCAM.G.intro.t.toFixed(2)')); await shot('truck');
  await wait(9000); console.log('intro t2', await ev('VCAM.G.intro && VCAM.G.intro.t.toFixed(2)')); await shot('truck2');
  await p.keyboard.press('Space'); await wait(2500); console.log('after skip intro=', await ev('!!VCAM.G.intro'), 'pos', await ev('VCAM.P.pos.toArray().map(v=>v.toFixed(2)).join(",")'), 'cls', await ev('document.body.className'));
  await shot('exit');
  await ev('VCAM.P.hp=999; VCAM.tp(1.8, 6.5, 0.05, -0.05)'); await wait(2500); await shot('hands');
  await ev('VCAM.press("reload")'); await wait(700); await shot('rl1'); await wait(700); await shot('rl2'); await wait(900); await shot('rl3');
  await ev('VCAM.P.pitch=-1.25'); await wait(1500); await shot('down');
  const r = await ev('(()=>{const r=VCAM.G.people.find(q=>q.kind==="robber"&&!q.dead); if(!r) return null; const f=r.fwd(); VCAM.tp(r.pos.x+f.x*2.6, r.pos.z+f.z*2.6, r.yaw, -0.08); return [r.pos.x.toFixed(1), r.pos.z.toFixed(1)].join(",")})()');
  console.log('robber', r); await wait(1800); await shot('robber');
};
