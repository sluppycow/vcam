// r18: procedural product atlas (bags, bottles, cans, boxes), price tags and instanced shelf stock. No external art, invented brands.
import * as THREE from 'three';

export function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function shade(hex, k) { const c = new THREE.Color(hex); if (k >= 0) c.lerp(new THREE.Color(0xffffff), k); else c.lerp(new THREE.Color(0x000000), -k); return '#' + c.getHexString(); }
export function fitText(g, text, cx, cy, maxW, size, weight, family) {
  let s = size; g.font = (weight || 'bold') + ' ' + s + 'px ' + (family || 'Arial, Helvetica, sans-serif');
  while (g.measureText(text).width > maxW && s > 5) { s -= 1; g.font = (weight || 'bold') + ' ' + s + 'px ' + (family || 'Arial, Helvetica, sans-serif'); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, cx, cy); return s;
}
export function logo(g, kind, cx, cy, r, c1, c2) {
  g.save(); g.translate(cx, cy); g.fillStyle = c1; g.strokeStyle = c2; g.lineWidth = Math.max(1, r * 0.12);
  if (kind === 'bolt') { g.beginPath(); g.moveTo(r * 0.2, -r); g.lineTo(-r * 0.6, r * 0.1); g.lineTo(-r * 0.05, r * 0.1); g.lineTo(-r * 0.3, r); g.lineTo(r * 0.7, -r * 0.2); g.lineTo(r * 0.1, -r * 0.2); g.closePath(); }
  else if (kind === 'flame') { g.beginPath(); g.moveTo(0, -r); g.bezierCurveTo(r * 0.9, -r * 0.2, r * 0.8, r * 0.9, 0, r); g.bezierCurveTo(-r * 0.9, r * 0.9, -r * 0.8, -r * 0.1, -r * 0.2, -r * 0.4); g.bezierCurveTo(-r * 0.1, -r * 0.2, r * 0.05, -r * 0.5, 0, -r); }
  else if (kind === 'star') { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); }
  else if (kind === 'diamond') { g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.8, 0); g.lineTo(0, r); g.lineTo(-r * 0.8, 0); g.closePath(); }
  else if (kind === 'wave') { g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill(); g.stroke(); g.strokeStyle = c2; g.lineWidth = r * 0.18; g.beginPath(); for (let i = 0; i < 3; i++) { g.moveTo(-r * 0.7, -r * 0.35 + i * r * 0.35); g.bezierCurveTo(-r * 0.3, -r * 0.65 + i * r * 0.35, r * 0.3, -r * 0.05 + i * r * 0.35, r * 0.7, -r * 0.35 + i * r * 0.35); } g.stroke(); g.restore(); return; }
  else if (kind === 'mountain') { g.beginPath(); g.moveTo(-r, r * 0.7); g.lineTo(-r * 0.3, -r * 0.5); g.lineTo(0, 0); g.lineTo(r * 0.4, -r * 0.8); g.lineTo(r, r * 0.7); g.closePath(); }
  else if (kind === 'dune') { g.beginPath(); g.moveTo(-r, r * 0.6); g.quadraticCurveTo(-r * 0.4, -r * 0.8, r * 0.2, r * 0.1); g.quadraticCurveTo(r * 0.6, r * 0.5, r, r * 0.3); g.lineTo(r, r * 0.8); g.lineTo(-r, r * 0.8); g.closePath(); }
  else { g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); }
  g.fill(); g.stroke(); g.restore();
}

