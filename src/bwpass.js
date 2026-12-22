// ---------- B&W EDGE look (default) ----------
// One full-screen ShaderPass appended after the bodycam pass. It reads the finished frame from the composer's existing
// ping-pong buffer (no extra render target, no extra scene render) and writes pitch-black + glowing white Sobel contours
// + gritty high-contrast monochrome highlights + fine sensor grain. Disabled (pass.enabled=false) in COLOR mode, so the
// composer skips it entirely and colour rendering costs exactly what it did before.
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export const BWShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTexel: { value: new THREE.Vector2(1 / 1055, 1 / 488) },
    uTime: { value: 0 },
    uEdgeThr: { value: 0.08 },   // Sobel magnitude where a contour starts
    uEdgeSoft: { value: 0.22 },  // contour ramp width
    uEdgeGain: { value: 1.0 },
    uHiStart: { value: 0.5 },    // luminance where gritty highlight tone begins
    uTone: { value: 0.8 },       // highlight tone strength
    uGrain: { value: 0.07 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: [
    'uniform sampler2D tDiffuse; uniform vec2 uTexel; uniform float uTime;',
    'uniform float uEdgeThr, uEdgeSoft, uEdgeGain, uHiStart, uTone, uGrain;',
    'varying vec2 vUv;',
    'float lum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }',
    'float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
    'void main(){',
    '  vec2 t = uTexel;',
    '  vec3 s0 = texture2D(tDiffuse, vUv + vec2(-t.x, -t.y)).rgb; vec3 s1 = texture2D(tDiffuse, vUv + vec2(0.0, -t.y)).rgb; vec3 s2 = texture2D(tDiffuse, vUv + vec2(t.x, -t.y)).rgb;',
    '  vec3 s3 = texture2D(tDiffuse, vUv + vec2(-t.x, 0.0)).rgb;  vec3 s4 = texture2D(tDiffuse, vUv).rgb;                  vec3 s5 = texture2D(tDiffuse, vUv + vec2(t.x, 0.0)).rgb;',
    '  vec3 s6 = texture2D(tDiffuse, vUv + vec2(-t.x, t.y)).rgb;  vec3 s7 = texture2D(tDiffuse, vUv + vec2(0.0, t.y)).rgb;  vec3 s8 = texture2D(tDiffuse, vUv + vec2(t.x, t.y)).rgb;',
    // luminance Sobel
    '  float l0=lum(s0), l1=lum(s1), l2=lum(s2), l3=lum(s3), l4=lum(s4), l5=lum(s5), l6=lum(s6), l7=lum(s7), l8=lum(s8);',
    '  vec2 gL = vec2(-l0 - 2.0*l3 - l6 + l2 + 2.0*l5 + l8, -l0 - 2.0*l1 - l2 + l6 + 2.0*l7 + l8);',
    '  float e = length(gL);',
    // colour Sobel: catches edges between colours of similar brightness (signs, uniforms, products)
    '  #define CSOBEL(C) { vec2 gC = vec2(-s0.C - 2.0*s3.C - s6.C + s2.C + 2.0*s5.C + s8.C, -s0.C - 2.0*s1.C - s2.C + s6.C + 2.0*s7.C + s8.C); e = max(e, length(gC) * 0.8); }',
    '  CSOBEL(r) CSOBEL(g) CSOBEL(b)',
    '  float edge = smoothstep(uEdgeThr, uEdgeThr + uEdgeSoft, e) * uEdgeGain;',
    // lit surfaces draw brighter contours, so the flashlight beam and lit rooms pop
    '  edge *= mix(0.5, 1.0, smoothstep(0.04, 0.5, l4));',
    // gritty high-contrast monochrome highlights on bright surfaces (lights, faces, hi-vis, shelves)
    '  float hi = pow(clamp((l4 - uHiStart) / max(1e-3, 1.0 - uHiStart), 0.0, 1.0), 1.5);',
    '  float grit = 0.72 + 0.28 * clamp(e * 2.0, 0.0, 1.0);',
    '  float v = max(edge, hi * uTone * grit);',
    // fine sensor grain, scaled by brightness so pure blacks stay black
    '  float n = hash(gl_FragCoord.xy + fract(uTime * 0.37) * 91.7) - 0.5;',
    '  v += n * uGrain * (0.12 + 0.88 * clamp(v * 3.0, 0.0, 1.0));',
    '  v = clamp(v, 0.0, 1.0);',
    '  gl_FragColor = vec4(vec3(v), 1.0);',
    '}',
  ].join('\n'),
};

// Adds the pass to the composer and returns a small controller: setEnabled(bool), resize(), update(time).
export function installBWLook(composer, renderer) {
  const pass = new ShaderPass(BWShader);
  composer.addPass(pass);
  const size = new THREE.Vector2();
  const ctl = {
    pass,
    resize() { renderer.getDrawingBufferSize(size); pass.uniforms.uTexel.value.set(1 / Math.max(1, size.x), 1 / Math.max(1, size.y)); },
    setEnabled(on) { pass.enabled = !!on; },
    get enabled() { return pass.enabled; },
    update(t) { if (pass.enabled) pass.uniforms.uTime.value = t; },
  };
  ctl.resize();
  return ctl;
}
