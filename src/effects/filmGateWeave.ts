import type { Effect } from '@/lib/types';

export const filmGateWeave: Effect = {
  meta: { id: 'film-gate-weave', name: 'Film Gate Weave' },
  controls: [
    { key: 'amount', label: 'Weave Amount', type: 'slider', min: 0, max: 30, step: 0.5, default: 6, unit: 'px' },
    { key: 'speed', label: 'Flicker Rate', type: 'slider', min: 0.2, max: 4, step: 0.1, default: 1.2, unit: '×' },
    { key: 'breathing', label: 'Exposure Breath', type: 'slider', min: 0, max: 25, step: 1, default: 8, unit: '%' },
  ],
  shader: {
    uniformTypes: {
      uAmount: 'float',
      uSpeed: 'float',
      uBreath: 'float',
    },
    uniforms: (v) => ({
      uAmount: Math.max(0, Number(v.amount ?? 6)),
      uSpeed: Math.max(0.1, Number(v.speed ?? 1.2)),
      uBreath: Math.max(0, Number(v.breathing ?? 8) / 100),
    }),
    fragment: `
      vec4 fxMain(vec2 p) {
        float t = floor((uTime * uSpeed) * 18.0) / 18.0;
        vec2 jitter = vec2(
          sin(t * 17.3 + 1.1) * 0.6 + cos(t * 7.1) * 0.4,
          cos(t * 13.7 + 2.4) * 0.6 + sin(t * 5.3) * 0.4
        ) * uAmount;
        vec4 c = fxSample(clamp(p + jitter, vec2(0.5), uResolution - vec2(0.5)));
        float flick = 1.0 + sin(t * 23.0) * uBreath * 0.5;
        return vec4(clamp(c.rgb * flick, 0.0, 1.0), c.a);
      }
    `,
  },
};
