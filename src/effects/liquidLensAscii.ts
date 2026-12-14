import type { Effect } from '@/lib/types';
import { parseHexColor } from './adapters/glsl';

export const liquidLensAscii: Effect = {
  meta: { id: 'liquid-lens-ascii', name: 'HX · Liquid Lens ASCII', defaultScope: 'scene' },
  controls: [
    { key: 'autoScroll', label: 'Animation', type: 'toggle', options: ['on', 'off'], default: 'on' },
    { key: 'repeat', label: 'Repeat', type: 'toggle', options: ['loop', 'once'], default: 'loop' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0.2, max: 2.5, step: 0.02, default: 0.92, unit: '×' },
    { key: 'hold', label: 'Hold at end', type: 'slider', min: 0, max: 3, step: 0.1, default: 0.9, unit: 's' },
    { key: 'rows', label: 'ASCII rows', type: 'slider', min: 24, max: 140, step: 2, default: 90 },
    { key: 'shapeContrast', label: 'Shape contrast', type: 'slider', min: 0.5, max: 3, step: 0.05, default: 1.6 },
    { key: 'floorDots', label: 'Floor dots', type: 'slider', min: 0, max: 0.3, step: 0.01, default: 0.05 },
    { key: 'bulge', label: 'Bulge', type: 'slider', min: 0, max: 2, step: 0.05, default: 1 },
    { key: 'colourSplit', label: 'Colour split', type: 'slider', min: 0, max: 2, step: 0.05, default: 1 },
    { key: 'reflections', label: 'Reflections', type: 'slider', min: 0, max: 2, step: 0.05, default: 1 },
    { key: 'glow', label: 'Glow', type: 'slider', min: 0, max: 2, step: 0.05, default: 1 },
    { key: 'logoColor', label: 'Glyph colour', type: 'color', default: '#ffffff' },
  ],
  shader: {
    uniformTypes: {
      uAuto: 'float',
      uOnce: 'float',
      uSpeed: 'float',
      uHold: 'float',
      uRows: 'float',
      uContrast: 'float',
      uFloorDots: 'float',
      uBulge: 'float',
      uColourSplit: 'float',
      uReflections: 'float',
      uGlow: 'float',
      uLogoColor: 'vec3',
    },
    uniforms: (v) => {
      const [r, g, b] = parseHexColor(String(v.logoColor ?? '#ffffff'));
      return {
        uAuto: (v.autoScroll ?? 'on') === 'on' ? 1 : 0,
        uOnce: (v.repeat ?? 'loop') === 'once' ? 1 : 0,
        uSpeed: Math.max(0.1, Number(v.speed ?? 0.92)),
        uHold: Math.max(0, Number(v.hold ?? 0.9)),
        uRows: Math.max(16, Number(v.rows ?? 90)),
        uContrast: Math.max(0.3, Number(v.shapeContrast ?? 1.6)),
        uFloorDots: Math.max(0, Number(v.floorDots ?? 0.05)),
        uBulge: Math.max(0, Number(v.bulge ?? 1)),
        uColourSplit: Math.max(0, Number(v.colourSplit ?? 1)),
        uReflections: Math.max(0, Number(v.reflections ?? 1)),
        uGlow: Math.max(0, Number(v.glow ?? 1)),
        uLogoColor: [r, g, b],
      };
    },
    fragment: `float asciiGlyph(vec2 uv, float luma, float edge) {
  vec2 c = uv - 0.5;
  float r = length(c);
  if (luma < 0.08) return 0.0;
  if (luma < 0.25) return step(r, 0.14);
  if (luma < 0.45) return max(step(abs(c.y), 0.09), step(r, 0.12)) * step(abs(c.x), 0.36);
  if (luma < 0.68) {
    float crossBars = max(step(abs(c.x), 0.09), step(abs(c.y), 0.09));
    float diag = step(abs(c.x - c.y), 0.11);
    return edge > 0.25 ? diag : crossBars;
  }
  return max(step(abs(c.x), 0.24) * step(abs(c.y), 0.24), step(r, 0.34));
}

vec4 fxMain(vec2 p) {
  float cycleLen = 2.6 + uHold;
  float rawT = uAuto > 0.5 ? (uTime * uSpeed) : 1.0;
  float phase = uOnce > 0.5 ? clamp(rawT / cycleLen, 0.0, 1.0) : fract(rawT / cycleLen);
  float travel = clamp(phase / max(0.1, 2.6 / cycleLen), 0.0, 1.0);
  float sweepX = mix(0.16, 0.84, 0.5 - 0.5 * cos(travel * 3.14159265 * 2.0));
  vec2 center = vec2(uResolution.x * sweepX, uResolution.y * 0.5);
  float radPx = min(uResolution.x, uResolution.y) * 0.24;

  vec2 d = p - center;
  float nd = length(d) / max(1.0, radPx);
  float inside = 1.0 - smoothstep(0.92, 1.04, nd);
  vec2 dir = normalize(d + vec2(1e-5));
  float pull = inside * uBulge * 0.32 * (1.0 - nd * nd * 0.5);
  vec2 warppedP = center + d * (1.0 - pull);

  float cell = max(4.0, uResolution.y / uRows);
  vec2 cellIdx = floor(warppedP / cell);
  vec2 cellCenter = (cellIdx + 0.5) * cell;
  vec2 cellUv = fract(warppedP / cell);

  float rim = smoothstep(0.55, 1.0, clamp(nd, 0.0, 1.0)) * inside;
  vec2 disp = dir * rim * radPx * 0.12 * uColourSplit;

  vec4 sR = fxSample(cellCenter + disp);
  vec4 sG = fxSample(cellCenter);
  vec4 sB = fxSample(cellCenter - disp);
  float lum = dot(sG.rgb, vec3(0.299, 0.587, 0.114));
  lum = clamp((lum - 0.5) * uContrast + 0.5, 0.0, 1.0) * sG.a;
  float edge = length(sR.rgb - sB.rgb);

  float glyph = asciiGlyph(cellUv, lum, edge);
  float dotFloor = step(length(cellUv - 0.5), 0.12) * uFloorDots;
  float spec = pow(max(0.0, dot(dir, normalize(vec2(-0.65, -0.75)))), 7.0) * rim * uReflections * 0.65;
  float halo = exp(-pow(max(0.0, nd - 0.96) * 4.5, 2.0)) * uGlow * 0.22;

  vec3 asciiCol = vec3(sR.r, sG.g, sB.b) * glyph + uLogoColor * (dotFloor + spec + halo);
  vec4 base = fxSample(p);
  float decode = smoothstep(0.75, 1.0, travel) * (1.0 - inside);
  vec3 finalCol = mix(asciiCol, base.rgb, decode * 0.35);
  return vec4(finalCol, max(base.a, max(glyph * sG.a, dotFloor + halo)));
}`,
  },
};
