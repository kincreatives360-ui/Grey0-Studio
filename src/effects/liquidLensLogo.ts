import type { Effect } from '@/lib/types';
import { parseHexColor } from './adapters/glsl';

export const liquidLensLogo: Effect = {
  meta: { id: 'liquid-lens-logo', name: 'HX · Liquid Lens Logo', defaultScope: 'scene' },
  controls: [
    { key: 'autoScroll', label: 'Animation', type: 'toggle', options: ['on', 'off'], default: 'on' },
    { key: 'repeat', label: 'Repeat', type: 'toggle', options: ['loop', 'once'], default: 'loop' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0.2, max: 2.5, step: 0.02, default: 0.92, unit: '×' },
    { key: 'hold', label: 'Hold at end', type: 'slider', min: 0, max: 3, step: 0.1, default: 0.9, unit: 's' },
    { key: 'lensSize', label: 'Lens size', type: 'slider', min: 12, max: 80, step: 1, default: 36, unit: '%' },
    { key: 'bulge', label: 'Bulge', type: 'slider', min: 0, max: 2, step: 0.05, default: 1 },
    { key: 'colourSplit', label: 'Colour split', type: 'slider', min: 0, max: 2, step: 0.05, default: 1 },
    { key: 'reflections', label: 'Reflections', type: 'slider', min: 0, max: 2, step: 0.05, default: 1 },
    { key: 'glow', label: 'Glow', type: 'slider', min: 0, max: 2, step: 0.05, default: 1 },
    { key: 'logoColor', label: 'Lens tint', type: 'color', default: '#ffffff' },
    { key: 'tintStrength', label: 'Tint mix', type: 'slider', min: 0, max: 100, step: 1, default: 20, unit: '%' },
  ],
  shader: {
    uniformTypes: {
      uAuto: 'float',
      uOnce: 'float',
      uSpeed: 'float',
      uHold: 'float',
      uLensSize: 'float',
      uBulge: 'float',
      uColourSplit: 'float',
      uReflections: 'float',
      uGlow: 'float',
      uLogoColor: 'vec3',
      uTint: 'float',
    },
    uniforms: (v) => {
      const [r, g, b] = parseHexColor(String(v.logoColor ?? '#ffffff'));
      return {
        uAuto: (v.autoScroll ?? 'on') === 'on' ? 1 : 0,
        uOnce: (v.repeat ?? 'loop') === 'once' ? 1 : 0,
        uSpeed: Math.max(0.1, Number(v.speed ?? 0.92)),
        uHold: Math.max(0, Number(v.hold ?? 0.9)),
        uLensSize: Math.max(12, Number(v.lensSize ?? 36)) / 100,
        uBulge: Math.max(0, Number(v.bulge ?? 1)),
        uColourSplit: Math.max(0, Number(v.colourSplit ?? 1)),
        uReflections: Math.max(0, Number(v.reflections ?? 1)),
        uGlow: Math.max(0, Number(v.glow ?? 1)),
        uLogoColor: [r, g, b],
        uTint: Math.max(0, Math.min(1, Number(v.tintStrength ?? 20) / 100)),
      };
    },
    fragment: `vec4 fxMain(vec2 p) {
  float cycleLen = 2.6 + uHold;
  float rawT = uAuto > 0.5 ? (uTime * uSpeed) : 1.0;
  float phase = uOnce > 0.5 ? clamp(rawT / cycleLen, 0.0, 1.0) : fract(rawT / cycleLen);
  float moveSpan = 2.6 / cycleLen;
  float travel = clamp(phase / max(0.1, moveSpan), 0.0, 1.0);
  float sweepX = mix(0.16, 0.84, 0.5 - 0.5 * cos(travel * 3.14159265 * 2.0));
  float swell = 0.72 + 0.28 * sin(travel * 3.14159265);
  vec2 center = vec2(uResolution.x * sweepX, uResolution.y * 0.5);
  float radPx = min(uResolution.x, uResolution.y) * uLensSize * 0.5 * swell;
  vec2 d = p - center;
  float dist = length(d);
  float nd = dist / max(1.0, radPx);

  vec4 base = fxSample(p);
  if (nd > 1.35) return base;

  float inside = 1.0 - smoothstep(0.94, 1.02, nd);
  vec2 dir = normalize(d + vec2(1e-5));
  float pull = inside * uBulge * 0.34 * (1.0 - nd * nd * 0.55);
  vec2 sampleP = center + d * (1.0 - pull);
  float rim = smoothstep(0.55, 1.0, clamp(nd, 0.0, 1.0)) * inside;
  vec2 disp = dir * rim * radPx * 0.14 * uColourSplit;

  vec4 cR = fxSample(sampleP + disp);
  vec4 cG = fxSample(sampleP);
  vec4 cB = fxSample(sampleP - disp);
  vec3 refracted = vec3(cR.r, cG.g, cB.b);

  float spec1 = pow(max(0.0, dot(dir, normalize(vec2(-0.65, -0.75)))), 7.0) * rim * uReflections * 0.75;
  float spec2 = pow(max(0.0, dot(dir, normalize(vec2(0.7, 0.6)))), 10.0) * rim * uReflections * 0.35;
  float halo = exp(-pow(max(0.0, nd - 0.96) * 4.5, 2.0)) * uGlow * 0.24;

  vec3 lensCol = mix(refracted, mix(refracted, uLogoColor, 0.45), uTint * inside);
  lensCol += uLogoColor * (spec1 + spec2 + halo);
  vec3 outRgb = mix(base.rgb, lensCol, clamp(inside + halo, 0.0, 1.0));
  float outA = max(base.a, max(cG.a * inside, halo * 0.5));
  return vec4(outRgb, outA);
}`,
  },
};
