import type { CardMaterialDef } from './types';
import { CARD_MAT_COMMON_VERT, CARD_MAT_UNIFORMS_GLSL, CARD_MAT_HELPERS_GLSL } from './shaderUtils';

export const metallicFoilMaterial: CardMaterialDef = {
  id: 'metallic-foil',
  label: 'Crinkled Foil',
  group: 'Tactile',
  needsSubdivision: false,
  vertexShader: CARD_MAT_COMMON_VERT,
  fragmentShader: /* glsl */ `
    ${CARD_MAT_UNIFORMS_GLSL}
    ${CARD_MAT_HELPERS_GLSL}

    float creaseField(vec2 uv, float freq) {
      vec2 p = uv * freq;
      float n1 = abs(cmNoise(p) - 0.5);
      float n2 = abs(cmNoise(p * 1.9 + vec2(9.2, 4.7)) - 0.5);
      return 1.0 - min(n1 * 2.0, n2 * 2.0);
    }

    void main() {
      vec3 N = cmViewNormal();
      vec3 V = normalize(vViewPos);
      vec4 base = cmSampleBase(vUv);

      float freq = mix(5.0, 14.0, uScale);
      float e = 0.008;
      float c0 = creaseField(vUv, freq);
      float cx = creaseField(vUv + vec2(e, 0.0), freq);
      float cy = creaseField(vUv + vec2(0.0, e), freq);
      vec3 crinkleN = normalize(N + vec3((c0 - cx) * 2.2, (c0 - cy) * 2.2, 0.0) * uIntensity);

      vec3 L1 = normalize(vec3(0.55, 0.65, 0.72));
      vec3 L2 = normalize(vec3(-0.6, -0.35, 0.72));
      float spec1 = pow(max(dot(crinkleN, normalize(L1 + V)), 0.0), 46.0);
      float spec2 = pow(max(dot(crinkleN, normalize(L2 + V)), 0.0), 28.0);
      float diffuse = 0.68 + 0.45 * max(dot(crinkleN, L1), 0.0);

      vec3 foilColor = mix(base.rgb, base.rgb * diffuse, uIntensity * 0.75);
      vec3 glint = mix(vec3(0.95, 0.96, 1.0), base.rgb + 0.35, 0.35) * (spec1 * 1.1 + spec2 * 0.55) * uIntensity;
      vec3 col = foilColor + glint;

      gl_FragColor = cmFinalize(col, base.a, vUv);
    }
  `,
};
