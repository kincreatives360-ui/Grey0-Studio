import { makeReactBitsEffect, parseHexColor } from './factory';

export const rbBalatro = makeReactBitsEffect({
  id: 'balatro',
  name: 'RB · Balatro',
  controls: [
    { key: 'color1', label: 'Color 1', type: 'color', default: '#de443b' },
    { key: 'color2', label: 'Color 2', type: 'color', default: '#006bb4' },
    { key: 'color3', label: 'Color 3', type: 'color', default: '#162325' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1 },
    { key: 'spin', label: 'Swirl', type: 'slider', min: 0.2, max: 4, step: 0.1, default: 1.8 },
    { key: 'contrast', label: 'Contrast', type: 'slider', min: 0.5, max: 4, step: 0.1, default: 2.2 },
    { key: 'pixelSize', label: 'Pixelate', type: 'slider', min: 1, max: 24, step: 1, default: 3, unit: 'px' },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uC3: 'vec3', uSpin: 'float', uContrast: 'float', uPx: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#de443b')),
    uC2: parseHexColor(String(v.color2 ?? '#006bb4')),
    uC3: parseHexColor(String(v.color3 ?? '#162325')),
    uSpin: Number(v.spin ?? 1.8),
    uContrast: Number(v.contrast ?? 2.2),
    uPx: Math.max(1, Number(v.pixelSize ?? 3)),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 res = max(uResolution, vec2(1.0));
  vec2 q = floor(uv * res / uPx) * uPx / res - 0.5;
  q.x *= res.x / res.y;
  float r = length(q);
  float a = atan(q.y, q.x) + r * uSpin * 3.0 - t * 0.7;
  vec2 p = vec2(cos(a), sin(a)) * r * 3.0;
  for (int i = 0; i < 4; i++) {
    p += sin(p.yx * 1.9 + t * 0.9 + float(i));
  }
  float c1 = clamp(sin(p.x * 1.4) * 0.5 + 0.5, 0.0, 1.0);
  float c2 = clamp(cos(p.y * 1.4) * 0.5 + 0.5, 0.0, 1.0);
  vec3 col = mix(uC3, mix(uC1, uC2, c1), pow(c2, 1.0 / max(uContrast * 0.5, 0.2)));
  return col;
}`,
});

export const rbBeams = makeReactBitsEffect({
  id: 'beams',
  name: 'RB · Beams',
  controls: [
    { key: 'color1', label: 'Beam Color', type: 'color', default: '#ffffff' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1 },
    { key: 'count', label: 'Beams', type: 'slider', min: 2, max: 24, step: 1, default: 10 },
    { key: 'rotation', label: 'Angle', type: 'slider', min: -90, max: 90, step: 1, default: 25, unit: '°' },
  ],
  uniformTypes: { uC1: 'vec3', uCount: 'float', uRot: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#ffffff')),
    uCount: Number(v.count ?? 10),
    uRot: (Number(v.rotation ?? 25) * Math.PI) / 180,
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 p = rb_rot(aspectUv, uRot);
  float wave = sin(p.x * uCount + t * 1.4 + rb_noise(p * 3.0 + t * 0.2) * 2.5);
  float beam = pow(clamp(wave * 0.5 + 0.5, 0.0, 1.0), 3.0);
  float falloff = smoothstep(0.9, 0.0, abs(p.y));
  return uC1 * beam * (0.35 + 0.65 * falloff);
}`,
});

export const rbGradientBlinds = makeReactBitsEffect({
  id: 'gradient-blinds',
  name: 'RB · Gradient Blinds',
  controls: [
    { key: 'color1', label: 'Color 1', type: 'color', default: '#ff9ffc' },
    { key: 'color2', label: 'Color 2', type: 'color', default: '#5227ff' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1 },
    { key: 'blindCount', label: 'Blinds', type: 'slider', min: 4, max: 40, step: 1, default: 16 },
    { key: 'rotation', label: 'Angle', type: 'slider', min: 0, max: 180, step: 1, default: 15, unit: '°' },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uBlinds: 'float', uRot: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#ff9ffc')),
    uC2: parseHexColor(String(v.color2 ?? '#5227ff')),
    uBlinds: Number(v.blindCount ?? 16),
    uRot: (Number(v.rotation ?? 15) * Math.PI) / 180,
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 p = rb_rot(aspectUv, uRot);
  float f = fract((p.x + 0.5) * uBlinds + sin(t * 0.6) * 0.35);
  float shade = smoothstep(0.0, 0.85, f);
  vec3 base = mix(uC1, uC2, clamp(uv.y + 0.15 * sin(t + p.x * 3.0), 0.0, 1.0));
  return base * (0.25 + 0.85 * shade);
}`,
});

export const rbDither = makeReactBitsEffect({
  id: 'dither',
  name: 'RB · Dither',
  controls: [
    { key: 'color1', label: 'Wave Color', type: 'color', default: '#8b5cf6' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1 },
    { key: 'pixelSize', label: 'Dot Size', type: 'slider', min: 2, max: 16, step: 1, default: 4, unit: 'px' },
    { key: 'frequency', label: 'Frequency', type: 'slider', min: 1, max: 8, step: 0.2, default: 3 },
  ],
  uniformTypes: { uC1: 'vec3', uPx: 'float', uFreq: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#8b5cf6')),
    uPx: Math.max(1, Number(v.pixelSize ?? 4)),
    uFreq: Number(v.frequency ?? 3),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 cell = floor((uv * uResolution) / uPx);
  float val = rb_fbm(aspectUv * uFreq + vec2(t * 0.25, -t * 0.15));
  float bayer = fract(dot(mod(cell, 4.0), vec2(0.25, 0.0625)) + mod(cell.x + cell.y, 2.0) * 0.5);
  float bit = step(bayer, val);
  return uC1 * bit;
}`,
});