// ---------- brand lists (all invented) ----------
export const BAGS = [
  { n: 'KRINKL', f: 'Sea Salt', c: ['#d8232a', '#7a0c14', '#ffd23a'], l: 'bolt', t: 'chip' },
  { n: 'Brickyard', f: 'Smoky BBQ', c: ['#8a4a22', '#2a1408', '#ff9a2a'], l: 'flame', t: 'chip' },
  { n: 'DUNE', f: 'Sour Cream & Onion', c: ['#2c8a4a', '#0a3018', '#f2f0d0'], l: 'dune', t: 'chip' },
  { n: 'TORCHO', f: 'Fire Salsa', c: ['#e8501a', '#6a1206', '#ffe14a'], l: 'flame', t: 'chip' },
  { n: 'PUFFIN', f: 'Cheddar Puffs', c: ['#f0a81a', '#9a4c06', '#ffffff'], l: 'circle', t: 'puff' },
  { n: 'Rippl', f: 'Ridge Cut Original', c: ['#2a58b8', '#081a46', '#ffffff'], l: 'wave', t: 'chip' },
  { n: 'SALTY JACK', f: 'Jalapeno Kettle', c: ['#2e9a3a', '#0a3010', '#ffd23a'], l: 'star', t: 'chip' },
  { n: 'Pretz-Elle', f: 'Honey Mustard Twists', c: ['#e8b02a', '#6a3c0c', '#2a58b8'], l: 'diamond', t: 'pretzel' },
  { n: 'NUT HOUSE', f: 'Honey Roasted Peanuts', c: ['#c89a3a', '#4a2e0c', '#1a1a1a'], l: 'circle', t: 'nut' },
  { n: 'Ridgeline', f: 'Kettle Cooked Classic', c: ['#222428', '#050506', '#e8c060'], l: 'mountain', t: 'chip' },
  { n: 'Trail Mix Co.', f: 'Berry Nut Blend', c: ['#7a2a8a', '#260a34', '#f2c13a'], l: 'star', t: 'nut' },
  { n: 'Jerky Joe', f: 'Teriyaki Beef Jerky', c: ['#8a1a1a', '#260606', '#f2e0b0'], l: 'diamond', t: 'jerky' },
  { n: 'CORN CRUNCH', f: 'Nacho Cheese', c: ['#f06a1a', '#9a2606', '#ffe14a'], l: 'bolt', t: 'chip' },
  { n: 'Cheezy Pops', f: 'Extra Cheese Popcorn', c: ['#ffd23a', '#c88a06', '#c8202a'], l: 'circle', t: 'puff' },
  { n: 'Sweet Bites', f: 'Cinnamon Crunch', c: ['#c8581a', '#4a2006', '#f2e0b0'], l: 'wave', t: 'puff' },
  { n: 'Blue Tide', f: 'Lightly Salted', c: ['#2a8ac8', '#082e48', '#ffffff'], l: 'wave', t: 'chip' }
];
export const BOTTLES = [
  { n: 'ROCKET', f: 'COLA', liq: '#3a1a0c', c: ['#d8201e', '#7a0c0c', '#ffffff'], cap: '#d8201e', l: 'bolt' },
  { n: 'ZEST', f: 'Lemon-Lime', liq: '#d8e8b8', c: ['#2a9a3a', '#0a4a18', '#f2e83a'], cap: '#2a9a3a', l: 'star' },
  { n: 'Orange Blast', f: 'Orange Soda', liq: '#e8801a', c: ['#f08a10', '#a04a06', '#ffffff'], cap: '#f08a10', l: 'circle' },
  { n: 'GRAPE WAVE', f: 'Grape Soda', liq: '#5a1a78', c: ['#7a2a9a', '#2a0a3a', '#ffffff'], cap: '#7a2a9a', l: 'wave' },
  { n: 'ARCTIC', f: 'Spring Water', liq: '#d4e8f0', c: ['#2a7ac8', '#0a3a78', '#ffffff'], cap: '#2a7ac8', l: 'mountain' },
  { n: 'Peach Leaf', f: 'Iced Tea', liq: '#b8641a', c: ['#f0a060', '#8a3c10', '#2a6a2a'], cap: '#2a6a2a', l: 'flame' },
  { n: 'Island Punch', f: 'Fruit Punch', liq: '#d82a4a', c: ['#e8384e', '#7a0a20', '#ffe14a'], cap: '#e8384e', l: 'diamond' },
  { n: 'BLUE SURGE', f: 'Sports Drink', liq: '#1a6ad8', c: ['#1a50c8', '#06205a', '#e8f4ff'], cap: '#1a1a1a', l: 'bolt' }
];
export const CANS = [
  { n: 'ROCKET', f: 'COLA', c: ['#d8201e', '#6a0808', '#ffffff'], l: 'bolt' },
  { n: 'ROCKET', f: 'ZERO', c: ['#2a2c30', '#060606', '#d8201e'], l: 'bolt' },
  { n: 'ZEST', f: 'Lemon-Lime', c: ['#2a9a3a', '#0a4a18', '#f2e83a'], l: 'star' },
  { n: 'Orange Blast', f: 'Soda', c: ['#f08a10', '#a04a06', '#ffffff'], l: 'circle' },
  { n: 'VOLT', f: 'ENERGY', c: ['#101214', '#000000', '#9aff2a'], l: 'bolt' },
  { n: 'Barrel', f: 'Root Beer', c: ['#5a2c14', '#1a0a04', '#f2e0b0'], l: 'circle' },
  { n: 'Ginger Ale', f: 'Dry', c: ['#3a9a58', '#0a3a1c', '#f2e0b0'], l: 'diamond' },
  { n: 'BLUE SURGE', f: 'Sports', c: ['#1a50c8', '#06205a', '#e8f4ff'], l: 'bolt' }
];
export const BOXES = [
  { n: 'Choc Chunk', f: 'COOKIES', c: ['#6a3a1a', '#2a1408', '#ffd23a'], t: 'cookie' },
  { n: 'Creme Stacks', f: 'SANDWICH', c: ['#2a58b8', '#081a46', '#ffffff'], t: 'cookie' },
  { n: 'Corn Flake', f: 'CEREAL', c: ['#f0b820', '#9a5c06', '#c8202a'], t: 'bowl' },
  { n: 'Chewy', f: 'CANDY', c: ['#d8203a', '#6a0818', '#ffe14a'], t: 'candy' },
  { n: 'Wafer Bar', f: 'HAZELNUT', c: ['#8a5a2a', '#2a1808', '#f2e0b0'], t: 'cookie' },
  { n: 'Fruit Gems', f: 'FRUIT SNACKS', c: ['#7a2a9a', '#2a0a3a', '#ffe14a'], t: 'candy' },
  { n: 'Cheese Snaps', f: 'CRACKERS', c: ['#f06a1a', '#8a2606', '#ffffff'], t: 'cookie' },
  { n: 'ARCTIC', f: '24 PACK', c: ['#2a7ac8', '#0a3a78', '#ffffff'], t: 'water' }
];

