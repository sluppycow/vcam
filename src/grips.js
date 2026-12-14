import * as THREE from 'three';
// v5 hand-authored grip poses, one per gun, matched to photos of RIGHT-handed shooters (see notes/refs/SOURCES.md).
// Everything here is data: per hand, the wrist (hand bone) position p and rotation q (quaternion x,y,z,w) in the gun's local
// space (-Z = muzzle, +Y = up, +X = shooter's right), and an explicit local rotation for every finger bone:
// fing[finger][joint] = [flex, spread] in degrees, applied as rest * flex(about the joint's measured flex axis) * spread.
// Flex is limited to the human range (MCP 0-90, index MCP -15..90 extension, PIP 0-100, DIP 0-80; thumb 0-70) and spread to +-15 deg at the knuckle only.
// trig = right index finger on the trigger (blended in at ADS / when firing). No finger is solved procedurally at runtime.
// Values are produced and checked with tools/author.cjs (landmarks + contact check, then hand-tweaked against the photos).
export const GRIPS = {
  pistol: {R: {p: [0.0562,-0.0693,0.1118],q: [-0.3655,-0.4274,0.4222,0.711],fing: {middle: [[52,0],[63,0],[35,0]],ring: [[56,0],[65,0],[0,0]],pinky: [[85,-4],[90,0],[54.2,0]],index: [[-10,-4],[0,0],[0,0]],thumb: [[52.5,0],[0,0],[50,0]]}},
    L: {p: [-0.0693,-0.0812,0.0717],q: [-0.3612,0.3345,-0.4495,0.7453],fing: {index: [[60,0],[70,0],[40,0]],middle: [[62,0],[75,0],[45,0]],ring: [[66,0],[78,0],[45,0]],pinky: [[70,0],[80,0],[45,0]],thumb: [[58.3,0],[58.3,0],[20,0]]}},
    trig: {index: [[35,0],[45,0],[20,0]]}},
  service: {R: {p: [0.0631,-0.0517,0.0976],q: [-0.3655,-0.4274,0.4222,0.711],fing: {middle: [[84,0],[100,0],[45,0]],ring: [[87,0],[100,0],[15,0]],pinky: [[85,-4],[72,0],[0,0]],index: [[-10,8],[0,0],[0,0]],thumb: [[46.7,0],[64.2,0],[0,0]]}},
    L: {p: [-0.0681,-0.0637,0.0621],q: [-0.3612,0.3345,-0.4495,0.7453],fing: {index: [[38,0],[40,0],[0,0]],middle: [[37,0],[45,0],[0,0]],ring: [[41,0],[51.5,0],[40,0]],pinky: [[75,0],[53.5,0],[0,0]],thumb: [[26.700000000000003,0],[49.2,0],[0,0]]}},
    trig: {index: [[35,0],[45,0],[20,0]]}},
  carbine: {R: {p: [0.0715,-0.0295,0.2073],q: [-0.5431,-0.2658,0.5939,0.5307],fing: {middle: [[90,0],[40,0],[10,0]],ring: [[85.5,0],[46,0],[10,0]],pinky: [[45,-4],[52,0],[10,0]],index: [[-8,-15],[0,0],[0,0]],thumb: [[14,0],[28,0],[0,0]]}},
    L: {p: [-0.0549,-0.0635,-0.1313],q: [-0.5591,-0.3846,-0.202,0.7062],fing: {index: [[57.5,0],[100,0],[17.5,0]],middle: [[36,0],[30,0],[10,0]],ring: [[72,0],[100,0],[10,0]],pinky: [[90,0],[37,0],[45,0]],thumb: [[70,0],[21,0],[0,0]]}},
    trig: {index: [[35,0],[45,0],[20,0]]}},
  shotgun: {R: {p: [0.0708,-0.0047,0.5217],q: [-0.6525,-0.1093,0.6126,0.4325],fing: {middle: [[60,0],[40,0],[21.7,0]],ring: [[75,0],[100,0],[10,0]],pinky: [[85,-4],[82,0],[10,0]],index: [[-12,-15],[0,0],[0,0]],thumb: [[49,0],[70,0],[0,0]]}},
    L: {p: [-0.0635,-0.0937,0.0316],q: [-0.5153,-0.4658,-0.2504,0.6744],fing: {index: [[31.5,0],[25,0],[5,0]],middle: [[42,0],[30,0],[10,0]],ring: [[78,0],[100,0],[10,0]],pinky: [[90,0],[51,0],[10,0]],thumb: [[42,0],[70,0],[0,0]]}},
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
