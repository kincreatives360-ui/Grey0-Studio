/**
 * Shared GLSL building blocks for all modular card materials.
 * Keeps every material file compact and avoids duplicating math/SDF/sampling code.
 */

export const CARD_MAT_COMMON_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;

  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const CARD_MAT_UNIFORMS_GLSL = /* glsl */ `
  uniform sampler2D uMap;
  uniform mat3 uMapTransform;
  uniform float uUseMap;
  uniform float uTime;
  uniform float uOpacity;
  uniform float uDim;
  uniform float uIntensity;
  uniform float uScale;
  uniform vec3 uTint;
  uniform float uCornerRadius;
  uniform float uAspect;
  uniform float uIsBackface;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
`;

export const CARD_MAT_HELPERS_GLSL = /* glsl */ `
  float cmHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float cmNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(cmHash(i), cmHash(i + vec2(1.0, 0.0)), u.x),
      mix(cmHash(i + vec2(0.0, 1.0)), cmHash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float cmFbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * cmNoise(p);
      p = p * 2.03 + vec2(17.1, 31.7);
      a *= 0.5;
    }
    return v;
  }

  vec3 cmThinFilm(float phase) {
    return 0.5 + 0.5 * cos(6.2831853 * (phase + vec3(0.0, 0.33, 0.67)));
  }

  vec4 cmSampleBase(vec2 uv) {
    if (uUseMap < 0.5) {
      return vec4(uTint, 1.0);
    }
    vec2 tuv = (uMapTransform * vec3(clamp(uv, 0.0, 1.0), 1.0)).xy;
    vec4 tex = texture2D(uMap, tuv);
    return vec4(tex.rgb, tex.a);
  }

  float cmCornerMask(vec2 uv) {
    if (uCornerRadius <= 0.0005) return 1.0;
    vec2 size = vec2(max(uAspect, 0.01), 1.0);
    vec2 p = (uv - 0.5) * size;
    float r = clamp(uCornerRadius, 0.0, 0.49) * min(size.x, size.y);
    vec2 q = abs(p) - (size * 0.5 - vec2(r));
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
    float aa = max(fwidth(d), 0.002);
    return 1.0 - smoothstep(-aa, aa, d);
  }

  vec3 cmViewNormal() {
    vec3 n = normalize(vNormalView);
    if (!gl_FrontFacing) n = -n;
    return n;
  }

  vec4 cmFinalize(vec3 rgb, float alpha, vec2 uv) {
    float mask = cmCornerMask(uv);
    float outAlpha = alpha * mask * uOpacity;
    if (outAlpha < 0.002) discard;
    float lit = 1.0 - clamp(uDim, 0.0, 1.0);
    return vec4(rgb * lit, outAlpha);
  }
`;
