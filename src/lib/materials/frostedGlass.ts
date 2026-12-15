import type { CardMaterialDef } from './types';
import { CARD_MAT_COMMON_VERT, CARD_MAT_UNIFORMS_GLSL, CARD_MAT_HELPERS_GLSL } from './shaderUtils';

export const frostedGlassMaterial: CardMaterialDef = {
  id: 'frosted-glass',
  label: 'Frosted / Fluted Glass',
  group: 'Optical',
  needsSubdivision: false,
  vertexShader: CARD_MAT_COMMON_VERT,
  fragmentShader: /* glsl */ `
    ${CARD_MAT_UNIFORMS_GLSL}
    ${CARD_MAT_HELPERS_GLSL}

    void main() {
      vec3 N = cmViewNormal();
      vec3 V = normalize(vViewPos);
      float flutes = mix(10.0, 34.0, uScale);
      float ridgePhase = vUv.x * flutes * 6.2831853;
      float ridgeSlope = cos(ridgePhase);
      float frost = (cmNoise(vUv * 180.0) - 0.5) * 0.012 * uIntensity;
      vec2 refractUv = vUv + vec2(sin(ridgePhase) * 0.014 * uIntensity + frost, frost * 0.6);

      float disp = 0.0045 * uIntensity;
      vec3 base;
      base.r = cmSampleBase(refractUv + vec2(disp, 0.0)).r;
      base.g = cmSampleBase(refractUv).g;
      base.b = cmSampleBase(refractUv - vec2(disp, 0.0)).b;
      float alpha = cmSampleBase(vUv).a;

      vec3 ridgeN = normalize(N + vec3(ridgeSlope * 0.32 * uIntensity, 0.0, 0.0));
      vec3 L = normalize(vec3(0.45, 0.65, 0.78));
      vec3 H = normalize(L + V);
      float spec = pow(max(dot(ridgeN, H), 0.0), 42.0) * 0.55 * uIntensity;
      float fresnel = pow(1.0 - max(dot(ridgeN, V), 0.0), 3.0) * 0.35 * uIntensity;
      vec3 milky = mix(base, mix(base, vec3(0.92, 0.96, 1.0), 0.22), uIntensity * 0.6);
      vec3 col = milky + vec3(0.92, 0.97, 1.0) * (spec + fresnel);

      gl_FragColor = cmFinalize(col, alpha, vUv);
    }
  `,
};
