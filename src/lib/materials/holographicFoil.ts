import type { CardMaterialDef } from './types';
import { CARD_MAT_COMMON_VERT, CARD_MAT_UNIFORMS_GLSL, CARD_MAT_HELPERS_GLSL } from './shaderUtils';

export const holographicFoilMaterial: CardMaterialDef = {
  id: 'holographic-foil',
  label: 'Holographic Foil',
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

      float ndotv = clamp(dot(N, V), 0.0, 1.0);
      float angleShift = (1.0 - ndotv) * 1.9 + dot(vUv - 0.5, vec2(0.85, 0.55)) * mix(1.2, 2.8, uScale);
      float flake = cmNoise(vUv * 120.0 + uTime * 0.15) * 0.18;
      vec3 rainbow = cmThinFilm(angleShift + uTime * 0.12 + flake);

      vec3 L1 = normalize(vec3(0.5, 0.65, 0.72));
      vec3 L2 = normalize(vec3(-0.55, -0.3, 0.75));
      float spec1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 28.0);
      float spec2 = pow(max(dot(N, normalize(L2 + V)), 0.0), 18.0);
      float fresnel = pow(1.0 - ndotv, 2.2);

      vec3 foilBase = mix(base.rgb, base.rgb * 0.55 + rainbow * 0.65, uIntensity * 0.55);
      vec3 highlight = rainbow * (spec1 * 0.85 + spec2 * 0.45 + fresnel * 0.55) * uIntensity;
      vec3 col = foilBase + highlight;

      gl_FragColor = cmFinalize(col, base.a, vUv);
    }
  `,
};