const AW = 1024, AH = 1024;
export const CELL = { bag: { x: 0, y: 0, w: 128, h: 192, cols: 8 }, bottle: { x: 0, y: 384, w: 128, h: 256, cols: 8 }, can: { x: 0, y: 640, w: 128, h: 160, cols: 8 }, box: { x: 0, y: 800, w: 128, h: 224, cols: 8 } };
export function cellAttr(kind, i) { const C = CELL[kind]; const col = i % C.cols, row = (i / C.cols) | 0; const px = C.x + col * C.w, py = C.y + row * C.h; return [(px + 2) / AW, 1 - (py + C.h - 2) / AH, (C.w - 4) / AW, (C.h - 4) / AH]; }
function cellRect(kind, i) { const C = CELL[kind]; const col = i % C.cols, row = (i / C.cols) | 0; return [C.x + col * C.w, C.y + row * C.h, C.w, C.h]; }

function crimp(g, x, y, w, h, c, up) {
  g.fillStyle = c; g.fillRect(x, y, w, h);
  for (let i = 0; i < w; i += 3) { g.fillStyle = (i / 3) % 2 ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.28)'; g.fillRect(x + i, y, 1.5, h); }
  g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x, up ? y + h - 2 : y, w, 2);
}
function chipPile(g, cx, cy, kind, R) {
  const n = kind === 'nut' ? 14 : kind === 'pretzel' ? 6 : kind === 'jerky' ? 5 : 9;
  for (let i = 0; i < n; i++) {
    const a = R() * Math.PI * 2, d = R() * 22, x = cx + Math.cos(a) * d * 1.3, y = cy + Math.sin(a) * d * 0.7; g.save(); g.translate(x, y); g.rotate(R() * 6);
    if (kind === 'chip') { const gr = g.createRadialGradient(-3, -3, 1, 0, 0, 12); gr.addColorStop(0, '#ffe08a'); gr.addColorStop(1, '#c8861c'); g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, 12, 8, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(120,60,0,0.4)'; g.stroke(); }
    else if (kind === 'puff') { g.fillStyle = i % 2 ? '#ffb83a' : '#f09a1a'; g.beginPath(); g.arc(0, 0, 7 + R() * 3, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.arc(-2, -2, 2.5, 0, 7); g.fill(); }
    else if (kind === 'nut') { g.fillStyle = i % 3 ? '#c89048' : '#a8702a'; g.beginPath(); g.ellipse(0, 0, 6, 4.2, 0, 0, 7); g.fill(); }
    else if (kind === 'pretzel') { g.strokeStyle = '#a8641c'; g.lineWidth = 3.5; g.beginPath(); g.arc(-4, 0, 6, 0, 7); g.arc(4, 0, 6, 0, 7); g.stroke(); }
    else { g.fillStyle = '#5a2a14'; g.beginPath(); g.roundRect(-14, -4, 28, 8, 4); g.fill(); g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(-10, -2, 14, 2); }
    g.restore();
  }
}
function drawBag(g, x, y, w, h, s, R) {
  g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip();
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, shade(s.c[0], 0.12)); gr.addColorStop(0.6, s.c[0]); gr.addColorStop(1, s.c[1]); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = s.c[1]; g.beginPath(); g.moveTo(0, h * 0.62); g.lineTo(w, h * 0.42); g.lineTo(w, h); g.lineTo(0, h); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.10)'; g.beginPath(); g.moveTo(0, h * 0.18); g.lineTo(w, h * 0.04); g.lineTo(w, h * 0.3); g.lineTo(0, h * 0.44); g.fill();
  crimp(g, 0, 0, w, 13, shade(s.c[0], 0.05), false); crimp(g, 0, h - 11, w, 11, shade(s.c[1], 0.1), true);
  // brand block
  g.fillStyle = s.c[2]; g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 2; g.beginPath(); g.roundRect(8, 24, w - 16, 34, 6); g.fill(); g.stroke();
  g.fillStyle = s.c[1]; fitText(g, s.n.toUpperCase(), w / 2 + 6, 41, w - 44, 22, '900', 'Arial Black, Arial, sans-serif');
  logo(g, s.l, 20, 41, 10, s.c[0], '#111');
  // product window
  g.fillStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); g.ellipse(w / 2, 100, 44, 30, 0, 0, 7); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2; g.beginPath(); g.ellipse(w / 2, 100, 44, 30, 0, 0, 7); g.stroke();
  chipPile(g, w / 2, 100, s.t, R);
  // flavour ribbon
  g.fillStyle = s.c[2]; g.fillRect(0, 138, w, 20); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 157, w, 2);
  g.fillStyle = s.c[1]; fitText(g, s.f.toUpperCase(), w / 2, 148.5, w - 10, 11, 'bold');
  g.fillStyle = 'rgba(255,255,255,0.8)'; fitText(g, 'NET WT 8 OZ (226g)', w / 2, 170, w - 30, 8, 'bold');
  const sh = g.createLinearGradient(0, 0, w, 0); sh.addColorStop(0, 'rgba(255,255,255,0.0)'); sh.addColorStop(0.22, 'rgba(255,255,255,0.2)'); sh.addColorStop(0.34, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.18)'); g.fillStyle = sh; g.fillRect(0, 0, w, h);
  g.restore();
}
function drawBottle(g, x, y, w, h, s) {
  g.save(); g.translate(x, y); g.fillStyle = s.liq; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(0, 22, w, 56);
  g.fillStyle = s.cap; g.fillRect(0, 0, w, 26); g.fillStyle = 'rgba(0,0,0,0.3)'; for (let i = 0; i < w; i += 4) g.fillRect(i, 3, 1, 20);
  g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, 24, w, 3);
  // label band y 100..222 (bottle height .13 - .61)
  const ly = 98, lh = 126; const gr = g.createLinearGradient(0, ly, 0, ly + lh); gr.addColorStop(0, s.c[0]); gr.addColorStop(1, s.c[1]); g.fillStyle = gr; g.fillRect(0, ly, w, lh);
  g.fillStyle = s.c[2]; g.fillRect(0, ly + 8, w, 3); g.fillRect(0, ly + lh - 11, w, 3);
  g.fillStyle = 'rgba(255,255,255,0.18)'; for (let i = 0; i < 14; i++) { g.beginPath(); g.arc(((i * 53) % 128), ly + 14 + ((i * 37) % 90), 2 + (i % 3), 0, 7); g.fill(); }
  g.fillStyle = s.c[2]; fitText(g, s.n.toUpperCase(), 64, ly + 40, 58, 26, '900', 'Arial Black, Arial, sans-serif');
  logo(g, s.l, 64, ly + 76, 12, s.c[2], s.c[1]);
  g.fillStyle = '#ffffff'; fitText(g, s.f.toUpperCase(), 64, ly + 104, 56, 11, 'bold');
  g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillRect(2, ly + 20, 6, 70); for (let k = 0; k < 9; k++) g.fillRect(118, ly + 22 + k * 7, 8, 3 - (k % 2));
  // shoulder + neck highlight
  const hl = g.createLinearGradient(0, 0, w, 0); hl.addColorStop(0.0, 'rgba(255,255,255,0)'); hl.addColorStop(0.4, 'rgba(255,255,255,0.22)'); hl.addColorStop(0.5, 'rgba(255,255,255,0)'); hl.addColorStop(1, 'rgba(0,0,0,0.25)'); g.fillStyle = hl; g.fillRect(0, 0, w, h);
  g.restore();
}
function drawCan(g, x, y, w, h, s) {
  g.save(); g.translate(x, y); g.fillStyle = '#b8bcc0'; g.fillRect(0, 0, w, h);
  const by = 10, bh = h - 22; const gr = g.createLinearGradient(0, by, 0, by + bh); gr.addColorStop(0, shade(s.c[0], 0.1)); gr.addColorStop(1, s.c[1]); g.fillStyle = gr; g.fillRect(0, by, w, bh);
  g.fillStyle = s.c[2]; g.fillRect(0, by + 38, w, 5); g.fillRect(0, by + bh - 36, w, 4);
  g.beginPath(); g.moveTo(0, by + bh - 20); g.quadraticCurveTo(32, by + bh - 60, 70, by + bh - 28); g.quadraticCurveTo(100, by + bh - 6, 128, by + bh - 40); g.lineTo(128, by + bh); g.lineTo(0, by + bh); g.fillStyle = 'rgba(255,255,255,0.14)'; g.fill();
  g.fillStyle = s.c[2]; fitText(g, s.n.toUpperCase(), 64, by + 22, 56, 24, '900', 'Arial Black, Arial, sans-serif');
  logo(g, s.l, 64, by + 82, 14, s.c[2], s.c[1]);
  g.fillStyle = '#fff'; fitText(g, s.f.toUpperCase(), 64, by + 116, 56, 12, 'bold');
  g.fillStyle = 'rgba(255,255,255,0.8)'; for (let k = 0; k < 6; k++) g.fillRect(112, by + 50 + k * 7, 10, 3);
  g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, 0, w, 2); g.fillRect(0, h - 2, w, 2);
  const hl = g.createLinearGradient(0, 0, w, 0); hl.addColorStop(0, 'rgba(255,255,255,0)'); hl.addColorStop(0.35, 'rgba(255,255,255,0.28)'); hl.addColorStop(0.45, 'rgba(255,255,255,0)'); hl.addColorStop(1, 'rgba(0,0,0,0.22)'); g.fillStyle = hl; g.fillRect(0, by, w, bh);
  g.restore();
}
function drawBox(g, x, y, w, h, s, R) {
  g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip();
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, s.c[0]); gr.addColorStop(1, s.c[1]); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = s.c[2]; g.fillRect(0, 0, w, 14); g.fillStyle = s.c[1]; fitText(g, s.f, w / 2, 8, w - 10, 9, 'bold');
  g.fillStyle = s.c[2]; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 3; g.font = '900 28px Arial Black, Arial'; fitText(g, s.n.toUpperCase(), w / 2, 40, w - 12, 26, '900', 'Arial Black, Arial, sans-serif');
  // illustration
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(w / 2, 108, 48, 40, 0, 0, 7); g.fill();
  for (let i = 0; i < 6; i++) { const a = i * 1.1, d = i ? 22 : 0; const px = w / 2 + Math.cos(a) * d, py = 108 + Math.sin(a) * d * 0.8; const rr = s.t === 'water' ? 0 : 15; if (rr) { const cg = g.createRadialGradient(px - 4, py - 4, 2, px, py, rr); cg.addColorStop(0, s.t === 'candy' ? '#ff8aa0' : s.t === 'bowl' ? '#f2d28a' : '#a8682a'); cg.addColorStop(1, s.t === 'candy' ? '#a8183a' : s.t === 'bowl' ? '#b8841a' : '#4a2408'); g.fillStyle = cg; g.beginPath(); g.arc(px, py, rr, 0, 7); g.fill(); if (s.t === 'cookie') { g.fillStyle = '#2a1408'; for (let k = 0; k < 4; k++) g.fillRect(px - 8 + k * 4, py - 6 + (k % 2) * 8, 3, 3); } } }
  if (s.t === 'water') { for (let i = 0; i < 4; i++) { g.fillStyle = '#d8ecf8'; g.beginPath(); g.roundRect(26 + i * 20, 84, 14, 50, 6); g.fill(); g.fillStyle = '#2a7ac8'; g.fillRect(26 + i * 20, 98, 14, 14); } }
  g.fillStyle = '#d8202a'; g.beginPath(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, rr = i % 2 ? 11 : 17; g.lineTo(100 + Math.cos(a) * rr, 168 + Math.sin(a) * rr); } g.fill(); g.fillStyle = '#fff'; fitText(g, 'NEW', 100, 168, 20, 9, 'bold');
  g.fillStyle = 'rgba(255,255,255,0.85)'; fitText(g, s.f === '24 PACK' ? '24 x 16.9 FL OZ' : 'NET WT 10 OZ', w / 2 - 6, 208, w - 40, 9, 'bold');
  g.restore();
}

