// viewmodel close-up debug: VIEWS env = list of name:x,y,z:tx,ty,tz
module.exports = async ({ ev, wait, shot, p }) => {
  if (process.env.LOAD) { await ev('localStorage.setItem("vcam.loadout", JSON.stringify(' + process.env.LOAD + '))'); await p.reload(); await p.waitForFunction('window.VCAM && VCAM.ready', { timeout: 60000 }); }
  await ev('VCAM.start()'); await wait(2500); await ev('VCAM.P.hp=999; VCAM.W.equipT=0; VCAM.tp(1.8, 6.5, 0.05, -0.05); VCAM.G.noHud=1; document.getElementById("hud").style.display="none"');
  if (process.env.WPN) { await ev('VCAM.press("' + process.env.WPN + '")'); await wait(1500); await ev('VCAM.W.equipT=0'); }
  if (process.env.PRE) await ev(process.env.PRE);
  await wait(2000); await shot('normal');
  for (const v of (process.env.VIEWS || '').split(';').filter(Boolean)) { const [n, p, t] = v.split(':'); await ev('VCAM.G.vmDebug={p:[' + p + '],t:[' + t + ']}'); await wait(1300); await shot(n); }
  await ev('VCAM.G.vmDebug=null');
  if (process.env.INFO) console.log(await ev(process.env.INFO));
};
