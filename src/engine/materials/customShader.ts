import { CARD_MAT_HELPERS_GLSL, CARD_MAT_UNIFORMS_GLSL } from '../../lib/materials/shaderUtils';

export interface Grey0CustomShaderPreset {
  id: string;
  name: string;
  tint: string;
  roughness: number;
  metalness: number;
  iridescence: number;
  clearcoat: number;
  noiseScale: number;
  customGlsl?: string;
}

export const GREY0_DEFAULT_CUSTOM_GLSL = `// Optional GLSL override: modify 'col' using base, uv, N, V, uGrey0Time
float pulse = 0.5 + 0.5 * sin(uGrey0Time * 2.0 + uv.y * 6.2831);
col += vec3(0.08, 0.14, 0.24) * pulse * uGrey0Intensity;`;

export function buildGrey0CustomFragmentShader(preset: Grey0CustomShaderPreset): string {
  const extraGlsl = (preset.customGlsl ?? '').trim();
  return /* glsl */ `
    ${CARD_MAT_UNIFORMS_GLSL}
    ${CARD_MAT_HELPERS_GLSL}
    uniform float uRoughness;
    uniform float uMetalness;
    uniform float uIridescence;
    uniform float uClearcoat;
    uniform float uNoiseScale;

    void main() {
      vec3 N = cmViewNormal();
      vec3 V = normalize(vViewPos);
      vec2 uv = vUv;
      vec4 base = cmSampleBase(uv);

      float nVal = cmFbm(uv * mix(4.0, 48.0, uNoiseScale));
      vec3 bumpN = normalize(N + vec3((nVal - 0.5) * 0.22 * uNoiseScale, (nVal - 0.5) * 0.22 * uNoiseScale, 0.0));
      vec3 L = normalize(vec3(0.45, 0.65, 0.78));
      vec3 H = normalize(L + V);

      float ndotv = clamp(dot(bumpN, V), 0.0, 1.0);
      float specPow = mix(96.0, 6.0, clamp(uRoughness, 0.05, 1.0));
      float spec = pow(max(dot(bumpN, H), 0.0), specPow) * mix(0.35, 1.15, uMetalness);
      float fres = pow(1.0 - ndotv, 2.6);
      vec3 irid = cmThinFilm((1.0 - ndotv) * 1.8 + dot(uv, vec2(0.7, 0.5)) + uTime * 0.1);
      float coat = pow(max(dot(N, H), 0.0), 72.0) * uClearcoat * 0.85;

      vec3 tinted = mix(base.rgb, base.rgb * uTint, 0.35 * uIntensity);
      vec3 col = tinted
        + mix(vec3(1.0), uTint, uMetalness * 0.65) * spec * uIntensity
        + irid * (fres * 0.65 + spec * 0.4) * uIridescence * uIntensity
        + vec3(1.0) * coat * uIntensity;

      ${extraGlsl}

      gl_FragColor = cmFinalize(col, base.a, uv);
    }
  `;
}
