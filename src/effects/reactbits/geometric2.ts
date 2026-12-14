import { makeReactBitsEffect, parseHexColor } from './factory';

export const rbPatternWaves = makeReactBitsEffect({
  id: 'pattern-waves',
  name: 'RB · Pattern Waves',
  controls: [
    { key: 'color1', label: 'Dot Color', type: 'color', default: '#f8fafc' },
    { key: 'color2', label: 'Bg Color', type: 'color', default: '#0f172a' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'density', label: 'Density', type: 'slider', min: 8, max: 48, step: 1, default: 22 },
    { key: 'amplitude', label: 'Wave Amp', type: 'slider', min: 0.1, max: 2, step: 0.05, default: 0.9 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uDens: 'float', uAmp: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#f8fafc')),
    uC2: parseHexColor(String(v.color2 ?? '#0f172a')),
    uDens: Number(v.density ?? 22),
    uAmp: Number(v.amplitude ?? 0.9),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 p = aspectUv * uDens;
  vec2 gv = fract(p) - 0.5;
  vec2 id = floor(p);
  float w = 0.5 + 0.5 * sin(id.x * 0.35 + id.y * 0.25 - t * 2.2) * uAmp;
  float mask = smoothstep(0.42 * w + 0.05, 0.42 * w - 0.05, length(gv));
  return mix(uC2, uC1, mask);
}`,
});

export const rbShapeWaves = makeReactBitsEffect({
  id: 'shape-waves',
  name: 'RB · Shape Waves',
  controls: [
    { key: 'color1', label: 'Shape Color', type: 'color', default: '#38bdf8' },
    { key: 'color2', label: 'Bg Color', type: 'color', default: '#09090b' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'count', label: 'Grid', type: 'slider', min: 4, max: 24, step: 1, default: 10 },
    { key: 'rotation', label: 'Spin', type: 'slider', min: 0, max: 3, step: 0.1, default: 1.0 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uCount: 'float', uSpin: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#38bdf8')),
    uC2: parseHexColor(String(v.color2 ?? '#09090b')),
    uCount: Number(v.count ?? 10),
    uSpin: Number(v.rotation ?? 1.0),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 p = aspectUv * uCount;
  vec2 id = floor(p);
  vec2 gv = rb_rot(fract(p) - 0.5, t * uSpin + (id.x + id.y) * 0.4);
  float d = max(abs(gv.x), abs(gv.y));
  float s = 0.22 + 0.14 * sin(t * 2.0 + length(id) * 0.6);
  float mask = smoothstep(s + 0.04, s - 0.02, d);
  return mix(uC2, uC1, mask);
}`,
});

export const rbSlicedWaves = makeReactBitsEffect({
  id: 'sliced-waves',
  name: 'RB · Sliced Waves',
  controls: [
    { key: 'color1', label: 'Color 1', type: 'color', default: '#f43f5e' },
    { key: 'color2', label: 'Color 2', type: 'color', default: '#6366f1' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'slices', label: 'Slices', type: 'slider', min: 4, max: 40, step: 1, default: 18 },
    { key: 'amplitude', label: 'Wave Amp', type: 'slider', min: 0.1, max: 2, step: 0.05, default: 1.0 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uSlices: 'float', uAmp: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#f43f5e')),
    uC2: parseHexColor(String(v.color2 ?? '#6366f1')),
    uSlices: Number(v.slices ?? 18),
    uAmp: Number(v.amplitude ?? 1.0),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  float idx = floor(uv.x * uSlices);
  float wave = 0.5 + 0.3 * sin(idx * 0.5 + t * 2.0) * uAmp;
  float edge = smoothstep(0.02, 0.0, abs(uv.y - wave));
  float fill = step(uv.y, wave);
  vec3 c = mix(uC2 * 0.2, mix(uC1, uC2, idx / uSlices), fill * 0.75);
  return c + uC1 * edge;
}`,
});

export const rbDotField = makeReactBitsEffect({
  id: 'dot-field',
  name: 'RB · Dot Field',
  controls: [
    { key: 'color1', label: 'Color 1', type: 'color', default: '#6366f1' },
    { key: 'color2', label: 'Color 2', type: 'color', default: '#22d3ee' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'density', label: 'Density', type: 'slider', min: 8, max: 48, step: 1, default: 24 },
    { key: 'bulge', label: 'Lens Bulge', type: 'slider', min: 0, max: 2, step: 0.05, default: 0.9 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uDens: 'float', uBulge: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#6366f1')),
    uC2: parseHexColor(String(v.color2 ?? '#22d3ee')),
    uDens: Number(v.density ?? 24),
    uBulge: Number(v.bulge ?? 0.9),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 lensCenter = vec2(sin(t * 0.7), cos(t * 0.5)) * 0.25;
  vec2 dVec = aspectUv - lensCenter;
  float dist = length(dVec);
  vec2 warped = aspectUv - dVec * exp(-dist * 4.0) * 0.35 * uBulge;
  vec2 gv = fract(warped * uDens) - 0.5;
  float dotMask = smoothstep(0.32, 0.16, length(gv));
  return mix(uC1 * 0.15, mix(uC1, uC2, uv.x), dotMask);
}`,
});

export const rbGridDistortion = makeReactBitsEffect({
  id: 'grid-distortion',
  name: 'RB · Grid Distortion',
  controls: [
    { key: 'color1', label: 'Line Color', type: 'color', default: '#a855f7' },
    { key: 'color2', label: 'Bg Color', type: 'color', default: '#09090b' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'gridSize', label: 'Cells', type: 'slider', min: 4, max: 32, step: 1, default: 12 },
    { key: 'distort', label: 'Distortion', type: 'slider', min: 0, max: 2, step: 0.05, default: 0.8 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uGrid: 'float', uDist: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#a855f7')),
    uC2: parseHexColor(String(v.color2 ?? '#09090b')),
    uGrid: Number(v.gridSize ?? 12),
    uDist: Number(v.distort ?? 0.8),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  float n = rb_fbm(aspectUv * 2.5 + t * 0.3);
  vec2 p = aspectUv + vec2(sin(aspectUv.y * 5.0 + t), cos(aspectUv.x * 5.0 - t)) * 0.06 * uDist * n;
  vec2 g = abs(fract(p * uGrid) - 0.5);
  float line = smoothstep(0.06, 0.015, min(g.x, g.y));
  return mix(uC2, uC1, line);
}`,
});

export const rbGridScan = makeReactBitsEffect({
  id: 'grid-scan',
  name: 'RB · Grid Scan',
  controls: [
    { key: 'color1', label: 'Grid Color', type: 'color', default: '#392e4e' },
    { key: 'color2', label: 'Scan Color', type: 'color', default: '#ff9ffc' },
    { key: 'speed', label: 'Scan Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'gridSize', label: 'Grid Scale', type: 'slider', min: 4, max: 32, step: 1, default: 14 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uGrid: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#392e4e')),
    uC2: parseHexColor(String(v.color2 ?? '#ff9ffc')),
    uGrid: Number(v.gridSize ?? 14),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 g = abs(fract(aspectUv * uGrid) - 0.5);
  float line = smoothstep(0.06, 0.01, min(g.x, g.y));
  float scanPos = fract(t * 0.35);
  float scan = exp(-abs(uv.y - scanPos) * 18.0);
  return uC1 * line * 0.8 + uC2 * scan * (0.4 + 0.8 * line);
}`,
});

export const rbShapeGrid = makeReactBitsEffect({
  id: 'shape-grid',
  name: 'RB · Shape Grid',
  controls: [
    { key: 'color1', label: 'Stroke', type: 'color', default: '#999999' },
    { key: 'color2', label: 'Active Fill', type: 'color', default: '#222222' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'gridSize', label: 'Grid Size', type: 'slider', min: 4, max: 24, step: 1, default: 10 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uGrid: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#999999')),
    uC2: parseHexColor(String(v.color2 ?? '#222222')),
    uGrid: Number(v.gridSize ?? 10),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 p = aspectUv * uGrid + vec2(t * 0.4, t * 0.25);
  vec2 id = floor(p);
  vec2 gv = fract(p) - 0.5;
  float h = rb_hash(id);
  float border = smoothstep(0.44, 0.48, max(abs(gv.x), abs(gv.y)));
  float pulse = step(0.7, 0.5 + 0.5 * sin(t * 2.0 + h * 6.28));
  return mix(uC2 * pulse, uC1, border * 0.6);
}`,
});

export const rbAcidSquares = makeReactBitsEffect({
  id: 'acid-squares',
  name: 'RB · Acid Squares',
  controls: [
    { key: 'color1', label: 'Acid 1', type: 'color', default: '#a3e635' },
    { key: 'color2', label: 'Acid 2', type: 'color', default: '#ec4899' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.2 },
    { key: 'gridSize', label: 'Cells', type: 'slider', min: 4, max: 24, step: 1, default: 12 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uGrid: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#a3e635')),
    uC2: parseHexColor(String(v.color2 ?? '#ec4899')),
    uGrid: Number(v.gridSize ?? 12),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 p = aspectUv * uGrid;
  vec2 id = floor(p);
  vec2 gv = fract(p) - 0.5;
  float n = rb_noise(id * 0.35 + t * 0.8);
  float s = 0.1 + 0.38 * n;
  float sq = smoothstep(s + 0.03, s - 0.01, max(abs(gv.x), abs(gv.y)));
  return mix(uC2 * 0.2, mix(uC1, uC2, fract(n * 3.0)), sq);
}`,
});

export const rbMicroSlats = makeReactBitsEffect({
  id: 'micro-slats',
  name: 'RB · Micro Slats',
  controls: [
    { key: 'color1', label: 'Slat Color', type: 'color', default: '#e2e8f0' },
    { key: 'color2', label: 'Bg Color', type: 'color', default: '#09090b' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'count', label: 'Slat Count', type: 'slider', min: 10, max: 80, step: 1, default: 36 },
    { key: 'rotation', label: 'Angle', type: 'slider', min: 0, max: 180, step: 1, default: 0, unit: '°' },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uCount: 'float', uRot: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#e2e8f0')),
    uC2: parseHexColor(String(v.color2 ?? '#09090b')),
    uCount: Number(v.count ?? 36),
    uRot: (Number(v.rotation ?? 0) * Math.PI) / 180,
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 p = rb_rot(aspectUv, uRot);
  float f = fract(p.x * uCount);
  float wave = 0.5 + 0.5 * sin(p.y * 4.0 + p.x * 6.0 - t * 2.0);
  float slat = smoothstep(0.15 + wave * 0.35, 0.05, abs(f - 0.5));
  return mix(uC2, uC1, slat);
}`,
});

export const rbHoloMosaic = makeReactBitsEffect({
  id: 'holo-mosaic',
  name: 'RB · Holo Mosaic',
  controls: [
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'tiles', label: 'Tile Size', type: 'slider', min: 4, max: 32, step: 1, default: 14 },
    { key: 'shine', label: 'Iridescence', type: 'slider', min: 0.2, max: 2, step: 0.05, default: 1.0 },
  ],
  uniformTypes: { uTiles: 'float', uShine: 'float' },
  uniforms: (v) => ({
    uTiles: Number(v.tiles ?? 14),
    uShine: Number(v.shine ?? 1.0),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 id = floor(aspectUv * uTiles);
  vec2 gv = fract(aspectUv * uTiles) - 0.5;
  float h = rb_hash(id);
  float bevel = smoothstep(0.49, 0.43, max(abs(gv.x), abs(gv.y)));
  vec3 holo = 0.55 + 0.45 * cos(h * 6.28 + t * 1.4 + aspectUv.x * 3.0 + vec3(0.0, 2.0, 4.0) * uShine);
  return holo * bevel;
}`,
});

export const rbTopography = makeReactBitsEffect({
  id: 'topography',
  name: 'RB · Topography',
  controls: [
    { key: 'color1', label: 'Contour', type: 'color', default: '#38bdf8' },
    { key: 'color2', label: 'Bg Color', type: 'color', default: '#09090b' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 0.7 },
    { key: 'levels', label: 'Contours', type: 'slider', min: 4, max: 24, step: 1, default: 12 },
    { key: 'scale', label: 'Scale', type: 'slider', min: 0.5, max: 4, step: 0.1, default: 1.5 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uLevels: 'float', uScale: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#38bdf8')),
    uC2: parseHexColor(String(v.color2 ?? '#09090b')),
    uLevels: Number(v.levels ?? 12),
    uScale: Number(v.scale ?? 1.5),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  float n = rb_fbm(aspectUv * uScale * 1.8 + t * 0.08);
  float f = fract(n * uLevels);
  float line = smoothstep(0.12, 0.03, min(f, 1.0 - f));
  return mix(uC2, uC1, line);
}`,
});
