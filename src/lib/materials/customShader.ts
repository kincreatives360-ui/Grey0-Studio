import * as THREE from 'three';
import { CARD_MAT_COMMON_VERT, CARD_MAT_HELPERS_GLSL, CARD_MAT_UNIFORMS_GLSL } from './shaderUtils';

export interface CustomMaterialPreset {
  id: string;
  name: string;
  tint: string;
  roughness: number;     // 0.05..1
  metalness: number;     // 0..1
  iridescence: number;   // 0..1
  clearcoat: number;     // 0..1
  noiseScale: number;    // 0..1
  customGlsl?: string;   // optional GLSL snippet returning vec3
}

const STORAGE_KEY = 'grey0-custom-materials-v1';

export const DEFAULT_CUSTOM_GLSL = `// Optional GLSL override: modify 'col' using base, uv, N, V, uTime
// Example: subtle animated rim pulse
float pulse = 0.5 + 0.5 * sin(uTime * 2.0 + uv.y * 6.2831);
col += vec3(0.08, 0.14, 0.24) * pulse * uIntensity;`;

export function listCustomMaterials(): CustomMaterialPreset[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomMaterial(preset: Omit<CustomMaterialPreset, 'id'> & { id?: string }): CustomMaterialPreset {
  const entry: CustomMaterialPreset = {
    ...preset,
    id: preset.id || `cmat_${Date.now().toString(36)}`,
  };
  const existing = listCustomMaterials().filter((m) => m.id !== entry.id);
  const next = [entry, ...existing].slice(0, 32);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  } catch { /* quota */ }
  return entry;
}

export function deleteCustomMaterial(id: string): CustomMaterialPreset[] {
  const next = listCustomMaterials().filter((m) => m.id !== id);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  } catch { /* quota */ }
  return next;
}

export function buildCustomFragmentShader(preset: CustomMaterialPreset): string {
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

export function createCustomShaderMaterial(preset: CustomMaterialPreset): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: CARD_MAT_COMMON_VERT,
    fragmentShader: buildCustomFragmentShader(preset),
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
    uniforms: {
      uMap: { value: null },
      uMapTransform: { value: new THREE.Matrix3() },
      uUseMap: { value: 1 },
      uTime: { value: 0 },
      uOpacity: { value: 1 },
      uDim: { value: 0 },
      uIntensity: { value: 0.8 },
      uScale: { value: 0.5 },
      uTint: { value: new THREE.Color(preset.tint || '#d8dde6') },
      uCornerRadius: { value: 0.04 },
      uAspect: { value: 0.8 },
      uIsBackface: { value: 0 },
      uRoughness: { value: preset.roughness },
      uMetalness: { value: preset.metalness },
      uIridescence: { value: preset.iridescence },
      uClearcoat: { value: preset.clearcoat },
      uNoiseScale: { value: preset.noiseScale },
    },
  });
}
