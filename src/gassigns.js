// r18: sign atlas (aisle signs, headers, menu board, plates, banner), poster atlas, window decals.
import * as THREE from 'three';
import { mkCanvas, fitText, logo, rng } from './gasatlas.js';
import { rrect } from './gasutil.js';

export const SIGN = {
  aisle1: [0, 0, 512, 128], aisle2: [512, 0, 512, 128], aisle3: [0, 128, 512, 128], aisle4: [512, 128, 512, 128], aisle5: [0, 256, 512, 128],
  tobacco: [512, 256, 512, 128], lotto: [0, 384, 512, 128], atm: [512, 384, 512, 128], banner: [0, 512, 1024, 128],
  emp: [0, 640, 256, 128], restroom: [256, 640, 256, 128], menu: [512, 640, 512, 384], ice: [0, 768, 256, 128], pay: [256, 768, 256, 128], cashonly: [0, 896, 256, 128], thanks: [256, 896, 256, 128]
};
function plate(g, r, bg, fg, text, sub, opt = {}) {
  const [x, y, w, h] = r; g.save(); g.translate(x, y);
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, opt.bg2 || bg); gr.addColorStop(1, bg); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.strokeStyle = opt.border || fg; g.lineWidth = Math.max(3, h * 0.035); g.strokeRect(g.lineWidth, g.lineWidth, w - g.lineWidth * 2, h - g.lineWidth * 2);
  g.fillStyle = fg; fitText(g, text, w / 2 + (opt.dx || 0), sub ? h * 0.38 : h * 0.52, w * 0.86 - (opt.pad || 0), h * (sub ? 0.46 : 0.56), '900', 'Arial Black, Arial, sans-serif');
  if (sub) { g.fillStyle = opt.subFg || fg; fitText(g, sub, w / 2, h * 0.78, w * 0.8, h * 0.2, 'bold'); }
  g.restore();
}
let _sign = null;
export function signAtlas() {
  if (_sign) return _sign; const cv = mkCanvas(1024, 1024), g = cv.getContext('2d'); g.fillStyle = '#222'; g.fillRect(0, 0, 1024, 1024);
  plate(g, SIGN.aisle1, '#b8161e', '#ffffff', 'AISLE 1', 'CHIPS · SNACKS · NUTS', { bg2: '#e02a30' });
  plate(g, SIGN.aisle2, '#16408a', '#ffffff', 'AISLE 2', 'SODA · ENERGY · WATER', { bg2: '#2a60b8' });
  plate(g, SIGN.aisle3, '#116a3a', '#ffffff', 'AISLE 3', 'COLD DRINKS · ICE', { bg2: '#22964e' });
  plate(g, SIGN.aisle4, '#2a2a2e', '#ffd23a', 'COFFEE', 'HOT FOODS · FRESH', { bg2: '#44444a' });
  plate(g, SIGN.aisle5, '#b8161e', '#ffffff', 'CANDY · GUM', 'MINTS · IMPULSE', { bg2: '#e02a30' });
  plate(g, SIGN.tobacco, '#15171a', '#e8c060', 'TOBACCO', 'ASK FOR ID · 21+', { bg2: '#2a2d32' });
  plate(g, SIGN.lotto, '#0e5a2a', '#ffe14a', 'LOTTERY', 'SCRATCH-OFFS · QUICK PICK', { bg2: '#1a8a44' });
  plate(g, SIGN.atm, '#10304e', '#ffffff', 'ATM', 'CASH BACK AVAILABLE', { bg2: '#1f5a94' });
  plate(g, SIGN.banner, '#102a5a', '#ffffff', 'ICE COLD DRINKS', null, { bg2: '#1c4a96', border: '#e8283a' });
  plate(g, SIGN.emp, '#d8d8d4', '#a01218', 'EMPLOYEES ONLY', null, { border: '#a01218' });
  plate(g, SIGN.restroom, '#2a4a7a', '#ffffff', 'RESTROOM', 'ASK CLERK FOR KEY', {});
  plate(g, SIGN.ice, '#1a5ab0', '#ffffff', 'ICE', 'BAGGED · 10 LB', {});
  plate(g, SIGN.pay, '#d8202a', '#ffffff', 'PAY INSIDE', 'AFTER 10 PM', {});
  plate(g, SIGN.cashonly, '#e8e4d8', '#1a1a1a', 'CASH ONLY', 'AFTER MIDNIGHT', { border: '#a01218' });
  plate(g, SIGN.thanks, '#2a2a2e', '#f2f2f2', 'THANK YOU', 'PLEASE COME AGAIN', {});
  // menu board
  { const [x, y, w, h] = SIGN.menu; g.save(); g.translate(x, y); g.fillStyle = '#14100c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d8a02a'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = '#d8202a'; g.fillRect(12, 12, w - 24, 70); g.fillStyle = '#fff'; fitText(g, 'HOT FOODS', w / 2, 48, w - 60, 56, '900', 'Arial Black, Arial, sans-serif');
    const items = [['HOT DOG', '1.99'], ['ROLLER GRILL 2 FOR', '3.50'], ['PIZZA SLICE', '2.99'], ['BREAKFAST SANDWICH', '3.49'], ['CHICKEN TAQUITO', '1.79'], ['COFFEE  S / M / L', '.99 1.49 1.99']];
    items.forEach((it, i) => { const yy = 118 + i * 38; g.fillStyle = '#ffd23a'; g.font = 'bold 26px Arial'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(it[0], 28, yy); g.textAlign = 'right'; g.fillStyle = '#fff'; g.fillText(it[1], w - 28, yy); g.fillStyle = 'rgba(255,255,255,0.25)'; for (let k = 0; k < 40; k++) g.fillRect(250 + k * 5, yy + 12, 2, 1); });
    g.fillStyle = '#ffd23a'; fitText(g, 'FRESH COFFEE ALL DAY · REFILLS 0.75', w / 2, h - 30, w - 40, 20, 'bold'); g.restore(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; _sign = t; return t;
}
export function signUV(name, pad = 0.004) { const [x, y, w, h] = SIGN[name]; return [x / 1024 + pad, 1 - (y + h) / 1024 + pad, w / 1024 - pad * 2, h / 1024 - pad * 2]; }

// ----- posters (4 x 256x512) -----
let _post = null;
export function posterAtlas() {
  if (_post) return _post; const cv = mkCanvas(1024, 512), g = cv.getContext('2d'); const R = rng(88);
  const frame = (i, c1, c2) => { g.save(); g.translate(i * 256, 0); const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, c1); gr.addColorStop(1, c2); g.fillStyle = gr; g.fillRect(0, 0, 256, 512); g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 6; g.strokeRect(5, 5, 246, 502); };
  frame(0, '#5a2a14', '#1a0c06'); g.fillStyle = '#ffe9c8'; fitText(g, 'FRESH', 128, 56, 200, 50, '900', 'Arial Black, Arial'); fitText(g, 'COFFEE', 128, 108, 220, 56, '900', 'Arial Black, Arial');
  g.fillStyle = '#f4f0e8'; rrect(g, 78, 190, 100, 130, 12); g.fill(); g.fillStyle = '#7a3a1a'; g.fillRect(78, 190, 100, 40); g.fillStyle = '#c8202a'; g.fillRect(78, 248, 100, 22); g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 5; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(100 + i * 28, 170); g.bezierCurveTo(90 + i * 28, 150, 118 + i * 28, 130, 104 + i * 28, 110); g.stroke(); }
  g.fillStyle = '#ffd23a'; fitText(g, 'ANY SIZE 0.99', 128, 380, 220, 34, 'bold'); g.fillStyle = '#fff'; fitText(g, 'HOT · FRESH · ALL DAY', 128, 430, 220, 18, 'bold'); g.restore();
  frame(1, '#0e7a38', '#043a18'); g.fillStyle = '#ffe14a'; fitText(g, 'SCRATCH', 128, 60, 220, 52, '900', 'Arial Black, Arial'); fitText(g, '& WIN', 128, 118, 220, 56, '900', 'Arial Black, Arial');
  for (let i = 0; i < 6; i++) { g.fillStyle = ['#ffe14a', '#e8383a', '#2a9ad8'][i % 3]; g.save(); g.translate(128 + (i % 3 - 1) * 74, 230 + (i / 3 | 0) * 120); g.rotate((i - 3) * 0.08); rrect(g, -30, -45, 60, 90, 6); g.fill(); g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillRect(-20, -30, 40, 20); g.restore(); }
  g.fillStyle = '#fff'; fitText(g, 'TOP PRIZE $1,000,000', 128, 450, 220, 20, 'bold'); g.restore();
  frame(2, '#101214', '#000'); g.fillStyle = '#9aff2a'; fitText(g, 'VOLT', 128, 80, 220, 90, '900', 'Arial Black, Arial'); g.fillStyle = '#fff'; fitText(g, 'ENERGY', 128, 150, 220, 40, '900', 'Arial Black, Arial');
  g.fillStyle = '#1c1f22'; rrect(g, 88, 200, 80, 170, 14); g.fill(); g.fillStyle = '#9aff2a'; g.fillRect(88, 250, 80, 70); logo(g, 'bolt', 128, 285, 24, '#101214', '#101214'); g.fillStyle = '#9aff2a'; fitText(g, '2 FOR $4', 128, 420, 220, 40, '900', 'Arial Black, Arial'); g.restore();
  frame(3, '#e8a21a', '#8a4a06'); g.fillStyle = '#fff'; fitText(g, 'BREAKFAST', 128, 64, 230, 40, '900', 'Arial Black, Arial'); fitText(g, 'ALL DAY', 128, 110, 220, 44, '900', 'Arial Black, Arial');
  g.fillStyle = '#e8c88a'; g.beginPath(); g.ellipse(128, 250, 84, 40, 0, 0, 7); g.fill(); g.fillStyle = '#f8e03a'; g.beginPath(); g.ellipse(128, 238, 70, 22, 0, 0, 7); g.fill(); g.fillStyle = '#b8541a'; g.fillRect(48, 256, 160, 16); g.fillStyle = '#e8c88a'; g.beginPath(); g.ellipse(128, 285, 84, 34, 0, 0, 7); g.fill();
  g.fillStyle = '#2a1408'; fitText(g, 'SANDWICH + COFFEE 4.49', 128, 400, 230, 26, 'bold'); g.restore();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; _post = t; return t;
}
export const POSTER_UV = (i) => [i / 4, 0, 0.25, 1];

