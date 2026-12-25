import { ShaderMaterial, Vector2 } from 'three';

export const GREY0_LIQUID_GLASS_MATERIAL_ID = 'grey0-liquid-glass';

export const GREY0_LIQUID_GLASS_FRAGMENT_SHADER = `
  uniform sampler2D uGrey0RefractionMap;
  uniform sampler2D uGrey0DepthTexture;
  uniform vec2 uGrey0Resolution;
  uniform float uGrey0TimeSec;
  varying vec2 vUv;
  void main() {
    vec2 screenUv = gl_FragCoord.xy / uGrey0Resolution;
    vec2 centeredUv = vUv - vec2(0.5);
    float depth = texture2D(uGrey0DepthTexture, screenUv).r;
    float depthWeight = clamp(0.88 + (1.0 - depth) * 0.12, 0.88, 1.0);
    float lens = 0.004 + 0.002 * sin(uGrey0TimeSec * 1.7 + vUv.y * 9.0);
    vec2 bend = centeredUv * lens * depthWeight;
    vec3 refracted;
    refracted.r = texture2D(uGrey0RefractionMap, screenUv + bend * 1.12 + vec2(0.0015, 0.0)).r;
    refracted.g = texture2D(uGrey0RefractionMap, screenUv + bend).g;
    refracted.b = texture2D(uGrey0RefractionMap, screenUv + bend * 0.88 - vec2(0.0015, 0.0)).b;
    vec3 tint = vec3(0.79, 0.91, 1.0);
    float edge = smoothstep(0.47, 0.19, length(centeredUv));
    float alpha = 0.48 + edge * 0.22;
    gl_FragColor = vec4(mix(refracted, refracted * tint + 0.12, 0.28), alpha);
  }
`;

export function createGrey0LiquidGlassMaterial(refractionTexture: unknown, depthTexture: unknown, width: number, height: number): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uGrey0RefractionMap: { value: refractionTexture },
      uGrey0DepthTexture: { value: depthTexture },
      uGrey0Resolution: { value: new Vector2(width, height) },
      uGrey0TimeSec: { value: 0 },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: GREY0_LIQUID_GLASS_FRAGMENT_SHADER,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
  });
}
