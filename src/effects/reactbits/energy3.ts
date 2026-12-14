import { makeReactBitsEffect, parseHexColor } from './factory';

export const rbSideRays = makeReactBitsEffect({
  id: 'side-rays',
  name: 'RB · Side Rays',
  controls: [
    { key: 'color1', label: 'Ray Color', type: 'color', default: '#22d3ee' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'count', label: 'Ray Density', type: 'slider', min: 4, max: 32, step: 1, default: 12 },
    { key: 'intensity', label: 'Intensity', type: 'slider', min: 0.2, max: 3, step: 0.05, default: 1.2 },
  ],
  uniformTypes: { uC1: 'vec3', uCount: 'float', uInt: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#22d3ee')),
    uCount: Number(v.count ?? 12),
    uInt: Number(v.intensity ?? 1.2),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 origin = vec2(0.0, 0.5);
  vec2 d = uv - origin;
  float a = atan(d.y, d.x);
  float rays = pow(0.5 + 0.5 * sin(a * uCount + t * 1.4), 3.0);
  return uC1 * rays * exp(-length(d) * 1.3) * uInt;
}`,
});

export const rbLightRays = makeReactBitsEffect({
  id: 'light-rays',
  name: 'RB · Light Rays',
  controls: [
    { key: 'color1', label: 'Ray Color', type: 'color', default: '#ffffff' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'count', label: 'Rays', type: 'slider', min: 4, max: 32, step: 1, default: 14 },
    { key: 'spread', label: 'Spread', type: 'slider', min: 0.2, max: 2.5, step: 0.05, default: 1.0 },
  ],
  uniformTypes: { uC1: 'vec3', uCount: 'float', uSpread: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#ffffff')),
    uCount: Number(v.count ?? 14),
    uSpread: Number(v.spread ?? 1.0),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 d = uv - vec2(0.5, 1.05);
  float a = atan(d.y, d.x);
  float rays = pow(0.5 + 0.5 * sin(a * uCount + rb_noise(vec2(a * 4.0, t * 0.4)) * 2.5), 2.5);
  return uC1 * rays * exp(-length(d) * (1.5 / max(uSpread, 0.2)));
}`,
});