export const rbDotGrid = makeReactBitsEffect({
  id: 'dot-grid',
  name: 'RB · Dot Grid',
  controls: [
    { key: 'color1', label: 'Dot Color', type: 'color', default: '#5227ff' },
    { key: 'color2', label: 'Bg Color', type: 'color', default: '#09090b' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1 },
    { key: 'gap', label: 'Spacing', type: 'slider', min: 8, max: 48, step: 1, default: 20, unit: 'px' },
    { key: 'dotSize', label: 'Dot Size', type: 'slider', min: 1, max: 12, step: 0.5, default: 3.5, unit: 'px' },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uGap: 'float', uDot: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#5227ff')),
    uC2: parseHexColor(String(v.color2 ?? '#09090b')),
    uGap: Math.max(4, Number(v.gap ?? 20)),
    uDot: Math.max(0.5, Number(v.dotSize ?? 3.5)),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 px = uv * uResolution;
  vec2 cell = floor(px / uGap);
  vec2 local = mod(px, uGap) - uGap * 0.5;
  float pulse = 0.65 + 0.35 * sin(length(cell) * 0.45 - t * 2.5);
  float d = length(local);
  float mask = smoothstep(uDot * pulse + 1.0, uDot * pulse - 0.5, d);
  return mix(uC2, uC1, mask);
}`,
});

export const rbWaves = makeReactBitsEffect({
  id: 'waves',
  name: 'RB · Waves',
  controls: [
    { key: 'color1', label: 'Line Color', type: 'color', default: '#ffffff' },
    { key: 'color2', label: 'Bg Color', type: 'color', default: '#0f172a' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1 },
    { key: 'count', label: 'Lines', type: 'slider', min: 4, max: 40, step: 1, default: 16 },
    { key: 'amplitude', label: 'Amplitude', type: 'slider', min: 0.1, max: 2, step: 0.05, default: 0.8 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uCount: 'float', uAmp: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#ffffff')),
    uC2: parseHexColor(String(v.color2 ?? '#0f172a')),
    uCount: Number(v.count ?? 16),
    uAmp: Number(v.amplitude ?? 0.8),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  float n = rb_noise(vec2(uv.x * 3.0 + t * 0.3, uv.y * 2.0));
  float y = uv.y * uCount + sin(uv.x * 6.283 + t * 1.4 + n * 2.0) * 0.55 * uAmp;
  float line = smoothstep(0.14, 0.02, abs(fract(y) - 0.5));
  return mix(uC2, uC1, line);
}`,
});

export const rbRippleGrid = makeReactBitsEffect({
  id: 'ripple-grid',
  name: 'RB · Ripple Grid',
  controls: [
    { key: 'color1', label: 'Grid Color', type: 'color', default: '#22d3ee' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1 },
    { key: 'gridSize', label: 'Grid Density', type: 'slider', min: 4, max: 40, step: 1, default: 14 },
    { key: 'ripple', label: 'Ripple', type: 'slider', min: 0, max: 2, step: 0.05, default: 0.8 },
  ],
  uniformTypes: { uC1: 'vec3', uGrid: 'float', uRip: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#22d3ee')),
    uGrid: Number(v.gridSize ?? 14),
    uRip: Number(v.ripple ?? 0.8),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  float r = length(aspectUv);
  vec2 warped = aspectUv + normalize(aspectUv + 1e-4) * sin(r * 16.0 - t * 3.0) * 0.03 * uRip;
  vec2 g = abs(fract(warped * uGrid) - 0.5);
  float line = smoothstep(0.08, 0.02, min(g.x, g.y));
  float glow = exp(-r * 2.2);
  return uC1 * line * (0.35 + 0.85 * glow);
}`,
});

export const rbPixelBlast = makeReactBitsEffect({
  id: 'pixel-blast',
  name: 'RB · Pixel Blast',
  controls: [
    { key: 'color1', label: 'Color', type: 'color', default: '#b19eef' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1 },
    { key: 'pixelSize', label: 'Pixel Size', type: 'slider', min: 4, max: 32, step: 1, default: 10, unit: 'px' },
  ],
  uniformTypes: { uC1: 'vec3', uPx: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#b19eef')),
    uPx: Math.max(2, Number(v.pixelSize ?? 10)),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 cell = floor((uv * uResolution) / uPx);
  float h = rb_hash(cell + floor(t * 2.0) * 0.01);
  float pulse = 0.5 + 0.5 * sin(t * 2.5 + h * 6.2831);
  float dist = length(aspectUv);
  float mask = step(0.45, pulse * (1.1 - dist * 0.7));
  return uC1 * mask * (0.4 + 0.6 * h);
}`,
});
