import type { Effect } from '@/lib/types';

// Depth of Field: optical defocus blur simulating lens aperture & focal depth.
export const depthOfField: Effect = {
  meta: { id: 'dof', name: 'Depth of Field' },
  controls: [
    { key: 'amount', label: 'Blur Intensity', type: 'slider', min: 0, max: 100, step: 1, default: 35, unit: '%' },
    { key: 'focusDist', label: 'Focus Distance', type: 'slider', min: 0, max: 100, step: 1, default: 50, unit: '%' },
    { key: 'aperture', label: 'Aperture (Bokeh)', type: 'slider', min: 1, max: 100, step: 1, default: 40, unit: '%' },
  ],
  shader: {
    uniformTypes: { uAmount: 'float', uFocusDist: 'float', uAperture: 'float' },
    uniforms: (v) => ({
      uAmount: Math.max(0, Math.min(100, Number(v.amount ?? 35))) / 100,
      uFocusDist: Math.max(0, Math.min(100, Number(v.focusDist ?? 50))) / 100,
      uAperture: Math.max(0.01, Math.min(100, Number(v.aperture ?? 40))) / 100,
    }),
    fragment: `
vec4 fxMain(vec2 p) {
  vec2 uv = p / uResolution;
  vec4 centerCol = fxSample(p);
  float blurStrength = uAmount * uAperture;
  if (blurStrength < 0.001) return centerCol;

  float distFromFocus = abs(uv.y - uFocusDist);
  float coc = smoothstep(0.02, 0.45, distFromFocus) * blurStrength * 0.025;

  if (coc < 0.0001) return centerCol;

  vec4 acc = centerCol;
  float totalWeight = 1.0;

  const float SAMPLES = 12.0;
  for (float i = 0.0; i < SAMPLES; i += 1.0) {
    float angle = i * 2.0943951;
    float r = (i + 1.0) / SAMPLES;
    vec2 offset = vec2(cos(angle), sin(angle)) * coc * r * uResolution;
    vec4 s = fxSample(p + offset);
    float lum = dot(s.rgb, vec3(0.299, 0.587, 0.114));
    float weight = 1.0 + pow(lum, 2.5) * 1.5;
    acc += s * weight;
    totalWeight += weight;
  }

  return vec4(acc.rgb / totalWeight, centerCol.a);
}`,
  },
};
