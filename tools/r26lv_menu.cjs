const puppeteer = require('/tmp/pw/node_modules/puppeteer-core');
const fs = require('fs');
const OUT = '/workspace/vcam-r26-levels/notes/shots'; fs.mkdirSync(OUT, { recursive: true });
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const mode = process.argv[2] || 'iphone';
  const vp = mode === 'iphone' ? { width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1280, height: 720, deviceScaleFactor: 1 };
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage();
  await page.setViewport(vp); if (mode === 'iphone') await page.setUserAgent(UA);
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  await page.goto('http://localhost:8726/?q=low', { waitUntil: 'load' });
  await page.waitForFunction('window.VCAM && window.VCAM.ready', { timeout: 120000 });
  await sleep(1500);
  const report = { mode };
  const ov = async (sel) => page.evaluate((sel) => {
    const btns = [...document.querySelectorAll(sel)];
    return { n: btns.length, labels: btns.map((b) => b.textContent.trim()), minH: Math.min(...btns.map((b) => b.getBoundingClientRect().height)), minW: Math.min(...btns.map((b) => Math.round(b.getBoundingClientRect().width))),
      overflowX: document.documentElement.scrollWidth > innerWidth || document.body.scrollWidth > innerWidth, sw: document.documentElement.scrollWidth, iw: innerWidth,
      anyOff: btns.some((b) => { const r = b.getBoundingClientRect(); return r.right > innerWidth + 0.5 || r.left < -0.5; }) };
  }, sel);
  report.menu = await ov('#lvlSel .lv');
  await page.screenshot({ path: OUT + '/menu-' + mode + '.jpg', type: 'jpeg', quality: 90 });
  // select each level from menu
  report.menuSel = {};
  for (const id of ['motel', 'bank', 'gas']) {
    await page.click('#lvlSel .lv[data-lvl="' + id + '"]'); await sleep(2500);
    report.menuSel[id] = await page.evaluate(() => ({ level: VCAM.level, kick: document.getElementById('mKick').textContent }));
  }
  // coop lobby
  await page.click('#bCoop'); await sleep(800);
  await page.click('#bCoopHost'); await sleep(2500);
  report.coop = await ov('#coopLvls .clv');
  report.coopHostVisible = await page.evaluate(() => !document.getElementById('coopHostBox').classList.contains('hidden'));
  await page.screenshot({ path: OUT + '/coop-' + mode + '.jpg', type: 'jpeg', quality: 90 });
  report.coopSel = {};
  for (const id of ['motel', 'bank']) { await page.click('#coopLvls .clv[data-lvl="' + id + '"]'); await sleep(2500); report.coopSel[id] = await page.evaluate(() => VCAM.level); }
  await page.click('#bCoopBack').catch(() => {});
  report.errs = errs;
  console.log(JSON.stringify(report, null, 1));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