// ----- window decals (transparent), 1024x512 -----
export const DECAL = { coffee: [0, 0, 400, 256], lotto: [400, 0, 300, 256], atm: [700, 0, 300, 256], cash: [0, 256, 400, 256], cold: [400, 256, 400, 128], hours: [400, 384, 400, 128], brand: [800, 256, 224, 256] };
let _dec = null;
export function decalAtlas() {
  if (_dec) return _dec; const cv = mkCanvas(1024, 512), g = cv.getContext('2d'); g.clearRect(0, 0, 1024, 512);
  const bubble = (r, col, border) => { const [x, y, w, h] = r; g.fillStyle = col; rrect(g, x + 6, y + 6, w - 12, h - 12, 26); g.fill(); g.strokeStyle = border; g.lineWidth = 6; g.stroke(); };
  { const r = DECAL.coffee; bubble(r, 'rgba(120,28,18,0.94)', '#fff'); g.fillStyle = '#fff'; fitText(g, 'HOT COFFEE', r[0] + 200, 80, 340, 70, '900', 'Arial Black, Arial'); g.fillStyle = '#ffd23a'; fitText(g, '99¢', r[0] + 260, 170, 180, 100, '900', 'Arial Black, Arial'); g.fillStyle = '#f4f0e8'; rrect(g, r[0] + 60, 120, 70, 90, 8); g.fill(); g.fillStyle = '#7a3a1a'; g.fillRect(r[0] + 60, 120, 70, 26); }
  { const r = DECAL.lotto; bubble(r, 'rgba(12,110,50,0.94)', '#ffe14a'); g.fillStyle = '#ffe14a'; fitText(g, 'LOTTERY', r[0] + 150, 90, 250, 60, '900', 'Arial Black, Arial'); g.fillStyle = '#fff'; fitText(g, 'PLAY HERE', r[0] + 150, 160, 240, 44, 'bold'); logo(g, 'star', r[0] + 150, 214, 18, '#ffe14a', '#fff'); }
  { const r = DECAL.atm; bubble(r, 'rgba(16,48,110,0.94)', '#fff'); g.fillStyle = '#fff'; fitText(g, 'ATM', r[0] + 150, 100, 220, 110, '900', 'Arial Black, Arial'); g.fillStyle = '#ffd23a'; fitText(g, 'INSIDE', r[0] + 150, 190, 200, 44, 'bold'); }
  { const r = DECAL.cash; bubble(r, 'rgba(236,236,230,0.94)', '#a01218'); g.fillStyle = '#a01218'; fitText(g, 'WE ACCEPT', r[0] + 200, 70, 340, 52, '900', 'Arial Black, Arial'); const cols = ['#1a3a8a', '#d8202a', '#2a9ad8', '#f2a21a']; cols.forEach((c, i) => { g.fillStyle = c; rrect(g, r[0] + 40 + i * 84, 120, 70, 50, 8); g.fill(); g.fillStyle = '#fff'; g.fillRect(r[0] + 48 + i * 84, 140, 54, 6); }); g.fillStyle = '#222'; fitText(g, 'CREDIT · DEBIT · EBT', r[0] + 200, 215, 340, 34, 'bold'); }
  { const r = DECAL.cold; bubble(r, 'rgba(18,70,150,0.94)', '#fff'); g.fillStyle = '#fff'; fitText(g, 'COLD DRINKS', r[0] + 200, r[1] + 64, 360, 66, '900', 'Arial Black, Arial'); }
  { const r = DECAL.hours; g.fillStyle = 'rgba(240,240,236,0.95)'; rrect(g, r[0] + 6, r[1] + 6, r[2] - 12, r[3] - 12, 14); g.fill(); g.fillStyle = '#a01218'; fitText(g, 'OPEN 24 HOURS', r[0] + 200, r[1] + 48, 360, 52, '900', 'Arial Black, Arial'); g.fillStyle = '#222'; fitText(g, '7 DAYS A WEEK', r[0] + 200, r[1] + 94, 340, 30, 'bold'); }
  { const r = DECAL.brand; g.fillStyle = 'rgba(0,0,0,0.0)'; g.fillRect(r[0], r[1], r[2], r[3]); g.fillStyle = '#e8283a'; g.beginPath(); g.arc(r[0] + 112, r[1] + 112, 100, 0, 7); g.fill(); g.fillStyle = '#fff'; fitText(g, 'QUIK', r[0] + 112, r[1] + 88, 150, 54, '900', 'Arial Black, Arial'); fitText(g, 'STOP', r[0] + 112, r[1] + 146, 150, 54, '900', 'Arial Black, Arial'); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; _dec = t; return t;
}
export function decalUV(name) { const [x, y, w, h] = DECAL[name]; return [x / 1024, 1 - (y + h) / 512, w / 1024, h / 512]; }
