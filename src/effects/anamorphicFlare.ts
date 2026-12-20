import type { Effect } from '@/lib/types';

export const anamorphicFlare: Effect = {
  meta: { id: 'anamorphic-flare', name: 'Anamorphic Flare' },
  controls: [
    { key: 'threshold', label: 'Threshold', type: 'slider', min: 30, max: 98, step: 1, default: 76, unit: '%' },
    { key: 'streakWidth', label: 'Streak Length', type: 'slider', min: 10, max: 200, step: 2, default: 80, unit: 'px' },
    { key: 'intensity', label: 'Intensity', type: 'slider', min: 0, max: 200, step: 2, default: 85, unit: '%' },
    { key: 'tint', label: 'Flare Tint', type: 'color', default: '#58b4ff' },
  ],
  shader: {
    uniformTypes: {
      uThresh: 'float',
      uWidth: 'float',
      uIntensity: 'float',
      uTint: 'vec3',
    },
    uniforms: (v) => {
      const hex = String(v.tint ?? '#58b4ff').replace('#', '');
      const n = parseInt(hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex, 16) || 0x58b4ff;
      return {
        uThresh: Math.max(0.2, Math.min(0.98, Number(v.threshold ?? 76) / 100)),
        uWidth: Math.max(4, Number(v.streakWidth ?? 80)),
        uIntensity: Math.max(0, Number(v.intensity ?? 85) / 100),
        uTint: [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255],
      };
    },
    fragment: `
      vec4 fxMain(vec2 p) {
        vec4 src = fxSample(p);
        float streak = 0.0;
        for (int i = -6; i <= 6; i++) {
          float fi = float(i) / 6.0;
          vec3 s = fxSample(clamp(p + vec2(fi * uWidth, 0.0), vec2(0.5), uResolution - vec2(0.5))).rgb;
          float lum = dot(s, vec3(0.299, 0.587, 0.114));
          float hi = max(0.0, lum - uThresh) / max(0.05, 1.0 - uThresh);
          streak += hi * (1.0 - abs(fi) * 0.72);
        }
        vec3 flare = uTint * (streak / 7.5) * uIntensity;
        return vec4(clamp(src.rgb + flare, 0.0, 1.0), src.a);
      }
    `,
  },
};
