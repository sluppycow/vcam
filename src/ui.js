import { G } from './state.js';
export const IN = { mx: 0, my: 0, lookX: 0, lookY: 0, fire: false, firePress: false, ads: false, sprint: false, leanL: false, leanR: false, crouchPress: false, flashPress: false, press: new Set() };
const $ = (id) => document.getElementById(id);
export const isTouch = /[?&]touch=1/.test(location.search) || (!/[?&]touch=0/.test(location.search) && (('ontouchstart' in window) || navigator.maxTouchPoints > 0) && matchMedia('(pointer: coarse)').matches);
const keys = {};
export function initInput(onPause) {
  document.body.classList.toggle('touch', isTouch);
  addEventListener('keydown', (e) => { if (e.repeat) return; keys[e.code] = true; const c = e.code;
    if (c === 'KeyF') { IN.press.add('use'); IN.mash = (IN.mash || 0) + 1; } if (c === 'Space') { IN.mash = (IN.mash || 0) + 1; e.preventDefault(); } if (c === 'KeyB') IN.press.add('breach'); if (c === 'KeyG') IN.press.add('yell'); if (c === 'KeyR') IN.press.add('reload'); if (c === 'KeyI') IN.press.add('inspect'); if (c === 'KeyT') IN.flashPress = true; if (c === 'Digit1') IN.press.add('w1'); if (c === 'Digit2') IN.press.add('w2'); if (c === 'ControlLeft' || c === 'KeyC') { IN.crouchPress = true; e.preventDefault(); } if (c === 'Escape' || c === 'KeyP') onPause(); });
  addEventListener('keyup', (e) => { keys[e.code] = false; if (e.code === 'KeyF') IN.press.add('useUp'); });
  // r23 HUD: PC hold-to-lean must never stick if keyup is lost (alt-tab, pointer-lock exit, tab hidden)
  const clearKeys = () => { for (const k in keys) keys[k] = false; IN.sprint = false; if (!isTouch) { IN.leanL = false; IN.leanR = false; IN.mx = IN.my = 0; } };
  addEventListener('blur', clearKeys); document.addEventListener('visibilitychange', () => { if (document.hidden) clearKeys(); });
  addEventListener('mousemove', (e) => { if (document.pointerLockElement) { IN.lookX += e.movementX * 0.0022; IN.lookY += e.movementY * 0.0022; } });
  addEventListener('mousedown', (e) => { if (!G.playing) return; if (!document.pointerLockElement && !isTouch) { lock(); return; } if (e.button === 0) { IN.fire = true; IN.firePress = true; } if (e.button === 2) IN.ads = true; });
  addEventListener('mouseup', (e) => { if (e.button === 0) IN.fire = false; if (e.button === 2) IN.ads = false; });
  addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && G.playing && !isTouch && !G.ending) onPause(true); });
  if (isTouch) initTouch();
}
export function lock() { if (isTouch) return; const c = document.getElementById('c'); try { const p = c.requestPointerLock && c.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
export function pollKeys() { if (isTouch) return; IN.mx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0); IN.my = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0); IN.sprint = !!(keys.ShiftLeft || keys.ShiftRight); IN.leanL = !!keys.KeyQ; IN.leanR = !!keys.KeyE; }
function initTouch() {
  const stick = $('stick'), knob = $('knob'); let sid = null, sx = 0, sy = 0, lid = null, lx = 0, ly = 0;
  stick.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; sid = t.identifier; const r = stick.getBoundingClientRect(); sx = r.left + r.width / 2; sy = r.top + r.height / 2; e.preventDefault(); }, { passive: false });
  const look = $('lookpad');
  look.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; lid = t.identifier; lx = t.clientX; ly = t.clientY; e.preventDefault(); }, { passive: false });
  addEventListener('touchmove', (e) => { for (const t of e.changedTouches) { if (t.identifier === sid) { let dx = (t.clientX - sx) / 46, dy = (t.clientY - sy) / 46; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } IN.mx = dx; IN.my = -dy; IN.sprint = l > 1.35; knob.style.transform = 'translate(' + dx * 34 + 'px,' + dy * 34 + 'px)'; } else if (t.identifier === lid || t.target.closest && t.target.closest('#bFire')) { if (t.identifier !== lid) { lid = t.identifier; lx = t.clientX; ly = t.clientY; } IN.lookX += (t.clientX - lx) * 0.0045; IN.lookY += (t.clientY - ly) * 0.0045; lx = t.clientX; ly = t.clientY; } } }, { passive: false });
  addEventListener('touchend', (e) => { for (const t of e.changedTouches) { if (t.identifier === sid) { sid = null; IN.mx = IN.my = 0; IN.sprint = false; knob.style.transform = ''; } if (t.identifier === lid) lid = null; } });
  const btn = (id, down, up) => { const b = $(id); if (!b) return; b.addEventListener('touchstart', (e) => { e.preventDefault(); b.classList.add('on'); down(e); }, { passive: false }); b.addEventListener('touchend', (e) => { e.preventDefault(); b.classList.remove('on'); up && up(e); }, { passive: false }); };
  btn('bFire', (e) => { IN.fire = true; IN.firePress = true; const t = e.changedTouches[0]; lid = t.identifier; lx = t.clientX; ly = t.clientY; }, () => { IN.fire = false; });
  btn('bAds', () => { IN.ads = !IN.ads; $('bAds').classList.toggle('lit', IN.ads); });
  btn('bLeanL', () => { IN.leanL = !IN.leanL; IN.leanR = false; syncLean(); }); btn('bLeanR', () => { IN.leanR = !IN.leanR; IN.leanL = false; syncLean(); });
  btn('bUse', () => { IN.press.add('use'); IN.mash = (IN.mash || 0) + 1; }, () => IN.press.add('useUp')); btn('bBreach', () => IN.press.add('breach')); btn('bYell', () => IN.press.add('yell')); btn('bReload', () => IN.press.add('reload')); btn('bLight', () => { IN.flashPress = true; }); btn('bSwap', () => IN.press.add('swap')); btn('bCrouch', () => { IN.crouchPress = true; }); btn('bInspect', () => IN.press.add('inspect')); btn('bMash', () => { IN.mash = (IN.mash || 0) + 1; }); btn('bPause', () => window.VCAM && VCAM.pause());
}
function syncLean() { $('bLeanL').classList.toggle('lit', IN.leanL); $('bLeanR').classList.toggle('lit', IN.leanR); }
// ---------- HUD ----------
let subT = 0, warnT = 0, promptTxt = '';
export const UI = {
  sub(t, dur = 3) { const s = $('sub'); s.textContent = t; s.style.opacity = 1; subT = dur; },
  warn(t, color = 'red', dur = 2.2) { const w = $('warn'); w.textContent = t; w.className = 'show ' + color; warnT = dur; },
  spot(t, color) { const s = $('spot'); if (!t) { s.className = ''; return; } const lab = s.querySelector('.lab'); if (!lab) { s.textContent = t; s.className = 'show ' + color; return; }
    // r23 HUD: tactical banner - strip the old glyph prefix, fill label + monospace readout
    const key = t + color; if (s.dataset.k !== key) { s.dataset.k = key; lab.textContent = t.replace(/^[^A-Za-z]+/, '').replace(/\s+[—-]\s+/, ' · ');
      const rd = s.querySelector('.rd'); rd.textContent = color === 'red' ? 'THREAT // ARMED' : color === 'amber' ? 'STATUS // COMPLIANT' : /SECURED/.test(t) ? 'CIVILIAN // SECURED' : 'CIVILIAN // HOLD FIRE'; }
    s.className = 'show ' + color; },
  prompt(t) { if (t === promptTxt) return; promptTxt = t; const p = $('prompt'); p.innerHTML = t || ''; p.style.opacity = t ? 1 : 0; },
  xp(n, label) { G.stats.xp = (G.stats.xp || 0) + n; const tot = (+localStorage.getItem('vcam.xp') || 0) + n; localStorage.setItem('vcam.xp', tot); const d = document.createElement('div'); d.className = 'xpPop' + (n >= 180 ? ' hi' : n <= 0 ? ' bad' : ''); d.textContent = (n > 0 ? '+' : '') + n + ' XP · ' + label; $('xpPops').appendChild(d); setTimeout(() => d.remove(), 2600); },
  bloodDrops: [],
  hit(dmg = 2) {
    const h = $('hurt'); if (h) { h.style.opacity = 1; setTimeout(() => (h.style.opacity = 0), 160); }
    G.staticBurst = Math.max(G.staticBurst || 0, 0.45);
    // Realistic dark-crimson bodycam lens spatter around outer edges (never blocking center reticle)
    const n = Math.min(9, 3 + Math.ceil((dmg || 2) * 0.9));
    for (let i = 0; i < n; i++) {
      const edge = Math.random();
      let nx, ny;
      if (edge < 0.35) { nx = Math.random() < 0.5 ? 0.03 + Math.random() * 0.22 : 0.75 + Math.random() * 0.22; ny = 0.08 + Math.random() * 0.84; }
      else { nx = 0.06 + Math.random() * 0.88; ny = Math.random() < 0.5 ? 0.03 + Math.random() * 0.20 : 0.76 + Math.random() * 0.21; }
      this.bloodDrops.push({
        x: nx, y: ny,
        r: 4 + Math.random() * 14,
        drip: Math.random() < 0.45 ? 10 + Math.random() * 28 : 0,
        dripV: 4 + Math.random() * 9,
        life: 6.5 + Math.random() * 4.0,
        max: 10.0,
        alpha: 0.48 + Math.random() * 0.34,
        seed: Math.random() * 6.28,
      });
    }
    if (this.bloodDrops.length > 34) this.bloodDrops.splice(0, this.bloodDrops.length - 34);
  },
  _drawBloodLens(dt) {
    const cv = $('bloodLens'); if (!cv) return;
    if (!this.bloodDrops.length) { if (cv._drawn) { const g = cv.getContext('2d'); g && g.clearRect(0, 0, cv.width, cv.height); cv._drawn = false; } return; }
    const w = Math.max(320, Math.min(960, Math.round(innerWidth * 0.65)));
    const h = Math.max(180, Math.min(540, Math.round(innerHeight * 0.65)));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const g = cv.getContext('2d'); if (!g) return;
    g.clearRect(0, 0, w, h); cv._drawn = true;
    for (let i = this.bloodDrops.length - 1; i >= 0; i--) {
      const b = this.bloodDrops[i]; b.life -= dt;
      if (b.life <= 0) { this.bloodDrops.splice(i, 1); continue; }
      if (b.drip > 0) { b.y += (b.dripV * dt) / h; b.drip = Math.max(0, b.drip - b.dripV * dt); }
      const fade = Math.min(1, b.life / 2.2) * b.alpha;
      const cx = b.x * w, cy = b.y * h, rad = b.r * (w / 720);
      const gr = g.createRadialGradient(cx, cy, rad * 0.1, cx, cy, rad);
      gr.addColorStop(0, 'rgba(68,4,5,' + fade.toFixed(3) + ')');
      gr.addColorStop(0.58, 'rgba(96,8,9,' + (fade * 0.78).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(70,4,4,0)');
      g.fillStyle = gr;
      g.beginPath(); g.ellipse(cx, cy, rad * (0.85 + 0.25 * Math.sin(b.seed)), rad * 1.15, Math.sin(b.seed) * 0.4, 0, Math.PI * 2); g.fill();
      if (b.drip > 0) {
        g.strokeStyle = 'rgba(78,5,6,' + (fade * 0.55).toFixed(3) + ')';
        g.lineWidth = Math.max(1.2, rad * 0.22);
        g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(b.seed) * 1.5, cy - rad * 1.9); g.stroke();
      }
    }
  },
  progress(k, label) { const b = $('hold'); if (k <= 0) { b.style.opacity = 0; return; } b.style.opacity = 1; b.querySelector('i').style.width = (k * 100) + '%'; b.querySelector('span').textContent = label; },
  update(dt, P, W) {
    subT -= dt; if (subT <= 0) $('sub').style.opacity = 0; warnT -= dt; if (warnT <= 0) $('warn').className = '';
    const h = W.hud(); $('wname').textContent = h.name; $('ammo').textContent = h.reloading ? 'RELOAD' : h.ammo; $('reserve').textContent = '/ ' + h.reserve;
    $('hpv').textContent = P.hp + ' / 20'; $('hpbar').style.width = (P.hp / 20 * 100) + '%'; $('hpbar').className = P.hp <= 6 ? 'crit' : P.hp <= 10 ? 'low' : '';
    const d = new Date(); const pad = (n) => String(n).padStart(2, '0'); $('ts').textContent = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
    $('rec').style.visibility = (Math.floor(G.time * 1.6) % 2) ? 'visible' : 'hidden';
    $('vig').style.opacity = Math.min(0.95, P.hurtT * 0.95 + (P.hp <= 12 ? (12 - P.hp) * 0.045 : 0) + (P.hp <= 6 ? 0.25 + Math.sin(G.time * 5) * 0.12 : 0));
    this._drawBloodLens(dt);
    $('xpTot').textContent = 'XP ' + ((+localStorage.getItem('vcam.xp')) || 0) + (G.stats.xp ? ' (+' + G.stats.xp + ')' : ''); $('lightInd').textContent = P.flash ? 'LIGHT ON' : 'LIGHT OFF';
    $('leanInd').textContent = Math.abs(P.lean) > 0.3 ? (P.lean < 0 ? '◀ LEAN L' : 'LEAN R ▶') : (P.crouching ? 'CROUCH' : '');
    const rob = G.people.filter((p) => p.kind === 'robber'); $('obj').textContent = 'SUSPECTS ' + rob.filter((p) => p.dead || p.cuffed).length + '/' + rob.length + ' · HOSTAGES ' + G.people.filter((p) => p.kind === 'hostage' && p.secured).length + '/' + G.people.filter((p) => p.kind === 'hostage').length;
  },
};
window.UI = UI;
