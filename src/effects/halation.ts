import type { Effect } from '@/lib/types';

export const halation: Effect = {
  meta: { id: 'halation', name: 'Film Halation' },
  controls: [
    { key: 'threshold', label: 'Threshold', type: 'slider', min: 20, max: 98, step: 1, default: 72, unit: '%' },
    { key: 'radius', label: 'Spread', type: 'slider', min: 2, max: 40, step: 1, default: 14, unit: 'px' },
    { key: 'intensity', label: 'Intensity', type: 'slider', min: 0, max: 200, step: 2, default: 75, unit: '%' },
    { key: 'tint', label: 'Halation Tint', type: 'color', default: '#ff3b1f' },
  ],
  shader: {
    uniformTypes: {
      uThresh: 'float',
      uRadius: 'float',
      uIntensity: 'float',
      uTint: 'vec3',
    },
    uniforms: (v) => {
      const hex = String(v.tint ?? '#ff3b1f').replace('#', '');
      const n = parseInt(hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex, 16) || 0xff3b1f;
      return {
        uThresh: Math.max(0.1, Math.min(0.98, Number(v.threshold ?? 72) / 100)),
        uRadius: Math.max(1, Number(v.radius ?? 14)),
        uIntensity: Math.max(0, Number(v.intensity ?? 75) / 100),
        uTint: [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255],
      };
    },
    fragment: `
      vec4 fxMain(vec2 p) {
        vec4 src = fxSample(p);
        vec3 accum = vec3(0.0);
        float wSum = 0.0;
        for (int i = 0; i < 12; i++) {
          float ang = float(i) * 0.52359877;
          vec2 dir = vec2(cos(ang), sin(ang)) * uRadius;
          vec3 s1 = fxSample(clamp(p + dir * 0.45, vec2(0.5), uResolution - vec2(0.5))).rgb;
          vec3 s2 = fxSample(clamp(p + dir, vec2(0.5), uResolution - vec2(0.5))).rgb;
          float l1 = max(0.0, dot(s1, vec3(0.299, 0.587, 0.114)) - uThresh) / max(0.05, 1.0 - uThresh);
          float l2 = max(0.0, dot(s2, vec3(0.299, 0.587, 0.114)) - uThresh) / max(0.05, 1.0 - uThresh);
          accum += (l1 * 0.65 + l2 * 0.35) * uTint;
          wSum += 1.0;
        }
        vec3 halo = (accum / max(1.0, wSum)) * uIntensity;
        vec3 outRgb = 1.0 - (1.0 - src.rgb) * (1.0 - clamp(halo, 0.0, 0.95));
        return vec4(outRgb, src.a);
      }
    `,
  },
};
