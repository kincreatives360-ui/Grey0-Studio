import type { CardMaterialDef } from './types';
import { CARD_MAT_COMMON_VERT, CARD_MAT_UNIFORMS_GLSL, CARD_MAT_HELPERS_GLSL } from './shaderUtils';

export const risographPrintMaterial: CardMaterialDef = {
  id: 'risograph-print',
  label: 'Risograph Halftone',
  group: 'Tactile',
  needsSubdivision: false,
  vertexShader: CARD_MAT_COMMON_VERT,
  fragmentShader: /* glsl */ `
    ${CARD_MAT_UNIFORMS_GLSL}
    ${CARD_MAT_HELPERS_GLSL}

    float halftoneDot(vec2 uv, float freq, float angle, float lum) {
      float c = cos(angle);
      float s = sin(angle);
      vec2 rot = mat2(c, -s, s, c) * (uv * vec2(uAspect, 1.0)) * freq;
      vec2 cell = fract(rot) - 0.5;
      float r = sqrt(clamp(1.0 - lum, 0.0, 1.0)) * 0.56;
      return 1.0 - smoothstep(r - 0.08, r + 0.08, length(cell));
    }

    void main() {
      vec2 misreg = vec2(0.0022, -0.0016) * uIntensity;
      vec4 base = cmSampleBase(vUv);
      vec3 cShift;
      cShift.r = cmSampleBase(vUv + misreg).r;
      cShift.g = base.g;
      cShift.b = cmSampleBase(vUv - misreg).b;

      float freq = mix(42.0, 110.0, uScale);
      float dotC = halftoneDot(vUv, freq, 0.26, cShift.r);
      float dotM = halftoneDot(vUv, freq, 1.31, cShift.g);
      float dotY = halftoneDot(vUv, freq, 0.78, cShift.b);

      vec3 paper = vec3(0.96, 0.945, 0.91) + (cmNoise(vUv * 160.0) - 0.5) * 0.06;
      vec3 ink = vec3(
        1.0 - dotC * 0.86,
        1.0 - dotM * 0.86,
        1.0 - dotY * 0.86
      ) * paper;

      vec3 col = mix(base.rgb, ink, uIntensity * 0.85);
      gl_FragColor = cmFinalize(col, base.a, vUv);
    }
  `,
};
