import type { Effect } from '@/lib/types';
import { AREA_CODE, AREA_OPTIONS, AREA_UNIFORM_TYPES } from './area';
import { parseHexColor } from './adapters/glsl';

export const gradientMap: Effect = {
  meta: { id: 'gradient-map', name: 'Gradient Map', defaultScope: 'artwork' },
  controls: [
    { key: 'shadow', label: 'Shadows', type: 'color', default: '#0f172a' },
    { key: 'midtone', label: 'Midtones', type: 'color', default: '#6366f1' },
    { key: 'highlight', label: 'Highlights', type: 'color', default: '#fef08a' },
    { key: 'midpoint', label: 'Midpoint', type: 'slider', min: 10, max: 90, step: 1, default: 50, unit: '%' },
    { key: 'contrast', label: 'Contrast', type: 'slider', min: 50, max: 200, step: 1, default: 100, unit: '%' },
    { key: 'mix', label: 'Mix', type: 'slider', min: 0, max: 100, step: 1, default: 100, unit: '%' },
    { key: 'invert', label: 'Invert', type: 'toggle', options: ['off', 'on'], default: 'off' },
    { key: 'area', label: 'Applies at', type: 'pills', options: AREA_OPTIONS, default: 'Full frame' },
    {
      key: 'reach', label: 'Reach', type: 'slider', min: 2, max: 100, step: 1, default: 35, unit: '%',
      visibleWhen: { key: 'area', not: 'Full frame' },
    },
  ],
  shader: {
    uniformTypes: {
      uShadow: 'vec3',
      uMidtone: 'vec3',
      uHighlight: 'vec3',
      uMidpoint: 'float',
      uContrast: 'float',
      uMix: 'float',
      uInvert: 'float',
      ...AREA_UNIFORM_TYPES,
    },
    uniforms: (v) => ({
      uShadow: parseHexColor(String(v.shadow ?? '#0f172a')),
      uMidtone: parseHexColor(String(v.midtone ?? '#6366f1')),
      uHighlight: parseHexColor(String(v.highlight ?? '#fef08a')),
      uMidpoint: Math.max(0.05, Math.min(0.95, Number(v.midpoint ?? 50) / 100)),
      uContrast: Math.max(0.2, Math.min(3.0, Number(v.contrast ?? 100) / 100)),
      uMix: Math.max(0, Math.min(1, Number(v.mix ?? 100) / 100)),
      uInvert: v.invert === 'on' || v.invert === true ? 1 : 0,
      uArea: AREA_CODE[String(v.area ?? 'Full frame')] ?? 0,
      uBand: Math.max(0.02, Math.min(1, Number(v.reach ?? 35) / 100)),
    }),
    fragment: `
vec4 fxMain(vec2 p) {
  vec4 src = fxSample(p);
  if (src.a <= 0.001) return src;
  float mask = fx_areaMask(p, uArea, uBand);
  if (mask <= 0.001) return src;

  vec3 unprem = src.rgb / max(src.a, 1e-4);
  float lum = dot(unprem, vec3(0.2126, 0.7152, 0.0722));
  lum = clamp((lum - 0.5) * uContrast + 0.5, 0.0, 1.0);
  if (uInvert > 0.5) lum = 1.0 - lum;

  vec3 mapped;
  if (lum < uMidpoint) {
    mapped = mix(uShadow, uMidtone, lum / max(uMidpoint, 1e-4));
  } else {
    mapped = mix(uMidtone, uHighlight, (lum - uMidpoint) / max(1.0 - uMidpoint, 1e-4));
  }

  vec3 outRgb = mix(unprem, mapped, uMix * mask) * src.a;
  return vec4(outRgb, src.a);
}
`,
  },
};
