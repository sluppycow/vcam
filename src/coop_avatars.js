// Realistic remote teammate operators + Squad HUD for 4-player Co-op
// Reuses VCAM's real Customize operator (agent_rig + MOLLE plate carrier + helmet + balaclava + weapon meshes)

import * as THREE from 'three';
import { G, losClear, emit } from './state.js';
import { WEAPONS, fx } from './weapons.js';
import { AU } from './audio.js';

const GRIP_R = new THREE.Vector3(0.0517, -0.0671, 0.1962);
const READY_POLES = { R: [-0.46, 0.92, -0.18], L: [0.44, 0.92, -0.14] };
const UP = new THREE.Vector3(0, 1, 0);
const NEG_Z = new THREE.Vector3(0, 0, -1);

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _q3 = new THREE.Quaternion();
const _m4 = new THREE.Matrix4();

function makeFlashSpriteTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,245,210,1)');
  gr.addColorStop(0.35, 'rgba(255,180,80,0.8)');
  gr.addColorStop(1, 'rgba(255,120,20,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function makeBeamTex() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, 'rgba(255,248,230,0.45)');
  gr.addColorStop(0.3, 'rgba(255,245,220,0.18)');
  gr.addColorStop(1, 'rgba(255,240,210,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 128);
  return new THREE.CanvasTexture(c);
}

let flashTex = null;
let beamTex = null;

function uprightQuat(dir) {
  // Orient weapon so local -Z points along dir and local +Y stays upright
  const d = _v1.copy(dir).normalize();
  const z = _v2.copy(d).negate(); // local +Z
  let x = _v3.crossVectors(UP, z);
  if (x.lengthSq() < 1e-5) x.set(1, 0, 0);
  else x.normalize();
  const y = new THREE.Vector3().crossVectors(z, x).normalize();
  _m4.makeBasis(x, y, z);
  return new THREE.Quaternion().setFromRotationMatrix(_m4);
}

class TeammateAvatar {
  constructor(entry, spawn) {
    this.id = entry.id;
    this.slot = entry.slot || 0;
    this.callsign = entry.callsign || ('OP-' + (this.slot + 1));
    this.isHost = !!entry.isHost;
    this.loadout = Object.assign({ armor: 'black', gloves: 'black', helmet: 'black', primary: 'carbine', side: 'pistol', uniform: 'ranger', bala: 'on' }, entry.loadout || {});

    this.root = new THREE.Group();
    this.root.name = 'coop_teammate_' + this.slot;
    const sx = spawn ? spawn[0] : 1.5;
    const sz = spawn ? spawn[1] : 13.5;
    const syaw = spawn ? spawn[2] : 0;

    this.cur = { x: sx, y: 0, z: sz, yaw: syaw, pitch: 0, lean: 0, crouch: 0 };
    this.tgt = {
      x: sx, y: 0, z: sz, yaw: syaw, pitch: 0, lean: 0, crouch: 0,
      hp: 20, maxHp: 20, dead: false, weapon: this.loadout.primary || 'carbine',
      ads: false, flash: true, moving: false, speed: 0,
    };

    this.root.position.set(sx, 0, sz);
    this.root.rotation.y = syaw + Math.PI;
    G.scene.add(this.root);

    // Build the REAL customizable tactical operator
    this.op = G.buildPlayerOperator ? G.buildPlayerOperator() : null;
    this.gun = null;
    this.gunKey = '';
    this.muzzle = new THREE.Object3D();
    this.walkPhase = Math.random() * 6.28;
    this.flashTimer = 0;

    if (this.op) {
      G.paintOperatorLook(this.op, this.loadout);
      this.root.add(this.op.rig);
      // Capture rest thigh/shin quaternions for procedural walk animation
      this._restLeg = {};
      for (const k of ['thighL', 'thighR', 'shinL', 'shinR', 'spine003', 'head']) {
        if (this.op.B[k]) this._restLeg[k] = this.op.B[k].quaternion.clone();
      }
      this._equipWeapon(this.tgt.weapon);
    }

    // Muzzle flash sprite + point light
    if (!flashTex) flashTex = makeFlashSpriteTex();
    this.mFlash = new THREE.Sprite(new THREE.SpriteMaterial({
      map: flashTex,
      color: 0xffd088,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }));
    this.mFlash.scale.setScalar(0.32);
    this.mFlash.visible = false;
    G.scene.add(this.mFlash);

    this.mLight = new THREE.PointLight(0xffb460, 0, 11, 1.5);
    G.scene.add(this.mLight);

    // Tactical flashlight cone + spotlight
    if (!beamTex) beamTex = makeBeamTex();
    const coneGeo = new THREE.ConeGeometry(0.62, 5.2, 16, 1, true);
    coneGeo.translate(0, -2.6, 0);
    coneGeo.rotateX(Math.PI / 2); // apex at origin, widens along -Z
    const coneMat = new THREE.MeshBasicMaterial({
      map: beamTex,
      color: 0xfff4de,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.beamCone = new THREE.Mesh(coneGeo, coneMat);
    this.beamCone.frustumCulled = false;

    this.spot = new THREE.SpotLight(0xfff4e0, 5.5, 22, 0.36, 0.55, 1.4);
    this.spot.castShadow = false;
    this.spotTarget = new THREE.Object3D();
    this.spotTarget.position.set(0, 0, -6);
    this.muzzle.add(this.beamCone);
    this.muzzle.add(this.spot);
    this.muzzle.add(this.spotTarget);
    this.spot.target = this.spotTarget;

    this.pos = new THREE.Vector3(sx, 0, sz);
    // Realistic friendly-fire hitboxes (head, torso, legs) — raycasted with G.solids so walls occlude shots
    const hbMat = new THREE.MeshBasicMaterial({ visible: false });
    this.hb = [
      { m: new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.26), hbMat), part: 'head', mult: 2.0, yStand: 1.66, yCrouch: 1.24 },
      { m: new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.72, 0.30), hbMat), part: 'torso', mult: 1.0, yStand: 1.16, yCrouch: 0.84 },
      { m: new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.78, 0.30), hbMat), part: 'legs', mult: 0.7, yStand: 0.42, yCrouch: 0.30 },
    ];
    G.coopHitboxes = G.coopHitboxes || [];
    for (const h of this.hb) {
      h.m.userData = { teammate: this, part: h.part, mult: h.mult };
      h.m.position.set(sx, h.yStand, sz);
      G.scene.add(h.m);
      G.coopHitboxes.push(h.m);
    }
  }

  _equipWeapon(key) {
    const k = WEAPONS[key] ? key : 'carbine';
    if (this.gunKey === k && this.gun) return;
    this.gunKey = k;
    if (this.gun) {
      this.gun.removeFromParent();
      this.gun = null;
    }
    if (!this.op || !G.previewGun) return;
    const gun = G.previewGun(k);
    if (!gun) return;
    this.gun = gun;
    if (this.op) { this.op.gun = gun; this.op.gunK = k; if (G.dressGun && this.op.look) G.dressGun(gun, k, this.op.look); } /* r26 finish / suppressor / PEQ */
    const parent = this.op.B.spine003 || this.op.rig;
    parent.add(gun);
    // Attach muzzle node at front of barrel (-Z in gun-local space)
    const d = WEAPONS[k];
    const muzZ = d && d.slot === 'side' ? -0.18 : k === 'dmr' ? -0.68 : k === 'mp5' ? -0.40 : k === 'ak74' ? -0.52 : d && d.shotgun ? -0.58 : -0.48;
    this.muzzle.position.set(0, 0.04, muzZ);
    gun.add(this.muzzle);
  }

  updateLoadout(entry) {
    if (entry.callsign && entry.callsign !== this.callsign) {
      this.callsign = entry.callsign;
    }
    if (entry.loadout && this.op && G.paintOperatorLook) {
      this.loadout = Object.assign({}, this.loadout, entry.loadout);
      G.paintOperatorLook(this.op, this.loadout);
    }
  }

  get dead() { return !!this.tgt.dead; }
  headPos(out = new THREE.Vector3()) {
    return out.set(this.cur.x, this.cur.y + 1.66 - this.cur.crouch * 0.42, this.cur.z);
  }
  chestPos(out = new THREE.Vector3()) {
    return out.set(this.cur.x, this.cur.y + 1.24 - this.cur.crouch * 0.34, this.cur.z);
  }
  applyState(st) {
    const first = !this._gotState;
    this._gotState = true;
    if (typeof st.x === 'number') this.tgt.x = st.x;
    if (typeof st.y === 'number') this.tgt.y = st.y;
    if (typeof st.z === 'number') this.tgt.z = st.z;
    if (typeof st.yaw === 'number') this.tgt.yaw = st.yaw;
    if (typeof st.pitch === 'number') this.tgt.pitch = st.pitch;
    if (typeof st.lean === 'number') this.tgt.lean = st.lean;
    if (typeof st.crouch === 'number') this.tgt.crouch = st.crouch;
    if (typeof st.hp === 'number') this.tgt.hp = st.hp;
    if (typeof st.maxHp === 'number') this.tgt.maxHp = st.maxHp;
    if (typeof st.dead === 'boolean') this.tgt.dead = st.dead;
    if (st.weapon && st.weapon !== this.gunKey) {
      this.tgt.weapon = st.weapon;
      this._equipWeapon(st.weapon);
    }
    if (typeof st.ads === 'boolean') this.tgt.ads = st.ads;
    if (typeof st.flash === 'boolean') this.tgt.flash = st.flash;
    if (typeof st.moving === 'boolean') this.tgt.moving = st.moving;
    if (typeof st.speed === 'number') this.tgt.speed = st.speed;
    if (first) {
      this.cur.x = this.tgt.x; this.cur.y = this.tgt.y; this.cur.z = this.tgt.z;
      this.cur.yaw = this.tgt.yaw; this.cur.pitch = this.tgt.pitch;
      this.pos.set(this.cur.x, this.cur.y, this.cur.z);
    }
  }

  muzzleWorldPos(out = new THREE.Vector3()) {
    if (this.gun) {
      this.root.updateMatrixWorld(true);
      this.muzzle.getWorldPosition(out);
      return out;
    }
    return out.set(this.cur.x, 1.42 - this.cur.crouch * 0.42, this.cur.z);
  }

  flashMuzzle() {
    this.flashTimer = 0.065;
    const mp = this.muzzleWorldPos(_v1);
    this.mFlash.position.copy(mp);
    this.mFlash.material.rotation = Math.random() * 6.28;
    this.mFlash.visible = true;
    this.mLight.position.copy(mp);
    this.mLight.intensity = 7.5;
  }

  takeBloodHit(point, dir, part = 'torso') {
    fx.blood(point, dir, { part, heavy: part === 'head' || !!this.tgt.dead });
    this.hitFlinch = 1.0;
    if (this.op && this.op.B) {
      const B = this.op.B;
      let bone = B.spine003 || B.spine002 || this.op.rig;
      if (part === 'head' && B.head) bone = B.head;
      else if (part === 'legs') {
        const lP = B.thighL ? B.thighL.getWorldPosition(_v1) : null;
        const rP = B.thighR ? B.thighR.getWorldPosition(_v2) : null;
        if (lP && rP) bone = point.distanceTo(lP) < point.distanceTo(rP) ? B.thighL : B.thighR;
        else bone = B.thighL || B.thighR || bone;
      }
      fx.attachWound(this, bone, point, dir, part === 'head' ? 0.13 : 0.19);
    }
  }

  update(dt, camera) {
    const k = Math.min(1, dt * 14);
    this.cur.x += (this.tgt.x - this.cur.x) * k;
    this.cur.y += (this.tgt.y - this.cur.y) * k;
    this.cur.z += (this.tgt.z - this.cur.z) * k;

    // Shortest-angle yaw lerp
    let dy = this.tgt.yaw - this.cur.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.cur.yaw += dy * k;
    this.cur.pitch += (this.tgt.pitch - this.cur.pitch) * k;
    this.cur.lean += (this.tgt.lean - this.cur.lean) * k;
    this.cur.crouch += (this.tgt.crouch - this.cur.crouch) * k;

    this.root.position.set(this.cur.x, this.cur.y, this.cur.z);
    this.pos.set(this.cur.x, this.cur.y, this.cur.z);
    if (this.hb) {
      const cr = this.cur.crouch;
      for (const h of this.hb) {
        if (this.tgt.dead) {
          h.m.position.set(this.cur.x, -10, this.cur.z);
        } else {
          h.m.position.set(this.cur.x, this.cur.y + h.yStand + (h.yCrouch - h.yStand) * cr, this.cur.z);
          h.m.rotation.y = this.cur.yaw + Math.PI;
        }
        h.m.updateMatrixWorld();
      }
    }
    this.root.rotation.y = this.cur.yaw + Math.PI;

    // Muzzle flash decay
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) {
        this.mFlash.visible = false;
        this.mLight.intensity = 0;
      }
    }

    // Flashlight visibility
    const lightOn = !!this.tgt.flash && !this.tgt.dead;
    this.beamCone.visible = lightOn;
    this.spot.intensity = lightOn ? 5.5 : 0;

    if (this.op) {
      const rig = this.op.rig;
      const B = this.op.B;
      if (this.op.mixer) this.op.mixer.update(dt);

      // Crouch drop + subtle death laydown
      if (this.tgt.dead) {
        if (!this._bloodPooled) { this._bloodPooled = true; fx.bloodPool(this.pos, 0.82); }
        rig.rotation.x += (-Math.PI * 0.48 - rig.rotation.x) * Math.min(1, dt * 8);
        rig.position.y += (0.14 - rig.position.y) * Math.min(1, dt * 8);
      } else {
        rig.rotation.x += (0 - rig.rotation.x) * Math.min(1, dt * 10);
        const drop = this.cur.crouch * 0.36;
        const spd = this.tgt.moving ? Math.max(0.8, this.tgt.speed || 2.2) : 0;
        if (spd > 0.1) this.walkPhase += dt * spd * 3.1;
        const bob = spd > 0.1 ? Math.abs(Math.sin(this.walkPhase)) * 0.025 : 0;
        rig.position.y = -drop + bob;

        // Procedural stride on legs when moving + knee bend when crouching
        const swing = spd > 0.1 ? Math.sin(this.walkPhase) * Math.min(0.42, spd * 0.15) : 0;
        const cBend = this.cur.crouch * 0.55;
        if (B.thighL && this._restLeg.thighL) {
          B.thighL.quaternion.copy(this._restLeg.thighL);
          B.thighL.rotateX(swing - cBend);
        }
        if (B.thighR && this._restLeg.thighR) {
          B.thighR.quaternion.copy(this._restLeg.thighR);
          B.thighR.rotateX(-swing - cBend);
        }
        if (B.shinL && this._restLeg.shinL) {
          B.shinL.quaternion.copy(this._restLeg.shinL);
          B.shinL.rotateX(Math.max(0, -swing * 0.8) + cBend * 1.35);
        }
        if (B.shinR && this._restLeg.shinR) {
          B.shinR.quaternion.copy(this._restLeg.shinR);
          B.shinR.rotateX(Math.max(0, swing * 0.8) + cBend * 1.35);
        }

        // Decay hit flinch and spawn floor blood pool on operator death
        if (this.hitFlinch > 0) this.hitFlinch = Math.max(0, this.hitFlinch - dt * 3.2);
        const fl = this.hitFlinch ? Math.sin(this.hitFlinch * Math.PI) * 0.22 : 0;

        // Upper spine pitch + lean + hit flinch
        if (B.spine003) {
          B.spine003.rotateX(-this.cur.pitch * 0.32 - fl);
          B.spine003.rotateZ(-this.cur.lean * 0.28 + fl * 0.45);
        }
        if (B.head) {
          B.head.rotateX(-this.cur.pitch * 0.45 - fl * 0.8);
        }

        // Position weapon in tactical ready/ADS stance & solve two-handed grip IK
        if (this.gun && G.crewRifleGrip) {
          rig.updateMatrixWorld(true);
          const ads = this.tgt.ads ? 1 : 0;
          const p = Math.max(-0.85, Math.min(0.85, this.cur.pitch));
          const aimDir = _v1.set(0.03 * (1 - ads), Math.sin(p) * 0.92 - (1 - ads) * 0.08, Math.cos(p)).normalize();
          const qLocal = uprightQuat(aimDir);
          const wq = rig.getWorldQuaternion(_q1).multiply(qLocal);

          const gx = -0.11 + ads * 0.04;
          const gy = 1.33 + ads * 0.06 - this.cur.crouch * 0.04;
          const gz = 0.29 + ads * 0.05;
          const anchor = rig.localToWorld(_v2.set(gx, gy, gz));
          const gripOff = _v3.copy(GRIP_R).applyQuaternion(wq);
          const gunWorldPos = anchor.sub(gripOff);

          const par = this.gun.parent;
          par.updateMatrixWorld(true);
          const parQ = par.getWorldQuaternion(_q2).invert();
          this.gun.quaternion.copy(parQ.multiply(wq));
          this.gun.position.copy(par.worldToLocal(gunWorldPos));
          this.gun.updateMatrixWorld(true);

          G.crewRifleGrip(this.op, this.gun, READY_POLES);
        }
      }
    }

  }

  dispose() {
    G.scene.remove(this.root);
    G.scene.remove(this.mFlash);
    G.scene.remove(this.mLight);
    if (this.hb) {
      for (const h of this.hb) {
        G.scene.remove(h.m);
        h.m.geometry.dispose();
        if (G.coopHitboxes) {
          const i = G.coopHitboxes.indexOf(h.m);
          if (i >= 0) G.coopHitboxes.splice(i, 1);
        }
      }
    }

    this.beamCone.geometry.dispose();
    this.beamCone.material.dispose();
    this.mFlash.material.dispose();
  }
}