export const rbLineWaves = makeReactBitsEffect({
  id: 'line-waves',
  name: 'RB · Line Waves',
  controls: [
    { key: 'color1', label: 'Color 1', type: 'color', default: '#c8deff' },
    { key: 'color2', label: 'Color 2', type: 'color', default: '#120f17' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'count', label: 'Lines', type: 'slider', min: 6, max: 48, step: 1, default: 20 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uCount: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#c8deff')),
    uC2: parseHexColor(String(v.color2 ?? '#120f17')),
    uCount: Number(v.count ?? 20),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  float wave = sin(uv.x * 5.0 + t * 1.4) * 0.15 + cos(uv.x * 2.5 - t) * 0.08;
  float line = smoothstep(0.12, 0.02, abs(fract((uv.y + wave) * uCount) - 0.5));
  return mix(uC2, uC1, line);
}`,
});

export const rbRadar = makeReactBitsEffect({
  id: 'radar',
  name: 'RB · Radar',
  controls: [
    { key: 'color1', label: 'Sweep Color', type: 'color', default: '#22c55e' },
    { key: 'color2', label: 'Ring Color', type: 'color', default: '#14532d' },
    { key: 'speed', label: 'Sweep Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.2 },
    { key: 'rings', label: 'Rings', type: 'slider', min: 2, max: 12, step: 1, default: 5 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uRings: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#22c55e')),
    uC2: parseHexColor(String(v.color2 ?? '#14532d')),
    uRings: Number(v.rings ?? 5),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  float r = length(aspectUv);
  float a = atan(aspectUv.y, aspectUv.x);
  float sweep = fract((a + t * 1.5) / 6.283185);
  float cone = pow(sweep, 6.0) * step(r, 0.48);
  float ringLines = smoothstep(0.06, 0.015, abs(fract(r * uRings * 2.0) - 0.5)) * step(r, 0.48);
  return uC1 * cone + uC2 * ringLines * 0.9;
}`,
});

export const rbMagicRings = makeReactBitsEffect({
  id: 'magic-rings',
  name: 'RB · Magic Rings',
  controls: [
    { key: 'color1', label: 'Ring 1', type: 'color', default: '#fc42ff' },
    { key: 'color2', label: 'Ring 2', type: 'color', default: '#42fcff' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'count', label: 'Rings', type: 'slider', min: 2, max: 12, step: 1, default: 5 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uCount: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#fc42ff')),
    uC2: parseHexColor(String(v.color2 ?? '#42fcff')),
    uCount: Number(v.count ?? 5),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec3 col = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    if (float(i) >= uCount) break;
    float fi = float(i);
    float targetR = 0.08 + fi * 0.06;
    float r = length(aspectUv + vec2(sin(t + fi), cos(t * 0.8 + fi)) * 0.03);
    float ring = exp(-abs(r - targetR) * 45.0);
    col += mix(uC1, uC2, fi / max(uCount - 1.0, 1.0)) * ring;
  }
  return col;
}`,
});

export const rbPixelSnow = makeReactBitsEffect({
  id: 'pixel-snow',
  name: 'RB · Pixel Snow',
  controls: [
    { key: 'color1', label: 'Snow Color', type: 'color', default: '#ffffff' },
    { key: 'speed', label: 'Fall Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'pixelSize', label: 'Flake Size', type: 'slider', min: 2, max: 16, step: 1, default: 5, unit: 'px' },
    { key: 'density', label: 'Density', type: 'slider', min: 0.1, max: 0.9, step: 0.05, default: 0.35 },
  ],
  uniformTypes: { uC1: 'vec3', uPx: 'float', uDens: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#ffffff')),
    uPx: Math.max(1, Number(v.pixelSize ?? 5)),
    uDens: Number(v.density ?? 0.35),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 px = uv * uResolution;
  px.y += t * 80.0;
  px.x += sin(px.y * 0.02 + t) * 18.0;
  vec2 cell = floor(px / uPx);
  float h = rb_hash(cell);
  float flake = step(1.0 - uDens * 0.25, h);
  return uC1 * flake;
}`,
});

export const rbHyperspeed = makeReactBitsEffect({
  id: 'hyperspeed',
  name: 'RB · Hyperspeed',
  controls: [
    { key: 'color1', label: 'Streak 1', type: 'color', default: '#03b3c3' },
    { key: 'color2', label: 'Streak 2', type: 'color', default: '#d856bf' },
    { key: 'speed', label: 'Warp Speed', type: 'slider', min: 0, max: 5, step: 0.05, default: 1.6 },
    { key: 'density', label: 'Density', type: 'slider', min: 10, max: 80, step: 2, default: 36 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uDens: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#03b3c3')),
    uC2: parseHexColor(String(v.color2 ?? '#d856bf')),
    uDens: Number(v.density ?? 36),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  float r = length(aspectUv);
  float a = atan(aspectUv.y, aspectUv.x);
  float id = floor(a * uDens);
  float h = rb_hash(vec2(id, 1.0));
  float streak = smoothstep(0.35, 0.0, abs(fract(1.0 / max(r, 0.02) - t * (1.5 + h * 2.0)) - 0.5));
  return mix(uC1, uC2, h) * streak * smoothstep(0.03, 0.25, r);
}`,
});

export const rbMagnetLines = makeReactBitsEffect({
  id: 'magnet-lines',
  name: 'RB · Magnet Lines',
  controls: [
    { key: 'color1', label: 'Line Color', type: 'color', default: '#efefef' },
    { key: 'color2', label: 'Bg Color', type: 'color', default: '#09090b' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'gridSize', label: 'Grid', type: 'slider', min: 4, max: 24, step: 1, default: 10 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uGrid: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#efefef')),
    uC2: parseHexColor(String(v.color2 ?? '#09090b')),
    uGrid: Number(v.gridSize ?? 10),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 p = aspectUv * uGrid;
  vec2 id = floor(p) + 0.5;
  vec2 target = vec2(sin(t * 0.8), cos(t * 0.6)) * (uGrid * 0.3);
  float ang = atan(target.y - id.y, target.x - id.x);
  vec2 gv = rb_rot(fract(p) - 0.5, ang);
  float bar = smoothstep(0.08, 0.02, abs(gv.y)) * smoothstep(0.4, 0.32, abs(gv.x));
  return mix(uC2, uC1, bar);
}`,
});

export const rbBallpit = makeReactBitsEffect({
  id: 'ballpit',
  name: 'RB · Ballpit',
  controls: [
    { key: 'color1', label: 'Ball 1', type: 'color', default: '#6366f1' },
    { key: 'color2', label: 'Ball 2', type: 'color', default: '#f43f5e' },
    { key: 'color3', label: 'Ball 3', type: 'color', default: '#22d3ee' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uC3: 'vec3' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#6366f1')),
    uC2: parseHexColor(String(v.color2 ?? '#f43f5e')),
    uC3: parseHexColor(String(v.color3 ?? '#22d3ee')),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec3 col = vec3(0.04);
  for (int i = 0; i < 10; i++) {
    float fi = float(i);
    vec2 center = vec2(sin(t * (0.5 + fi * 0.09) + fi * 2.1) * 0.42, cos(t * (0.6 + fi * 0.07) + fi * 1.4) * 0.35);
    float rad = 0.09 + 0.04 * fract(fi * 0.37);
    float d = length(aspectUv - center);
    if (d < rad) {
      vec3 norm = vec3((aspectUv - center) / rad, sqrt(max(0.0, 1.0 - dot(aspectUv - center, aspectUv - center) / (rad * rad))));
      float light = 0.35 + 0.65 * max(dot(norm, normalize(vec3(0.4, 0.6, 0.8))), 0.0);
      vec3 base = fi < 3.5 ? uC1 : fi < 6.5 ? uC2 : uC3;
      col = base * light;
    }
  }
  return col;
}`,
});

export const rbLetterGlitch = makeReactBitsEffect({
  id: 'letter-glitch',
  name: 'RB · Letter Glitch',
  controls: [
    { key: 'color1', label: 'Color 1', type: 'color', default: '#2b4539' },
    { key: 'color2', label: 'Color 2', type: 'color', default: '#61dca3' },
    { key: 'color3', label: 'Color 3', type: 'color', default: '#61b3dc' },
    { key: 'speed', label: 'Glitch Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'scale', label: 'Cell Size', type: 'slider', min: 8, max: 36, step: 1, default: 18 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uC3: 'vec3', uScale: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#2b4539')),
    uC2: parseHexColor(String(v.color2 ?? '#61dca3')),
    uC3: parseHexColor(String(v.color3 ?? '#61b3dc')),
    uScale: Number(v.scale ?? 18),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 id = floor(aspectUv * uScale);
  vec2 gv = fract(aspectUv * uScale) - 0.5;
  float h = rb_hash(id + floor(t * 5.0) * 0.02);
  float glyph = step(0.45, h) * step(max(abs(gv.x), abs(gv.y)), 0.32);
  vec3 c = h < 0.65 ? uC1 : h < 0.85 ? uC2 : uC3;
  return c * glyph;
}`,
});

export const rbGridMotion = makeReactBitsEffect({
  id: 'grid-motion',
  name: 'RB · Grid Motion',
  controls: [
    { key: 'color1', label: 'Tile 1', type: 'color', default: '#6366f1' },
    { key: 'color2', label: 'Tile 2', type: 'color', default: '#18181b' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'rows', label: 'Rows', type: 'slider', min: 2, max: 12, step: 1, default: 5 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uRows: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#6366f1')),
    uC2: parseHexColor(String(v.color2 ?? '#18181b')),
    uRows: Number(v.rows ?? 5),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  float row = floor(uv.y * uRows);
  float dir = mod(row, 2.0) < 0.5 ? 1.0 : -1.0;
  vec2 p = vec2(aspectUv.x * uRows + t * dir * 0.7, uv.y * uRows);
  vec2 id = floor(p);
  vec2 gv = fract(p) - 0.5;
  float tile = smoothstep(0.45, 0.41, max(abs(gv.x), abs(gv.y)));
  float h = rb_hash(id);
  return mix(uC2, uC1, h * 0.7) * tile;
}`,
});
