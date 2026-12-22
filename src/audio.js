import * as THREE from 'three';
import { G, losClear } from './state.js';
const SFX = ['mc_pistol01','mc_pistol02','mc_pistol03','ffsl_ar1','ffsl_ar2','ffsl_ar3','ffsl_bersa1','ffsl_bersa2','ffsl_bersa3','mc_magin2','mc_magout2','mc_slide2','mc_magin1','mc_magout1','mc_dry','fs_brass1','fs_brass2','fs_brass3','fd_creak','fd_break1','fd_break2','fd_splinter1','fd_barge1','buzz','mc_static','mc_squelch','radio_end','fs_pipe','fd_whimper_f','fd_whimper_m','fd_breath_m','fd_stepgravel1','fd_stepgravel2','fd_stepgravel3','fd_stepgravel4','rumble','steps_concrete','stomp'];
const v = new THREE.Vector3(), f = new THREE.Vector3(), u = new THREE.Vector3();
export const AU = {
  ctx: null, buf: {}, master: null, verb: null, vol: 0.9, loops: [],
  async load() {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const ctx = this.ctx = new C();
    this.master = ctx.createGain(); this.master.gain.value = this.vol; const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -10; comp.ratio.value = 4; this.master.connect(comp); comp.connect(ctx.destination);
    // indoor reverb: generated small-room impulse
    const len = ctx.sampleRate * 1.4, ir = ctx.createBuffer(2, len, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) { const t = i / len; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2) * (i < 200 ? i / 200 : 1); } }
    this.verb = ctx.createConvolver(); this.verb.buffer = ir; this.verbIn = ctx.createGain(); this.verbIn.gain.value = 0.55; this.verbIn.connect(this.verb); this.verb.connect(this.master);
    await Promise.all(SFX.map(async (n) => { try { const r = await fetch('assets/sfx/' + n + '.mp3'); const ab = await r.arrayBuffer(); this.buf[n] = await new Promise((ok, no) => ctx.decodeAudioData(ab, ok, no)); } catch (e) { console.warn('sfx', n); } }));
  },
  resume() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume(); },
  setVol(x) { this.vol = x; if (this.master) this.master.gain.value = x; },
  listener(cam) { if (!this.ctx) return; const L = this.ctx.listener; cam.getWorldPosition(v); cam.getWorldDirection(f); u.set(0, 1, 0).applyQuaternion(cam.quaternion);
    if (L.positionX) { L.positionX.value = v.x; L.positionY.value = v.y; L.positionZ.value = v.z; L.forwardX.value = f.x; L.forwardY.value = f.y; L.forwardZ.value = f.z; L.upX.value = u.x; L.upY.value = u.y; L.upZ.value = u.z; } else { L.setPosition(v.x, v.y, v.z); L.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z); } },
  panner(pos, ref = 1.6) { const p = this.ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = 1.3; p.maxDistance = 60; if (p.positionX) { p.positionX.value = pos[0]; p.positionY.value = pos[1]; p.positionZ.value = pos[2]; } else p.setPosition(...pos); return p; },
  play(name, { pos = null, vol = 1, rate = 1, verb = 0.25, offset = 0, dur = undefined, muffle = null } = {}) {
    const ctx = this.ctx, b = this.buf[name]; if (!ctx || !b || ctx.state !== 'running') return;
    const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate * (0.96 + Math.random() * 0.08); const g = ctx.createGain(); g.gain.value = vol; let node = s;
    if (pos) { let m = muffle; if (m === null && G.camera) { m = !losClear(G.camera.getWorldPosition(v), v.clone().set(pos[0], pos[1], pos[2])); } if (m) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; node.connect(lp); node = lp; g.gain.value *= 0.65; } }
    node.connect(g); let out = g; if (pos) { const p = this.panner(pos); g.connect(p); out = p; } out.connect(this.master); if (verb > 0) { const vg = ctx.createGain(); vg.gain.value = verb; out.connect(vg); vg.connect(this.verbIn); }
    s.start(0, offset, dur); return s;
  },
  loop(name, pos, vol = 0.3, ref = 2) { const ctx = this.ctx, b = this.buf[name]; if (!ctx || !b) return null; const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; const g = ctx.createGain(); g.gain.value = vol; s.connect(g); let out = g; if (pos) { const p = this.panner(pos, ref); g.connect(p); out = p; } out.connect(this.master); s.start(0, Math.random() * b.duration); this.loops.push(s); return g; },
  hum(pos, freq = 60, vol = 0.05) { const ctx = this.ctx; if (!ctx) return; const g = ctx.createGain(); g.gain.value = vol; for (const [m, a] of [[1, 1], [2, 0.6], [3, 0.25]]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = freq * m; const og = ctx.createGain(); og.gain.value = a * 0.3; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 400; o.connect(lp); lp.connect(og); og.connect(g); o.start(); this.loops.push(o); } const p = this.panner(pos, 1.5); g.connect(p); p.connect(this.master); return g; },
  ambience() { const ctx = this.ctx; if (!ctx) return; const len = ctx.sampleRate * 4, nb = ctx.createBuffer(1, len, ctx.sampleRate), d = nb.getChannelData(0); let l = 0; for (let i = 0; i < len; i++) { l = (l + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.5; }
    const s = ctx.createBufferSource(); s.buffer = nb; s.loop = true; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320; const g = ctx.createGain(); g.gain.value = 0.18; s.connect(lp); lp.connect(g); g.connect(this.master); s.start(); this.loops.push(s); this.highway = g;
    this.loop('rumble', null, 0.08); },
  stopAll() { for (const s of this.loops) try { s.stop(); } catch (e) {} this.loops = []; },
  // voice/talking audio removed at Aidyn's request: speak() is now silent (subtitles still show)
  speak() {},
  // procedural human effort / panic vocalization (no speech): breathy noise + voiced buzz through vowel formants
  effort(kind = 'player', pos = null) {
    const ctx = this.ctx; if (!ctx || ctx.state !== 'running') return; const t0 = ctx.currentTime; const R = Math.random;
    const robber = kind === 'robber';
    const dur = robber ? 0.55 + R() * 0.45 : 0.25 + R() * 0.3;
    const f0 = robber ? 150 + R() * 90 : 105 + R() * 40;
    const out = ctx.createGain(); out.gain.value = 0;
    // voiced source with jitter
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f0 * (robber ? 1.25 : 1.0), t0);
    o.frequency.exponentialRampToValueAtTime(f0 * (robber ? 0.8 : 0.85), t0 + dur);
    const jit = ctx.createOscillator(); jit.frequency.value = 5 + R() * 4; const jg = ctx.createGain(); jg.gain.value = f0 * 0.04; jit.connect(jg); jg.connect(o.frequency); jit.start(t0); jit.stop(t0 + dur + 0.05);
    // breath noise
    const nb = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * (dur + 0.1)), ctx.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = R() * 2 - 1;
    const ns = ctx.createBufferSource(); ns.buffer = nb; const ng = ctx.createGain(); ng.gain.value = robber ? 0.35 : 0.55; ns.connect(ng);
    const src = ctx.createGain(); o.connect(src); ng.connect(src);
    // formants: strained "ah/eh" grunt
    const F = robber ? [[800, 6, 1], [1300, 8, 0.7], [2700, 9, 0.35]] : [[560, 6, 1], [1050, 8, 0.6], [2500, 9, 0.2]];
    const mix = ctx.createGain(); for (const [f, q, a] of F) { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * (0.92 + R() * 0.16); bp.Q.value = q; const g = ctx.createGain(); g.gain.value = a; src.connect(bp); bp.connect(g); g.connect(mix); }
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = robber ? 4200 : 2800; mix.connect(lp);
    const ws = ctx.createWaveShaper(); const curve = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * (robber ? 2.4 : 1.6)); } ws.curve = curve; lp.connect(ws); ws.connect(out);
    // envelope: sharp attack, shaky sustain, breathy release
    const peak = (robber ? 0.55 : 0.38) * this.vol; out.gain.setValueAtTime(0.0001, t0); out.gain.exponentialRampToValueAtTime(peak, t0 + 0.03); out.gain.setValueAtTime(peak, t0 + dur * 0.55); out.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    if (pos) { const pn = this.panner(pos, 1.2); out.connect(pn); pn.connect(this.master); } else out.connect(this.master);
    const vg = ctx.createGain(); vg.gain.value = 0.3; out.connect(vg); vg.connect(this.verbIn);
    o.start(t0); o.stop(t0 + dur + 0.05); ns.start(t0); ns.stop(t0 + dur + 0.05);
  },
  // ---------- r22: realistic world foley (environmental / mechanical only, no voices) ----------
  // every r22 sound goes through AU.wl (a gain ahead of the master) so the world-life module can mute ambience on pause / debrief
  wlBus() { const ctx = this.ctx; if (!ctx) return null; if (!this.wl) { this.wl = ctx.createGain(); this.wl.gain.value = 1; this.wl.connect(this.master); } return this.wl; },
  noiseBuf(sec = 2, brown = false) { const ctx = this.ctx; const key = sec + (brown ? 'b' : 'w'); this._nb = this._nb || {}; if (this._nb[key]) return this._nb[key];
    const len = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0); let l = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; if (brown) { l = (l + 0.02 * w) / 1.02; d[i] = l * 3.5; } else d[i] = w; }
    const f = Math.floor(ctx.sampleRate * 0.05); for (let i = 0; i < f; i++) { const k = i / f; d[i] = d[i] * k + d[len - f + i] * (1 - k); } // seamless loop seam
    return (this._nb[key] = b); },
  out(node, pos, ref, verb) { const bus = this.wlBus(); let o = node; if (pos) { const p = this.panner(pos, ref || 2); node.connect(p); o = p; } o.connect(bus); if (verb) { const vg = this.ctx.createGain(); vg.gain.value = verb; o.connect(vg); vg.connect(this.verbIn); } return o; },
  noiseSrc(brown = false, sec = 2) { const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf(sec, brown); s.loop = true; s.start(0, Math.random() * sec); this.loops.push(s); return s; },
  filt(type, f, q = 1) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; },
  gain(v) { const g = this.ctx.createGain(); g.gain.value = v; return g; },
  // continuous bed: filtered looping noise. returns the output gain (its .gain drives zone fades)
  noiseLoop({ brown = false, type = 'lowpass', freq = 400, q = 0.7, vol = 0.05, pos = null, ref = 3, verb = 0 } = {}) {
    if (!this.ctx) return null; const s = this.noiseSrc(brown), f = this.filt(type, freq, q), g = this.gain(vol); s.connect(f); f.connect(g); const o = this.out(g, pos, ref, verb); g.filter = f; g.pan = pos ? o : null; return g; },
  // continuous bed: sum of oscillator partials [freq, amp, type?], e.g. mains hum / compressor drone
  toneLoop(partials, { vol = 0.02, pos = null, ref = 3, lp = 0, type = 'sine', verb = 0 } = {}) {
    const ctx = this.ctx; if (!ctx) return null; const g = this.gain(vol); let head = g; if (lp) { head = this.filt('lowpass', lp, 0.7); head.connect(g); }
    for (const [f, a, t] of partials) { const o = ctx.createOscillator(); o.type = t || type; o.frequency.value = f; const og = this.gain(a); o.connect(og); og.connect(head); o.start(); this.loops.push(o); }
    const o = this.out(g, pos, ref, verb); g.pan = pos ? o : null; return g; },
  setPos(pn, x, y, z) { if (!pn) return; if (pn.positionX) { pn.positionX.value = x; pn.positionY.value = y; pn.positionZ.value = z; } else pn.setPosition(x, y, z); },
  ready() { return !!(this.ctx && this.ctx.state === 'running' && this.master); },
  tone(freq, t0, dur, vol, { type = 'sine', pos = null, ref = 2, verb = 0.2, attack = 0.004, end = null, dest = null } = {}) {
    const ctx = this.ctx, o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t0); if (end) o.frequency.exponentialRampToValueAtTime(end, t0 + dur);
    const g = this.gain(0); g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(vol, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); o.connect(g);
    if (dest) g.connect(dest); else this.out(g, pos, ref, verb); o.start(t0); o.stop(t0 + dur + 0.05); return g; },
  burst(t0, dur, vol, { type = 'bandpass', freq = 2000, q = 1, pos = null, ref = 2, verb = 0.2, attack = 0.002, brown = false } = {}) {
    const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = this.noiseBuf(2, brown); const f = this.filt(type, freq, q);
    const g = this.gain(0); g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(vol, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); s.connect(f); f.connect(g); this.out(g, pos, ref, verb);
    s.start(t0, Math.random() * 1.5); s.stop(t0 + dur + 0.05); return g; },
  // convenience-store entry chime: two struck tuned bars (ding ~E6, dong ~C#6) with long decay and a small plastic-box resonance
  chime(pos, vol = 0.3) { if (!this.ready()) return; const t = this.ctx.currentTime, R = Math.random;
    const bar = (f, at, v) => { this.tone(f, at, 1.9, v, { pos, ref: 2.2, verb: 0.55, attack: 0.003 }); this.tone(f * 2.76, at, 0.55, v * 0.22, { pos, ref: 2.2, verb: 0.4, attack: 0.002 }); this.tone(f * 5.4, at, 0.16, v * 0.06, { pos, ref: 2.2, verb: 0.3, attack: 0.001 }); this.burst(at, 0.012, v * 0.25, { freq: 4500, q: 0.8, pos, ref: 2.2, verb: 0.2 }); };
    bar(1318 * (0.995 + R() * 0.01), t, vol); bar(1109 * (0.995 + R() * 0.01), t + 0.62, vol * 0.9); this.wlCount = (this.wlCount || 0) + 1; },
  // compressor / relay: tiny mechanical click + faint contact tick
  relay(pos, vol = 0.05) { if (!this.ready()) return; const t = this.ctx.currentTime; this.burst(t, 0.018, vol, { freq: 1800, q: 1.2, pos, ref: 1.6, verb: 0.35 }); this.tone(210, t, 0.05, vol * 0.5, { pos, ref: 1.6, verb: 0.3, end: 120 });
    this.burst(t + 0.035, 0.012, vol * 0.5, { freq: 2600, q: 1.5, pos, ref: 1.6, verb: 0.3 }); },
  // distant highway pass: low-passed noise swell, doppler-ish drop, panned across the distance
  carPass(pos, vol = 0.12, dur = 4.5, dir = 1) { if (!this.ready()) return; const ctx = this.ctx, t = ctx.currentTime; const s = ctx.createBufferSource(); s.buffer = this.noiseBuf(2, true);
    const lp = this.filt('lowpass', 260, 0.8); lp.frequency.setValueAtTime(240, t); lp.frequency.linearRampToValueAtTime(520, t + dur * 0.45); lp.frequency.linearRampToValueAtTime(200, t + dur);
    const bp = this.filt('bandpass', 120, 0.6); bp.frequency.setValueAtTime(150, t); bp.frequency.linearRampToValueAtTime(95, t + dur);
    const g = this.gain(0); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.42); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const pn = this.panner(pos, 12); pn.rolloffFactor = 0.6; if (pn.positionX) { pn.positionX.setValueAtTime(pos[0] - 45 * dir, t); pn.positionX.linearRampToValueAtTime(pos[0] + 45 * dir, t + dur); } else { pn.setPosition(pos[0] - 45 * dir, pos[1], pos[2]); }
    s.connect(lp); lp.connect(bp); bp.connect(g); g.connect(pn); pn.connect(this.wlBus()); s.start(t, Math.random()); s.stop(t + dur + 0.1); },
  // bullet impact foley on store fixtures
  hitFoley(kind, pos) { if (!this.ready()) return; const t = this.ctx.currentTime, R = Math.random; this.wlHits = (this.wlHits || 0) + 1;
    if (kind === 'glass') { // cooler door glass: sharp crack + falling tinkles
      this.burst(t, 0.05, 0.26, { type: 'highpass', freq: 2500, pos, ref: 1.8, verb: 0.45 });
      const n = 3 + ((R() * 3) | 0); for (let i = 0; i < n; i++) { const at = t + 0.03 + R() * 0.35, f = 2800 + R() * 5200; this.tone(f, at, 0.08 + R() * 0.18, 0.05 + R() * 0.06, { pos: [pos[0] + (R() - 0.5) * 0.4, Math.max(0.05, pos[1] - R() * 0.8), pos[2]], ref: 1.8, verb: 0.5 }); }
    } else if (kind === 'can') { // cans / bottles on a steel shelf: dull thud + metallic clinks + shelf rattle
      this.burst(t, 0.07, 0.28, { freq: 420, q: 0.8, pos, ref: 1.6, verb: 0.4 }); this.tone(160 + R() * 40, t, 0.09, 0.15, { pos, ref: 1.6, verb: 0.3, end: 90 });
      const n = 2 + ((R() * 3) | 0); for (let i = 0; i < n; i++) { const at = t + 0.01 + R() * 0.22; this.tone(1400 + R() * 2200, at, 0.06 + R() * 0.12, 0.05 + R() * 0.05, { pos, ref: 1.6, verb: 0.45 }); this.tone(3100 + R() * 1800, at, 0.04 + R() * 0.06, 0.025, { pos, ref: 1.6, verb: 0.4 }); }
      for (let i = 0; i < 3; i++) this.burst(t + 0.04 + i * (0.05 + R() * 0.04), 0.03, 0.06, { freq: 900 + R() * 600, q: 3, pos, ref: 1.6, verb: 0.35 });
    } else if (kind === 'pump') { // hollow sheet-metal pump housing: resonant knock + panel ring
      this.tone(190 + R() * 30, t, 0.22, 0.24, { pos, ref: 2, verb: 0.15, end: 120 }); this.burst(t, 0.04, 0.2, { freq: 1200, q: 1.2, pos, ref: 2, verb: 0.15 });
      this.tone(740 + R() * 80, t, 0.3, 0.06, { pos, ref: 2, verb: 0.15 }); this.tone(1330 + R() * 120, t, 0.18, 0.035, { pos, ref: 2, verb: 0.15 });
    } },
  // distant radio traffic: squelch open + short static burst with syllable-like flutter, low-passed so it never reads as a voice
  radioBlip(pos, vol = 0.08, muffle = 900) { if (!this.ready()) return; const ctx = this.ctx, t = ctx.currentTime, R = Math.random; const lp = this.filt('lowpass', muffle, 0.7); const g = this.gain(1); lp.connect(g); this.out(g, pos, 2.5, 0.1);
    const seg = (name, at, dur, v, off) => { const b = this.buf[name]; if (!b) return; const s = ctx.createBufferSource(); s.buffer = b; const sg = this.gain(v); s.connect(sg); sg.connect(lp); s.start(at, off, dur); };
    seg('mc_squelch', t, 0.08, vol * 0.7, 0); const d = 0.25 + R() * 0.5; seg('mc_static', t + 0.07, d, vol, R() * 0.5);
    for (let k = 0; k < 4; k++) { const at = t + 0.09 + (d * k) / 4; g.gain.setTargetAtTime(0.55 + R() * 0.45, at, 0.02); }
    seg('mc_squelch', t + 0.08 + d, 0.12, vol * 0.6, 0.1); },
  // suspension / chassis creak of an idling heavy vehicle
  creak(pos, vol = 0.06) { if (!this.ready()) return; const b = this.buf['fd_creak']; if (!b) return; const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = 0.55 + Math.random() * 0.2;
    const lp = this.filt('lowpass', 1100, 0.7), g = this.gain(vol); s.connect(lp); lp.connect(g); this.out(g, pos, 2.5, 0.1); s.start(0, 0.05, 0.7); },
};
