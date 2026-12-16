import * as THREE from 'three';
import { clamp } from '@/lib/motion';

export function crumpleRoughness(texture: number): number {
  const t = clamp(texture, 0, 1);
  return t <= 0.5 ? 1 - 0.2 * t : 0.9 - 1.1 * (t - 0.5);
}

export function crumpleKeyIntensity(texture: number): number {
  return 4 * clamp(texture, 0, 1);
}

export function paperBackMaterialCode(materialId?: string): number {
  switch (materialId) {
    case 'holographic-foil': return 1;
    case 'brushed-metal': return 2;
    case 'metallic-foil': return 3;
    case 'frosted-glass': return 4;
    case 'matte-ceramic': return 5;
    case 'acrylic-sleeve': return 6;
    case 'liquid-mercury': return 7;
    default: return 0;
  }
}

const PAPER_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalWorld;
varying vec3 vViewDir;

void main() {
  vUv = uv;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vNormalWorld = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const PAPER_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D uMap;
uniform mat3 uMapTransform;
uniform sampler2D uMap2;
uniform mat3 uMap2Transform;
uniform float uHasMap2;
uniform float uSwap;
uniform float uPrintedBack;
uniform float uBackMat;
uniform float uTime;
uniform vec3 uBackface;
uniform vec3 uLightDir;
uniform float uKeyIntensity;
uniform float uRoughness;
uniform float uPaperLighting;
uniform float uPaperGain;
uniform float uRadius;
uniform float uSquircle;
uniform float uOpacity;
uniform float uDim;

varying vec2 vUv;
varying vec3 vNormalWorld;
varying vec3 vViewDir;

float sdRoundBox(vec2 p, vec2 b, float r) {
  r = min(r, min(b.x, b.y));
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float sdSquircleBox(vec2 p, vec2 b, float r) {
  r = min(r, min(b.x, b.y));
  vec2 d = abs(p) - b + r;
  vec2 q = max(d, 0.0);
  float n = 3.2;
  // Avoid pow(0.0, n) which is undefined in strict GLSL ES drivers (Safari/Metal/ANGLE)
  float len = (q.x > 0.0 || q.y > 0.0)
    ? pow(pow(q.x, n) + pow(q.y, n), 1.0 / n)
    : 0.0;
  return len + min(max(d.x, d.y), 0.0) - r;
}

void main() {
  vec2 centered = vUv - 0.5;
  float d = uSquircle > 0.5
    ? sdSquircleBox(centered, vec2(0.5), uRadius)
    : sdRoundBox(centered, vec2(0.5), uRadius);
  float aa = max(fwidth(d), 0.0008);
  float edgeAlpha = 1.0 - smoothstep(-aa, aa, d);
  if (edgeAlpha <= 0.001) discard;

  bool isBack = !gl_FrontFacing;
  vec2 sampleUv = isBack ? vec2(1.0 - vUv.x, vUv.y) : vUv;
  vec2 uv1 = (uMapTransform * vec3(sampleUv, 1.0)).xy;
  vec4 tex1 = texture2D(uMap, clamp(uv1, 0.001, 0.999));

  vec3 baseRgb = tex1.rgb;
  float baseAlpha = tex1.a;

  if (isBack) {
    if (uPrintedBack > 0.5) {
      baseRgb = mix(uBackface, tex1.rgb, tex1.a);
      baseAlpha = 1.0;
    } else {
      baseRgb = uBackface;
      baseAlpha = 1.0;
    }
  } else if (uHasMap2 > 0.5 && uSwap > 0.001) {
    vec2 uv2 = (uMap2Transform * vec3(vUv, 1.0)).xy;
    vec4 tex2 = texture2D(uMap2, clamp(uv2, 0.001, 0.999));
    baseRgb = mix(tex1.rgb, tex2.rgb, clamp(uSwap, 0.0, 1.0));
    baseAlpha = mix(tex1.a, tex2.a, clamp(uSwap, 0.0, 1.0));
  }

  vec3 n = normalize(vNormalWorld);
  if (isBack) n = -n;
  vec3 l = normalize(uLightDir);
  vec3 v = normalize(vViewDir);
  vec3 h = normalize(l + v);

  // Hemisphere (1.3) + key directional (4 * texture) + roughness-driven paper sheen
  float hemi = 0.65 + 0.35 * n.y;
  float ndl = max(dot(n, l), 0.0);
  float specPow = mix(6.0, 48.0, clamp(1.0 - uRoughness, 0.0, 1.0));
  float spec = pow(max(dot(n, h), 0.0), specPow) * (1.0 - uRoughness) * 0.22 * uKeyIntensity;
  vec3 lit = baseRgb * ((1.3 * hemi + uKeyIntensity * ndl) / 3.14159265) + vec3(spec);

  // MOVO irradiance-normalized paper shading: flat cards stay exact source color
  vec3 shaded = min(lit * uPaperGain, baseRgb);
  vec3 rgb = mix(baseRgb, shaded, clamp(uPaperLighting, 0.0, 1.0));

  // Optional reverse-side physical material finish (zero cost when uBackMat < 0.5)
  if (isBack && uBackMat > 0.5) {
    float ndotv = clamp(dot(n, v), 0.0, 1.0);
    float fres = pow(1.0 - ndotv, 2.4);
    float specBack = pow(max(dot(n, h), 0.0), 42.0);
    if (uBackMat < 1.5) {
      // Holographic foil
      vec3 irid = 0.5 + 0.5 * cos(6.2831853 * ((1.0 - ndotv) * 1.8 + dot(vUv, vec2(0.9, 0.6)) + uTime * 0.12 + vec3(0.0, 0.33, 0.67)));
      rgb = mix(rgb, rgb * 0.45 + irid * 0.72, 0.75) + irid * (specBack * 0.9 + fres * 0.5);
    } else if (uBackMat < 2.5) {
      // Brushed metal
      float streak = fract(sin(floor(vUv.y * 180.0) * 127.1) * 43758.5453);
      vec3 metal = mix(vec3(0.75, 0.78, 0.84), rgb, 0.55);
      rgb = metal * (0.85 + (streak - 0.5) * 0.18) + vec3(0.95, 0.97, 1.0) * (specBack * 0.85 + fres * 0.35);
    } else if (uBackMat < 3.5) {
      // Crinkled metallic foil
      rgb = rgb * (0.7 + 0.55 * ndl) + mix(vec3(1.0), rgb + 0.3, 0.3) * (specBack * 1.15 + fres * 0.45);
    } else if (uBackMat < 4.5) {
      // Frosted / fluted glass
      float flute = cos(vUv.x * 24.0 * 6.2831853) * 0.12;
      rgb = mix(rgb, vec3(0.9, 0.95, 1.0), 0.28) + vec3(0.92, 0.97, 1.0) * (specBack * 0.6 + fres * 0.45 + flute * 0.12);
    } else if (uBackMat < 5.5) {
      // Matte ceramic
      rgb = mix(rgb, rgb * 0.9 + vec3(0.06, 0.055, 0.05), 0.5) + vec3(0.98, 0.94, 0.88) * fres * 0.2;
    } else if (uBackMat < 6.5) {
      // Acrylic clearcoat
      rgb = rgb + vec3(1.0) * (pow(max(dot(n, h), 0.0), 72.0) * 0.85 + fres * 0.32);
    } else {
      // Liquid mercury chrome
      vec3 rDir = reflect(-v, n);
      vec3 env = mix(vec3(0.16, 0.18, 0.24), vec3(0.94, 0.97, 1.0), smoothstep(-0.2, 0.55, rDir.y));
      rgb = mix(rgb * 0.35 + env * 0.7, env, fres * 0.75) + vec3(1.0) * specBack * 0.9;
    }
  }

  rgb *= 1.0 - clamp(uDim, 0.0, 1.0);

  gl_FragColor = vec4(rgb, edgeAlpha * baseAlpha * uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createPaperMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: PAPER_VERTEX_SHADER,
    fragmentShader: PAPER_FRAGMENT_SHADER,
    uniforms: {
      uMap: { value: null },
      uMapTransform: { value: new THREE.Matrix3() },
      uMap2: { value: null },
      uMap2Transform: { value: new THREE.Matrix3() },
      uHasMap2: { value: 0 },
      uSwap: { value: 0 },
      uPrintedBack: { value: 1 },
      uBackMat: { value: 0 },
      uTime: { value: 0 },
      uBackface: { value: new THREE.Color('#ffffff') },
      uLightDir: { value: new THREE.Vector3(-0.35, 0.45, 0.82).normalize() },
      uKeyIntensity: { value: 1.4 },
      uRoughness: { value: 0.93 },
      uPaperLighting: { value: 0 },
      uPaperGain: { value: 1 },
      uRadius: { value: 0 },
      uSquircle: { value: 0 },
      uOpacity: { value: 1 },
      uDim: { value: 0 },
    },
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: true,
    depthTest: true,
    toneMapped: false,
  });
}
