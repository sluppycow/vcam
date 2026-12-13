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
  speak(text, { rate = 1.05, pitch = 1, vol = 1, male = true } = {}) { try { const ss = window.speechSynthesis; if (!ss) return; const m = new SpeechSynthesisUtterance(text); m.rate = rate; m.pitch = pitch; m.volume = vol * this.vol; const vs = ss.getVoices().filter((x) => /^en/i.test(x.lang)); const pick = vs.find((x) => male ? /male|daniel|alex|fred|david|guy|aaron|arthur/i.test(x.name) && !/female/i.test(x.name) : /female|samantha|karen|victoria|zira|susan/i.test(x.name)) || vs[0]; if (pick) m.voice = pick; ss.speak(m); } catch (e) {} },
};
