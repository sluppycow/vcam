const puppeteer = require('/tmp/pw/node_modules/puppeteer-core');
(async () => {
  const [w, h, mob, out, q = ''] = process.argv.slice(2);
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage(); await p.setViewport({ width: +w, height: +h, isMobile: mob === '1', hasTouch: mob === '1', deviceScaleFactor: 1 });
  const logs = []; p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text()); }); p.on('pageerror', (e) => logs.push('PAGEERR ' + e.message)); p.on('requestfailed', (r) => logs.push('REQFAIL ' + r.url())); p.on('response', (r) => { if (r.status() >= 400) logs.push('HTTP ' + r.status() + ' ' + r.url()); });
  await p.goto((process.env.BASE || 'http://127.0.0.1:8811/index.html') + q);
  try { await p.waitForFunction('window.VCAM && VCAM.ready', { timeout: 60000, polling: 500 }); } catch (e) { console.log('NOTREADY', await p.evaluate(() => location.href + ' ' + document.body.innerHTML.length + ' ' + (document.getElementById('loadMsg')||{}).textContent)); console.log(logs.join(' | ')); await b.close(); return; }
  const shot = async (n) => { await p.screenshot({ path: out + n + '.png' }); };
  const ev = (s) => p.evaluate(s); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  try { await require(process.env.STEPS)({ p, ev, shot, wait, logs }); } catch (e) { console.log('STEPERR', e.message); }
  console.log('LOGS:\n' + logs.slice(0, 40).join('\n'));
  await b.close();
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
