import type { CardMaterialDef } from './types';
import { CARD_MAT_COMMON_VERT, CARD_MAT_UNIFORMS_GLSL, CARD_MAT_HELPERS_GLSL } from './shaderUtils';

export const matteCeramicMaterial: CardMaterialDef = {
  id: 'matte-ceramic',
  label: 'Matte Ceramic',
  group: 'Tactile',
  needsSubdivision: false,
  vertexShader: CARD_MAT_COMMON_VERT,
  fragmentShader: /* glsl */ `
    ${CARD_MAT_UNIFORMS_GLSL}
    ${CARD_MAT_HELPERS_GLSL}

    void main() {
      vec3 N = cmViewNormal();
      vec3 V = normalize(vViewPos);
      vec4 base = cmSampleBase(vUv);

      float poreScale = mix(55.0, 150.0, uScale);
      float pore = cmFbm(vUv * poreScale);
      float speck = cmNoise(vUv * poreScale * 2.4);
      vec3 bumpN = normalize(N + vec3((pore - 0.5) * 0.18, (speck - 0.5) * 0.18, 0.0) * uIntensity);

      // Soft Oren-Nayar-like chalky diffuse + warm subsurface rim
      vec3 L = normalize(vec3(0.45, 0.6, 0.78));
      float ndotl = max(dot(bumpN, L), 0.0);
      float ndotv = clamp(dot(bumpN, V), 0.0, 1.0);
      float diffuse = mix(1.0, 0.78 + 0.34 * pow(ndotl, 0.75), uIntensity * 0.75);
      float rim = pow(1.0 - ndotv, 2.6) * 0.18 * uIntensity;
      float grain = (pore - 0.5) * 0.11 * uIntensity;

      vec3 chalk = mix(base.rgb, base.rgb * 0.92 + vec3(0.06, 0.055, 0.05), uIntensity * 0.45);
      vec3 col = chalk * diffuse + vec3(grain) + vec3(0.98, 0.94, 0.89) * rim;

      gl_FragColor = cmFinalize(col, base.a, vUv);
    }
  `,
};