let _atlas = null;
export function productAtlas() {
  if (_atlas) return _atlas; const R = rng(1801); const cv = mkCanvas(AW, AH), g = cv.getContext('2d'); g.fillStyle = '#888'; g.fillRect(0, 0, AW, AH);
  BAGS.forEach((s, i) => { const [x, y, w, h] = cellRect('bag', i); drawBag(g, x, y, w, h, s, R); });
  BOTTLES.forEach((s, i) => { const [x, y, w, h] = cellRect('bottle', i); drawBottle(g, x, y, w, h, s); });
  CANS.forEach((s, i) => { const [x, y, w, h] = cellRect('can', i); drawCan(g, x, y, w, h, s); });
  BOXES.forEach((s, i) => { const [x, y, w, h] = cellRect('box', i); drawBox(g, x, y, w, h, s, R); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; _atlas = t; return t;
}

// price tags: 8 prices x 4 styles, 128x64 cells, 8 columns
const PRICES = ['1.99', '2.49', '3.29', '0.99', '4.79', '2/5.00', '1.59', '2.19'];
let _tags = null;
export function tagAtlas() {
  if (_tags) return _tags; const cv = mkCanvas(1024, 256), g = cv.getContext('2d');
  for (let st = 0; st < 4; st++) for (let i = 0; i < 8; i++) {
    const x = i * 128, y = st * 64; const bg = ['#f4f2ea', '#f8e24a', '#d8202a', '#f4f2ea'][st], fg = ['#161616', '#161616', '#ffffff', '#161616'][st];
    g.fillStyle = bg; g.fillRect(x, y, 128, 64); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x, y + 62, 128, 2);
    g.fillStyle = fg; g.font = 'bold 34px Arial'; g.textAlign = 'left'; g.textBaseline = 'middle'; const p = PRICES[i]; if (p.indexOf('/') > 0) { g.font = 'bold 30px Arial'; g.fillText(p, x + 8, y + 24); } else { g.font = 'bold 14px Arial'; g.fillText('$', x + 8, y + 16); g.font = 'bold 38px Arial'; g.fillText(p.split('.')[0], x + 18, y + 26); g.font = 'bold 20px Arial'; g.fillText(p.split('.')[1], x + 18 + g.measureText(p.split('.')[0]).width + 4 + 0, y + 14); }
    g.font = 'bold 8px Arial'; g.fillText(st === 2 ? 'SALE' : 'UNIT 0.' + (10 + i * 3) + '/oz', x + 8, y + 54);
    g.fillStyle = fg; for (let k = 0; k < 22; k++) g.fillRect(x + 70 + k * 2.2, y + 40, 1 + (k % 3 === 0 ? 1 : 0), 18);
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; _tags = t; return t;
}
export function tagCell(style, price) { return [price / 8, 1 - (style + 1) / 4, 1 / 8, 1 / 4]; }

// ---------- geometries (unit-sized, scaled per instance) ----------
function bagGeo(low) {
  const ys = low ? [0, 0.06, 0.3, 0.7, 0.94, 1] : [0, 0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95, 1], nx = low ? 3 : 6; // r19: LOW pillow bag 60 tris (was 96)
  const pos = [], uv = [], idx = [];
  const prof = (y) => { if (y <= 0.06 || y >= 0.94) return 0.1; const s = (y - 0.06) / 0.88; return 0.16 + 0.84 * Math.pow(Math.sin(Math.PI * s), 0.6); };
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    for (let j = 0; j < ys.length; j++) for (let i = 0; i <= nx; i++) {
      const u = i / nx, x = u - 0.5, y = ys[j]; const t = prof(y); const crimp = (y <= 0.06 || y >= 0.94) ? ((i % 2) ? 0.035 : -0.0) : 0; const z = side * (0.5 * t * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * x), 2.4)), 0.55) + crimp * 0.5);
      pos.push(x, y, z); uv.push(side > 0 ? u : 1 - u, y);
    }
    for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < nx; i++) { const a = base + j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; if (side > 0) idx.push(a, b, d, a, d, c); else idx.push(a, d, b, a, c, d); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function lathe(points, seg) { const g = new THREE.LatheGeometry(points.map((p) => new THREE.Vector2(p[0], p[1])), seg, Math.PI, Math.PI * 2); const P = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < P.count; i++) U.setY(i, P.getY(i)); return g; }
