import { GLSL3, ShaderMaterial, Vector2 } from 'three';

export const GREY0_LIQUID_GLASS_MATERIAL_ID = 'grey0-liquid-glass';

export const GREY0_LIQUID_GLASS_VERTEX_SHADER = `
  out vec2 vUv;
  out vec3 vNormal;
  out vec3 vViewDir;
  void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const GREY0_LIQUID_GLASS_FRAGMENT_SHADER = `
  precision highp float;
  uniform sampler2D uGrey0RefractionMap;
  uniform sampler2D uGrey0DepthTexture;
  uniform vec2 uGrey0Resolution;
  uniform float uGrey0TimeSec;
  uniform float uGrey0Ior;
  uniform float uGrey0Dispersion;
  uniform float uGrey0BlurLod;
  uniform float uGrey0Fresnel;
  in vec2 vUv;
  in vec3 vNormal;
  in vec3 vViewDir;
  out vec4 outColor;
  void main() {
    vec2 screenUv = gl_FragCoord.xy / max(uGrey0Resolution, vec2(1.0));
    vec2 centeredUv = vUv - vec2(0.5);
    float depth = texture(uGrey0DepthTexture, screenUv).r;
    float depthWeight = clamp(0.88 + (1.0 - depth) * 0.12, 0.88, 1.0);
    float iorScale = max(0.0, uGrey0Ior - 1.0) * 0.012;
    float lens = iorScale + 0.002 * sin(uGrey0TimeSec * 1.7 + vUv.y * 9.0);
    vec2 bend = centeredUv * lens * depthWeight;
    vec2 disp = vec2(0.0015 * uGrey0Dispersion, 0.0);
    vec3 refracted;
    refracted.r = textureLod(uGrey0RefractionMap, screenUv + bend * 1.12 + disp, uGrey0BlurLod).r;
    refracted.g = textureLod(uGrey0RefractionMap, screenUv + bend, uGrey0BlurLod).g;
    refracted.b = textureLod(uGrey0RefractionMap, screenUv + bend * 0.88 - disp, uGrey0BlurLod).b;
    float fresnel = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewDir)), 0.0), 3.0) * uGrey0Fresnel;
    vec3 tint = vec3(0.79, 0.91, 1.0);
    float edge = smoothstep(0.47, 0.19, length(centeredUv));
    float alpha = clamp(0.48 + edge * 0.22 + fresnel * 0.25, 0.0, 1.0);
    vec3 col = mix(refracted, refracted * tint + 0.12, 0.28) + vec3(0.88, 0.95, 1.0) * fresnel * 0.45;
    outColor = vec4(col, alpha);
  }
`;

export function createGrey0LiquidGlassMaterial(refractionTexture: unknown, depthTexture: unknown, width: number, height: number): ShaderMaterial {
  return new ShaderMaterial({
    glslVersion: GLSL3,
    uniforms: {
      uGrey0RefractionMap: { value: refractionTexture },
      uGrey0DepthTexture: { value: depthTexture },
      uGrey0Resolution: { value: new Vector2(width, height) },
      uGrey0TimeSec: { value: 0 },
      uGrey0Ior: { value: 1.45 },
      uGrey0Dispersion: { value: 1.0 },
      uGrey0BlurLod: { value: 1.5 },
      uGrey0Fresnel: { value: 1.0 },
    },
    vertexShader: GREY0_LIQUID_GLASS_VERTEX_SHADER,
    fragmentShader: GREY0_LIQUID_GLASS_FRAGMENT_SHADER,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
  });
}
