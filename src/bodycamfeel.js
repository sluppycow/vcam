// r23: BODYCAM-style weapon inertia sway/wiggle + 3 unique tactical inspects per weapon.
// Pure viewmodel-space spring-mass inertia & inspect choreography applied BEFORE FPViewArms.solveGrip(),
// so both hands and arms stay naturally locked to the weapon grips through every sway, wiggle, and inspect.
import { G } from './state.js';
import { Foley } from './actorfoley.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const env = (k, a = 0.17, b = 0.82) => ss(0, a, k) * ss(1, b, k);
const pulse = (k, c, w) => { const d = (k - c) / w; return Math.abs(d) >= 1 ? 0 : Math.cos(d * Math.PI * 0.5) ** 2; };

// 3 genuinely distinct tactical inspects for every player weapon in WEAPONS (carbine, shotgun, pistol, service)
export const INSPECTS = {
  carbine: [
    {
      name: 'CHAMBER / BRASS CHECK', dur: 3.1,
      cues: [{ k: 0.14, kind: 'inspCloth', vol: 0.65 }, { k: 0.48, kind: 'inspMetal', vol: 0.72 }, { k: 0.84, kind: 'inspCloth', vol: 0.48 }],
      eval(k) {
        const e = env(k, 0.18, 0.80);
        const peek = pulse(k, 0.50, 0.24);
        const settle = Math.sin(k * Math.PI * 2) * 0.008 * e;
        return {
          x: (-0.0416 - peek * 0.0096) * e,
          y: (0.0352 + peek * 0.008) * e,
          z: (0.0304 + peek * 0.0096) * e,
          rx: (0.12 + peek * 0.064) * e,
          ry: (-0.336 - peek * 0.112) * e,
          rz: (0.608 + peek * 0.128 + settle) * e,
        };
      },
    },
    {
      name: 'MAG & RECEIVER CHECK', dur: 3.0,
      cues: [{ k: 0.14, kind: 'inspCloth', vol: 0.62 }, { k: 0.52, kind: 'inspTap', vol: 0.82 }, { k: 0.84, kind: 'inspCloth', vol: 0.45 }],
      eval(k) {
        const e = env(k, 0.18, 0.81);
        const tap = pulse(k, 0.53, 0.09);
        const bounce = -pulse(k, 0.61, 0.07) * 0.35;
        return {
          x: (0.0286 + tap * 0.0033) * e,
          y: (0.0154 + (tap + bounce) * 0.0099) * e,
          z: (0.0286 - tap * 0.0044) * e,
          rx: (0.242 + (tap + bounce) * 0.0495) * e,
          ry: (0.198 + tap * 0.022) * e,
          rz: (-0.275 - tap * 0.033) * e,
        };
      },
    },
    {
      name: 'OPTIC & RAIL GLANCE', dur: 3.2,
      cues: [{ k: 0.12, kind: 'inspCloth', vol: 0.6 }, { k: 0.44, kind: 'inspMetal', vol: 0.45 }, { k: 0.66, kind: 'inspCloth', vol: 0.55 }],
      eval(k) {
        const e = env(k, 0.16, 0.83);
        const sw = ss(0.24, 0.74, k) * 2 - 1; // -1 -> +1 sweep across optic, top rail & handguard
        return {
          x: (-0.0144 + sw * 0.0126) * e,
          y: (0.0126 - Math.abs(sw) * 0.0036) * e,
          z: (-0.0054 + (1 - Math.abs(sw)) * 0.0045) * e, // keep buttstock well clear of lens
          rx: (0.045 - Math.abs(sw) * 0.018) * e,
          ry: (-0.081 - sw * 0.126) * e,
          rz: (0.081 - sw * 0.216) * e,
        };
      },
    },
  ],
  shotgun: [
    {
      name: 'LOADING GATE CHECK', dur: 3.2,
      cues: [{ k: 0.14, kind: 'inspCloth', vol: 0.68 }, { k: 0.50, kind: 'inspMetal', vol: 0.76 }, { k: 0.84, kind: 'inspCloth', vol: 0.52 }],
      eval(k) {
        const e = env(k, 0.19, 0.80);
        const hold = pulse(k, 0.50, 0.25);
        return {
          x: (0.0384 + hold * 0.0064) * e,
          y: (0.0336 + hold * 0.0064) * e,
          z: (0.0352 + hold * 0.0064) * e,
          rx: (0.208 + hold * 0.064) * e,
          ry: (0.288 + hold * 0.064) * e,
          rz: (-0.704 - hold * 0.112) * e,
        };
      },
    },
    {
      name: 'PUMP FOREND CHECK', dur: 2.9,
      cues: [{ k: 0.14, kind: 'inspCloth', vol: 0.62 }, { k: 0.47, kind: 'inspMetal', vol: 0.82 }, { k: 0.60, kind: 'inspTap', vol: 0.58 }],
      eval(k) {
        const e = env(k, 0.18, 0.80);
        const tug = pulse(k, 0.52, 0.14);
        return {
          x: (-0.0198 - tug * 0.0027) * e,
          y: (0.0162 + tug * 0.0027) * e,
          z: (0.0189 + tug * 0.0063) * e - 0.075 * e,
          rx: (0.063 + tug * 0.027) * e,
          ry: (-0.18 - tug * 0.027) * e,
          rz: (0.189 + tug * 0.036) * e,
          pump: tug * 0.018, // subtle 1.8 cm tension check on forend without ejecting
        };
      },
    },
    {
      name: 'RIB SIGHT & BARREL ROLL', dur: 3.1,
      cues: [{ k: 0.14, kind: 'inspCloth', vol: 0.6 }, { k: 0.52, kind: 'inspCloth', vol: 0.52 }, { k: 0.82, kind: 'inspMetal', vol: 0.35 }],
      eval(k) {
        const e = env(k, 0.17, 0.82);
        const sw = ss(0.24, 0.74, k) * 2 - 1;
        return {
          x: (-0.0081 + sw * 0.0135) * e,
          y: (0.0144 - Math.abs(sw) * 0.0036) * e,
          z: (-0.0045 + (1 - Math.abs(sw)) * 0.0054) * e - 0.075 * e,
          rx: (0.036 - Math.abs(sw) * 0.018) * e,
          ry: (-0.063 - sw * 0.135) * e,
          rz: (0.054 - sw * 0.198) * e,
        };
      },
    },
  ],
  pistol: [
    {
      name: 'SLIDE PRESS-CHECK TILT', dur: 2.7,
      cues: [{ k: 0.14, kind: 'inspCloth', vol: 0.55 }, { k: 0.48, kind: 'inspMetal', vol: 0.78 }, { k: 0.82, kind: 'inspCloth', vol: 0.42 }],
      eval(k) {
        const e = env(k, 0.18, 0.80);
        const chk = pulse(k, 0.50, 0.20);
        return {
          x: (-0.048 - chk * 0.010) * e,
          y: (0.048 + chk * 0.010) * e,
          z: (0.082 + chk * 0.016) * e,
          rx: (0.18 + chk * 0.08) * e,
          ry: (-0.56 - chk * 0.12) * e,
          rz: (0.70 + chk * 0.16) * e,
        };
      },
    },
    {
      name: 'GRIP & MAG-BASE CHECK', dur: 2.8,
      cues: [{ k: 0.14, kind: 'inspCloth', vol: 0.55 }, { k: 0.52, kind: 'inspTap', vol: 0.8 }, { k: 0.84, kind: 'inspCloth', vol: 0.42 }],
      eval(k) {
        const e = env(k, 0.18, 0.80);
        const tap = pulse(k, 0.53, 0.09);
        const reb = -pulse(k, 0.61, 0.07) * 0.35;
        return {
          x: (0.038 + tap * 0.006) * e,
          y: (0.050 + (tap + reb) * 0.016) * e,
          z: (0.092 - tap * 0.008) * e,
          rx: (0.56 + (tap + reb) * 0.10) * e,
          ry: (0.40 + tap * 0.05) * e,
          rz: (-0.50 - tap * 0.05) * e,
        };
      },
    },
    {
      name: 'SIGHTS & BARREL ROLL', dur: 3.0,
      cues: [{ k: 0.13, kind: 'inspCloth', vol: 0.52 }, { k: 0.48, kind: 'inspMetal', vol: 0.38 }, { k: 0.72, kind: 'inspCloth', vol: 0.45 }],
      eval(k) {
        const e = env(k, 0.16, 0.83);
        const sw = ss(0.24, 0.74, k) * 2 - 1;
        return {
          x: (-0.008 + sw * 0.032) * e,
          y: (0.058 - Math.abs(sw) * 0.008) * e,
          z: (0.084 + (1 - Math.abs(sw)) * 0.012) * e,
          rx: (-0.12 + Math.sin(k * Math.PI) * 0.06) * e,
          ry: (-sw * 0.38) * e,
          rz: (-sw * 0.56) * e,
        };
      },
    },
  ],
  service: [
    {
      name: 'CHAMBER & EXTRACTOR CHECK', dur: 2.8,
      cues: [{ k: 0.14, kind: 'inspCloth', vol: 0.55 }, { k: 0.48, kind: 'inspMetal', vol: 0.82 }, { k: 0.83, kind: 'inspCloth', vol: 0.42 }],
      eval(k) {
        const e = env(k, 0.18, 0.80);
        const chk = pulse(k, 0.50, 0.22);
        return {
          x: (-0.052 - chk * 0.010) * e,
          y: (0.050 + chk * 0.010) * e,
          z: (0.088 + chk * 0.014) * e,
          rx: (0.14 + chk * 0.08) * e,
          ry: (-0.60 - chk * 0.12) * e,
          rz: (0.74 + chk * 0.16) * e,
        };
      },
    },
    {
      name: 'MAGWELL & BASEPLATE TAP', dur: 2.8,
      cues: [{ k: 0.14, kind: 'inspCloth', vol: 0.55 }, { k: 0.52, kind: 'inspTap', vol: 0.85 }, { k: 0.83, kind: 'inspCloth', vol: 0.44 }],
      eval(k) {
        const e = env(k, 0.18, 0.80);
        const tap = pulse(k, 0.52, 0.09);
        const reb = -pulse(k, 0.60, 0.07) * 0.35;
        return {
          x: (0.044 + tap * 0.006) * e,
          y: (0.046 + (tap + reb) * 0.017) * e,
          z: (0.094 - tap * 0.008) * e,
          rx: (0.60 + (tap + reb) * 0.10) * e,
          ry: (0.42 + tap * 0.05) * e,
          rz: (-0.52 - tap * 0.06) * e,
        };
      },
    },
    {
      name: 'UNDER-RAIL & SIGHTS ROLL', dur: 3.0,
      cues: [{ k: 0.13, kind: 'inspCloth', vol: 0.52 }, { k: 0.50, kind: 'inspMetal', vol: 0.42 }, { k: 0.74, kind: 'inspCloth', vol: 0.46 }],
      eval(k) {
        const e = env(k, 0.16, 0.83);
        const sw = ss(0.24, 0.74, k) * 2 - 1;
        return {
          x: (0.004 - sw * 0.032) * e,
          y: (0.062 - Math.abs(sw) * 0.008) * e,
          z: (0.088 + (1 - Math.abs(sw)) * 0.012) * e,
          rx: (-0.16 + Math.sin(k * Math.PI) * 0.07) * e,
          ry: (sw * 0.38) * e,
          rz: (sw * 0.56) * e,
        };
      },
    },
  ],
};

