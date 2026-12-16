import * as THREE from 'three';

let geometry: THREE.PlaneGeometry | undefined;

export function getClothPlaneGeometry(): THREE.PlaneGeometry {
  return geometry ??= new THREE.PlaneGeometry(1, 1, 24, 32);
}

export const CLOTH_VERTEX_SHADER = /* glsl */ `
uniform float uTime;
uniform float uSeed;
uniform float uWind;
uniform float uStiffness;
uniform float uCarryLag;
uniform float uDrape;
uniform float uFlutter;
uniform float uFold;
uniform vec2 uVelocity;

varying vec2 vUv;
varying vec3 vNormalView;
varying vec3 vViewPos;
varying vec3 vRestNormalView;

vec3 clothPoint(vec2 uv) {
  float h = fract(sin(uSeed * 78.233 + 1.7) * 43758.5453);
  float reach = mix(0.08, 0.16, h);
  float angle = uSeed * 2.39996;
  vec2 pin = vec2(0.5 + cos(angle) * reach, 0.5 + sin(angle) * reach);
  float distanceToPin = length(uv - pin);
  float free = clamp(smoothstep(0.05, 0.78, distanceToPin) / max(0.35, uStiffness), 0.0, 1.8);
  float x = uv.x - 0.5;
  float y = uv.y - 0.5;
  float gust = sin(x * 15.0 + uTime * 2.3 + uSeed) + sin(y * 18.0 - uTime * 1.7 + x * 6.0);
  float ripple = sin(uv.x * 9.0 + uTime * 3.1 + uSeed * 2.0) * 0.5 + cos(uv.y * 7.0 - uTime * 2.4 + uSeed) * 0.5;
  float lag = -(uVelocity.x * (uv.x - pin.x) + uVelocity.y * (uv.y - pin.y)) * 0.00018 * uCarryLag;
  float fall = sin((uv.x + uv.y) * 3.14159 + uTime * 0.7 + uSeed) * uDrape * 0.035;
  float z = (gust * 0.055 * uWind + ripple * 0.022 * uFlutter + lag + fall) * free;
  z += sin(uv.x * 6.28318 + uTime * 1.4 + uSeed) * uFold * 0.045 * free;
  vec2 side = uv - pin;
  vec2 drag = -side * abs(gust * 0.012 * uWind + lag * 0.3) * uCarryLag * free;
  return vec3(uv - 0.5 + drag, z);
}

void main() {
  vUv = uv;
  float e = 0.012;
  vec3 p = clothPoint(uv);
  vec3 pu = clothPoint(uv + vec2(e, 0.0));
  vec3 pv = clothPoint(uv + vec2(0.0, e));
  vec3 du = (modelViewMatrix * vec4(pu - p, 0.0)).xyz;
  vec3 dv = (modelViewMatrix * vec4(pv - p, 0.0)).xyz;
  vec3 tangentU = length(du) > 1e-6 ? normalize(du) : vec3(1.0, 0.0, 0.0);
  vec3 tangentV = length(dv) > 1e-6 ? normalize(dv) : vec3(0.0, 1.0, 0.0);
  vec3 nCross = cross(tangentU, tangentV);
  vNormalView = length(nCross) > 1e-6 ? normalize(nCross) : vec3(0.0, 0.0, 1.0);
  vRestNormalView = normalize((modelViewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vViewPos = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

export const CLOTH_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D uMap;
uniform mat3 uMapTransform;
uniform float uTime;
uniform float uWeave;
uniform float uSheen;
uniform float uGloss;
uniform float uRadius;
uniform float uOpacity;
uniform float uDim;
varying vec2 vUv;
varying vec3 vNormalView;
varying vec3 vViewPos;
varying vec3 vRestNormalView;

float sdRoundBox(vec2 p, vec2 b, float r) {
  r = min(r, min(b.x, b.y));
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  float d = sdRoundBox((vUv - 0.5), vec2(0.5), uRadius);
  float aa = max(fwidth(d), 0.0008);
  float edgeAlpha = 1.0 - smoothstep(-aa, aa, d);
  if (edgeAlpha <= 0.001) discard;
  vec2 uv = (uMapTransform * vec3(vUv, 1.0)).xy;
  vec4 tex = texture2D(uMap, clamp(uv, 0.001, 0.999));
  vec3 rgb = tex.rgb;
  bool back = !gl_FrontFacing;
  vec3 n0 = normalize(vNormalView);
  vec3 rest = normalize(vRestNormalView);
  if (back) {
    n0 = -n0;
    float luma = dot(rgb, vec3(0.3333));
    rgb = mix(rgb, vec3(luma), 0.45);
  }
  vec2 threads = vUv * 240.0;
  float grain = 1.0 - smoothstep(0.22, 0.5, max(fwidth(threads.x), fwidth(threads.y)));
  vec2 wave = threads * 6.2831853;
  vec2 tilt = vec2(sin(wave.x) * (0.5 + 0.5 * cos(wave.y)), sin(wave.y) * (0.5 + 0.5 * cos(wave.x)));
  float gap = 0.5 - 0.5 * cos(wave.x) * cos(wave.y);
  rgb *= 1.0 - 0.07 * grain * gap * clamp(uWeave / 0.16, 0.0, 2.0);
  vec3 dxV = -dFdx(vViewPos);
  vec3 dyV = -dFdy(vViewPos);
  vec3 tU = length(dxV) > 1e-6 ? normalize(dxV) : vec3(1.0, 0.0, 0.0);
  vec3 tV = length(dyV) > 1e-6 ? normalize(dyV) : vec3(0.0, 1.0, 0.0);
  vec3 n = normalize(n0 + (tU * tilt.x + tV * tilt.y) * uWeave * grain);
  vec3 lightDir = normalize(vec3(-0.42, 0.6, 0.68));
  float facing = clamp((dot(n, lightDir) + 0.45) / 1.45, 0.0, 1.0);
  float lying = max(0.05, (dot(rest, lightDir) + 0.45) / 1.45);
  float light = 0.34 + 0.66 * facing / lying;
  float over = max(light - 1.0, 0.0);
  rgb = rgb * min(light, 1.0) + (1.0 - rgb) * over * uGloss;
  vec3 toEye = normalize(vViewPos);
  float glance = pow(1.0 - abs(dot(n, toEye)), 2.5) - pow(1.0 - abs(dot(rest, toEye)), 2.5);
  rgb += (1.0 - rgb) * max(glance, 0.0) * uSheen * (back ? 0.4 : 1.0);
  rgb *= 1.0 - clamp(uDim, 0.0, 1.0);
  gl_FragColor = vec4(rgb, edgeAlpha * tex.a * uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
