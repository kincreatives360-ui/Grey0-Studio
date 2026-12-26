import { DoubleSide, ShaderMaterial, Vector2, Vector3, type Texture } from 'three';

const GREY0_UNWOVEN_VERTEX_SHADER = /* glsl */ `
  attribute float aThread;
  attribute float aRim;

  uniform float uTime;
  uniform float uHalfWidth;
  uniform float uZone;
  uniform float uStrength;
  uniform float uWobble;
  uniform float uSeed;
  uniform float uPxToWorld;

  varying vec2 vUv;
  varying float vTear;
  varying float vRim;
  varying float vRandom;

  float hash(float n) {
    return fract(sin(n * 127.1 + 311.7) * 43758.5453);
  }

  void main() {
    vUv = uv;
    vRim = aRim;
    vec4 world = modelMatrix * vec4(position, 1.0);
    float x = world.x;

    float left = 1.0 - smoothstep(-uHalfWidth, -uHalfWidth + uZone, x);
    float right = smoothstep(uHalfWidth - uZone, uHalfWidth, x);
    float tear = max(left, right) * uStrength;

    float direction = x < 0.0 ? -1.0 : 1.0;
    float randomA = hash(aThread + uSeed * 57.0);
    float randomB = hash(aThread * 3.7 + uSeed * 91.0);
    vRandom = randomA;

    float t = pow(tear, 1.4);
    float run = t * (60.0 + randomA * 420.0) * uPxToWorld;
    run *= 0.85 + 0.15 * sin(uTime * (1.0 + randomB * 2.0) + randomA * 6.2831);
    world.x += direction * run;
    world.y += (randomA - 0.5) * 170.0 * t * t * uPxToWorld;
    world.y += sin((world.x / max(uPxToWorld, 1e-5)) * 0.02 + uTime * (1.6 + randomA * 2.2) + randomA * 6.2831)
               * (5.0 + 13.0 * randomA) * t * uWobble * uPxToWorld;

    vTear = tear;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const GREY0_UNWOVEN_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D uMap;
  uniform vec2 uCardSize;
  uniform float uRadius;
  uniform float uImageAspect;
  uniform float uBleach;
  uniform vec3 uBgColor;
  uniform float uOpacity;
  uniform float uFlipY;

  varying vec2 vUv;
  varying float vTear;
  varying float vRim;
  varying float vRandom;

  float sdRoundBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  void main() {
    float tear = vTear;
    float rim = abs(vRim);

    float coreWidth = mix(0.8, 0.16 + vRandom * 0.12, smoothstep(0.0, 0.85, tear));
    float threadAlpha = 1.0 - smoothstep(coreWidth - 0.10, coreWidth + 0.06, rim);
    threadAlpha = mix(1.0, threadAlpha, smoothstep(0.03, 0.30, tear));

    vec2 p = (vUv - 0.5) * uCardSize;
    float cardAlpha = 1.0 - smoothstep(-1.5, 0.5, sdRoundBox(p, uCardSize * 0.5, uRadius));
    float fade = 1.0 - smoothstep(0.75, 1.0, tear) * 0.65;
    float alpha = cardAlpha * threadAlpha * fade * uOpacity;

    if (alpha < 0.003) discard;

    float cardAspect = uCardSize.x / max(uCardSize.y, 1.0);
    float imgAspect = max(uImageAspect, 0.001);
    vec2 scale = cardAspect > imgAspect
      ? vec2(1.0, imgAspect / cardAspect)
      : vec2(cardAspect / imgAspect, 1.0);
    vec2 imgUv = (vUv - 0.5) * scale + 0.5;
    if (uFlipY > 0.5) imgUv.y = 1.0 - imgUv.y;
    vec3 color = texture2D(uMap, imgUv).rgb;

    color *= 1.0 - tear * 0.4 * rim * rim;
    color += tear * 0.18 * (1.0 - smoothstep(0.0, 0.45, rim));
    color = mix(color, uBgColor, smoothstep(0.55, 1.0, tear) * uBleach);

    gl_FragColor = vec4(color, alpha);
  }
`;

export function createGrey0UnwovenMaterial(texture: Texture, cardWidthPx = 330, cardHeightPx = 440): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uMap: { value: texture },
      uTime: { value: 0 },
      uHalfWidth: { value: 0.75 },
      uZone: { value: 0.2 },
      uStrength: { value: 1 },
      uWobble: { value: 1 },
      uSeed: { value: 0.731 },
      uPxToWorld: { value: 2 / 1080 },
      uCardSize: { value: new Vector2(cardWidthPx, cardHeightPx) },
      uRadius: { value: 18 },
      uImageAspect: { value: 0.8 },
      uBleach: { value: 0.8 },
      uBgColor: { value: new Vector3(1, 1, 1) },
      uOpacity: { value: 1 },
      uFlipY: { value: texture.flipY ? 0 : 1 },
    },
    vertexShader: GREY0_UNWOVEN_VERTEX_SHADER,
    fragmentShader: GREY0_UNWOVEN_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    toneMapped: false,
  });
}
