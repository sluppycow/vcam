import * as THREE from 'three';
// v5 hand-authored grip poses, one per gun, matched to photos of RIGHT-handed shooters (see notes/refs/SOURCES.md).
// Everything here is data: per hand, the wrist (hand bone) position p and rotation q (quaternion x,y,z,w) in the gun's local
// space (-Z = muzzle, +Y = up, +X = shooter's right), and an explicit local rotation for every finger bone:
// fing[finger][joint] = [flex, spread] in degrees, applied as rest * flex(about the joint's measured flex axis) * spread.
// Flex is limited to the human range (MCP 0-90, index MCP -15..90 extension, PIP 0-100, DIP 0-80; thumb 0-70) and spread to +-15 deg at the knuckle only.
// trig = right index finger on the trigger (blended in at ADS / when firing). No finger is solved procedurally at runtime.
// Values are produced and checked with tools/author.cjs (landmarks + contact check, then hand-tweaked against the photos).
export const GRIPS = {
  pistol: {R: {p: [0.0522,-0.0473,0.1157],q: [-0.3655,-0.4274,0.4222,0.711],fing: {middle: [[77,0],[87.7,0],[70,0]],ring: [[48.6,0],[40,0],[70,0]],pinky: [[45,-4],[40,0],[0,0]],index: [[-10,10],[0,0],[0,0]],thumb: [[52.5,0],[0,0],[50,0]]}},
    L: {p: [-0.0693,-0.0612,0.0718],q: [-0.3612,0.3345,-0.4495,0.7453],fing: {index: [[84.5,0],[100,0],[80,0]],middle: [[55,0],[30,0],[0,0]],ring: [[50,0],[30,0],[0,0]],pinky: [[40,0],[30,0],[0,0]],thumb: [[58.3,0],[58.3,0],[20,0]]}},
    trig: {index: [[35,0],[45,0],[20,0]]}},
  service: {R: {p: [0.0631,-0.0517,0.0976],q: [-0.3655,-0.4274,0.4222,0.711],fing: {middle: [[84,0],[100,0],[45,0]],ring: [[87,0],[100,0],[15,0]],pinky: [[85,-4],[72,0],[0,0]],index: [[-10,8],[0,0],[0,0]],thumb: [[46.7,0],[64.2,0],[0,0]]}},
    L: {p: [-0.0681,-0.0637,0.0621],q: [-0.3612,0.3345,-0.4495,0.7453],fing: {index: [[38,0],[40,0],[0,0]],middle: [[37,0],[45,0],[0,0]],ring: [[41,0],[51.5,0],[40,0]],pinky: [[75,0],[53.5,0],[0,0]],thumb: [[26.700000000000003,0],[49.2,0],[0,0]]}},
    trig: {index: [[35,0],[45,0],[20,0]]}},
  carbine: {R: {p: [0.0527,-0.0657,0.2135],q: [-0.4878,-0.4402,0.4726,0.5873],fing: {middle: [[90,3],[62.5,0],[0,0]],ring: [[57.5,-2],[100,0],[0,0]],pinky: [[51,-6],[100,0],[0,0]],index: [[-15,0],[2,0],[2,0]],thumb: [[20,0],[16,0],[80,0]]},
    pole: [0.25,-0.95,0.1],poleW: 2},
    L: {p: [-0.0549,-0.0635,-0.1313],q: [-0.5591,-0.3846,-0.202,0.7062],fing: {index: [[57.5,0],[100,0],[17.5,0]],middle: [[36,0],[30,0],[10,0]],ring: [[72,0],[100,0],[10,0]],pinky: [[90,0],[37,0],[45,0]],thumb: [[70,0],[21,0],[0,0]]}},
    trig: {index: [[35,0],[45,0],[20,0]]}},
  shotgun: {R: {p: [0.0867,-0.0088,0.5379],q: [-0.5766,-0.2264,0.6113,0.4925],fing: {middle: [[60,0],[100,0],[10,0]],ring: [[90,0],[52,0],[10,0]],pinky: [[80,-4],[40,0],[10,0]],index: [[-12,-15],[0,0],[0,0]],thumb: [[28,0],[56,0],[13.3,0]]}},
    L: {p: [-0.0735,-0.1119,0.0338],q: [-0.5088,-0.4727,-0.1544,0.7027],fing: {index: [[90,0],[32.5,0],[5,0]],middle: [[90,0],[72,0],[80,0]],ring: [[60,0],[100,0],[10,0]],pinky: [[84,0],[44,0],[10,0]],thumb: [[63,0],[35,0],[13.3,0]]}},
    trig: {index: [[35,0],[45,0],[20,0]]}}
};
const FN = ['f_index', 'f_middle', 'f_ring', 'f_pinky', 'thumb'], KEY = { f_index: 'index', f_middle: 'middle', f_ring: 'ring', f_pinky: 'pinky', thumb: 'thumb' };
const LIM = { def: [[0, 90], [0, 100], [0, 80]], thumb: [[0, 70], [0, 70], [0, 80]] };
const D2R = Math.PI / 180;
// per bone: flex axis + sign (from measureHand) and a spread axis perpendicular to the flex axis and the bone
export function prepFingers(B, s) { const h = B['hand' + s]; const sg = h.userData.sign || {};
  for (const f of FN) { const g = sg[f]; if (!g) continue; for (let i = 1; i <= 3; i++) { const b = B[f + '0' + i + s]; if (!b) continue; const c = b.children.find((x) => x.isBone); const dir = c ? c.position.clone().normalize() : new THREE.Vector3(0, 1, 0); const ax = g.axis.clone().normalize(); const sp = new THREE.Vector3().crossVectors(ax, dir); if (sp.lengthSq() < 1e-6) sp.set(0, 0, 1); b.userData.fx = { ax, sign: g.sign, sp: sp.normalize() }; } } }
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
export function fingerQuat(b, flex, spread, i, thumb, out) { const F = b.userData.fx; const L = (thumb ? LIM.thumb : LIM.def)[i - 1]; const lo = i === 1 && /index/.test(b.name) ? -15 : L[0]; const fl = Math.min(L[1], Math.max(lo, flex)) * D2R; const spr = i === 1 ? Math.min(15, Math.max(-15, spread || 0)) * D2R : 0;
  _q1.setFromAxisAngle(F.ax, fl * F.sign); _q2.setFromAxisAngle(F.sp, spr); return (out || new THREE.Quaternion()).copy(b.userData.rest).multiply(_q1).multiply(_q2); } // index knuckle may extend up to 15 deg (trigger finger laid flat on the frame)
// write a pose's finger rotations into a map name -> quaternion (optionally overriding fingers, e.g. the trigger finger)
export function fingerPose(B, s, fing, over, wOver = 0) { const out = {}; for (const f of FN) { const k = KEY[f]; const a = (fing && fing[k]) || [[0, 0], [0, 0], [0, 0]]; const o = over && over[k];
    for (let i = 1; i <= 3; i++) { const b = B[f + '0' + i + s]; if (!b || !b.userData.fx) continue; const q = fingerQuat(b, a[i - 1][0], a[i - 1][1], i, f === 'thumb'); if (o && wOver > 0) q.slerp(fingerQuat(b, o[i - 1][0], o[i - 1][1], i, f === 'thumb'), wOver); out[b.name] = q; } } return out; }
export function handQuatGun(g, s) { const q = g[s].q; return new THREE.Quaternion(q[0], q[1], q[2], q[3]); }
