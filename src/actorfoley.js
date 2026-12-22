// r22: procedural, non-speech tactical foley (cloth / plate carrier / sling / gear) for the operator and robbers.
// Uses the game's existing Web Audio context (AU.ctx) read-only; never creates speech or voice-like formant sounds.
import { AU } from './audio.js';

let noiseBuf = null; const log = []; const lastAt = {};
function ctxOk() { const c = AU.ctx; return c && c.state === 'running' && AU.master ? c : null; }
function noise(c) { if (noiseBuf && noiseBuf.sampleRate === c.sampleRate) return noiseBuf; const len = Math.ceil(c.sampleRate * 2.2); noiseBuf = c.createBuffer(1, len, c.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; return noiseBuf; }
// output chain: gain -> (optional panner) -> master, with a little room send
function out(c, vol, pos) { const g = c.createGain(); g.gain.value = vol; if (pos && AU.panner) { const p = AU.panner(pos, 1.4); g.connect(p); p.connect(AU.master); if (AU.verbIn) { const v = c.createGain(); v.gain.value = 0.18; p.connect(v); v.connect(AU.verbIn); } } else g.connect(AU.master); return g; }
// filtered noise burst with a soft attack (cloth rub / rustle)
function burst(c, dest, { t, dur, f0, f1 = f0, q = 1.1, type = 'bandpass', vol = 1, atk = 0.02, rate = 1 }) {
  const s = c.createBufferSource(); s.buffer = noise(c); s.loop = true; s.playbackRate.value = rate * (0.9 + Math.random() * 0.2);
  const bp = c.createBiquadFilter(); bp.type = type; bp.Q.value = q; bp.frequency.setValueAtTime(f0, t); if (f1 !== f0) bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(atk, dur * 0.5)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(bp); bp.connect(g); g.connect(dest); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.02); }
// small metal tick: short resonant ring + click transient (sling swivel, buckle, optic)
function tick(c, dest, { t, f = 3200, vol = 0.5, dec = 0.035 }) {
  const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f * (0.94 + Math.random() * 0.12), t); const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.0015); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + dec + 0.01);
  burst(c, dest, { t, dur: 0.012, f0: f * 1.4, q: 2.5, vol: vol * 0.7, atk: 0.001 }); }
// breathy exhale: filtered noise only (no voiced source), low-passed so it reads as air, never a voice
function breathNoise(c, dest, { t, dur = 0.9, vol = 1 }) {
  burst(c, dest, { t, dur: dur * 0.45, f0: 900, f1: 1400, q: 0.8, vol: vol * 0.8, atk: 0.06 });
  burst(c, dest, { t: t + dur * 0.35, dur: dur * 0.65, f0: 1200, f1: 650, q: 0.8, vol: vol, atk: 0.08 }); }
function breathSample(c, dest, { t, rate = 1, vol = 1, off = 0, dur = 0.9 }) { const b = AU.buf && AU.buf.fd_breath_m; if (!b) return false; const s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = rate; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200; const g = c.createGain(); const L = Math.min(dur, b.duration - off);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.08); g.gain.setValueAtTime(vol, t + Math.max(0.1, L - 0.25)); g.gain.exponentialRampToValueAtTime(0.0001, t + L);
  s.connect(lp); lp.connect(g); g.connect(dest); s.start(t, off, L + 0.02); return true; }