class CoopAvatarManager {
  constructor() {
    this.avatars = new Map(); // id -> TeammateAvatar
    G.coopAvatars = this.avatars;
    this.tracers = [];
    this.roster = [];
    this.myId = '';
    this._hudEl = null;
    this._hudTimer = 0;
  }

  syncRoster(roster, myId, spawns = []) {
    this.roster = roster || [];
    this.myId = myId || '';
    const keep = new Set();
    for (const entry of this.roster) {
      if (entry.id === this.myId) continue;
      keep.add(entry.id);
      const existing = this.avatars.get(entry.id);
      if (existing) {
        existing.updateLoadout(entry);
      } else {
        const sp = spawns[entry.slot % Math.max(1, spawns.length)] || [1.8, 13.5, 0];
        this.avatars.set(entry.id, new TeammateAvatar(entry, sp));
      }
    }
    for (const [id, av] of this.avatars) {
      if (!keep.has(id)) {
        av.dispose();
        this.avatars.delete(id);
      }
    }
    this._renderHud();
  }

  applyState(st) {
    if (!st || !st.id) return;
    const av = this.avatars.get(st.id);
    if (av) av.applyState(st);
  }

  triggerShoot(ev, isHost) {
    if (!ev) return;
    const av = this.avatars.get(ev.id);
    const d = WEAPONS[ev.weapon] || WEAPONS.carbine;
    const orig = new THREE.Vector3(ev.ox, ev.oy, ev.oz);
    const muzzle = av ? av.muzzleWorldPos(new THREE.Vector3()) : orig.clone();

    if (av) av.flashMuzzle();

    // Spatialized gunshot audio
    if (d && d.snd) {
      AU.play(d.snd[(Math.random() * d.snd.length) | 0], {
        pos: [muzzle.x, muzzle.y, muzzle.z],
        vol: 0.95,
        rate: d.sndRate || 1,
        verb: 0.7,
      });
    }

    const rays = Array.isArray(ev.rays) && ev.rays.length
      ? ev.rays
      : [[ev.dx || 0, ev.dy || 0, ev.dz || -1]];

    const targets = G.solids.concat(G.hitboxes || [], G.coopHitboxes || []);
    for (const r of rays) {
      const dir = new THREE.Vector3(r[0], r[1], r[2]).normalize();
      const rc = new THREE.Raycaster(orig, dir, 0.08, 90);
      const h = rc.intersectObjects(targets, false)[0];
      const endPt = h ? h.point.clone() : orig.clone().addScaledVector(dir, 35);
      this._spawnTracer(muzzle, endPt);

      if (h) {
        const tm = h.object.userData && h.object.userData.teammate;
        const per = h.object.userData && h.object.userData.person;
        if (tm && tm.id !== ev.id && !tm.dead) {
          tm.takeBloodHit(h.point, dir, h.object.userData.part || 'torso');
        } else if (per) {
          const part = h.object.userData.part || 'chest';
          fx.blood(h.point, dir, { part });
          if (isHost) {
            per.takeHit((d ? d.dmg : 30) * (h.object.userData.mult || 1), dir, h.point, part);
          } else if (per.attachWoundForHit) {
            per.attachWoundForHit(h.point, dir, part);
          }
        } else {
          const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : dir.clone().negate();
          fx.impact(h.point, n);
        }
      }
    }

    if (isHost) {
      emit('gunshot', orig.x, orig.z, { loud: 30, player: true });
    }
  }

