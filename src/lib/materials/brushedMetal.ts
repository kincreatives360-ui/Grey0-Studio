import type { CardMaterialDef } from './types';
import { CARD_MAT_COMMON_VERT, CARD_MAT_UNIFORMS_GLSL, CARD_MAT_HELPERS_GLSL } from './shaderUtils';

export const brushedMetalMaterial: CardMaterialDef = {
  id: 'brushed-metal',
  label: 'Brushed Metal',
  group: 'Optical',
  needsSubdivision: false,
  vertexShader: CARD_MAT_COMMON_VERT,
  fragmentShader: /* glsl */ `
    ${CARD_MAT_UNIFORMS_GLSL}
    ${CARD_MAT_HELPERS_GLSL}

    void main() {
      vec3 N = cmViewNormal();
      vec3 V = normalize(vViewPos);
      vec4 base = cmSampleBase(vUv);

      float streakFreq = mix(90.0, 260.0, uScale);
      float brush = cmNoise(vec2(vUv.x * 8.0, vUv.y * streakFreq));
      float micro = cmNoise(vec2(vUv.x * 24.0, vUv.y * streakFreq * 2.1));
      float groove = (brush * 0.7 + micro * 0.3) - 0.5;

      vec3 anisoN = normalize(N + vec3(0.0, groove * 0.24 * uIntensity, 0.0));
      vec3 L = normalize(vec3(0.42, 0.62, 0.78));
      vec3 H = normalize(L + V);
      // Anisotropic stretch along X axis
      float anisoBand = exp(-pow((H.y - 0.12) * 7.0, 2.0)) * max(dot(anisoN, L), 0.0);
      float spec = pow(max(dot(anisoN, H), 0.0), 36.0) * 0.45 + anisoBand * 0.55;
      float ndotv = clamp(dot(anisoN, V), 0.0, 1.0);
      float rim = pow(1.0 - ndotv, 2.5) * 0.3;

      vec3 metalTint = mix(vec3(0.76, 0.79, 0.84), base.rgb, uUseMap > 0.5 ? 0.78 : 0.65);
      vec3 col = metalTint * (0.86 + groove * 0.22 * uIntensity) + vec3(0.95, 0.97, 1.0) * (spec + rim) * uIntensity;

      gl_FragColor = cmFinalize(col, base.a, vUv);
    }
  `,
};
