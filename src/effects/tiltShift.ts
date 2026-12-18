import type { Effect, EffectShader } from '@/lib/types';
import { AREA_OPTIONS, AREA_UNIFORM_TYPES, areaUniforms } from './area';

const TAPS = 16;

const corpo = `float ts_faixa(vec2 p) {
  float centro = uFocus * uResolution.y;
  float meia = max(1.0, uBandY * uResolution.y * 0.5);
  float d = abs(p.y - centro) - meia;
  if (d <= 0.0) return 0.0;
  float rampa = max(1.0, uFeather * uResolution.y);
  return smoothstep(0.0, rampa, d);
}

vec4 fxMain(vec2 p) {
  float mascara = (uArea > 2.5) ? ts_faixa(p) : fx_areaMask(p, uArea, uBand);
  float raio = uRadius * mascara;
  if (raio < 0.25) return fxSample(p);
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float stepPx = raio / float(${TAPS});
  vec4 soma = fxSample(p);
  float peso = 1.0;
  float sigma = max(0.0001, raio * 0.48);
  for (int i = 1; i <= ${TAPS}; i++) {
    float d = max(0.25, (float(i) - 0.5 + ign * 0.65) * stepPx);
    float w = exp(-(d * d) / (2.0 * sigma * sigma));
    soma += fxSample(p + uDir * d) * w;
    soma += fxSample(p - uDir * d) * w;
    peso += 2.0 * w;
  }
  return soma / peso;
}`;

function passe(direcao: [number, number]): EffectShader {
  return {
    uniformTypes: {
      uRadius: 'float', uFocus: 'float', uBandY: 'float', uFeather: 'float', uDir: 'vec2',
      ...AREA_UNIFORM_TYPES,
    },
    uniforms: (v) => ({
      uRadius: Math.max(0, Number(v.radius ?? 14)),
      uFocus: Math.max(0, Math.min(1, Number(v.focus ?? 50) / 100)),
      uBandY: Math.max(0, Math.min(1, Number(v.band ?? 25) / 100)),
      uFeather: Math.max(0.001, Number(v.feather ?? 12) / 100),
      uDir: direcao,
      ...areaUniforms(v),
      uArea: String(v.area ?? 'Edges') === 'Band' ? 3 : areaUniforms(v).uArea,
    }),
    fragment: corpo,
  };
}

export const tiltShift: Effect = {
  meta: { id: 'tilt-shift', name: 'Tilt-shift', defaultScope: 'artwork' },
  controls: [
    { key: 'radius', label: 'Radius', type: 'slider', min: 0, max: 40, step: 1, default: 14, unit: 'px' },
    { key: 'area', label: 'Applies at', type: 'pills', options: [...AREA_OPTIONS, 'Band'], default: 'Edges' },
    {
      key: 'reach', label: 'Reach', type: 'slider', min: 2, max: 100, step: 1, default: 35, unit: '%',
      visibleWhen: { key: 'area', not: ['Full frame', 'Band'] },
    },
    {
      key: 'focus', label: 'Focus', type: 'slider', min: 0, max: 100, step: 1, default: 50, unit: '%',
      visibleWhen: { key: 'area', equals: 'Band' },
    },
    {
      key: 'band', label: 'Band', type: 'slider', min: 0, max: 100, step: 1, default: 25, unit: '%',
      visibleWhen: { key: 'area', equals: 'Band' },
    },
    {
      key: 'feather', label: 'Feather', type: 'slider', min: 0, max: 60, step: 1, default: 12, unit: '%',
      visibleWhen: { key: 'area', equals: 'Band' },
    },
  ],
  shader: passe([1, 0]),
  passes: [passe([0, 1])],
};