function bottleGeo(low) { return lathe(low ? [[0.44, 0.0], [0.5, 0.03], [0.5, 0.6], [0.42, 0.72], [0.2, 0.85], [0.2, 0.9], [0.21, 0.99], [0.001, 1.0]] : [[0.42, 0.0], [0.5, 0.03], [0.5, 0.6], [0.44, 0.7], [0.28, 0.79], [0.18, 0.85], [0.18, 0.9], [0.21, 0.9], [0.21, 0.99], [0.001, 1.0]], low ? 6 : 9); }
function canGeo(low) { return lathe(low ? [[0.44, 0.0], [0.5, 0.03], [0.5, 0.93], [0.4, 0.985], [0.001, 0.985]] : [[0.42, 0.0], [0.5, 0.03], [0.5, 0.93], [0.42, 0.97], [0.4, 0.985], [0.34, 0.985], [0.001, 0.99]], low ? 6 : 10); }
function boxGeo() { return new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0); }

// r19: apply the flashlight rolloff to another lit material (keeps any existing onBeforeCompile)
export function applyFlashRolloff(m, tag = '') {
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => { if (prev) prev.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + FLASH_ROLLOFF); };
  m.customProgramCacheKey = () => (prevKey ? prevKey.call(m) : '') + '|flashroll19' + tag;
  m.needsUpdate = true; return m;
}

