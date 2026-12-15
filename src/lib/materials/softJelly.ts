import type { CardMaterialDef } from './types';
import { CARD_MAT_UNIFORMS_GLSL, CARD_MAT_HELPERS_GLSL } from './shaderUtils';

export const softJellyMaterial: CardMaterialDef = {
  id: 'soft-jelly',
  label: 'Soft Silicone',
  group: 'Tactile',
  needsSubdivision: true,
  vertexShader: /* glsl */ `
    uniform float uTime;
    uniform float uIntensity;
    uniform float uScale;
    varying vec2 vUv;
    varying vec3 vNormalView;
    varying vec3 vViewPos;

    void main() {
      vUv = uv;
      vec2 p = uv - 0.5;
      float r = length(p);
      float phase = uTime * 3.2 - r * mix(6.0, 14.0, uScale);
      float wobble = sin(phase) * exp(-r * 1.4) * 0.045 * uIntensity;
      float squash = cos(uTime * 3.2) * 0.025 * uIntensity;
      vec3 displaced = vec3(
        position.x * (1.0 + squash),
        position.y * (1.0 - squash),
        position.z + wobble
      );
      vec3 localN = normalize(vec3(-p.x * cos(phase) * 0.3 * uIntensity, -p.y * cos(phase) * 0.3 * uIntensity, 1.0));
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

      vec3 L = normalize(vec3(0.35, 0.72, 0.78));
      float spec = pow(max(dot(N, normalize(L + V)), 0.0), 64.0) * 0.75;
      float ndotv = clamp(dot(N, V), 0.0, 1.0);
      // Warm translucent silicone subsurface rim glow
      float sss = pow(1.0 - ndotv, 2.0) * 0.42;
      vec3 sssTint = mix(base.rgb, vec3(1.0, 0.92, 0.88), 0.38);

      vec3 col = base.rgb + sssTint * sss * uIntensity + vec3(1.0) * spec * uIntensity;
      gl_FragColor = cmFinalize(col, base.a, vUv);
    }
  `,
};
