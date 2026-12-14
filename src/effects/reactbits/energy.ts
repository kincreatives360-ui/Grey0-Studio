import { makeReactBitsEffect, parseHexColor } from './factory';

export const rbGalaxy = makeReactBitsEffect({
  id: 'galaxy',
  name: 'RB · Galaxy',
  controls: [
    { key: 'color1', label: 'Core Color', type: 'color', default: '#818cf8' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1 },
    { key: 'density', label: 'Density', type: 'slider', min: 0.3, max: 2.5, step: 0.05, default: 1.2 },
    { key: 'glow', label: 'Glow', type: 'slider', min: 0.2, max: 2.5, step: 0.05, default: 1.0 },
  ],
  uniformTypes: { uC1: 'vec3', uDens: 'float', uGlow: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#818cf8')),
    uDens: Number(v.density ?? 1.2),
    uGlow: Number(v.glow ?? 1.0),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec3 col = vec3(0.0);
  for (int layer = 0; layer < 3; layer++) {
    float fl = float(layer);
    float depth = fract(fl * 0.33 - t * 0.12);
    float scale = mix(18.0, 2.0, depth) * uDens;
    vec2 p = aspectUv * scale + vec2(fl * 13.7, fl * 7.3);
    vec2 id = floor(p);
    vec2 gv = fract(p) - 0.5;
    float h = rb_hash(id);
    if (h > 0.72) {
      vec2 off = vec2(fract(h * 17.3) - 0.5, fract(h * 31.7) - 0.5) * 0.6;
      float d = length(gv - off);
      float star = smoothstep(0.18, 0.01, d) * smoothstep(0.0, 0.25, depth) * smoothstep(1.0, 0.7, depth);
      vec3 tint = mix(vec3(1.0), uC1, fract(h * 9.1));
      col += tint * star * uGlow;
    }
  }
  return col;
}`,
});

export const rbLightning = makeReactBitsEffect({
  id: 'lightning',
  name: 'RB · Lightning',
  controls: [
    { key: 'color1', label: 'Arc Color', type: 'color', default: '#38bdf8' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.2 },
    { key: 'intensity', label: 'Intensity', type: 'slider', min: 0.2, max: 3, step: 0.05, default: 1.2 },
  ],
  uniformTypes: { uC1: 'vec3', uInt: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#38bdf8')),
    uInt: Number(v.intensity ?? 1.2),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  float n = rb_fbm(vec2(aspectUv.y * 4.5 + t * 2.2, floor(t * 6.0) * 0.37));
  float bolt = abs(aspectUv.x + (n - 0.5) * 0.55);
  float core = 0.012 / max(bolt, 0.002);
  return uC1 * core * uInt * 0.45;
}`,
});

export const rbMetaballs = makeReactBitsEffect({
  id: 'metaballs',
  name: 'RB · MetaBalls',
  controls: [
    { key: 'color1', label: 'Blob Color', type: 'color', default: '#f43f5e' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1 },
    { key: 'size', label: 'Blob Size', type: 'slider', min: 0.3, max: 2, step: 0.05, default: 1 },
  ],
  uniformTypes: { uC1: 'vec3', uSize: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#f43f5e')),
    uSize: Number(v.size ?? 1),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  float field = 0.0;
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    vec2 center = vec2(
      sin(t * (0.7 + fi * 0.13) + fi * 1.7) * 0.34,
      cos(t * (0.6 + fi * 0.17) + fi * 2.3) * 0.28
    );
    float d = length(aspectUv - center);
    field += (0.018 * uSize) / max(d * d, 0.0005);
  }
  float mask = smoothstep(0.95, 1.08, field);
  float rim = smoothstep(0.8, 1.3, field) * 0.4;
  return uC1 * (mask + rim);
}`,
});

export const rbOrb = makeReactBitsEffect({
  id: 'orb',
  name: 'RB · Orb',
  controls: [
    { key: 'color1', label: 'Color 1', type: 'color', default: '#9c43fe' },
    { key: 'color2', label: 'Color 2', type: 'color', default: '#4cc2e9' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1 },
    { key: 'scale', label: 'Radius', type: 'slider', min: 0.4, max: 1.8, step: 0.05, default: 1 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uScale: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#9c43fe')),
    uC2: parseHexColor(String(v.color2 ?? '#4cc2e9')),
    uScale: Number(v.scale ?? 1),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  float r = length(aspectUv) / max(uScale, 0.1);
  float a = atan(aspectUv.y, aspectUv.x);
  float wobble = sin(a * 3.0 + t * 1.4) * 0.03 + cos(a * 5.0 - t * 0.9) * 0.02;
  float ring = exp(-abs(r - (0.32 + wobble)) * 18.0);
  float inner = exp(-r * 4.0) * 0.35;
  vec3 c = mix(uC1, uC2, 0.5 + 0.5 * sin(a + t));
  return c * (ring * 1.2 + inner);
}`,
});

