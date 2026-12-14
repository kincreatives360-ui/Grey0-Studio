import { makeReactBitsEffect, parseHexColor } from './factory';

export const rbHeatwave = makeReactBitsEffect({
  id: 'heatwave',
  name: 'RB · Heatwave',
  controls: [
    { key: 'color1', label: 'Core Color', type: 'color', default: '#ff4500' },
    { key: 'color2', label: 'Mid Color', type: 'color', default: '#ff9e00' },
    { key: 'color3', label: 'Bg Color', type: 'color', default: '#140805' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.2 },
    { key: 'intensity', label: 'Heat Warp', type: 'slider', min: 0.1, max: 3, step: 0.05, default: 1.4 },
    { key: 'scale', label: 'Scale', type: 'slider', min: 0.5, max: 4, step: 0.1, default: 1.5 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uC3: 'vec3', uInt: 'float', uScale: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#ff4500')),
    uC2: parseHexColor(String(v.color2 ?? '#ff9e00')),
    uC3: parseHexColor(String(v.color3 ?? '#140805')),
    uInt: Number(v.intensity ?? 1.4),
    uScale: Number(v.scale ?? 1.5),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 p = aspectUv * uScale * 2.5;
  float n = rb_fbm(vec2(p.x, p.y - t * 0.7));
  float shimmer = rb_fbm(p * 1.8 + vec2(n * uInt, -t * 1.1));
  float heat = clamp(pow(shimmer, 1.4) * 1.35 * (1.15 - uv.y * 0.65), 0.0, 1.0);
  vec3 col = mix(uC3, uC1, smoothstep(0.15, 0.65, heat));
  return mix(col, uC2, smoothstep(0.55, 0.98, heat));
}`,
});

export const rbSoftAurora = makeReactBitsEffect({
  id: 'soft-aurora',
  name: 'RB · Soft Aurora',
  controls: [
    { key: 'color1', label: 'Color 1', type: 'color', default: '#4ade80' },
    { key: 'color2', label: 'Color 2', type: 'color', default: '#38bdf8' },
    { key: 'color3', label: 'Bg Color', type: 'color', default: '#050816' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 0.8 },
    { key: 'scale', label: 'Scale', type: 'slider', min: 0.4, max: 3, step: 0.05, default: 1.2 },
    { key: 'softness', label: 'Diffusion', type: 'slider', min: 0.2, max: 2, step: 0.05, default: 1.0 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uC3: 'vec3', uScale: 'float', uSoft: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#4ade80')),
    uC2: parseHexColor(String(v.color2 ?? '#38bdf8')),
    uC3: parseHexColor(String(v.color3 ?? '#050816')),
    uScale: Number(v.scale ?? 1.2),
    uSoft: Number(v.softness ?? 1.0),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 p = aspectUv * uScale;
  float n1 = rb_fbm(p * 1.5 + vec2(t * 0.12, -t * 0.08));
  float n2 = rb_fbm(p * 2.2 - vec2(t * 0.1, t * 0.14));
  float g1 = smoothstep(0.75 * uSoft, 0.0, length(p - vec2(-0.25 + n1 * 0.4, 0.1)));
  float g2 = smoothstep(0.85 * uSoft, 0.0, length(p - vec2(0.25 - n2 * 0.4, -0.1)));
  return uC3 + uC1 * g1 * 0.75 + uC2 * g2 * 0.75;
}`,
});

export const rbPlasmaWave = makeReactBitsEffect({
  id: 'plasma-wave',
  name: 'RB · Plasma Wave',
  controls: [
    { key: 'color1', label: 'Color 1', type: 'color', default: '#ec4899' },
    { key: 'color2', label: 'Color 2', type: 'color', default: '#6366f1' },
    { key: 'color3', label: 'Color 3', type: 'color', default: '#06b6d4' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'scale', label: 'Scale', type: 'slider', min: 0.5, max: 4, step: 0.1, default: 1.6 },
    { key: 'amplitude', label: 'Wave Amp', type: 'slider', min: 0.2, max: 2.5, step: 0.05, default: 1.1 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uC3: 'vec3', uScale: 'float', uAmp: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#ec4899')),
    uC2: parseHexColor(String(v.color2 ?? '#6366f1')),
    uC3: parseHexColor(String(v.color3 ?? '#06b6d4')),
    uScale: Number(v.scale ?? 1.6),
    uAmp: Number(v.amplitude ?? 1.1),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 p = aspectUv * uScale * 2.0;
  float w1 = sin(p.x * 2.2 + t * 1.1 + cos(p.y * 1.8 - t) * uAmp);
  float w2 = cos(p.y * 2.6 - t * 0.9 + sin(p.x * 2.1 + t) * uAmp);
  float k = clamp(0.5 + 0.25 * (w1 + w2), 0.0, 1.0);
  return mix(mix(uC1, uC2, k), uC3, smoothstep(0.5, 1.0, abs(w1 - w2) * 0.5));
}`,
});

export const rbGrainient = makeReactBitsEffect({
  id: 'grainient',
  name: 'RB · Grainient',
  controls: [
    { key: 'color1', label: 'Color 1', type: 'color', default: '#ff9ffc' },
    { key: 'color2', label: 'Color 2', type: 'color', default: '#5227ff' },
    { key: 'color3', label: 'Color 3', type: 'color', default: '#b19eef' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 0.6 },
    { key: 'grain', label: 'Grain', type: 'slider', min: 0, max: 0.5, step: 0.01, default: 0.14 },
    { key: 'warp', label: 'Warp', type: 'slider', min: 0, max: 3, step: 0.05, default: 1.2 },
    { key: 'contrast', label: 'Contrast', type: 'slider', min: 0.5, max: 2.5, step: 0.05, default: 1.2 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uC3: 'vec3', uGrain: 'float', uWarp: 'float', uCont: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#ff9ffc')),
    uC2: parseHexColor(String(v.color2 ?? '#5227ff')),
    uC3: parseHexColor(String(v.color3 ?? '#b19eef')),
    uGrain: Number(v.grain ?? 0.14),
    uWarp: Number(v.warp ?? 1.2),
    uCont: Number(v.contrast ?? 1.2),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  float n = rb_fbm(aspectUv * 1.8 + vec2(t * 0.2, -t * 0.15));
  vec2 p = aspectUv + (n - 0.5) * 0.5 * uWarp;
  float k1 = clamp((p.x + 0.5) * uCont - (uCont - 1.0) * 0.5, 0.0, 1.0);
  float k2 = clamp((p.y + 0.5) * uCont - (uCont - 1.0) * 0.5, 0.0, 1.0);
  vec3 col = mix(mix(uC1, uC2, k1), uC3, k2 * 0.65);
  float g = (rb_hash(uv * uResolution + fract(t) * 100.0) - 0.5) * uGrain;
  return clamp(col + g, 0.0, 1.0);
}`,
});

export const rbGradientWaves = makeReactBitsEffect({
  id: 'gradient-waves',
  name: 'RB · Gradient Waves',
  controls: [
    { key: 'color1', label: 'Horizon', type: 'color', default: '#f43f5e' },
    { key: 'color2', label: 'Wave', type: 'color', default: '#8b5cf6' },
    { key: 'color3', label: 'Sky', type: 'color', default: '#09090b' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'amplitude', label: 'Swell', type: 'slider', min: 0.1, max: 2, step: 0.05, default: 0.8 },
    { key: 'count', label: 'Layers', type: 'slider', min: 2, max: 10, step: 1, default: 5 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uC3: 'vec3', uAmp: 'float', uCount: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#f43f5e')),
    uC2: parseHexColor(String(v.color2 ?? '#8b5cf6')),
    uC3: parseHexColor(String(v.color3 ?? '#09090b')),
    uAmp: Number(v.amplitude ?? 0.8),
    uCount: Number(v.count ?? 5),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec3 col = mix(uC3, uC1 * 0.45, smoothstep(0.1, 0.8, uv.y));
  for (int i = 0; i < 10; i++) {
    if (float(i) >= uCount) break;
    float fi = float(i);
    float base = 0.25 + (fi / uCount) * 0.55;
    float w = sin(uv.x * (3.5 + fi * 0.7) + t * (0.8 + fi * 0.15) + fi * 1.3) * 0.06 * uAmp;
    float mask = smoothstep(base + w + 0.04, base + w - 0.01, uv.y);
    vec3 wcol = mix(uC1, uC2, fi / max(uCount - 1.0, 1.0));
    col = mix(col, wcol * (0.5 + 0.5 * (fi / uCount)), mask * 0.6);
  }
  return col;
}`,
});

export const rbLiquidEther = makeReactBitsEffect({
  id: 'liquid-ether',
  name: 'RB · Liquid Ether',
  controls: [
    { key: 'color1', label: 'Ether 1', type: 'color', default: '#5227ff' },
    { key: 'color2', label: 'Ether 2', type: 'color', default: '#ff9ffc' },
    { key: 'color3', label: 'Ether 3', type: 'color', default: '#b19eef' },
    { key: 'speed', label: 'Viscosity', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'scale', label: 'Swirl Scale', type: 'slider', min: 0.5, max: 4, step: 0.1, default: 1.6 },
    { key: 'warp', label: 'Turbulence', type: 'slider', min: 0.2, max: 3, step: 0.05, default: 1.5 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uC3: 'vec3', uScale: 'float', uWarp: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#5227ff')),
    uC2: parseHexColor(String(v.color2 ?? '#ff9ffc')),
    uC3: parseHexColor(String(v.color3 ?? '#b19eef')),
    uScale: Number(v.scale ?? 1.6),
    uWarp: Number(v.warp ?? 1.5),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 p = aspectUv * uScale;
  vec2 q = vec2(rb_fbm(p + t * 0.15), rb_fbm(p + vec2(5.2, 1.3) - t * 0.12));
  vec2 r = vec2(rb_fbm(p + uWarp * q + vec2(1.7, 9.2) + t * 0.1), rb_fbm(p + uWarp * q + vec2(8.3, 2.8) - t * 0.1));
  float f = rb_fbm(p + r * uWarp);
  vec3 col = mix(uC1, uC2, clamp(f * f * 2.5, 0.0, 1.0));
  return mix(col, uC3, clamp(length(q) * 0.85, 0.0, 1.0));
}`,
});

export const rbFerrofluid = makeReactBitsEffect({
  id: 'ferrofluid',
  name: 'RB · Ferrofluid',
  controls: [
    { key: 'color1', label: 'Specular', type: 'color', default: '#38bdf8' },
    { key: 'color2', label: 'Rim Color', type: 'color', default: '#a855f7' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'spikes', label: 'Spike Freq', type: 'slider', min: 4, max: 32, step: 1, default: 14 },
    { key: 'amplitude', label: 'Magnetism', type: 'slider', min: 0.2, max: 2.5, step: 0.05, default: 1.1 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uSpikes: 'float', uAmp: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#38bdf8')),
    uC2: parseHexColor(String(v.color2 ?? '#a855f7')),
    uSpikes: Number(v.spikes ?? 14),
    uAmp: Number(v.amplitude ?? 1.1),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  float r = length(aspectUv);
  float a = atan(aspectUv.y, aspectUv.x);
  float spike = sin(a * uSpikes + t * 1.5) * cos(r * 18.0 - t * 2.2) * 0.05 * uAmp;
  float h = smoothstep(0.45, 0.05, r + spike);
  float ridge = pow(clamp(0.5 + 0.5 * sin((r + spike) * 30.0 - t * 2.0), 0.0, 1.0), 4.0);
  return mix(uC2 * 0.15, uC1, ridge * h) + uC2 * exp(-abs(r + spike - 0.35) * 16.0) * 0.7;
}`,
});

export const rbMoltenMetal = makeReactBitsEffect({
  id: 'molten-metal',
  name: 'RB · Molten Metal',
  controls: [
    { key: 'color1', label: 'Metal Tint', type: 'color', default: '#fbbf24' },
    { key: 'color2', label: 'Shadow', type: 'color', default: '#1c1917' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 0.9 },
    { key: 'scale', label: 'Scale', type: 'slider', min: 0.5, max: 4, step: 0.1, default: 1.8 },
    { key: 'shine', label: 'Gloss', type: 'slider', min: 1, max: 12, step: 0.5, default: 5 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uScale: 'float', uShine: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#fbbf24')),
    uC2: parseHexColor(String(v.color2 ?? '#1c1917')),
    uScale: Number(v.scale ?? 1.8),
    uShine: Number(v.shine ?? 5),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 p = aspectUv * uScale * 2.0;
  float e = 0.02;
  float h0 = rb_fbm(p + t * 0.25);
  float hx = rb_fbm(p + vec2(e, 0.0) + t * 0.25);
  float hy = rb_fbm(p + vec2(0.0, e) + t * 0.25);
  vec3 n = normalize(vec3((h0 - hx) * 18.0, (h0 - hy) * 18.0, 1.0));
  vec3 l = normalize(vec3(sin(t * 0.5), cos(t * 0.4), 0.9));
  float spec = pow(max(dot(n, l), 0.0), uShine);
  float diff = max(dot(n, l), 0.0);
  return mix(uC2, uC1, diff * 0.65 + spec);
}`,
});

export const rbPrismaticBurst = makeReactBitsEffect({
  id: 'prismatic-burst',
  name: 'RB · Prismatic Burst',
  controls: [
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.1 },
    { key: 'rayCount', label: 'Ray Count', type: 'slider', min: 4, max: 32, step: 1, default: 14 },
    { key: 'intensity', label: 'Intensity', type: 'slider', min: 0.2, max: 3, step: 0.05, default: 1.3 },
    { key: 'distort', label: 'Distortion', type: 'slider', min: 0, max: 2, step: 0.05, default: 0.7 },
  ],
  uniformTypes: { uRays: 'float', uInt: 'float', uDist: 'float' },
  uniforms: (v) => ({
    uRays: Number(v.rayCount ?? 14),
    uInt: Number(v.intensity ?? 1.3),
    uDist: Number(v.distort ?? 0.7),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  float r = length(aspectUv);
  float a = atan(aspectUv.y, aspectUv.x) + sin(r * 6.0 - t) * 0.25 * uDist;
  float rays = pow(0.5 + 0.5 * sin(a * uRays + t * 1.8), 2.5);
  vec3 spec = 0.5 + 0.5 * cos(a * 2.0 + r * 4.0 - t + vec3(0.0, 2.1, 4.2));
  return spec * rays * exp(-r * 1.4) * uInt;
}`,
});

export const rbLightfall = makeReactBitsEffect({
  id: 'lightfall',
  name: 'RB · Lightfall',
  controls: [
    { key: 'color1', label: 'Light Color', type: 'color', default: '#fef08a' },
    { key: 'color2', label: 'Bg Color', type: 'color', default: '#09090b' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'spread', label: 'Spread', type: 'slider', min: 0.2, max: 2, step: 0.05, default: 0.8 },
    { key: 'intensity', label: 'Intensity', type: 'slider', min: 0.2, max: 3, step: 0.05, default: 1.4 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uSpread: 'float', uInt: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#fef08a')),
    uC2: parseHexColor(String(v.color2 ?? '#09090b')),
    uSpread: Number(v.spread ?? 0.8),
    uInt: Number(v.intensity ?? 1.4),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  float x = aspectUv.x / max(0.35 + (1.0 - uv.y) * uSpread, 0.1);
  float n = rb_fbm(vec2(x * 3.5, uv.y * 1.5 - t * 0.5));
  float beam = exp(-abs(x) * 2.2) * (0.4 + 0.6 * n) * smoothstep(0.0, 0.9, uv.y);
  return mix(uC2, uC1, clamp(beam * uInt, 0.0, 1.0));
}`,
});

export const rbLightPillar = makeReactBitsEffect({
  id: 'light-pillar',
  name: 'RB · Light Pillar',
  controls: [
    { key: 'color1', label: 'Top Color', type: 'color', default: '#5227ff' },
    { key: 'color2', label: 'Bottom Color', type: 'color', default: '#ff9ffc' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'width', label: 'Pillar Width', type: 'slider', min: 0.05, max: 0.6, step: 0.01, default: 0.2 },
    { key: 'glow', label: 'Glow', type: 'slider', min: 0.2, max: 3, step: 0.05, default: 1.3 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uWidth: 'float', uGlow: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#5227ff')),
    uC2: parseHexColor(String(v.color2 ?? '#ff9ffc')),
    uWidth: Number(v.width ?? 0.2),
    uGlow: Number(v.glow ?? 1.3),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  float n = rb_fbm(vec2(aspectUv.x * 4.0, aspectUv.y * 2.0 - t * 0.6));
  float d = abs(aspectUv.x + (n - 0.5) * 0.08);
  float core = exp(-d / max(uWidth, 0.02)) * uGlow;
  vec3 grad = mix(uC2, uC1, uv.y);
  return grad * core;
}`,
});
