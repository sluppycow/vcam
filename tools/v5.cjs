// v5 screenshots (hold, ADS, reload frames), HUD hidden. env MODE=rifle|pistol|shotgun
module.exports = async ({ ev, wait, shot, p }) => {
  const M = process.env.MODE || 'rifle'; const prim = M === 'shotgun' ? 'shotgun' : 'carbine';
  await ev('localStorage.setItem("vcam.loadout", JSON.stringify({armor:"black",gloves:"black",helmet:"black",primary:"' + prim + '",side:"' + (process.env.SIDE || 'pistol') + '"}))'); await p.reload(); await p.waitForFunction('window.VCAM && VCAM.ready', { timeout: 60000 });
  await ev('VCAM.start(); VCAM.skipIntro && VCAM.skipIntro()'); await wait(2500);
  const hide = 'VCAM.G.noHud=1; for (const id of ["hud","sub","subs","banner","dispatch","alert"]) { const e=document.getElementById(id); if (e) e.style.display="none"; } document.querySelectorAll(".sub,.subtitle,.banner,.alert,.toast,#mobile,.mob").forEach(e=>e.style.visibility="hidden");';
  await ev('VCAM.P.hp=999; VCAM.W.equipT=0; VCAM.tp(1.8, 6.5, 0.05, -0.05);' + hide); await wait(1500);
  if (M === 'pistol') { await ev('VCAM.press("w2")'); await p.waitForFunction('VCAM.W.def && VCAM.W.def.slot === "side"', { timeout: 30000 }); /* wait for the actual weapon switch */ await wait(1500); await ev('VCAM.W.equipT=0'); }
  await wait(1500); await ev(hide); await shot('hold'); await ev('VCAM.IN.ads=true'); await wait(2500); await ev(hide); await shot('ads'); await ev('VCAM.IN.ads=false'); await wait(2000); console.log('WRIST hold', await ev('JSON.stringify(VCAM.W.arms.wrist)'), 'SIGHT', await ev('(()=>{const n=VCAM.W.sightNDC(); return n? n.x.toFixed(3)+","+n.y.toFixed(3):"-"})()'));
  if (M === 'pistol') { await ev('window.__vf=VCAM.W.def.vmFov; VCAM.W.def.vmFov=1.25; VCAM.G.vmDebug={p:[-0.55,-0.02,-0.05],t:[0.03,-0.16,-0.25]}'); await wait(900); await shot('side'); await ev('VCAM.G.vmDebug={p:[0.55,-0.02,-0.05],t:[0.03,-0.16,-0.25]}'); await wait(700); await shot('side2'); await ev('VCAM.G.vmDebug={p:[0.0,0.25,-0.1],t:[0.03,-0.16,-0.3]}'); await wait(700); await shot('top'); await ev('VCAM.G.vmDebug=null; VCAM.W.def.vmFov=window.__vf'); await wait(500); }
  const rl = async (k, n) => { await ev('if (VCAM.W.rl) { VCAM.W.rl.misses=0; VCAM.G.rlFreeze=' + k + '; VCAM.W.reloadT = 99; }'); await wait(1600); await ev(hide); await shot(n); console.log('WRIST', n, await ev('JSON.stringify(VCAM.W.arms.wrist)')); };
  if (process.env.HOLDONLY) return;
  await ev('VCAM.W.state[VCAM.W.cur].ammo=' + (M === 'shotgun' ? 3 : 2) + '; VCAM.press("reload")'); await wait(900);
  if (M === 'shotgun') { await rl(0.35, 'load'); await ev('VCAM.G.rlFreeze=null'); return; }
  await rl(0.12, 'magout'); await rl(0.3, 'fresh'); await rl(0.6, 'insert'); await rl(0.85, 'rack');
  await ev('VCAM.G.rlFreeze=null; if (VCAM.W.rl) VCAM.W.reloadT = 0.01'); await wait(2500); await ev('VCAM.W.equipT=0;' + hide); await wait(1200); await shot('hold2');
};
