import * as THREE from 'three';
// v5 hand-authored grip poses, one per gun, matched to photos of RIGHT-handed shooters (see notes/refs/SOURCES.md).
// Everything here is data: per hand, the wrist (hand bone) position p and rotation q (quaternion x,y,z,w) in the gun's local
// space (-Z = muzzle, +Y = up, +X = shooter's right), and an explicit local rotation for every finger bone:
// fing[finger][joint] = [flex, spread] in degrees, applied as rest * flex(about the joint's measured flex axis) * spread.
// Flex is limited to the human range (MCP 0-90, PIP 0-100, DIP 0-80; thumb 0-70) and spread to +-15 deg at the knuckle only.
// trig = right index finger on the trigger (blended in at ADS / when firing). No finger is solved procedurally at runtime.
// Values are produced and checked with tools/author.cjs (landmarks + contact check, then hand-tweaked against the photos).
export const GRIPS = {
  pistol: {R: {p: [0.0547,-0.0677,0.1064],q: [-0.3655,-0.4274,0.4222,0.711],fing: {middle: [[72,0],[88,0],[50,0]],ring: [[76,0],[90,0],[50,0]],pinky: [[80,-4],[85,0],[45,0]],index: [[5,0],[5,0],[0,0]],thumb: [[52.5,0],[0,0],[50,0]]}},
    L: {p: [-0.0638,-0.0791,0.0712],q: [-0.3612,0.3345,-0.4495,0.7453],fing: {index: [[60,0],[70,0],[40,0]],middle: [[62,0],[75,0],[45,0]],ring: [[66,0],[78,0],[45,0]],pinky: [[70,0],[80,0],[45,0]],thumb: [[58.3,0],[58.3,0],[20,0]]}},
    trig: {index: [[35,0],[45,0],[20,0]]}},
  service: {R: {p: [0.0627,-0.0517,0.0994],q: [-0.3655,-0.4274,0.4222,0.711],fing: {middle: [[72,0],[88,0],[50,0]],ring: [[76,0],[90,0],[50,0]],pinky: [[80,-4],[85,0],[45,0]],index: [[5,0],[5,0],[0,0]],thumb: [[46.7,0],[64.2,0],[0,0]]}},
    L: {p: [-0.0698,-0.0641,0.0662],q: [-0.3612,0.3345,-0.4495,0.7453],fing: {index: [[60,0],[70,0],[40,0]],middle: [[62,0],[75,0],[45,0]],ring: [[66,0],[78,0],[45,0]],pinky: [[70,0],[80,0],[45,0]],thumb: [[46.7,0],[64.2,0],[0,0]]}},
    trig: {index: [[35,0],[45,0],[20,0]]}},
  carbine: {R: {p: [0.0624,-0.0723,0.1882],q: [-0.4846,-0.3226,0.5209,0.6243],fing: {middle: [[72,0],[88,0],[50,0]],ring: [[76,0],[90,0],[50,0]],pinky: [[80,-4],[85,0],[45,0]],index: [[5,0],[5,0],[0,0]],thumb: [[0,0],[58.3,0],[80,0]]}},
    L: {p: [-0.0555,-0.0528,-0.1282],q: [-0.5591,-0.3846,-0.202,0.7062],fing: {index: [[45,0],[55,0],[30,0]],middle: [[55,0],[60,0],[35,0]],ring: [[60,0],[62,0],[35,0]],pinky: [[65,0],[65,0],[35,0]],thumb: [[70,0],[29.2,0],[0,0]]}},
    trig: {index: [[35,0],[45,0],[20,0]]}},
  shotgun: {R: {p: [0.0588,0.0063,0.5241],q: [-0.614,-0.225,0.5718,0.4954],fing: {middle: [[72,0],[88,0],[50,0]],ring: [[76,0],[90,0],[50,0]],pinky: [[80,-4],[85,0],[45,0]],index: [[5,0],[5,0],[0,0]],thumb: [[70,0],[46.7,0],[0,0]]}},
    L: {p: [-0.0555,-0.0778,0.0718],q: [-0.5591,-0.3846,-0.202,0.7062],fing: {index: [[45,0],[55,0],[30,0]],middle: [[55,0],[60,0],[35,0]],ring: [[60,0],[62,0],[35,0]],pinky: [[65,0],[65,0],[35,0]],thumb: [[70,0],[29.2,0],[0,0]]}},
    trig: {index: [[35,0],[45,0],[20,0]]}}
};
const FN = ['f_index', 'f_middle', 'f_ring', 'f_pinky', 'thumb'], KEY = { f_index: 'index', f_middle: 'middle', f_ring: 'ring', f_pinky: 'pinky', thumb: 'thumb' };
const LIM = { def: [[0, 90], [0, 100], [0, 80]], thumb: [[0, 70], [0, 70], [0, 80]] };
const D2R = Math.PI / 180;
// per bone: flex axis + sign (from measureHand) and a spread axis perpendicular to the flex axis and the bone
export function prepFingers(B, s) { const h = B['hand' + s]; const sg = h.userData.sign || {};
  for (const f of FN) { const g = sg[f]; if (!g) continue; for (let i = 1; i <= 3; i++) { const b = B[f + '0' + i + s]; if (!b) continue; const c = b.children.find((x) => x.isBone); const dir = c ? c.position.clone().normalize() : new THREE.Vector3(0, 1, 0); const ax = g.axis.clone().normalize(); const sp = new THREE.Vector3().crossVectors(ax, dir); if (sp.lengthSq() < 1e-6) sp.set(0, 0, 1); b.userData.fx = { ax, sign: g.sign, sp: sp.normalize() }; } } }
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
export function fingerQuat(b, flex, spread, i, thumb, out) { const F = b.userData.fx; const L = (thumb ? LIM.thumb : LIM.def)[i - 1]; const fl = Math.min(L[1], Math.max(L[0], flex)) * D2R; const spr = i === 1 ? Math.min(15, Math.max(-15, spread || 0)) * D2R : 0;
  _q1.setFromAxisAngle(F.ax, fl * F.sign); _q2.setFromAxisAngle(F.sp, spr); return (out || new THREE.Quaternion()).copy(b.userData.rest).multiply(_q1).multiply(_q2); }
// write a pose's finger rotations into a map name -> quaternion (optionally overriding fingers, e.g. the trigger finger)
export function fingerPose(B, s, fing, over, wOver = 0) { const out = {}; for (const f of FN) { const k = KEY[f]; const a = (fing && fing[k]) || [[0, 0], [0, 0], [0, 0]]; const o = over && over[k];
    for (let i = 1; i <= 3; i++) { const b = B[f + '0' + i + s]; if (!b || !b.userData.fx) continue; const q = fingerQuat(b, a[i - 1][0], a[i - 1][1], i, f === 'thumb'); if (o && wOver > 0) q.slerp(fingerQuat(b, o[i - 1][0], o[i - 1][1], i, f === 'thumb'), wOver); out[b.name] = q; } } return out; }
export function handQuatGun(g, s) { const q = g[s].q; return new THREE.Quaternion(q[0], q[1], q[2], q[3]); }