export const rbParticles = makeReactBitsEffect({
  id: 'particles',
  name: 'RB · Particles',
  controls: [
    { key: 'color1', label: 'Color', type: 'color', default: '#ffffff' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1 },
    { key: 'density', label: 'Density', type: 'slider', min: 4, max: 24, step: 1, default: 12 },
  ],
  uniformTypes: { uC1: 'vec3', uDens: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#ffffff')),
    uDens: Number(v.density ?? 12),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 p = aspectUv * uDens + vec2(t * 0.3, -t * 0.2);
  vec2 id = floor(p);
  vec2 gv = fract(p) - 0.5;
  float h = rb_hash(id);
  vec2 off = vec2(sin(t + h * 6.28), cos(t * 0.8 + h * 6.28)) * 0.25;
  float d = length(gv - off);
  float dotMask = smoothstep(0.16, 0.02, d) * step(0.45, h);
  return uC1 * dotMask;
}`,
});

export const rbThreads = makeReactBitsEffect({
  id: 'threads',
  name: 'RB · Threads',
  controls: [
    { key: 'color1', label: 'Thread Color', type: 'color', default: '#a855f7' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1 },
    { key: 'amplitude', label: 'Amplitude', type: 'slider', min: 0.1, max: 2, step: 0.05, default: 1 },
  ],
  uniformTypes: { uC1: 'vec3', uAmp: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#a855f7')),
    uAmp: Number(v.amplitude ?? 1),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  float acc = 0.0;
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    float y = 0.5 + sin(uv.x * (3.0 + fi * 0.4) + t * (0.8 + fi * 0.12) + fi) * 0.16 * uAmp;
    acc += 0.004 / max(abs(uv.y - y), 0.002);
  }
  return uC1 * clamp(acc * 0.3, 0.0, 1.5);
}`,
});

export const rbFaultyTerminal = makeReactBitsEffect({
  id: 'faulty-terminal',
  name: 'RB · Faulty Terminal',
  controls: [
    { key: 'color1', label: 'Phosphor', type: 'color', default: '#22c55e' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1 },
    { key: 'scale', label: 'Cell Size', type: 'slider', min: 8, max: 48, step: 1, default: 24 },
    { key: 'glitch', label: 'Glitch', type: 'slider', min: 0, max: 100, step: 1, default: 30, unit: '%' },
  ],
  uniformTypes: { uC1: 'vec3', uScale: 'float', uGlitch: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#22c55e')),
    uScale: Number(v.scale ?? 24),
    uGlitch: Number(v.glitch ?? 30) / 100,
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  float rowNoise = rb_hash(vec2(floor(uv.y * 40.0), floor(t * 8.0)));
  float shift = (rowNoise - 0.5) * 0.06 * uGlitch * step(0.82, rowNoise);
  vec2 cell = floor((uv + vec2(shift, 0.0)) * uScale);
  float glyph = step(0.55, rb_hash(cell + floor(t * 4.0) * 0.01));
  float scan = 0.75 + 0.25 * sin(uv.y * uResolution.y * 1.5);
  return uC1 * glyph * scan;
}`,
});
