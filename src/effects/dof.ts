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

  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float angleJitter = ign * 6.2831853;

  vec4 acc = centerCol;
  float totalWeight = 1.0;

  const float SAMPLES = 24.0;
  const float GOLDEN_ANGLE = 2.39996323;
  for (float i = 0.0; i < SAMPLES; i += 1.0) {
    float angle = i * GOLDEN_ANGLE + angleJitter;
    float r = sqrt((i + 0.5 + ign * 0.5) / SAMPLES);
    vec2 offset = vec2(cos(angle), sin(angle)) * coc * r * uResolution;
    vec4 s = fxSample(p + offset);
    float lum = dot(s.rgb, vec3(0.299, 0.587, 0.114));
    float weight = 1.0 + smoothstep(0.55, 1.0, lum) * 1.5;
    acc += s * weight;
    totalWeight += weight;
  }

  vec4 blurred = vec4(acc.rgb / totalWeight, centerCol.a);
  float focusMix = smoothstep(0.0001, 0.002, coc);
  return mix(centerCol, blurred, focusMix);
}`,
  },
};
