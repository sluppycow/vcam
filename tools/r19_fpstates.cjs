// FP overlap check: screenshots + numeric check per state. env OUT
const fs = require('fs');
module.exports = async ({ ev, wait, p }) => {
  const chk = fs.readFileSync('' + __dirname + '/fpchk.js', 'utf8'); const out = process.env.OUT; const only = process.env.ONLY;
  const hide = 'for (const id of ["sub","subs","banner","dispatch","alert"]) { const e=document.getElementById(id); if (e) e.style.display="none"; }';
  for (const gun of ['carbine', 'shotgun', 'pistol']) { if (only && !only.split(',').includes(gun)) continue;
    await ev('localStorage.setItem("vcam.loadout", JSON.stringify({armor:"black",gloves:"black",helmet:"black",primary:"' + (gun === 'pistol' ? 'carbine' : gun) + '",side:"pistol",uniform:"ranger"}))'); await p.reload(); await p.waitForFunction('window.VCAM && VCAM.ready', { timeout: 60000 });
    await ev('VCAM.start(); VCAM.skipIntro && VCAM.skipIntro()'); await wait(2000);
    await ev('VCAM.P.hp=999; VCAM.W.equipT=0; VCAM.tp(1.8, 6.5, 0.05, -0.05);' + hide); await wait(800);
    if (gun === 'pistol') { await ev('VCAM.press("w2")'); await p.waitForFunction('VCAM.W.def && VCAM.W.def.slot === "side"', { timeout: 30000 }); await wait(1200); }
    await ev('VCAM.W.equipT=0'); await wait(900);
    const S = async (name, setup, pre = 900) => { await ev(setup); await wait(pre); await p.screenshot({ path: out + gun + '-' + name + '.png' }); console.log('CHK', gun, name, await ev(chk)); };
    const reset = 'VCAM.IN.ads=false; VCAM.IN.sprint=false; VCAM.IN.my=0; VCAM.P.hp=999;';
    await S('straight', reset + 'VCAM.tp(1.8, 6.5, 0.05, -0.05)');
    await S('down', reset + 'VCAM.tp(1.8, 6.5, 0.05, -1.45)');
    await S('down-mid', reset + 'VCAM.tp(1.8, 6.5, 0.05, -0.8)');
    if (gun === 'carbine') {
      await S('left', reset + 'VCAM.tp(1.8, 6.5, 0.95, -0.25)');
      await S('right', reset + 'VCAM.tp(1.8, 6.5, -0.85, -0.25)');
      await S('crouch-down', reset + 'VCAM.IN.crouchPress=true; VCAM.tp(1.8, 6.5, 0.05, -1.2)', 1500);
      await S('crouch', 'VCAM.tp(1.8, 6.5, 0.05, -0.1)', 600);
      await ev('VCAM.IN.crouchPress=true'); await wait(1200);
      await S('sprint', reset + 'VCAM.tp(1.8, 6.5, 3.2, -0.3); VCAM.IN.sprint=true; VCAM.IN.my=1;', 700);
      await S('sprint-down', 'VCAM.tp(VCAM.P.pos.x, VCAM.P.pos.z, 3.2, -1.2); VCAM.IN.sprint=true; VCAM.IN.my=1;', 400);
      await S('ads', reset + 'VCAM.tp(1.8, 6.5, 0.05, -0.05); VCAM.IN.ads=true', 1800);
      await S('ads-down', 'VCAM.tp(1.8, 6.5, 0.05, -1.0); VCAM.IN.ads=true', 900);
      await ev(reset); await wait(900);
    }
    await ev(reset + 'VCAM.tp(1.8, 6.5, 0.05, -0.05); VCAM.W.ammo && 0; VCAM.press("reload")'); await wait(150);
    for (const [i, t] of [[1, 450], [2, 500], [3, 550]]) { await wait(t); await p.screenshot({ path: out + gun + '-reload' + i + '.png' }); console.log('CHK', gun, 'reload' + i, await ev(chk)); }
    await ev(reset + 'VCAM.tp(1.8, 6.5, 0.05, -1.1); VCAM.press("reload")'); await wait(700); await p.screenshot({ path: out + gun + '-reload-down.png' }); console.log('CHK', gun, 'reload-down', await ev(chk));
  } };
