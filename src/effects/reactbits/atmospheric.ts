import { makeReactBitsEffect, parseHexColor } from './factory';

export const rbAurora = makeReactBitsEffect({
  id: 'aurora',
  name: 'RB · Aurora',
  controls: [
    { key: 'color1', label: 'Color 1', type: 'color', default: '#3a29ff' },
    { key: 'color2', label: 'Color 2', type: 'color', default: '#00ffaa' },
    { key: 'color3', label: 'Color 3', type: 'color', default: '#ff3282' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1 },
    { key: 'amplitude', label: 'Amplitude', type: 'slider', min: 0.2, max: 2.5, step: 0.05, default: 1 },
    { key: 'softness', label: 'Softness', type: 'slider', min: 0.1, max: 1.5, step: 0.05, default: 0.55 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uC3: 'vec3', uAmp: 'float', uSoft: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#3a29ff')),
    uC2: parseHexColor(String(v.color2 ?? '#00ffaa')),
    uC3: parseHexColor(String(v.color3 ?? '#ff3282')),
    uAmp: Number(v.amplitude ?? 1),
    uSoft: Number(v.softness ?? 0.55),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  float n = rb_fbm(vec2(uv.x * 2.2 + t * 0.18, uv.y * 1.4 - t * 0.08));
  float wave = sin(uv.x * 4.5 + t * 0.8 + n * 4.0) * 0.18 * uAmp;
  float band = smoothstep(uSoft, 0.0, abs(uv.y - 0.45 - wave));
  vec3 ramp = mix(mix(uC1, uC2, smoothstep(0.0, 0.5, uv.x)), uC3, smoothstep(0.5, 1.0, uv.x));
  return ramp * (0.25 + 1.15 * band * (0.5 + 0.5 * n));
}`,
});

export const rbPlasma = makeReactBitsEffect({
  id: 'plasma',
  name: 'RB · Plasma',
  controls: [
    { key: 'color1', label: 'Tint', type: 'color', default: '#ff6b35' },
    { key: 'color2', label: 'Accent', type: 'color', default: '#4f46e5' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1 },
    { key: 'scale', label: 'Scale', type: 'slider', min: 0.5, max: 4, step: 0.1, default: 1.5 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uScale: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#ff6b35')),
    uC2: parseHexColor(String(v.color2 ?? '#4f46e5')),
    uScale: Number(v.scale ?? 1.5),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 p = aspectUv * uScale * 2.4;
  float v = sin(p.x + t) + sin(p.y + t * 0.8) + sin(p.x + p.y + t * 0.6) + sin(length(p) * 1.5 - t);
  v = 0.5 + 0.5 * sin(v * 1.2);
  return mix(uC2 * 0.35, uC1 * 1.15, v);
}`,
});

export const rbIridescence = makeReactBitsEffect({
  id: 'iridescence',
  name: 'RB · Iridescence',
  controls: [
    { key: 'color1', label: 'Tint', type: 'color', default: '#a855f7' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1 },
    { key: 'amplitude', label: 'Folds', type: 'slider', min: 0.2, max: 3, step: 0.05, default: 1.2 },
  ],
  uniformTypes: { uC1: 'vec3', uAmp: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#a855f7')),
    uAmp: Number(v.amplitude ?? 1.2),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 p = aspectUv * 2.2;
  for (int i = 0; i < 4; i++) {
    p += 0.35 * uAmp * sin(p.yx * 1.8 + t * 0.6 + float(i));
  }
  vec3 irid = 0.55 + 0.45 * cos(p.x * 2.0 + p.y * 2.0 + vec3(0.0, 2.0, 4.0));
  return mix(irid, irid * uC1 * 1.4, 0.45);
}`,
});

export const rbSilk = makeReactBitsEffect({
  id: 'silk',
  name: 'RB · Silk',
  controls: [
    { key: 'color1', label: 'Color', type: 'color', default: '#7b7481' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1 },
    { key: 'scale', label: 'Scale', type: 'slider', min: 0.5, max: 4, step: 0.1, default: 1.4 },
    { key: 'rotation', label: 'Angle', type: 'slider', min: 0, max: 360, step: 1, default: 25, unit: '°' },
    { key: 'noise', label: 'Noise', type: 'slider', min: 0, max: 2, step: 0.05, default: 0.8 },
  ],
  uniformTypes: { uC1: 'vec3', uScale: 'float', uRot: 'float', uNoise: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#7b7481')),
    uScale: Number(v.scale ?? 1.4),
    uRot: (Number(v.rotation ?? 25) * Math.PI) / 180,
    uNoise: Number(v.noise ?? 0.8),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 p = rb_rot(aspectUv * uScale * 3.0, uRot);
  float n = rb_fbm(p * 0.9 + t * 0.15) * uNoise;
  float fold = 0.5 + 0.5 * sin(p.x * 3.0 + sin(p.y * 2.0 + t * 0.8) + n * 4.0);
  float sheen = pow(fold, 2.2);
  return uC1 * (0.25 + 0.95 * sheen);
}`,
});

export const rbLiquidChrome = makeReactBitsEffect({
  id: 'liquid-chrome',
  name: 'RB · Liquid Chrome',
  controls: [
    { key: 'color1', label: 'Base Color', type: 'color', default: '#cbd5e1' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1 },
    { key: 'amplitude', label: 'Ripple', type: 'slider', min: 0.2, max: 2.5, step: 0.05, default: 1 },
  ],
  uniformTypes: { uC1: 'vec3', uAmp: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#cbd5e1')),
    uAmp: Number(v.amplitude ?? 1),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 p = aspectUv * 2.5;
  for (int i = 0; i < 5; i++) {
    p = abs(p) / max(dot(p, p), 1e-4) - 0.65;
    p = rb_rot(p, 0.35 + t * 0.12 * uAmp);
  }
  float spec = pow(clamp(dot(normalize(p), vec2(0.7, 0.7)) * 0.5 + 0.5, 0.0, 1.0), 4.0);
  return uC1 * (0.18 + 0.95 * spec);
}`,
});

export const rbDarkVeil = makeReactBitsEffect({
  id: 'dark-veil',
  name: 'RB · Dark Veil',
  controls: [
    { key: 'color1', label: 'Veil Tint', type: 'color', default: '#6366f1' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1 },
    { key: 'warp', label: 'Warp', type: 'slider', min: 0, max: 3, step: 0.05, default: 1.2 },
    { key: 'scanlines', label: 'Scanlines', type: 'slider', min: 0, max: 100, step: 1, default: 25, unit: '%' },
  ],
  uniformTypes: { uC1: 'vec3', uWarp: 'float', uScan: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#6366f1')),
    uWarp: Number(v.warp ?? 1.2),
    uScan: Number(v.scanlines ?? 25) / 100,
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 q = aspectUv * 2.0;
  float n = rb_fbm(q + vec2(t * 0.12, -t * 0.1));
  float veil = rb_fbm(q + n * uWarp - t * 0.2);
  float scan = 1.0 - uScan * (0.5 + 0.5 * sin(uv.y * uResolution.y * 1.2));
  return uC1 * pow(veil, 2.0) * 1.6 * scan;
}`,
});

export const rbColorBends = makeReactBitsEffect({
  id: 'color-bends',
  name: 'RB · Color Bends',
  controls: [
    { key: 'color1', label: 'Color 1', type: 'color', default: '#ff5c7a' },
    { key: 'color2', label: 'Color 2', type: 'color', default: '#8a5cff' },
    { key: 'color3', label: 'Color 3', type: 'color', default: '#00ffd1' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1 },
    { key: 'warp', label: 'Warp', type: 'slider', min: 0, max: 3, step: 0.05, default: 1.2 },
    { key: 'rotation', label: 'Angle', type: 'slider', min: 0, max: 360, step: 1, default: 45, unit: '°' },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uC3: 'vec3', uWarp: 'float', uRot: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#ff5c7a')),
    uC2: parseHexColor(String(v.color2 ?? '#8a5cff')),
    uC3: parseHexColor(String(v.color3 ?? '#00ffd1')),
    uWarp: Number(v.warp ?? 1.2),
    uRot: (Number(v.rotation ?? 45) * Math.PI) / 180,
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 p = rb_rot(aspectUv, uRot);
  float bend = sin(p.x * 3.0 + t) * 0.35 * uWarp + cos(p.y * 2.5 - t * 0.8) * 0.25 * uWarp;
  float k = clamp(p.y + 0.5 + bend, 0.0, 1.0);
  vec3 c = mix(uC1, uC2, smoothstep(0.0, 0.55, k));
  return mix(c, uC3, smoothstep(0.45, 1.0, k));
}`,
});

export const rbPrism = makeReactBitsEffect({
  id: 'prism',
  name: 'RB · Prism',
  controls: [
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1 },
    { key: 'scale', label: 'Scale', type: 'slider', min: 0.4, max: 3, step: 0.05, default: 1.2 },
    { key: 'glow', label: 'Glow', type: 'slider', min: 0.2, max: 2.5, step: 0.05, default: 1.2 },
  ],
  uniformTypes: { uScale: 'float', uGlow: 'float' },
  uniforms: (v) => ({
    uScale: Number(v.scale ?? 1.2),
    uGlow: Number(v.glow ?? 1.2),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 p = rb_rot(aspectUv / max(uScale, 0.1), t * 0.35);
  float d = max(abs(p.x) * 0.866025 + p.y * 0.5, -p.y);
  float edge = exp(-abs(d - 0.25) * 18.0) * uGlow;
  vec3 spec = 0.5 + 0.5 * cos(atan(p.y, p.x) * 3.0 + t * 1.5 + vec3(0.0, 2.1, 4.2));
  return spec * (edge + exp(-length(p) * 3.5) * 0.45);
}`,
});
