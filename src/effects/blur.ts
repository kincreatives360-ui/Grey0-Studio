import type { Effect, EffectShader } from '@/lib/types';
import { AREA_CONTROLS, AREA_UNIFORM_TYPES, areaUniforms } from './area';

const TAPS = 6;

const corpo = `vec4 fxMain(vec2 p) {
  float raio = uRadius * fx_areaMask(p, uArea, uBand);
  if (raio < 0.5) return fxSample(p);
  vec4 soma = fxSample(p);
  float peso = 1.0;
  float sigma = max(0.0001, raio * 0.5);
  for (int i = 1; i <= ${TAPS}; i++) {
    float d = (float(i) / float(${TAPS})) * raio;
    float w = exp(-(d * d) / (2.0 * sigma * sigma));
    soma += fxSample(p + uDir * d) * w;
    soma += fxSample(p - uDir * d) * w;
    peso += 2.0 * w;
  }
  return soma / peso;
}`;

function passe(direcao: [number, number]): EffectShader {
  return {
    uniformTypes: { uRadius: 'float', uDir: 'vec2', ...AREA_UNIFORM_TYPES },
    uniforms: (v) => ({
      uRadius: Math.max(0, Number(v.radius ?? 8)),
      uDir: direcao,
      ...areaUniforms(v),
    }),
    fragment: corpo,
  };
}

export const blur: Effect = {
  meta: { id: 'blur', name: 'Blur', defaultScope: 'artwork' },
  controls: [
    { key: 'radius', label: 'Radius', type: 'slider', min: 0, max: 40, step: 1, default: 8, unit: 'px' },
    ...AREA_CONTROLS,
  ],
  shader: passe([1, 0]),
  passes: [passe([0, 1])],
};