// r19: soft-knee rolloff of direct lighting (diffuse + specular) on shelf products
export const FLASH_ROLLOFF = `{ vec3 dd = reflectedLight.directDiffuse; float md = max(dd.r, max(dd.g, dd.b)); const float dk = 0.36, dc = 0.72; reflectedLight.directDiffuse = dd * (md > dk ? (dk + (dc - dk) * (1.0 - exp(-(md - dk) / (dc - dk)))) / md : 1.0);
 vec3 ds = reflectedLight.directSpecular; float ms = max(ds.r, max(ds.g, ds.b)); const float sk = 0.05; reflectedLight.directSpecular = ds * (ms > sk ? (sk + 0.08 * (1.0 - exp(-(ms - sk) / 0.08))) / ms : 1.0); }`;

export function productMaterial(map, opts = {}) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: opts.rough ?? 0.42, metalness: opts.metal ?? 0, envMapIntensity: opts.env ?? 0.35, color: opts.color ?? 0xffffff });
  if (opts.emissive) { m.emissive = new THREE.Color(0xffffff); m.emissiveMap = map; m.emissiveIntensity = opts.emissive; }
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec4 aCell;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = uv * aCell.zw + aCell.xy;\n#endif\n#ifdef USE_EMISSIVEMAP\n vEmissiveMapUv = uv * aCell.zw + aCell.xy;\n#endif');
    // r19: flashlight glare rolloff. Close-range flashlight (spot intensity 48) pushed the lit products past white,
    // hiding the printed bags/labels. Direct light on packaging is rolled off with a soft knee; shelf/cooler lighting stays below the knee.
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + FLASH_ROLLOFF);
  };
  m.customProgramCacheKey = () => 'gasprod19' + (opts.emissive ? 'e' : '');
  return m;
}

