// ---------- r25: bodycam face redaction (Bodycam / Unrecord style pixelated faces, real FOIA bodycam blur) ----------
// One full-screen ShaderPass appended AFTER the B&W EDGE pass, so the censor is applied to the finished recorded frame:
// in B&W EDGE mode no Sobel contour is ever drawn back on top of a blurred face. In COLOR mode the B&W pass is disabled
// and this pass simply redacts the colour frame. Single draw call, no extra render target.
// Every tracked head gets a soft-feathered rounded oval of adaptive coarse mosaic (about 7 blocks across the face)
// blended with a multi-tap blur of the underlying pixels, like automatic face-tracking redaction software.
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { G, losClear } from './state.js';

export const MAX_FACES = 12;
const MAX_DIST = 28;          // metres: faces farther than this are too small to matter
const HEAD_W = 0.15, HEAD_H = 0.19; // world half-size of the redaction oval (m)
const TRACK_RATE = 21;        // 1/s exponential tracking (silky, slight organic inertia)
const FADE_RATE = 12.5;       // 1/s fade in/out (~80 ms)
const OCC_MS = 80;            // per-person occlusion cache

// Collect every head that should be redacted. Each entry: { key, bone } (bone = head bone Object3D).
// r26: co-op teammate operators (remote squadmates) + the main-menu Loadout Bay operator are collected here too.
export function collectFaceTargets(out = []) {
  out.length = 0;
  for (const p of G.people || []) {
    if (!p || !p.B || !p.B.head) continue;
    if (p.root && p.root.visible === false) continue;
    out.push({ key: p, bone: p.B.head, person: p });
  }
  const intro = G.intro;
  if (intro && Array.isArray(intro.mates)) for (const m of intro.mates) if (m && m.B && m.B.head && m.m && m.m.visible !== false) out.push({ key: m, bone: m.B.head });
  // co-op: every remote teammate avatar (never the local player, who has no avatar of his own)
  const avs = G.coopAvatars;
  if (avs && typeof avs.values === 'function') for (const av of avs.values()) {
    if (!av || !av.op || !av.op.B || !av.op.B.head) continue;
    if (av.root && (av.root.visible === false || !av.root.parent)) continue;
    out.push({ key: av, bone: av.op.B.head, kind: 'mate' });
  }
  // main menu Loadout Bay operator standing by the BearCat
  if (G.menuOpHead && G.menuOpHead.parent && G.menuOpHead.visible !== false) {
    let o = G.menuOpHead, vis = true; while (o) { if (o.visible === false) { vis = false; break; } o = o.parent; }
    if (vis) out.push({ key: G.menuOpHead, bone: G.menuOpHead, kind: 'menuop' });
  }
  if (Array.isArray(G.faceTargets)) for (const t of G.faceTargets) if (t && t.bone) out.push({ key: t.key || t, bone: t.bone });
  return out;
}

