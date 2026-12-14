import { makeReactBitsEffect, parseHexColor } from './factory';

export const rbLineSpiral = makeReactBitsEffect({
  id: 'line-spiral',
  name: 'RB · Line Spiral',
  controls: [
    { key: 'color1', label: 'Line Color', type: 'color', default: '#f8fafc' },
    { key: 'color2', label: 'Bg Color', type: 'color', default: '#09090b' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'turns', label: 'Turns', type: 'slider', min: 2, max: 30, step: 1, default: 12 },
    { key: 'thickness', label: 'Thickness', type: 'slider', min: 0.05, max: 0.5, step: 0.01, default: 0.16 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uTurns: 'float', uThick: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#f8fafc')),
    uC2: parseHexColor(String(v.color2 ?? '#09090b')),
    uTurns: Number(v.turns ?? 12),
    uThick: Number(v.thickness ?? 0.16),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  float r = length(aspectUv);
  float a = atan(aspectUv.y, aspectUv.x) / 6.283185;
  float sp = fract(r * uTurns + a - t * 0.4);
  float line = smoothstep(uThick, uThick * 0.25, abs(sp - 0.5));
  return mix(uC2, uC1, line);
}`,
});

export const rbNeonGlyphs = makeReactBitsEffect({
  id: 'neon-glyphs',
  name: 'RB · Neon Glyphs',
  controls: [
    { key: 'color1', label: 'Glyph 1', type: 'color', default: '#22d3ee' },
    { key: 'color2', label: 'Glyph 2', type: 'color', default: '#f43f5e' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'scale', label: 'Grid Size', type: 'slider', min: 6, max: 32, step: 1, default: 14 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uScale: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#22d3ee')),
    uC2: parseHexColor(String(v.color2 ?? '#f43f5e')),
    uScale: Number(v.scale ?? 14),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 id = floor(aspectUv * uScale);
  vec2 gv = fract(aspectUv * uScale) - 0.5;
  float h = rb_hash(id + floor(t * 1.5) * 0.01);
  float seg = step(0.4, h) * smoothstep(0.08, 0.02, min(abs(gv.x), abs(gv.y)));
  vec3 c = mix(uC1, uC2, step(0.7, h));
  return c * seg * (0.6 + 0.6 * sin(t * 3.0 + h * 6.28));
}`,
});

export const rbGradientAscii = makeReactBitsEffect({
  id: 'gradient-ascii',
  name: 'RB · Gradient ASCII',
  controls: [
    { key: 'color1', label: 'Color 1', type: 'color', default: '#6366f1' },
    { key: 'color2', label: 'Color 2', type: 'color', default: '#22d3ee' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'cellSize', label: 'Char Size', type: 'slider', min: 6, max: 28, step: 1, default: 12, unit: 'px' },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uCell: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#6366f1')),
    uC2: parseHexColor(String(v.color2 ?? '#22d3ee')),
    uCell: Math.max(4, Number(v.cellSize ?? 12)),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 cell = floor((uv * uResolution) / uCell);
  vec2 gv = fract((uv * uResolution) / uCell) - 0.5;
  float n = rb_fbm(cell * 0.12 + vec2(t * 0.25, -t * 0.15));
  float glyph = step(abs(gv.x) + abs(gv.y), 0.15 + n * 0.55);
  return mix(uC1, uC2, n) * glyph;
}`,
});

export const rbFluxLines = makeReactBitsEffect({
  id: 'flux-lines',
  name: 'RB · Flux Lines',
  controls: [
    { key: 'color1', label: 'Line Color', type: 'color', default: '#38bdf8' },
    { key: 'color2', label: 'Bg Color', type: 'color', default: '#09090b' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'count', label: 'Lines', type: 'slider', min: 4, max: 40, step: 1, default: 18 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uCount: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#38bdf8')),
    uC2: parseHexColor(String(v.color2 ?? '#09090b')),
    uCount: Number(v.count ?? 18),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  float f = rb_fbm(aspectUv * 2.2 + t * 0.2);
  float lines = smoothstep(0.12, 0.02, abs(fract((aspectUv.y + f * 0.6) * uCount) - 0.5));
  return mix(uC2, uC1, lines);
}`,
});

export const rbAeroShards = makeReactBitsEffect({
  id: 'aero-shards',
  name: 'RB · Aero Shards',
  controls: [
    { key: 'color1', label: 'Shard 1', type: 'color', default: '#a855f7' },
    { key: 'color2', label: 'Shard 2', type: 'color', default: '#22d3ee' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'scale', label: 'Shard Scale', type: 'slider', min: 2, max: 16, step: 1, default: 7 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uScale: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#a855f7')),
    uC2: parseHexColor(String(v.color2 ?? '#22d3ee')),
    uScale: Number(v.scale ?? 7),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 p = rb_rot(aspectUv, 0.5) * uScale + vec2(t * 0.35, -t * 0.2);
  vec2 id = floor(p);
  vec2 gv = fract(p) - 0.5;
  float h = rb_hash(id);
  float shard = smoothstep(0.45, 0.05, abs(gv.x + gv.y * 0.6)) * step(0.4, h);
  return mix(uC1, uC2, h) * shard;
}`,
});

export const rbGhostFibers = makeReactBitsEffect({
  id: 'ghost-fibers',
  name: 'RB · Ghost Fibers',
  controls: [
    { key: 'color1', label: 'Fiber Color', type: 'color', default: '#e2e8f0' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 0.8 },
    { key: 'density', label: 'Fibers', type: 'slider', min: 4, max: 24, step: 1, default: 10 },
  ],
  uniformTypes: { uC1: 'vec3', uDens: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#e2e8f0')),
    uDens: Number(v.density ?? 10),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  float acc = 0.0;
  for (int i = 0; i < 12; i++) {
    if (float(i) >= uDens) break;
    float fi = float(i);
    float y = 0.5 + sin(uv.x * (2.5 + fi * 0.3) + t * 0.7 + fi * 1.1) * 0.25;
    acc += 0.0025 / max(abs(uv.y - y), 0.003);
  }
  return uC1 * clamp(acc * 0.25, 0.0, 1.2);
}`,
});

export const rbCrtWarp = makeReactBitsEffect({
  id: 'crt-warp',
  name: 'RB · CRT Warp',
  controls: [
    { key: 'color1', label: 'Phosphor', type: 'color', default: '#38bdf8' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'curve', label: 'Curvature', type: 'slider', min: 0, max: 1, step: 0.05, default: 0.4 },
    { key: 'scanlines', label: 'Scanlines', type: 'slider', min: 0, max: 100, step: 1, default: 50, unit: '%' },
  ],
  uniformTypes: { uC1: 'vec3', uCurve: 'float', uScan: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#38bdf8')),
    uCurve: Number(v.curve ?? 0.4),
    uScan: Number(v.scanlines ?? 50) / 100,
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 c = uv - 0.5;
  vec2 warped = c * (1.0 + dot(c, c) * uCurve * 1.4) + 0.5;
  float vig = smoothstep(0.75, 0.35, length(c));
  float scan = 1.0 - uScan * (0.5 + 0.5 * sin(warped.y * uResolution.y * 1.5 - t * 4.0));
  float bar = exp(-abs(warped.y - fract(t * 0.25)) * 22.0) * 0.5;
  return uC1 * (0.25 + bar) * scan * vig;
}`,
});

export const rbWebThreads = makeReactBitsEffect({
  id: 'web-threads',
  name: 'RB · Web Threads',
  controls: [
    { key: 'color1', label: 'Thread Color', type: 'color', default: '#818cf8' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'density', label: 'Nodes', type: 'slider', min: 4, max: 16, step: 1, default: 8 },
  ],
  uniformTypes: { uC1: 'vec3', uDens: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#818cf8')),
    uDens: Number(v.density ?? 8),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 p = aspectUv * uDens;
  vec2 id = floor(p);
  vec2 gv = fract(p) - 0.5;
  float minD = 1.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 offs = vec2(float(x), float(y));
      float h = rb_hash(id + offs);
      vec2 pt = offs + vec2(sin(t + h * 6.28), cos(t * 0.8 + h * 6.28)) * 0.35;
      minD = min(minD, length(gv - pt));
    }
  }
  float net = smoothstep(0.08, 0.01, abs(minD - 0.35)) + smoothstep(0.12, 0.02, minD);
  return uC1 * clamp(net, 0.0, 1.0);
}`,
});

export const rbLightTunnel = makeReactBitsEffect({
  id: 'light-tunnel',
  name: 'RB · Light Tunnel',
  controls: [
    { key: 'color1', label: 'Ring Color', type: 'color', default: '#22d3ee' },
    { key: 'color2', label: 'Core Color', type: 'color', default: '#6366f1' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.2 },
    { key: 'rings', label: 'Ring Density', type: 'slider', min: 2, max: 20, step: 1, default: 8 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uRings: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#22d3ee')),
    uC2: parseHexColor(String(v.color2 ?? '#6366f1')),
    uRings: Number(v.rings ?? 8),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  float r = length(aspectUv);
  float z = 1.0 / max(r, 0.03) + t * 2.0;
  float rings = smoothstep(0.15, 0.02, abs(fract(z * uRings * 0.15) - 0.5));
  return mix(uC2, uC1, rings) * rings * smoothstep(0.02, 0.25, r);
}`,
});

export const rbScanner = makeReactBitsEffect({
  id: 'scanner',
  name: 'RB · Scanner',
  controls: [
    { key: 'color1', label: 'Laser Color', type: 'color', default: '#10b981' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.2 },
    { key: 'width', label: 'Beam Width', type: 'slider', min: 2, max: 40, step: 1, default: 14 },
  ],
  uniformTypes: { uC1: 'vec3', uWidth: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#10b981')),
    uWidth: Number(v.width ?? 14),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  float pos = 0.5 + 0.42 * sin(t * 1.6);
  float beam = exp(-abs(uv.x - pos) * uWidth);
  float grid = smoothstep(0.05, 0.01, min(abs(fract(uv.x * 24.0) - 0.5), abs(fract(uv.y * 24.0) - 0.5)));
  return uC1 * (beam + grid * beam * 0.8);
}`,
});

export const rbAntigravity = makeReactBitsEffect({
  id: 'antigravity',
  name: 'RB · Antigravity',
  controls: [
    { key: 'color1', label: 'Color', type: 'color', default: '#ff9ffc' },
    { key: 'speed', label: 'Float Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'count', label: 'Density', type: 'slider', min: 6, max: 30, step: 1, default: 14 },
  ],
  uniformTypes: { uC1: 'vec3', uCount: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#ff9ffc')),
    uCount: Number(v.count ?? 14),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec2 p = aspectUv * uCount - vec2(0.0, t * 1.2);
  vec2 id = floor(p);
  vec2 gv = fract(p) - 0.5;
  float h = rb_hash(id);
  float r = length(gv - vec2(sin(t + h * 6.28) * 0.2, 0.0));
  float mote = smoothstep(0.22, 0.03, r) * step(0.5, h);
  return uC1 * mote;
}`,
});

export const rbFloatingLines = makeReactBitsEffect({
  id: 'floating-lines',
  name: 'RB · Floating Lines',
  controls: [
    { key: 'color1', label: 'Line Color', type: 'color', default: '#6366f1' },
    { key: 'color2', label: 'Highlight', type: 'color', default: '#22d3ee' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 4, step: 0.05, default: 1.0 },
    { key: 'count', label: 'Lines', type: 'slider', min: 3, max: 20, step: 1, default: 8 },
  ],
  uniformTypes: { uC1: 'vec3', uC2: 'vec3', uCount: 'float' },
  uniforms: (v) => ({
    uC1: parseHexColor(String(v.color1 ?? '#6366f1')),
    uC2: parseHexColor(String(v.color2 ?? '#22d3ee')),
    uCount: Number(v.count ?? 8),
  }),
  glsl: `
vec3 rbColor(vec2 uv, vec2 aspectUv, float t) {
  vec3 col = vec3(0.0);
  for (int i = 0; i < 16; i++) {
    if (float(i) >= uCount) break;
    float fi = float(i);
    float y = 0.15 + 0.7 * (fi / max(uCount - 1.0, 1.0)) + sin(uv.x * 3.0 + t + fi) * 0.08;
    float w = smoothstep(0.012, 0.002, abs(uv.y - y));
    col += mix(uC1, uC2, fi / max(uCount - 1.0, 1.0)) * w;
  }
  return col;
}`,
});
