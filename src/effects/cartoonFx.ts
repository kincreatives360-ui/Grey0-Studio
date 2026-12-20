import type { Effect } from '@/lib/types';

export const cartoonFx: Effect = {
  meta: { id: 'cartoon', name: 'Cartoon Cel' },
  controls: [
    { key: 'levels', label: 'Color Bands', type: 'slider', min: 2, max: 12, step: 1, default: 5 },
    { key: 'edgeStrength', label: 'Ink Outlines', type: 'slider', min: 0, max: 100, step: 2, default: 65, unit: '%' },
    { key: 'saturation', label: 'Vibrance', type: 'slider', min: 50, max: 200, step: 5, default: 120, unit: '%' },
    { key: 'mix', label: 'Mix', type: 'slider', min: 0, max: 100, step: 1, default: 100, unit: '%' },
  ],
  shader: {
    uniformTypes: {
      uLevels: 'float',
      uEdge: 'float',
      uSat: 'float',
      uMix: 'float',
    },
    uniforms: (v) => ({
      uLevels: Math.max(2, Number(v.levels ?? 5)),
      uEdge: Math.max(0, Math.min(1, Number(v.edgeStrength ?? 65) / 100)),
      uSat: Math.max(0.5, Number(v.saturation ?? 120) / 100),
      uMix: Math.max(0, Math.min(1, Number(v.mix ?? 100) / 100)),
    }),
    fragment: `
      float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

      vec4 fxMain(vec2 p) {
        vec4 src = fxSample(p);
        float tl = luma(fxSample(p + vec2(-1.0, -1.0)).rgb);
        float tc = luma(fxSample(p + vec2(0.0, -1.0)).rgb);
        float tr = luma(fxSample(p + vec2(1.0, -1.0)).rgb);
        float ml = luma(fxSample(p + vec2(-1.0, 0.0)).rgb);
        float mr = luma(fxSample(p + vec2(1.0, 0.0)).rgb);
        float bl = luma(fxSample(p + vec2(-1.0, 1.0)).rgb);
        float bc = luma(fxSample(p + vec2(0.0, 1.0)).rgb);
        float br = luma(fxSample(p + vec2(1.0, 1.0)).rgb);
        float gx = -tl - 2.0 * ml - bl + tr + 2.0 * mr + br;
        float gy = -tl - 2.0 * tc - tr + bl + 2.0 * bc + br;
        float edge = smoothstep(0.14, 0.36, length(vec2(gx, gy)));

        vec3 q = floor(src.rgb * uLevels + 0.5) / uLevels;
        float ql = luma(q);
        q = clamp(mix(vec3(ql), q, uSat), 0.0, 1.0);
        vec3 inked = mix(q, vec3(0.03), edge * uEdge);
        return vec4(mix(src.rgb, inked, uMix), src.a);
      }
    `,
  },
};