export class Stock {
  constructor(low, mat, opts = {}) { this.chunk = opts.chunk || null; this.low = low; this.mat = mat; this.items = { bag: [], bottle: [], can: [], box: [] }; this.geo = { bag: bagGeo(low), bottle: bottleGeo(low), can: canGeo(low), box: boxGeo() }; this.name = opts.name || 'stock'; }
  add(kind, cell, x, y, z, ry, sx, sy, sz, rx = 0, rz = 0, tint = 1) { this.items[kind].push([cell, x, y, z, ry, sx, sy, sz, rx, rz, tint]); }
  count() { let n = 0; for (const k in this.items) n += this.items[k].length; return n; }
  build(parent) {
    const d = new THREE.Object3D(), out = []; let tris = 0;
    for (const kind of Object.keys(this.items)) {
      const groups = new Map(); for (const it of this.items[kind]) { const k = this.chunk ? this.chunk(it[1], it[2], it[3]) : 'a'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(it); }
      for (const [gk, L] of groups) {
        const g = this.geo[kind].clone(); const im = new THREE.InstancedMesh(g, this.mat, L.length); const cell = new Float32Array(L.length * 4); const col = new THREE.Color();
        L.forEach((it, i) => { d.position.set(it[1], it[2], it[3]); d.rotation.set(it[8], it[4], it[9], 'YXZ'); d.scale.set(it[5], it[6], it[7]); d.updateMatrix(); im.setMatrixAt(i, d.matrix); cell.set(cellAttr(kind, it[0]), i * 4); col.setScalar(it[10]); im.setColorAt(i, col); });
        g.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 4)); im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.name = this.name + '_' + kind; parent.add(im); out.push(im);
        tris += (g.index ? g.index.count : g.attributes.position.count) / 3 * L.length;
      }
    }
    this.tris = tris; return out;
  }
}