  _spawnTracer(start, end) {
    if (this.tracers.length > 24) {
      const old = this.tracers.shift();
      G.scene.remove(old.line);
      old.line.geometry.dispose();
      old.line.material.dispose();
    }
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({
      color: 0xffe4a8,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const line = new THREE.Line(geo, mat);
    G.scene.add(line);
    this.tracers.push({ line, life: 0.075, max: 0.075 });
  }

  update(dt, camera, P) {
    for (const av of this.avatars.values()) {
      av.update(dt, camera);
    }
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      t.line.material.opacity = Math.max(0, (t.life / t.max) * 0.72);
      if (t.life <= 0) {
        G.scene.remove(t.line);
        t.line.geometry.dispose();
        t.line.material.dispose();
        this.tracers.splice(i, 1);
      }
    }
    this._hudTimer -= dt;
    if (this._hudTimer <= 0) {
      this._hudTimer = 0.18;
      this._renderHud(P);
    }
  }

  _renderHud(P) {
    const el = this._hudEl || (this._hudEl = document.getElementById('squadHud'));
    if (!el) return;
    if (!this.roster.length) {
      el.classList.add('hidden');
      el.innerHTML = '';
      return;
    }
    el.classList.remove('hidden');
    let html = '<div class="sqHd">SQUAD · ' + this.roster.length + '/4</div>';
    for (const entry of this.roster) {
      const isMe = entry.id === this.myId;
      const av = this.avatars.get(entry.id);
      const hp = isMe ? (P ? Math.max(0, Math.round(P.hp)) : 20) : (av ? Math.max(0, Math.round(av.tgt.hp)) : 20);
      const maxHp = isMe ? 20 : (av ? (av.tgt.maxHp || 20) : 20);
      const dead = isMe ? (P ? !!P.dead : false) : (av ? !!av.tgt.dead : false);
      const pct = Math.max(0, Math.min(100, (hp / Math.max(1, maxHp)) * 100));
      const cls = dead ? 'down' : hp <= 6 ? 'crit' : hp <= 10 ? 'low' : '';
      const role = entry.isHost ? 'HOST' : isMe ? 'YOU' : ('OP' + (entry.slot + 1));
      html += '<div class="sqRow ' + cls + '">'
        + '<span class="sqNm">' + entry.callsign + '</span>'
        + '<span class="sqTg">' + role + '</span>'
        + '<span class="sqBar"><i style="width:' + pct + '%"></i></span>'
        + '<span class="sqSt">' + (dead ? 'DOWN' : hp) + '</span>'
        + '</div>';
    }
    el.innerHTML = html;
  }

  clear() {
    for (const av of this.avatars.values()) av.dispose();
    this.avatars.clear();
    for (const t of this.tracers) {
      G.scene.remove(t.line);
      t.line.geometry.dispose();
      t.line.material.dispose();
    }
    this.tracers.length = 0;
    this.roster = [];
    const el = this._hudEl || document.getElementById('squadHud');
    if (el) {
      el.classList.add('hidden');
      el.innerHTML = '';
    }
  }

  getSummary() {
    const out = [];
    for (const av of this.avatars.values()) {
      out.push({
        id: av.id,
        callsign: av.callsign,
        slot: av.slot,
        x: +av.cur.x.toFixed(2),
        z: +av.cur.z.toFixed(2),
        yaw: +av.cur.yaw.toFixed(2),
        hp: av.tgt.hp,
        dead: av.tgt.dead,
        flash: av.tgt.flash,
        weapon: av.gunKey,
        hasRig: !!av.op,
        visible: av.root.visible,
      });
    }
    return out;
  }
}

export const CoopAvatars = new CoopAvatarManager();