const KINDS = {
  // plate carrier + BDU cloth rustle with a soft sling swivel rattle (crouch / stand)
  crouch(c, d, t) { burst(c, d, { t, dur: 0.26, f0: 1500, f1: 900, q: 0.9, vol: 0.55, atk: 0.05 }); burst(c, d, { t: t + 0.03, dur: 0.2, f0: 3800, f1: 2600, q: 0.7, vol: 0.18, atk: 0.04 }); for (let i = 0; i < 2; i++) tick(c, d, { t: t + 0.07 + i * 0.055 + Math.random() * 0.02, f: 2600 + Math.random() * 1800, vol: 0.16, dec: 0.03 }); },
  stand(c, d, t) { burst(c, d, { t, dur: 0.3, f0: 1100, f1: 1700, q: 0.9, vol: 0.5, atk: 0.06 }); burst(c, d, { t: t + 0.05, dur: 0.18, f0: 3200, f1: 4200, q: 0.7, vol: 0.15, atk: 0.04 }); tick(c, d, { t: t + 0.12, f: 3100, vol: 0.14 }); },
  // subtle vest / cloth shift on a lean
  lean(c, d, t) { burst(c, d, { t, dur: 0.22, f0: 1300, f1: 1800, q: 1.0, vol: 0.32, atk: 0.06 }); },
  // stock settling into the shoulder pocket + a light optic / sling tap
  adsin(c, d, t) { burst(c, d, { t, dur: 0.12, f0: 520, f1: 380, q: 1.2, vol: 0.5, atk: 0.012, type: 'bandpass' }); burst(c, d, { t: t + 0.02, dur: 0.1, f0: 2200, q: 0.9, vol: 0.16, atk: 0.02 }); tick(c, d, { t: t + 0.05, f: 3800, vol: 0.09, dec: 0.025 }); },
  adsout(c, d, t) { burst(c, d, { t, dur: 0.14, f0: 900, f1: 1300, q: 1.0, vol: 0.3, atk: 0.03 }); tick(c, d, { t: t + 0.06, f: 2900, vol: 0.08, dec: 0.03 }); },
  // sling clink + cloth brush on a weapon swap
  swap(c, d, t) { burst(c, d, { t, dur: 0.2, f0: 1600, f1: 1100, q: 0.9, vol: 0.34, atk: 0.04 }); tick(c, d, { t: t + 0.09, f: 3400, vol: 0.2, dec: 0.04 }); tick(c, d, { t: t + 0.15, f: 4100, vol: 0.12, dec: 0.03 }); },
  // cloth brush as the support hand comes back to the handguard after the reload
  reloadEnd(c, d, t) { burst(c, d, { t, dur: 0.16, f0: 1900, f1: 1400, q: 1.0, vol: 0.26, atk: 0.035 }); tick(c, d, { t: t + 0.04, f: 3000, vol: 0.07, dec: 0.025 }); },
  // heavy breathing after a long sprint / low HP
  heavy(c, d, t, o) { const k = o.k || 1; if (!breathSample(c, d, { t, rate: 1.15 + 0.1 * k, vol: 0.32 + 0.18 * k, off: 0, dur: 0.8 })) breathNoise(c, d, { t, dur: 0.8, vol: 0.35 + 0.2 * k }); },
  // ---- robbers (spatial) ----
  rstep(c, d, t) { burst(c, d, { t, dur: 0.09, f0: 420, f1: 260, q: 1.0, vol: 0.5, atk: 0.004 }); burst(c, d, { t: t + 0.005, dur: 0.06, f0: 2400, f1: 1600, q: 0.8, vol: 0.16, atk: 0.004 }); },
  rgear(c, d, t) { burst(c, d, { t, dur: 0.13, f0: 1700, f1: 1200, q: 0.9, vol: 0.3, atk: 0.03 }); if (Math.random() < 0.5) tick(c, d, { t: t + 0.03, f: 3000 + Math.random() * 1500, vol: 0.08, dec: 0.03 }); },
  rkneel(c, d, t) { burst(c, d, { t, dur: 0.34, f0: 1400, f1: 800, q: 0.8, vol: 0.55, atk: 0.05 }); burst(c, d, { t: t + 0.2, dur: 0.12, f0: 300, f1: 160, q: 1.1, vol: 0.6, atk: 0.006 }); burst(c, d, { t: t + 0.34, dur: 0.1, f0: 280, f1: 150, q: 1.1, vol: 0.45, atk: 0.006 }); },
  // r23: weapon inspect non-speech cloth/metal/mag-tap foley
  inspCloth(c, d, t) { burst(c, d, { t, dur: 0.19, f0: 1700, f1: 1150, q: 0.95, vol: 0.34, atk: 0.04 }); },
  inspMetal(c, d, t) { tick(c, d, { t, f: 3550, vol: 0.24, dec: 0.04 }); tick(c, d, { t: t + 0.045, f: 4200, vol: 0.14, dec: 0.03 }); },
  inspTap(c, d, t) { burst(c, d, { t, dur: 0.075, f0: 420, f1: 240, q: 1.2, vol: 0.55, atk: 0.004 }); tick(c, d, { t: t + 0.008, f: 2550, vol: 0.18, dec: 0.03 }); },
  rlunge(c, d, t) { burst(c, d, { t, dur: 0.22, f0: 1200, f1: 2000, q: 0.8, vol: 0.5, atk: 0.02 }); burst(c, d, { t, dur: 0.1, f0: 380, f1: 220, q: 1.0, vol: 0.45, atk: 0.004 }); },
};

export const Foley = {
  log,
  // play a foley kind; opts: vol, pos [x,y,z], delay (s), gap = minimum seconds between repeats of this kind, k
  play(kind, opts = {}) {
    const c = ctxOk(); const fn = KINDS[kind]; if (!c || !fn) return false; const now = c.currentTime;
    const key = kind + (opts.id || ''); if (opts.gap && lastAt[key] != null && now - lastAt[key] < opts.gap) return false; lastAt[key] = now;
    const d = out(c, opts.vol ?? 1, opts.pos || null); fn(c, d, now + 0.005 + (opts.delay || 0), opts);
    log.push({ kind, t: +now.toFixed(2), pos: !!opts.pos }); if (log.length > 200) log.shift(); return true; },
};
if (typeof window !== 'undefined') window.R22Foley = Foley;