// ---------- shelf run helpers ----------
// x0: gondola centre x, s: side (+1 faces +x / -1 faces -x), y: shelf top, z0..z1: extent along the shelf
export function stockRun(st, R, o) {
  const { kind, x0, s, y, z0, z1 } = o; const skus = o.skus; const rows = o.rows || 2; let z = z0 + 0.04; let sku = skus[(R() * skus.length) | 0]; let left = 3 + ((R() * 6) | 0);
  const edge = x0 + s * 0.425; const faceRy = s * Math.PI / 2; const skip = o.skip ?? 0.04;
  while (z < z1 - 0.06) {
    if (left-- <= 0) { sku = skus[(R() * skus.length) | 0]; left = 3 + ((R() * (kind === 'bag' ? 6 : 8)) | 0); }
    let w, h, dp;
    if (kind === 'bag') { w = 0.15 + R() * 0.045; h = 0.23 + R() * 0.08; dp = 0.055 + R() * 0.025; }
    else if (kind === 'bottle') { const big = o.big ? R() < o.big : false; w = big ? 0.1 : 0.064; h = big ? 0.33 : 0.215; dp = w; }
    else if (kind === 'can') { w = 0.066; h = 0.122; dp = w; }
    else { w = o.bw || 0.11 + R() * 0.02; h = o.bh || 0.17 + R() * 0.02; dp = o.bd || 0.05; }
    const pitch = w * (kind === 'bag' ? 0.93 : 1.015) + 0.002;
    if (R() >= skip) {
      for (let r = 0; r < rows; r++) {
        if (r > 0 && R() < (o.fill ? 0.08 : (st.low ? 0.8 : 0.35))) continue; // r19: LOW keeps fewer hidden back-row items
        const dx = 0.015 + dp / 2 + r * (dp + 0.012); const px = edge - s * dx; const hh = h * (1 + r * 0.04);
        const jit = kind === 'bag' ? (R() - 0.5) * 0.18 : (R() - 0.5) * 0.3; const lean = kind === 'bag' ? -(0.04 + R() * 0.14) : 0; const side = kind === 'bag' ? (R() - 0.5) * 0.1 : 0;
        const tint = 0.86 + R() * 0.14; const zz = z + w / 2 + (R() - 0.5) * 0.006;
        let PX = px, PZ = zz, FR = faceRy; if (o.axis === 'x') { PX = zz; PZ = px; FR = s > 0 ? 0 : Math.PI; }
        if (kind === 'bag') st.add('bag', sku, PX, y, PZ, FR + jit * 0.5, w, hh, dp * 1.3, lean, side, tint);
        else if (kind === 'bottle') { st.add('bottle', sku, PX, y, PZ, FR + jit, w, hh, dp, 0, 0, tint); }
        else if (kind === 'can') { st.add('can', sku, PX, y, PZ, FR + jit * 2, w, hh, dp, 0, 0, tint); if (o.stack && r === 0 && R() < o.stack) st.add('can', sku, PX, y + hh, PZ, FR + jit * 2, w, hh, dp, 0, 0, tint); }
        else st.add('box', sku, PX, y, PZ, FR + jit * 0.3, w * 1.0, hh, dp, 0, 0, tint);
      }
    }
    z += pitch;
  }
}