const FaceBlurShader = {
  uniforms: {
    tDiffuse: { value: null },
    uFaces: { value: Array.from({ length: MAX_FACES }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uAlpha: { value: new Float32Array(MAX_FACES) },
    uCount: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uTime: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: [
    'uniform sampler2D tDiffuse; uniform vec4 uFaces[' + MAX_FACES + ']; uniform float uAlpha[' + MAX_FACES + '];',
    'uniform int uCount; uniform vec2 uRes; uniform float uTime;',
    'varying vec2 vUv;',
    'float fh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
    'void main(){',
    '  vec4 src = texture2D(tDiffuse, vUv);',
    '  if (uCount <= 0) { gl_FragColor = src; return; }',
    '  float aspect = uRes.x / max(1.0, uRes.y);',
    '  float best = 0.0; int bi = -1;',
    '  for (int i = 0; i < ' + MAX_FACES + '; i++) {',
    '    if (i >= uCount) break;',
    '    vec4 f = uFaces[i];',
    '    vec2 q = (vUv - f.xy) / max(f.zw, vec2(1e-4));',
    '    q.x = abs(q.x); q.y = abs(q.y);',
    // rounded-oval (superellipse) distance
    '    float d = pow(pow(q.x, 2.6) + pow(q.y, 2.6), 1.0 / 2.6);',
    '    float m = (1.0 - smoothstep(0.74, 1.12, d)) * uAlpha[i];',
    '    if (m > best) { best = m; bi = i; }',
    '  }',
    '  if (bi < 0 || best <= 0.002) { gl_FragColor = src; return; }',
    '  vec4 f = uFaces[bi];',
    // adaptive mosaic: ~7 blocks across the face width, snapped to a screen-fixed grid so blocks do not swim
    '  float blk = clamp(f.z * 2.0 * uRes.x / 7.0, 2.0, 64.0);',
    '  vec2 cell = vec2(blk) / uRes;',
    '  vec2 base = (floor(vUv / cell) + 0.5) * cell;',
    // mosaic colour = average of 4 taps inside the block (stable, no single-texel noise)
    '  vec2 o = cell * 0.24;',
    '  vec3 mo = texture2D(tDiffuse, base + vec2(-o.x, -o.y)).rgb + texture2D(tDiffuse, base + vec2(o.x, -o.y)).rgb',
    '        + texture2D(tDiffuse, base + vec2(-o.x, o.y)).rgb + texture2D(tDiffuse, base + vec2(o.x, o.y)).rgb;',
    '  mo *= 0.25;',
    // soft multi-tap blur over roughly one mosaic block
    '  vec2 r = cell * 0.9;',
    '  vec3 bl = texture2D(tDiffuse, vUv).rgb * 0.2;',
    '  bl += (texture2D(tDiffuse, vUv + vec2(r.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(r.x, 0.0)).rgb + texture2D(tDiffuse, vUv + vec2(0.0, r.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, r.y)).rgb) * 0.12;',
    '  vec2 dg = r * 0.7071;',
    '  bl += (texture2D(tDiffuse, vUv + vec2(dg.x, dg.y)).rgb + texture2D(tDiffuse, vUv + vec2(-dg.x, dg.y)).rgb + texture2D(tDiffuse, vUv + vec2(dg.x, -dg.y)).rgb + texture2D(tDiffuse, vUv - dg).rgb) * 0.08;',
    '  vec3 cen = mix(mo, bl, 0.42);',
    // faint compression-like softening of the mosaic block edges
    '  vec3 outc = mix(cen, bl, 0.12);',
    // keep the redaction slightly flatter/lower contrast than the scene, like re-encoded blurred footage
    '  float l = dot(outc, vec3(0.299, 0.587, 0.114)); outc = mix(outc, vec3(l), 0.08);',
    '  gl_FragColor = vec4(mix(src.rgb, outc, best), src.a);',
    '}',
  ].join('\n'),
};

// Shared per-frame tracker: projects each collected head through `camera`, smooths the screen oval, fades it in/out,
// and writes the shader uniforms. `opts.collect(list)` fills the targets; `opts.occluded(eye, wp, t)` is the LOS test.
function makeTracker(U, pass) {
  const tracks = new Map(); // key -> { x, y, rx, ry, a, seen, occ, occT, init }
  const wp = new THREE.Vector3(), wq = new THREE.Quaternion(), off = new THREE.Vector3(), cam = new THREE.Vector3(), vp = new THREE.Vector3(), eye = new THREE.Vector3();
  let lastT = performance.now();
  const ctl = {
    tracks, count: 0,
    debug() { return [...tracks.values()].map((t) => ({ x: +t.x.toFixed(3), y: +t.y.toFixed(3), rx: +t.rx.toFixed(4), ry: +t.ry.toFixed(4), a: +t.a.toFixed(3), occ: t.occ, kind: t.kind })); },
    update(now, on, camera, collect, occluded) {
      const dt = Math.min(0.1, Math.max(0, (now - lastT) / 1000)); lastT = now;
      const list = ctl._list || (ctl._list = []);
      if (on && camera) {
        camera.updateMatrixWorld();
        camera.getWorldPosition(eye);
        collect(list);
        const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
        const aspect = camera.aspect || 1;
        for (const t of list) {
          let s = tracks.get(t.key);
          if (!s) { s = { x: 0, y: 0, rx: 0.01, ry: 0.01, a: 0, seen: false, occ: false, occT: -1e9, init: false, kind: t.kind || (t.person ? t.person.kind : 'crew') }; tracks.set(t.key, s); }
          s.seen = true;
          t.bone.getWorldPosition(wp);
          // face centre: a little above the head bone pivot and slightly toward the nose (head local +Z is the face direction)
          t.bone.getWorldQuaternion(wq); off.set(0, 0.075, 0.025).applyQuaternion(wq); wp.add(off);
          vp.copy(wp).applyMatrix4(camera.matrixWorldInverse);
          const depth = -vp.z;
          let vis = depth > 0.08 && depth < MAX_DIST;
          let ux = 0, uy = 0, rx = 0, ry = 0;
          if (vis) {
            cam.copy(wp).project(camera);
            ux = cam.x * 0.5 + 0.5; uy = cam.y * 0.5 + 0.5;
            ry = HEAD_H / (2 * depth * tanH); rx = HEAD_W / (2 * depth * tanH * aspect);
            ry = Math.min(ry, 0.6); rx = Math.min(rx, 0.6);
            if (ux + rx * 1.3 < 0 || ux - rx * 1.3 > 1 || uy + ry * 1.3 < 0 || uy - ry * 1.3 > 1) vis = false;
          }
          if (vis && occluded) {
            if (now - s.occT > OCC_MS) { s.occT = now; s.occ = occluded(eye, wp, t); }
            if (s.occ) vis = false;
          }
          s.vis = vis;
          if (vis) {
            if (!s.init || s.a < 0.01) { s.x = ux; s.y = uy; s.rx = rx; s.ry = ry; s.init = true; }
            else { const k = 1 - Math.exp(-TRACK_RATE * dt); s.x += (ux - s.x) * k; s.y += (uy - s.y) * k; s.rx += (rx - s.rx) * k; s.ry += (ry - s.ry) * k; }
            s.tx = ux; s.ty = uy;
          }
          const target = vis ? 1 : 0; const kf = 1 - Math.exp(-FADE_RATE * dt);
          s.a += (target - s.a) * kf; if (s.a < 0.004 && !vis) s.a = 0;
        }
      }
      // write uniforms: nearest / strongest first, drop stale tracks
      const cand = [];
      for (const [key, s] of tracks) {
        if (!s.seen) { tracks.delete(key); continue; }
        s.seen = false;
        if (on && s.a > 0.003) cand.push(s);
      }
      cand.sort((a, b) => b.ry * b.a - a.ry * a.a);
      const n = Math.min(MAX_FACES, cand.length);
      for (let i = 0; i < n; i++) { const s = cand[i]; U.uFaces.value[i].set(s.x, s.y, s.rx, s.ry); U.uAlpha.value[i] = s.a; }
      U.uCount.value = n;
      U.uTime.value = now / 1000;
      pass.enabled = n > 0;
      ctl.count = n;
    },
  };
  return ctl;
}

export function installFaceBlur(composer, renderer, { isActive }) {
  const pass = new ShaderPass(FaceBlurShader);
  composer.addPass(pass);
  const U = pass.uniforms;
  const size = new THREE.Vector2();
  const tr = makeTracker(U, pass);
  const occ = (eye, wp) => !losClear(eye, wp);
  const ctl = {
    pass, tracks: tr.tracks,
    resize() { renderer.getDrawingBufferSize(size); U.uRes.value.copy(size); },
    debug() { return tr.debug(); },
    update(now) { tr.update(now, isActive(), G.camera, collectFaceTargets, occ); ctl.count = tr.count; },
  };
  ctl.resize();
  return ctl;
}

// ---------- r26: same always-on redaction on the Customize bay preview canvas (separate renderer, no composer) ----------
// The preview is rendered to its canvas as usual, the finished frame is copied into a framebuffer texture, and the identical
// mosaic + blur shader is drawn back over the canvas as one full-screen quad. RawShaderMaterial = no colour-space conversion,
// so pixels outside the face oval come back bit-identical.
export function createPreviewFaceBlur(renderer) {
  let fbTex = null, resolveFB = null;
  const size = new THREE.Vector2();
  const mat = new THREE.RawShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      uFaces: { value: Array.from({ length: MAX_FACES }, () => new THREE.Vector4(0, 0, 0, 0)) },
      uAlpha: { value: new Float32Array(MAX_FACES) },
      uCount: { value: 0 },
      uRes: { value: new THREE.Vector2(1, 1) },
      uTime: { value: 0 },
    },
    vertexShader: 'precision highp float; in vec3 position; in vec2 uv; out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'precision highp float; precision highp int;\n' + FaceBlurShader.fragmentShader.replace(/\bvarying\b/g, 'in').replace(/\btexture2D\b/g, 'texture').replace(/\bgl_FragColor\b/g, 'pc_fragColor').replace('void main(){', 'out vec4 pc_fragColor; void main(){'),
    depthTest: false, depthWrite: false, glslVersion: THREE.GLSL3, /* WebGL2: dynamic array indexing in the shared shader */
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  const qs = new THREE.Scene(); qs.add(quad);
  const qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  function resolveFromCanvas() {
    const gl = renderer.getContext();
    const props = renderer.properties.get(fbTex);
    if (!props.__webglTexture) { renderer.initTexture(fbTex); }
    if (!resolveFB) {
      resolveFB = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, resolveFB);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, props.__webglTexture, 0);
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, resolveFB);
    gl.blitFramebuffer(0, 0, size.x, size.y, 0, 0, size.x, size.y, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    renderer.resetState();
  }
  const passLike = { enabled: false };
  const tr = makeTracker(mat.uniforms, passLike);
  const list1 = [];
  const ctl = {
    debug() { return tr.debug(); },
    // call right after renderer.render(scene, camera) of the preview
    afterRender(now, camera, headBone) {
      if (!headBone) return;
      renderer.getDrawingBufferSize(size);
      if (!fbTex || fbTex.image.width !== size.x || fbTex.image.height !== size.y) {
        if (fbTex) fbTex.dispose();
        if (resolveFB) { renderer.getContext().deleteFramebuffer(resolveFB); resolveFB = null; }
        fbTex = new THREE.FramebufferTexture(size.x, size.y);
        fbTex.colorSpace = THREE.NoColorSpace;
        mat.uniforms.tDiffuse.value = fbTex;
      }
      mat.uniforms.uRes.value.copy(size);
      tr.update(now, true, camera, (out) => { out.length = 0; out.push({ key: headBone, bone: headBone, kind: 'preview' }); }, null);
      if (!passLike.enabled) return;
      // resolve: the preview canvas is multisampled (antialias: true), so copyFramebufferToTexture cannot read it;
      // blit it into a single-sample framebuffer instead (also resolves the MSAA edges)
      resolveFromCanvas();
      const prevTarget = renderer.getRenderTarget();
      const ac = renderer.autoClear;
      renderer.autoClear = false;
      renderer.setRenderTarget(null);
      renderer.render(qs, qc);
      renderer.autoClear = ac;
      if (prevTarget) renderer.setRenderTarget(prevTarget);
    },
  };
  return ctl;
}
