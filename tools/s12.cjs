module.exports = async ({ ev, wait, shot, p }) => {
  await ev('VCAM.start()');
  for (let i = 0; i < 80; i++) { await wait(1000); const t = await ev('VCAM.G.intro ? VCAM.G.intro.t : -1'); if (t > 3.2 || t < 0) break; }
  console.log('intro t', await ev('VCAM.G.intro && VCAM.G.intro.t.toFixed(2)'), 'skipbtn', await ev('getComputedStyle(document.getElementById("bSkip")).display')); await ev('VCAM.P.hp=20'); await new Promise(r=>setTimeout(r,400)); await shot('truck');
  if (process.env.MOB) { await p.tap('#bSkip'); } else { await p.keyboard.press('Space'); }
  await wait(2500); console.log('after skip intro=', await ev('!!VCAM.G.intro'), 'cls', JSON.stringify(await ev('document.body.className')));
  await ev('VCAM.P.hp=999; VCAM.W.equipT=0'); await wait(2000); await ev('VCAM.P.hp=20'); await new Promise(r=>setTimeout(r,400)); await shot('exit');
  if (process.env.MOB) return;
  await ev('VCAM.tp(1.8, 6.5, 0.05, -0.05); VCAM.W.state[VCAM.W.cur].ammo=12; VCAM.W.equipT=0'); await wait(2500); await ev('VCAM.P.hp=20'); await new Promise(r=>setTimeout(r,400)); await shot('hands');
  await ev('VCAM.press("reload")'); await wait(1500);
  for (const k of [0.12, 0.3, 0.6, 0.86]) { await ev('if (VCAM.W.rl) { VCAM.W.rl.t = VCAM.W.rl.dur*' + k + '; VCAM.W.reloadT = 99; }'); await wait(1600); await ev('VCAM.P.hp=20'); await new Promise(r=>setTimeout(r,400)); await shot('rl' + k); }
  await ev('if (VCAM.W.rl) { VCAM.W.reloadT = 0.01; }'); await wait(1500); await ev('VCAM.P.pitch=-1.4'); await wait(2500); await ev('VCAM.P.hp=20'); await new Promise(r=>setTimeout(r,400)); await shot('down');
  await ev('VCAM.P.pitch=0');
  const r = await ev('(()=>{const r=VCAM.G.people.find(q=>q.kind==="robber"&&!q.dead&&q.pos.z<3&&q.pos.z>-4&&q.pos.x>-2.6&&q.pos.x<4)||VCAM.G.people.find(q=>q.kind==="robber"); r.yaw=0; VCAM.tp(r.pos.x, r.pos.z+2.2, 0, 0.06); r.stun=99; return r.pos.x.toFixed(1)+","+r.pos.z.toFixed(1)})()');
  await wait(2500); await ev('VCAM.P.hp=20'); await new Promise(r=>setTimeout(r,400)); await shot('robber');
};
