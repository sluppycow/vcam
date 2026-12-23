const http = require('http');
const fs = require('fs');
const path = require('path');
const puppeteer = require('/tmp/pw/node_modules/puppeteer-core');

const ROOT = '/workspace/vcam-r26-combat';
const SHOTS = path.join(ROOT, 'notes', 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.glb': 'model/gltf-binary',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.wasm': 'application/wasm',
};

function startServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const clean = decodeURIComponent((req.url || '/').split('?')[0]);
      const fp = path.join(ROOT, clean === '/' ? 'index.html' : clean);
      if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
        res.writeHead(404); res.end('Not found'); return;
      }
      const ext = path.extname(fp).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

async function runSuite() {
  const { srv, port } = await startServer();
  const base = 'http://127.0.0.1:' + port + '/index.html';
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    protocolTimeout: 600000,
    args: [
      '--no-sandbox',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });

  const results = { desktopErrors: [], iphoneErrors: [], checks: {} };

  try {
    // ===== 1. DESKTOP 1280x720 (COLOR MODE FOR CLEAR VISUAL INSPECTION OF BLOOD & WOUNDS) =====
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
    page.on('console', (m) => { if (m.type() === 'error') { console.error('D_CONSOLE:', m.text()); results.desktopErrors.push('CONSOLE: ' + m.text()); } });
    page.on('pageerror', (e) => { console.error('D_PAGEERR:', e.message); results.desktopErrors.push('PAGEERR: ' + e.message); });

    await page.goto(base + '?nointro=1&touch=0', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction('window.VCAM && VCAM.ready', { timeout: 120000, polling: 400 });
    // Switch to COLOR mode so blood mist, stains, droplets, and pools are clearly visible
    await page.evaluate(() => {
      const btn = document.querySelector('button[data-look="color"]');
      if (btn) btn.click();
      VCAM.start();
    });
    await page.waitForFunction('window.VCAM && VCAM.G && VCAM.G.playing && VCAM.G.people && VCAM.G.people.length > 0', { timeout: 90000 });
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    await wait(900);

    // Clear open front-of-store area: player at (-3.2, 0, 2.2), robber at (-3.2, 0, -0.3) in front of open aisle & bright overhead light
    const p1Setup = await page.evaluate(() => {
      const G = VCAM.G, P = G.player;
      const robbers = G.people.filter((p) => p.kind === 'robber' && !p.dead);
      const r = robbers[0];
      P.pos.set(-4.1, 0, 2.35);
      P.yaw = 0; P.pitch = -0.05; P.flash = true;
      r.pos.set(-4.1, 0, -0.65);
      r.home.copy(r.pos);
      r.yaw = 0;
      r.alert = true; r.aware = 1; r.cqcBrawler = false;
      r.hp = 100; r.surrendered = false; r.wounded = false; r.knifeHostile = false;
      r.fireCd = 9;
      // Stubbornness check: 1st yell MUST NOT surrender
      r.yelled(P);
      const surrenderedOnFirstYell = r.surrendered;
      for (let i = 1; i < robbers.length; i++) {
        robbers[i].pos.set(8.2, 0, -12.5);
        robbers[i].alert = false; robbers[i].aware = 0;
      }
      return { surrenderedOnFirstYell, pers: r.pers, count: robbers.length };
    });
    results.checks.stubbornness = p1Setup;
    await wait(450);

    // PANEL 1: Robber shot in chest -> dark crimson mist + arterial spray + persistent bone wound stain + floor/wall decals
    const hitInfo = await page.evaluate(() => {
      const G = VCAM.G, P = G.player;
      const r = G.people.find((p) => p.kind === 'robber' && !p.dead);
      const cp = r.chestPos();
      const camPos = G.camera.getWorldPosition(cp.clone().set(0, 0, 0));
      const dir = cp.clone().sub(camPos).normalize();
      const hitPt = cp.clone().addScaledVector(dir, -0.14);
      r.takeHit(36, dir, hitPt, 'chest');
      G.arsenal.hitscan(camPos, dir, 12);
      r.fireCd = 9;
      return { hp: r.hp, wounded: r.wounded, woundsCount: (r._wounds || []).length, woundZone: r.woundZone };
    });
    results.checks.panel1Hit = hitInfo;
    await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))));
    await page.screenshot({ path: path.join(SHOTS, 'p1_blood_hit.png') });

    // PANEL 2: Wounded robber clutching/holding wound with left hand while still aiming/aggressive one-handed
    await page.evaluate(() => {
      const G = VCAM.G, P = G.player;
      const r = G.people.find((p) => p.kind === 'robber' && !p.dead);
      P.pos.set(-4.1, 0, 2.55);
      P.yaw = 0.04; P.pitch = -0.06; P.flash = true;
      r.pos.set(-4.2, 0, -0.55);
      r.yaw = 0.12;
      r.hitT = 0; r.stun = 0; r.fireCd = 9; r.woundStagger = 0;
      r.alert = true; r.armed = true; r.wounded = true; r.knifeHostile = false; r.cqcBrawler = false;
      r.woundK = 0.98; // settled into wound-clutching pose while aiming one-handed
    });
    // Wait a few rendered frames so poseWound + one-handed poseAim render cleanly
    await wait(900);
    const p2Info = await page.evaluate(() => {
      const r = VCAM.G.people.find((p) => p.kind === 'robber' && !p.dead);
      return { hp: r.hp, wounded: r.wounded, woundK: +(r.woundK || 0).toFixed(2), wounds: (r._wounds || []).length };
    });
    results.checks.panel2Wound = p2Info;
    await page.screenshot({ path: path.join(SHOTS, 'p2_wounded_hold.png') });

    // PANEL 3: Close-quarters aggressive knife rush -> triggers realistic knife struggle cleanly
    await page.evaluate(() => {
      const G = VCAM.G, P = G.player;
      const r = G.people.find((p) => p.kind === 'robber' && !p.dead);
      G.knifeCd = 0;
      P.pos.set(-4.1, 0, 2.0);
      P.yaw = 0; P.pitch = 0; P.flash = true;
      r.pos.set(-4.1, 0, -0.4);
      r.yaw = 0;
      r.cqcBrawler = true; r.alert = true; r.aware = 1; r.stun = 0; r.hitT = 0;
      r.knifeHostile = false;
    });
    let struggleTriggered = false;
    for (let i = 0; i < 90; i++) {
      await wait(150);
      const st = await page.evaluate(() => !!VCAM.G.struggle);
      if (st) { struggleTriggered = true; break; }
    }
    results.checks.panel3Knife = { struggleTriggered };
    await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(res)))));
    await page.screenshot({ path: path.join(SHOTS, 'p3_knife_struggle.png') });

    // Mash F across several frames to verify struggle is cleanly winnable
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press('KeyF');
      await wait(80);
    }
    await wait(500);
    const struggleWon = await page.evaluate(() => ({
      struggleActive: !!VCAM.G.struggle,
      knifeCd: +(VCAM.G.knifeCd || 0).toFixed(2),
      playerDead: !!VCAM.G.player.dead,
    }));
    results.checks.panel3Won = struggleWon;

    // PANEL 4: Operator/teammate blood hit effect + local operator lens blood + downed robber floor blood pool
    const p4Info = await page.evaluate(() => {
      const G = VCAM.G, P = G.player;
      G.isCoop = true;
      P.pos.set(-4.1, 0, 2.45);
      P.yaw = 0; P.pitch = -0.14; P.flash = true;
      P.hp = 10; P.hurt(4, P.pos);
      window.UI && UI.hit(4);
      window.UI && UI.hit(3);
      // Put downed robber on open tiled floor left-of-center with expanding floor blood pool
      const deadR = G.people.find((p) => p.kind === 'robber' && p.dead);
      if (deadR) {
        deadR.pos.set(-4.95, 0, 0.15);
        deadR.root.position.copy(deadR.pos);
        deadR.wounded = true;
      }
      // Spawn co-op teammate operator cleanly in open center-right floor and hit them with realistic blood spray + wound stain
      let opHit = false, opWounds = 0;
      const CA = VCAM.CoopAvatars;
      if (CA) {
        CA.syncRoster([
          { id: 'me', slot: 0, callsign: 'LEAD', loadout: {} },
          { id: 'op2', slot: 1, callsign: 'BRAVO-2', loadout: { primary: 'carbine', helmet: 'olive', vest: 'olive', outfit: 'ranger' } },
        ], 'me', [[-4.1, 2.45, 0], [-3.75, 0.15, Math.PI]]);
        const av = CA.avatars && CA.avatars.get('op2');
        if (av) {
          av.pos.set(-3.75, 0, 0.15);
          av.root.position.set(-3.75, 0, 0.15);
          av.tgt.x = -3.75; av.tgt.z = 0.15; av.tgt.yaw = 0;
          av.cur.x = -3.75; av.cur.z = 0.15; av.cur.yaw = 0;
          av.root.rotation.y = Math.PI;
          av.root.updateMatrixWorld(true);
          const camPos = G.camera.getWorldPosition(av.pos.clone());
          const hitPt1 = av.pos.clone().add({ x: 0.02, y: 1.24, z: 0.16 });
          const hitPt2 = av.pos.clone().add({ x: -0.08, y: 1.10, z: 0.16 });
          const dir = hitPt1.clone().sub(camPos).normalize();
          av.takeBloodHit(hitPt1, dir, 'torso');
          av.takeBloodHit(hitPt2, dir, 'torso');
          opHit = true;
          opWounds = (av._wounds || []).length;
        }
      }
      return { opHit, opWounds, lensDrops: (window.UI && UI.bloodDrops) ? UI.bloodDrops.length : 0 };
    });
    results.checks.panel4Operator = p4Info;
    await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))));
    await page.screenshot({ path: path.join(SHOTS, 'p4_operator_blood.png') });
    await page.close();

    // ===== 2. IPHONE LANDSCAPE 844x390 (TOUCH, SAFARI UA, LOW QUALITY) =====
    const mob = await browser.newPage();
    await mob.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1');
    await mob.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    mob.on('console', (m) => { if (m.type() === 'error') results.iphoneErrors.push('CONSOLE: ' + m.text()); });
    mob.on('pageerror', (e) => results.iphoneErrors.push('PAGEERR: ' + e.message));

    await mob.goto(base + '?nointro=1&touch=1', { waitUntil: 'domcontentloaded' });
    await mob.waitForFunction('window.VCAM && VCAM.ready', { timeout: 120000, polling: 400 });
    await mob.evaluate(() => { VCAM.start(); });
    await mob.waitForFunction('window.VCAM && VCAM.G && VCAM.G.playing && VCAM.G.people && VCAM.G.people.length > 0', { timeout: 90000 });
    await wait(700);

    const mobCheck = await mob.evaluate(() => {
      const G = VCAM.G, P = G.player;
      const r = G.people.find((p) => p.kind === 'robber' && !p.dead);
      P.pos.set(-3.2, 0, 2.2); P.yaw = 0; P.flash = true;
      r.pos.set(-3.2, 0, 0.0); r.yaw = 0; r.alert = true; r.aware = 1;
      const cp = r.chestPos();
      const dir = cp.clone().sub(G.camera.getWorldPosition(cp.clone().set(0, 0, 0))).normalize();
      r.takeHit(35, dir, cp, 'chest');
      P.hurt(3, r.pos);
      window.UI && UI.hit(3);
      return {
        quality: G.settings.quality,
        wounded: r.wounded,
        wounds: (r._wounds || []).length,
        lensDrops: window.UI ? UI.bloodDrops.length : 0,
        touchClass: document.body.classList.contains('touch'),
      };
    });
    results.checks.iphone = mobCheck;
    await wait(250);
    await mob.close();
  } finally {
    await browser.close();
    srv.close();
  }

  console.log('VERIFY_RESULTS:', JSON.stringify(results, null, 2));
}

runSuite().catch((e) => { console.error(e); process.exit(1); });