export class BodycamFeel {
  constructor(arsenal) {
    this.W = arsenal;
    this.sp = { x: 0, y: 0, rx: 0, ry: 0, rz: 0 };
    this.sv = { x: 0, y: 0, rx: 0, ry: 0, rz: 0 };
    this.prevYawVel = 0;
    this.prevPitchVel = 0;
    this.prevMoving = false;
    this.insp = null;
    this.lastIdx = {};
    this.curOff = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, pump: 0 };
    this.idleT = 0;
    this.nextIdle = 8.5 + Math.random() * 3.0;
    this.dbg = {};
    if (typeof window !== 'undefined') window.R23Bodycam = this;
  }

  onSwap() {
    this.insp = null;
    this.idleT = 0;
    this.nextIdle = 8.5 + Math.random() * 3.0;
    this.sv.ry += 0.9;
    this.sv.rz -= 0.7;
  }

  cancel() {
    if (this.insp) this.insp = null;
    this.idleT = 0;
  }

  trigger(variant = null) {
    const W = this.W;
    const gun = W.cur;
    const list = INSPECTS[gun];
    if (!list || !list.length) return false;
    if (G.struggle || G.guardOn || W.reloadT > 0 || W.equipT > 0.08) return false;
    let idx;
    if (variant !== null && variant !== undefined && Number.isFinite(+variant)) {
      idx = ((+variant) % list.length + list.length) % list.length;
    } else {
      const prev = this.lastIdx[gun] ?? -1;
      idx = (prev + 1) % list.length;
    }
    this.lastIdx[gun] = idx;
    this.insp = { gun, idx, t: 0, dur: list[idx].dur, name: list[idx].name, fired: new Set() };
    this.idleT = 0;
    this.nextIdle = 9.0 + Math.random() * 3.0;
    return true;
  }

  update(dt, P, IN, gr, ads) {
    dt = Math.min(Math.max(dt, 0.001), 0.05);
    const W = this.W;
    const swayOn = G.settings.sway !== false;
    const swayK = swayOn ? 1 : 0.22;
    const inGrab = !!(G.struggle || G.guardOn);

    // ---- 1. Cancel / auto-idle check for weapon inspects ----
    const busy = inGrab || P.dead || P.sprinting || IN.ads || ads > 0.2 || IN.fire || IN.firePress || W.reloadT > 0 || W.equipT > 0.08 || P.pitch < -0.85;
    if (busy || (this.insp && this.insp.gun !== W.cur)) {
      this.insp = null;
      this.idleT = 0;
    } else {
      const calm = !P.moving && Math.abs(P.yawVel || 0) < 0.35 && Math.abs(P.pitchVel || 0) < 0.35 && Math.abs(P.lean || 0) < 0.2;
      if (!this.insp && calm) {
        this.idleT += dt;
        if (this.idleT >= this.nextIdle) {
          this.trigger(null);
        }
      } else if (!this.insp) {
        this.idleT = Math.max(0, this.idleT - dt * 2.5);
      }
    }

    // ---- 2. Evaluate active inspect (with smooth blend on cancel/switch) ----
    let target = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, pump: 0 };
    if (this.insp) {
      const def = INSPECTS[this.insp.gun][this.insp.idx];
      this.insp.t += dt;
      const k = this.insp.t / this.insp.dur;
      if (k >= 1) {
        this.insp = null;
        this.idleT = 0;
      } else {
        target = def.eval(k);
        if (def.cues) {
          for (let i = 0; i < def.cues.length; i++) {
            const c = def.cues[i];
            if (k >= c.k && !this.insp.fired.has(i)) {
              this.insp.fired.add(i);
              Foley.play(c.kind, { vol: c.vol, gap: 0.08 });
            }
          }
        }
      }
    }
    const blend = Math.min(1, dt * (this.insp ? 22 : 16));
    const co = this.curOff;
    co.x += ((target.x || 0) - co.x) * blend;
    co.y += ((target.y || 0) - co.y) * blend;
    co.z += ((target.z || 0) - co.z) * blend;
    co.rx += ((target.rx || 0) - co.rx) * blend;
    co.ry += ((target.ry || 0) - co.ry) * blend;
    co.rz += ((target.rz || 0) - co.rz) * blend;
    co.pump += ((target.pump || 0) - co.pump) * blend;

    // ---- 3. BODYCAM spring-mass weapon inertia sway & wiggle ----
    if (inGrab) {
      for (const k of ['x', 'y', 'rx', 'ry', 'rz']) { this.sp[k] = 0; this.sv[k] = 0; }
      return;
    }
    const yv = clamp(P.yawVel || 0, -9, 9);
    const pv = clamp(P.pitchVel || 0, -7, 7);
    const yAcc = clamp((yv - this.prevYawVel) / dt, -45, 45);
    const pAcc = clamp((pv - this.prevPitchVel) / dt, -35, 35);
    this.prevYawVel = yv;
    this.prevPitchVel = pv;

    const rxW = Math.cos(P.yaw), rzW = -Math.sin(P.yaw);
    const strafe = P.vel ? clamp(P.vel.x * rxW + P.vel.z * rzW, -5, 5) : 0;

    if (this.prevMoving && !P.moving) {
      this.sv.y -= 0.08 * swayK;
      this.sv.rx += 0.28 * swayK;
    }
    this.prevMoving = !!P.moving;

    const rlScale = W.reloadT > 0 ? 0.35 : 1.0;
    const adsPosK = (1 - ads * 0.80) * swayK * rlScale;
    const adsRotK = (1 - ads * 0.78) * swayK * rlScale;
    const sideBoost = W.def && W.def.slot === 'side' ? 1.18 : 1.0;

    const tx = clamp((-yv * 0.0085 - strafe * 0.0032) * adsPosK * sideBoost, -0.042, 0.042);
    const ty = clamp((-pv * 0.0068) * adsPosK * sideBoost, -0.032, 0.032);
    const tryaw = clamp((-yv * 0.042 - strafe * 0.008) * adsRotK * sideBoost, -0.22, 0.22);
    const trpitch = clamp((-pv * 0.032) * adsRotK * sideBoost, -0.15, 0.15);
    const troll = clamp((yv * 0.048 - strafe * 0.018) * adsRotK * sideBoost, -0.24, 0.24);

    const kickK = 0.0042 * adsRotK * sideBoost;
    this.sv.ry += -yAcc * kickK * 0.75 * dt * 60;
    this.sv.rz += yAcc * kickK * 1.05 * dt * 60;
    this.sv.rx += -pAcc * kickK * 0.55 * dt * 60;
    this.sv.x += -yAcc * 0.00055 * adsPosK * sideBoost * dt * 60;

    const w = 12.2 + ads * 6.2;
    const z = 0.34 + ads * 0.34;
    const tgt = { x: tx, y: ty, rx: trpitch, ry: tryaw, rz: troll };
    const lim = { x: 0.046, y: 0.034, rx: 0.16, ry: 0.24, rz: 0.26 };
    for (const k of ['x', 'y', 'rx', 'ry', 'rz']) {
      const disp = this.sp[k] - tgt[k];
      const acc = -w * w * disp - 2 * z * w * this.sv[k];
      this.sv[k] += acc * dt;
      this.sp[k] = clamp(this.sp[k] + this.sv[k] * dt, -lim[k], lim[k]);
    }

    // r23 v2: remember the gun orientation BEFORE the inspect offset so the elbow poles can stay in body space
    // (the poles are authored in gun space; a big inspect roll would otherwise swing the elbows up into frame / across the lens).
    this.preInspQ = gr.quaternion.clone();
    this.inspAmt = Math.min(1, Math.hypot(co.rx, co.ry, co.rz) / 0.25 + Math.hypot(co.x, co.y, co.z) / 0.03);
    // ---- 4. Apply combined BODYCAM sway + inspect pose to weapon group BEFORE IK arm solve ----
    gr.position.x += this.sp.x + co.x;
    gr.position.y += this.sp.y + co.y;
    gr.position.z += co.z;
    gr.rotation.x += this.sp.rx + co.rx;
    gr.rotation.y += this.sp.ry + co.ry;
    gr.rotation.z += this.sp.rz + co.rz;

    const U = gr.userData;
    if (co.pump > 0.0005 && U.pump && U.pump.userData.rest && !W.rl) {
      const pm = U.pump, par = pm.parent;
      gr.updateMatrixWorld(true);
      const g0 = gr.worldToLocal(par.localToWorld(pm.userData.rest.clone()));
      g0.z += co.pump;
      pm.position.copy(par.worldToLocal(gr.localToWorld(g0)));
    }

    this.dbg = {
      insp: this.insp ? { gun: this.insp.gun, idx: this.insp.idx, name: this.insp.name, k: +(this.insp.t / this.insp.dur).toFixed(3) } : null,
      idleT: +this.idleT.toFixed(2),
      sway: { x: +this.sp.x.toFixed(4), y: +this.sp.y.toFixed(4), rx: +this.sp.rx.toFixed(4), ry: +this.sp.ry.toFixed(4), rz: +this.sp.rz.toFixed(4) },
    };
  }
}
