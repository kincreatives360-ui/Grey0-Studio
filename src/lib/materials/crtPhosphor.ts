import type { CardMaterialDef } from './types';
import { CARD_MAT_COMMON_VERT, CARD_MAT_UNIFORMS_GLSL, CARD_MAT_HELPERS_GLSL } from './shaderUtils';

export const crtPhosphorMaterial: CardMaterialDef = {
  id: 'crt-phosphor',
  label: 'CRT Phosphor Glass',
  group: 'Optical',
  needsSubdivision: false,
  vertexShader: CARD_MAT_COMMON_VERT,
  fragmentShader: /* glsl */ `
    ${CARD_MAT_UNIFORMS_GLSL}
    ${CARD_MAT_HELPERS_GLSL}

    void main() {
      vec3 N = cmViewNormal();
      vec3 V = normalize(vViewPos);

      // Subtle CRT barrel curvature
      vec2 centered = vUv * 2.0 - 1.0;
      vec2 barrelUv = vUv + centered * dot(centered, centered) * 0.045 * uIntensity;

      float chroma = 0.0035 * uIntensity;
      vec3 rgb;
      rgb.r = cmSampleBase(barrelUv + vec2(chroma, 0.0)).r;
      rgb.g = cmSampleBase(barrelUv).g;
      rgb.b = cmSampleBase(barrelUv - vec2(chroma, 0.0)).b;
      float alpha = cmSampleBase(vUv).a;

      // Scanlines + RGB subpixel triad
      float lines = mix(90.0, 220.0, uScale);
      float scan = 0.82 + 0.18 * sin(vUv.y * lines * 6.2831853 + uTime * 3.0);
      float triad = floor(mod(vUv.x * lines * 1.8, 3.0));
      vec3 mask = mix(
        vec3(1.0),
        vec3(triad < 0.5 ? 1.18 : 0.86, (triad >= 0.5 && triad < 1.5) ? 1.18 : 0.86, triad >= 1.5 ? 1.18 : 0.86),
        uIntensity * 0.65
      );
      float vig = 1.0 - dot(centered, centered) * 0.18 * uIntensity;

      // Curved glass tube highlight
      vec3 L = normalize(vec3(0.35, 0.72, 0.78));
      float spec = pow(max(dot(N, normalize(L + V)), 0.0), 32.0) * 0.22 * uIntensity;
      vec3 col = rgb * mix(1.0, scan, uIntensity * 0.85) * mask * vig + vec3(0.85, 0.95, 1.0) * spec;

      gl_FragColor = cmFinalize(col, alpha, vUv);
    }
  `,
};
