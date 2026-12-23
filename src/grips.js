import * as THREE from 'three';
// v5 hand-authored grip poses, one per gun, matched to photos of RIGHT-handed shooters (see notes/refs/SOURCES.md).
// Everything here is data: per hand, the wrist (hand bone) position p and rotation q (quaternion x,y,z,w) in the gun's local
// space (-Z = muzzle, +Y = up, +X = shooter's right), and an explicit local rotation for every finger bone:
// fing[finger][joint] = [flex, spread] in degrees, applied as rest * flex(about the joint's measured flex axis) * spread.
// Flex is limited to the human range (MCP 0-95, index MCP -15..95 extension, PIP 0-110, DIP 0-90; thumb 0-70) and spread to +-20 deg at the knuckle only (ld13: raised from 90/100/80 and 15 so a hand can close fully round a thick pump forend).
// trig = right index finger on the trigger (blended in at ADS / when firing). No finger is solved procedurally at runtime.
// Values are produced and checked with tools/author.cjs (landmarks + contact check, then hand-tweaked against the photos).
// round 10: pistol/service thumbs re-solved (thumbs forward along the left of the frame, right thumb above the left) against the gun mesh
export const GRIPS = {
  pistol: {R: {p: [0.0533,-0.0417,0.0976],q: [-0.3655,-0.4274,0.4222,0.711],fing: {middle: [[85,0],[58,0],[80,0]],ring: [[49.3,0],[40,0],[26.7,0]],pinky: [[90,-4],[100,0],[0,0]],index: [[-10,10],[0,0],[0,0]],thumb: [[36,4],[0,0],[4,0]]}},
    L: {p: [-0.0652,-0.0577,0.0578],q: [-0.3612,0.3345,-0.4495,0.7453],fing: {index: [[84.5,0],[100,0],[0,0]],middle: [[40,0],[30,0],[26.7,0]],ring: [[45,0],[30,0],[0,0]],pinky: [[40,0],[30,0],[0,0]],thumb: [[0,-36],[3,0],[70,0]]}},
    trig: {index: [[35,0],[45,0],[20,0]]}},
  service: {R: {p: [0.048,-0.025,0.1676],q: [-0.4631,-0.4747,0.445,0.6018],fing: {middle: [[70,-12],[100,0],[0,0]],ring: [[61.5,-4],[100,0],[0,0]],pinky: [[84.5,-4],[65,0],[0,0]],index: [[15,12],[5,0],[0,0]],thumb: [[34,-10],[0,0],[0,0]]}},
    L: {p: [-0.062,-0.0484,0.1255],q: [-0.4372,0.2855,-0.4822,0.7035],fing: {index: [[38,0],[38,0],[0,0]],middle: [[52,0],[44,0],[0,0]],ring: [[55,0],[40,0],[5,0]],pinky: [[62,0],[38,0],[5,0]],thumb: [[0,-40],[0,0],[32,0]]}},
    trig: {index: [[35,0],[45,0],[20,0]]}},
  carbine: {R: {p: [0.0517,-0.0671,0.1962],q: [-0.4878,-0.4402,0.4726,0.5873],fing: {middle: [[62,4],[85,0],[25,0]],ring: [[70,0],[88,0],[30,0]],pinky: [[80,-6],[80,0],[35,0]],index: [[-15,0],[2,0],[2,0]],thumb: [[20,0],[34,0],[80,0]]},
    pole: [0.25,-0.95,0.1],poleW: 2},
    L: {p: [-0.0469,-0.0576,-0.1369],q: [-0.5591,-0.3846,-0.202,0.7062],fing: {index: [[64,0],[92.5,0],[30,0]],middle: [[30,0],[30,0],[10,0]],ring: [[60,0],[86,0],[80,0]],pinky: [[90,0],[44,0],[33.3,0]],thumb: [[63,0],[35,0],[0,0]]}},
    trig: {index: [[35,0],[45,0],[20,0]]}},
  shotgun: {R: {p: [0.0833,-0.015,0.5261],q: [-0.5766,-0.2264,0.6113,0.4925],fing: {middle: [[90,0],[58,0],[10,0]],ring: [[90,0],[40,0],[21.7,0]],pinky: [[75,-4],[40,0],[10,0]],index: [[-12,-15],[0,0],[0,0]],thumb: [[35,0],[35,0],[0,0]]}},
    L: {p: [0.018,-0.0798,0.0471],q: [-0.45996,-0.51716,0.19625,0.6945],pole: [-0.756,-0.655,0.1],poleW: 1,fing: {index: [[2.5,-20],[25,0],[16.8,0]],middle: [[17.5,-3],[25,0],[16.8,0]],ring: [[22.5,4],[37.5,0],[25.1,0]],pinky: [[32.5,20],[35,0],[21,0]],thumb: [[12.5,10],[4.5,0],[3.6,0]]}},
    trig: {index: [[35,0],[45,0],[20,0]]}},
  mp5: {R: {p: [0.0517,-0.0671,0.1962],q: [-0.4878,-0.4402,0.4726,0.5873],fing: {middle: [[62,4],[85,0],[25,0]],ring: [[70,0],[88,0],[30,0]],pinky: [[80,-6],[80,0],[35,0]],index: [[-15,0],[2,0],[2,0]],thumb: [[20,0],[34,0],[80,0]]},
    pole: [0.25,-0.95,0.1],poleW: 2},
    L: {p: [-0.044,-0.052,-0.125],q: [-0.5591,-0.3846,-0.202,0.7062],fing: {index: [[64,0],[92.5,0],[30,0]],middle: [[30,0],[30,0],[10,0]],ring: [[60,0],[86,0],[80,0]],pinky: [[90,0],[44,0],[33.3,0]],thumb: [[63,0],[35,0],[0,0]]}},
    trig: {index: [[35,0],[45,0],[20,0]]}},
  ak74: {R: {p: [0.0517,-0.071,0.200],q: [-0.4878,-0.4402,0.4726,0.5873],fing: {middle: [[62,4],[85,0],[25,0]],ring: [[70,0],[88,0],[30,0]],pinky: [[80,-6],[80,0],[35,0]],index: [[-15,0],[2,0],[2,0]],thumb: [[20,0],[34,0],[80,0]]},
    pole: [0.25,-0.95,0.1],poleW: 2},
    L: {p: [-0.045,-0.054,-0.155],q: [-0.5591,-0.3846,-0.202,0.7062],fing: {index: [[64,0],[92.5,0],[30,0]],middle: [[30,0],[30,0],[10,0]],ring: [[60,0],[86,0],[80,0]],pinky: [[90,0],[44,0],[33.3,0]],thumb: [[63,0],[35,0],[0,0]]}},
    trig: {index: [[35,0],[45,0],[20,0]]}},
  dmr: {R: {p: [0.0517,-0.0671,0.1962],q: [-0.4878,-0.4402,0.4726,0.5873],fing: {middle: [[62,4],[85,0],[25,0]],ring: [[70,0],[88,0],[30,0]],pinky: [[80,-6],[80,0],[35,0]],index: [[-15,0],[2,0],[2,0]],thumb: [[20,0],[34,0],[80,0]]},
    pole: [0.25,-0.95,0.1],poleW: 2},
    L: {p: [-0.0469,-0.0576,-0.1369],q: [-0.5591,-0.3846,-0.202,0.7062],fing: {index: [[64,0],[92.5,0],[30,0]],middle: [[30,0],[30,0],[10,0]],ring: [[60,0],[86,0],[80,0]],pinky: [[90,0],[44,0],[33.3,0]],thumb: [[63,0],[35,0],[0,0]]}},
    trig: {index: [[35,0],[45,0],[20,0]]}},
  g17: {R: {p: [0.048,-0.024,0.165],q: [-0.4631,-0.4747,0.445,0.6018],fing: {middle: [[70,-12],[100,0],[0,0]],ring: [[61.5,-4],[100,0],[0,0]],pinky: [[84.5,-4],[65,0],[0,0]],index: [[15,12],[5,0],[0,0]],thumb: [[34,-10],[0,0],[0,0]]}},
    L: {p: [-0.062,-0.046,0.123],q: [-0.4372,0.2855,-0.4822,0.7035],fing: {index: [[38,0],[38,0],[0,0]],middle: [[52,0],[44,0],[0,0]],ring: [[55,0],[40,0],[5,0]],pinky: [[62,0],[38,0],[5,0]],thumb: [[0,-40],[0,0],[32,0]]}},
    trig: {index: [[35,0],[45,0],[20,0]]}},
  m9: {R: {p: [0.049,-0.027,0.168],q: [-0.4631,-0.4747,0.445,0.6018],fing: {middle: [[70,-12],[100,0],[0,0]],ring: [[61.5,-4],[100,0],[0,0]],pinky: [[84.5,-4],[65,0],[0,0]],index: [[15,12],[5,0],[0,0]],thumb: [[34,-10],[0,0],[0,0]]}},
    L: {p: [-0.062,-0.049,0.126],q: [-0.4372,0.2855,-0.4822,0.7035],fing: {index: [[38,0],[38,0],[0,0]],middle: [[52,0],[44,0],[0,0]],ring: [[55,0],[40,0],[5,0]],pinky: [[62,0],[38,0],[5,0]],thumb: [[0,-40],[0,0],[32,0]]}},
    trig: {index: [[35,0],[45,0],[20,0]]}}
};
const FN = ['f_index', 'f_middle', 'f_ring', 'f_pinky', 'thumb'], KEY = { f_index: 'index', f_middle: 'middle', f_ring: 'ring', f_pinky: 'pinky', thumb: 'thumb' };
const LIM = { def: [[0, 95], [0, 110], [0, 90]], thumb: [[0, 70], [0, 70], [0, 80]] };
const D2R = Math.PI / 180;
// per bone: flex axis + sign (from measureHand) and a spread axis perpendicular to the flex axis and the bone
export function prepFingers(B, s) { const h = B['hand' + s]; const sg = h.userData.sign || {};
  for (const f of FN) { const g = sg[f]; if (!g) continue; for (let i = 1; i <= 3; i++) { const b = B[f + '0' + i + s]; if (!b) continue; const c = b.children.find((x) => x.isBone); const dir = c ? c.position.clone().normalize() : new THREE.Vector3(0, 1, 0); const ax = g.axis.clone().normalize(); const sp = new THREE.Vector3().crossVectors(ax, dir); if (sp.lengthSq() < 1e-6) sp.set(0, 0, 1); b.userData.fx = { ax, sign: g.sign, sp: sp.normalize() }; } } }
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
export function fingerQuat(b, flex, spread, i, thumb, out) { const F = b.userData.fx; const L = (thumb ? LIM.thumb : LIM.def)[i - 1]; const lo = i === 1 && /index/.test(b.name) ? -15 : L[0]; const fl = Math.min(L[1], Math.max(lo, flex)) * D2R; const SL = thumb ? 40 : 20; const spr = i === 1 ? Math.min(SL, Math.max(-SL, spread || 0)) * D2R : 0; /* thumb CMC abduction/adduction has a much larger range than a finger knuckle */
  _q1.setFromAxisAngle(F.ax, fl * F.sign); _q2.setFromAxisAngle(F.sp, spr); return (out || new THREE.Quaternion()).copy(b.userData.rest).multiply(_q1).multiply(_q2); } // index knuckle may extend up to 15 deg (trigger finger laid flat on the frame)
// write a pose's finger rotations into a map name -> quaternion (optionally overriding fingers, e.g. the trigger finger)
export function fingerPose(B, s, fing, over, wOver = 0) { const out = {}; for (const f of FN) { const k = KEY[f]; const a = (fing && fing[k]) || [[0, 0], [0, 0], [0, 0]]; const o = over && over[k];
    for (let i = 1; i <= 3; i++) { const b = B[f + '0' + i + s]; if (!b || !b.userData.fx) continue; const q = fingerQuat(b, a[i - 1][0], a[i - 1][1], i, f === 'thumb'); if (o && wOver > 0) q.slerp(fingerQuat(b, o[i - 1][0], o[i - 1][1], i, f === 'thumb'), wOver); out[b.name] = q; } } return out; }
export function handQuatGun(g, s) { const q = g[s].q; return new THREE.Quaternion(q[0], q[1], q[2], q[3]); }
