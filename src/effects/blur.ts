import type { Effect, EffectShader } from '@/lib/types';
import { AREA_CONTROLS, AREA_UNIFORM_TYPES, areaUniforms } from './area';

const TAPS = 16;

const corpo = `vec4 fxMain(vec2 p) {
  float raio = uRadius * fx_areaMask(p, uArea, uBand);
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
