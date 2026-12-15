import type { CardMaterialDef } from './types';
import { CARD_MAT_COMMON_VERT, CARD_MAT_UNIFORMS_GLSL, CARD_MAT_HELPERS_GLSL } from './shaderUtils';

export const lenticularPrintMaterial: CardMaterialDef = {
  id: 'lenticular-print',
  label: 'Lenticular Print',
  group: 'Optical',
  needsSubdivision: false,
  vertexShader: CARD_MAT_COMMON_VERT,
  fragmentShader: /* glsl */ `
    ${CARD_MAT_UNIFORMS_GLSL}
    ${CARD_MAT_HELPERS_GLSL}

    void main() {
      vec3 N = cmViewNormal();
      vec3 V = normalize(vViewPos);

      float lenses = mix(28.0, 84.0, uScale);
      float lensLocal = fract(vUv.x * lenses) - 0.5;
      float viewTilt = clamp(N.x * 1.4 + V.x * 0.6, -1.0, 1.0);
      float shift = (lensLocal * 0.016 + viewTilt * 0.022) * uIntensity;

      vec4 sampleA = cmSampleBase(vUv + vec2(shift, 0.0));
      vec4 sampleB = cmSampleBase(vUv - vec2(shift * 0.7, 0.0));
      float blend = smoothstep(-0.35, 0.35, sin(vUv.x * lenses * 6.2831853 + viewTilt * 3.14159));
      vec3 rgb = mix(sampleA.rgb, sampleB.rgb, blend * 0.55 * uIntensity);

      // Subtle glossy ridge specular along the cylindrical lenticules
      vec3 ridgeN = normalize(N + vec3(lensLocal * 0.65 * uIntensity, 0.0, 0.0));
      vec3 L = normalize(vec3(0.4, 0.55, 0.8));
      float spec = pow(max(dot(ridgeN, normalize(L + V)), 0.0), 48.0) * 0.45 * uIntensity;
      rgb += vec3(0.95, 0.98, 1.0) * spec;

      gl_FragColor = cmFinalize(rgb, sampleA.a, vUv);
    }
  `,
};
