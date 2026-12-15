import type { CardMaterialDef } from './types';
import { CARD_MAT_COMMON_VERT, CARD_MAT_UNIFORMS_GLSL, CARD_MAT_HELPERS_GLSL } from './shaderUtils';

export const acrylicSleeveMaterial: CardMaterialDef = {
  id: 'acrylic-sleeve',
  label: 'Acrylic Clearcoat',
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

      // Sweeping glossy clearcoat reflection band driven by view angle + time
      float diag = vUv.x * 0.75 + vUv.y * 0.55;
      float sweepPos = fract(uTime * 0.08 + N.x * 0.35 + N.y * 0.2);
      float sheenBand = smoothstep(0.18, 0.0, abs(diag - sweepPos * 1.45));
      float sharpBand = smoothstep(0.055, 0.0, abs(diag - sweepPos * 1.45 - 0.06));

      vec3 L = normalize(vec3(0.35, 0.7, 0.8));
      vec3 H = normalize(L + V);
      float clearcoat = pow(max(dot(N, H), 0.0), 72.0) * 0.8;

      // Subtle beveled acrylic edge highlight
      vec2 edgeDist = min(vUv, 1.0 - vUv);
      float bevel = 1.0 - smoothstep(0.0, mix(0.03, 0.07, uScale), min(edgeDist.x, edgeDist.y));
      float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.2);

      vec3 col = base.rgb
        + vec3(1.0) * (clearcoat + sheenBand * 0.22 + sharpBand * 0.35) * uIntensity
        + vec3(0.86, 0.94, 1.0) * (bevel * 0.32 + fresnel * 0.28) * uIntensity;

      gl_FragColor = cmFinalize(col, base.a, vUv);
    }
  `,
};
