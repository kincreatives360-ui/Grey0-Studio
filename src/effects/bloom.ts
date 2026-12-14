import type { Effect } from '@/lib/types';
import { AREA_CONTROLS, AREA_UNIFORM_TYPES, areaUniforms } from './area';

const ANEIS = 4;
const DIRECOES = 8;

export const bloom: Effect = {
  meta: { id: 'bloom', name: 'Bloom', defaultScope: 'artwork' },
  controls: [
    { key: 'threshold', label: 'Threshold', type: 'slider', min: 0, max: 100, step: 1, default: 65, unit: '%' },
    { key: 'radius', label: 'Radius', type: 'slider', min: 1, max: 60, step: 1, default: 22, unit: 'px' },
    { key: 'intensity', label: 'Intensity', type: 'slider', min: 0, max: 200, step: 1, default: 70, unit: '%' },
    ...AREA_CONTROLS,
  ],
  shader: {
    uniformTypes: { uThreshold: 'float', uRadius: 'float', uIntensity: 'float', ...AREA_UNIFORM_TYPES },
    uniforms: (v) => ({
      uThreshold: Math.max(0, Math.min(1, Number(v.threshold ?? 65) / 100)),
      uRadius: Math.max(1, Number(v.radius ?? 22)),
      uIntensity: Math.max(0, Number(v.intensity ?? 70) / 100),
      ...areaUniforms(v),
    }),
    fragment: `vec3 fx_excedente(vec3 c) {
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float acima = max(0.0, luma - uThreshold);
  float k = acima / max(0.0001, 1.0 - uThreshold);
  return c * k;
}

vec4 fxMain(vec2 p) {
  vec4 base = fxSample(p);
  vec3 brilho = vec3(0.0);
  float peso = 0.0;
  for (int anel = 1; anel <= ${ANEIS}; anel++) {
    float r = (float(anel) / float(${ANEIS})) * uRadius;
    float sigma = max(0.0001, uRadius * 0.5);
    float w = exp(-(r * r) / (2.0 * sigma * sigma));
    for (int dir = 0; dir < ${DIRECOES}; dir++) {
      float a = (float(dir) + float(anel) * 0.5) * (6.2831853 / float(${DIRECOES}));
      vec2 off = vec2(cos(a), sin(a)) * r;
      brilho += fx_excedente(fxSample(p + off).rgb) * w;
      peso += w;
    }
  }
  brilho /= max(0.0001, peso);
  float area = fx_areaMask(p, uArea, uBand);
  return vec4(base.rgb + brilho * uIntensity * area, base.a);
}`,
  },
};
