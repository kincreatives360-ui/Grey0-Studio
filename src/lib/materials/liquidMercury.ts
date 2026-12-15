import type { CardMaterialDef } from './types';
import { CARD_MAT_UNIFORMS_GLSL, CARD_MAT_HELPERS_GLSL } from './shaderUtils';

export const liquidMercuryMaterial: CardMaterialDef = {
  id: 'liquid-mercury',
  label: 'Liquid Mercury',
  group: 'Tactile',
  needsSubdivision: true,
  vertexShader: /* glsl */ `
    uniform float uTime;
    uniform float uIntensity;
    uniform float uScale;
    varying vec2 vUv;
    varying vec3 vNormalView;
    varying vec3 vViewPos;

    float waveH(vec2 uv, float t, float freq) {
      return (sin(uv.x * freq + t * 2.2) * cos(uv.y * freq * 0.85 - t * 1.7)
            + 0.5 * sin((uv.x + uv.y) * freq * 1.4 - t * 2.8)) * 0.035 * uIntensity;
    }

    void main() {
      vUv = uv;
      float freq = mix(5.0, 12.0, uScale);
      float h = waveH(uv, uTime, freq);
      float eps = 0.02;
      float hx = waveH(uv + vec2(eps, 0.0), uTime, freq);
      float hy = waveH(uv + vec2(0.0, eps), uTime, freq);
      vec3 displaced = position + normal * h;
      vec3 localN = normalize(vec3((h - hx) / eps * 0.35, (h - hy) / eps * 0.35, 1.0));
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
      vec3 R = reflect(-V, N);

      vec2 distortUv = vUv + N.xy * 0.06 * uIntensity;
      vec4 base = cmSampleBase(distortUv);

      // Synthetic studio chrome horizon reflection
      float horizon = smoothstep(-0.2, 0.55, R.y);
      vec3 env = mix(vec3(0.14, 0.16, 0.22), vec3(0.92, 0.96, 1.0), horizon);
      env += vec3(1.0) * pow(max(dot(R, normalize(vec3(0.4, 0.7, 0.6))), 0.0), 28.0);
      float fresnel = mix(0.25, 0.95, pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.2));

      vec3 col = mix(base.rgb, mix(base.rgb * 0.45 + env * 0.65, env, fresnel * 0.72), uIntensity * 0.85);
      gl_FragColor = cmFinalize(col, base.a, vUv);
    }
  `,
};
