// v3b final grip screenshots. env SG=1 -> shotgun only; MOB=1 -> rifle hip only
module.exports = async ({ ev, wait, shot, p }) => {
  const prim = process.env.SG ? 'shotgun' : 'carbine';
  await ev('localStorage.setItem("vcam.loadout", JSON.stringify({armor:"black",gloves:"black",helmet:"black",primary:"' + prim + '",side:"pistol"}))'); await p.reload(); await p.waitForFunction('window.VCAM && VCAM.ready', { timeout: 60000 });
  await ev('VCAM.start()'); await wait(2500); await ev('VCAM.P.hp=999; VCAM.W.equipT=0; VCAM.tp(1.8, 6.5, 0.05, -0.05)'); await wait(2500);
  const sh = async (n) => { await ev('VCAM.P.hp=20'); await wait(300); await shot(n); await ev('VCAM.P.hp=999'); };
  if (process.env.SG) { await sh('shotgun'); return; }
  await sh('hip'); if (process.env.SHINEONLY) { await ev('VCAM.G.vmDebug={p:[0.26,-0.06,-0.40],t:[0.08,-0.15,-0.46]}'); await wait(1500); await ev('VCAM.P.hp=20; document.getElementById("hud").style.display="none"'); await wait(400); await shot('shine'); return; }
  if (process.env.MOB) { console.log('FPS', await ev('new Promise(r=>{let n=0;const t0=performance.now();const f=()=>{n++; if(performance.now()-t0<3000) requestAnimationFrame(f); else r((n/3).toFixed(1))}; requestAnimationFrame(f)})')); return; }
  await ev('VCAM.G.vmDebug={p:[0.26,-0.06,-0.40],t:[0.08,-0.15,-0.46]}'); await wait(1500); await ev('VCAM.P.hp=20; document.getElementById("hud").style.display="none"'); await wait(400); await shot('shine'); await ev('VCAM.P.hp=999; document.getElementById("hud").style.display=""; VCAM.G.vmDebug=null'); await wait(500);
  await ev('VCAM.IN.ads=true'); await wait(2000); await sh('ads'); await ev('VCAM.IN.ads=false'); await wait(800);
  await ev('VCAM.W.state[VCAM.W.cur].ammo=10; VCAM.press("reload")'); await wait(1200);
  await ev('if (VCAM.W.rl) { VCAM.W.rl.t = VCAM.W.rl.dur*0.5; VCAM.W.reloadT = 99; }'); await wait(1600); await sh('rlmid');
  await ev('if (VCAM.W.rl) VCAM.W.reloadT = 0.01'); await wait(1500);
  await ev('VCAM.press("w2")'); await wait(1500); await ev('VCAM.W.equipT=0'); await wait(1800); await sh('pistol');
};
