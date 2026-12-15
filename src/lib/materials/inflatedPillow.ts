import type { CardMaterialDef } from './types';
import { CARD_MAT_UNIFORMS_GLSL, CARD_MAT_HELPERS_GLSL } from './shaderUtils';

export const inflatedPillowMaterial: CardMaterialDef = {
  id: 'inflated-pillow',
  label: 'Inflated Pillow',
  group: 'Tactile',
  needsSubdivision: true,
  vertexShader: /* glsl */ `
    uniform float uIntensity;
    uniform float uScale;
    varying vec2 vUv;
    varying vec3 vNormalView;
    varying vec3 vViewPos;

    float pillowHeight(vec2 uv) {
      vec2 edge = min(uv, 1.0 - uv) * 2.0;
      float d = min(edge.x, edge.y);
      float profile = sqrt(max(0.0, 1.0 - pow(1.0 - clamp(d, 0.0, 1.0), 2.2)));
      return profile * (0.11 + 0.08 * uScale) * uIntensity;
    }

    void main() {
      vUv = uv;
      float h = pillowHeight(uv);
      float eps = 0.015;
      float hx = pillowHeight(clamp(uv + vec2(eps, 0.0), 0.0, 1.0));
      float hy = pillowHeight(clamp(uv + vec2(0.0, eps), 0.0, 1.0));
      vec3 displaced = position + normal * h;
      vec3 localN = normalize(vec3((h - hx) / eps * 0.45, (h - hy) / eps * 0.45, 1.0));
      vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
      vViewPos = -mvPos.xyz;
      vNormalView = normalize(normalMatrix * localN);
      gl_Position = projectionMatrix * mvPos;
    }
  `,
  fragmentShader: /* glsl */ `
    ${CARD_MAT_UNIFORMS_GLSL}
    ${CARD_MAT_HELPERS_GLSL}

    void main() {
      vec3 N = cmViewNormal();
      vec3 V = normalize(vViewPos);
      vec4 base = cmSampleBase(vUv);

      vec3 L = normalize(vec3(0.4, 0.65, 0.8));
      float ndotl = max(dot(N, L), 0.0);
      float spec = pow(max(dot(N, normalize(L + V)), 0.0), 44.0) * 0.65;
      float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.4) * 0.28;

      // Soft seam darkening near the stitched perimeter
      vec2 edge = min(vUv, 1.0 - vUv);
      float seam = smoothstep(0.0, 0.075, min(edge.x, edge.y));
      float shade = mix(0.76, 1.06, ndotl * 0.55 + seam * 0.45);
      vec3 col = mix(base.rgb, base.rgb * shade, uIntensity * 0.8) + vec3(1.0) * (spec + fresnel) * uIntensity;

      gl_FragColor = cmFinalize(col, base.a, vUv);
    }
  `,
};
