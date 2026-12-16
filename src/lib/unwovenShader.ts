// GLSL shaders for Clément Grellier's Unwoven Ribbon Loom.
//
// Vertex stage:
// Identifies each ribbon's distance into the tear zone at the left and right screen borders.
// Ribbons escape horizontally at individual speeds (comb effect), loosen vertically,
// and flutter in traveling harmonic waves along their length.
//
// Fragment stage:
// Shrinks the visible core width of each ribbon to reveal physical optical gaps between threads.
// Adds edge rim shading, specular glints on the thread core, rounded-box SDF silhouette,
// and bleaching into the background.

export const UNWOVEN_VERTEX_SHADER = /* glsl */ `
  attribute float aThread;
  attribute float aRim;

  uniform float uTime;
  uniform float uHalfWidth;
  uniform float uZone;
  uniform float uStrength;
  uniform float uWobble;
  uniform float uSeed;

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

    // Determine how far into the tear zone this vertex has traveled
    float left  = 1.0 - smoothstep(-uHalfWidth, -uHalfWidth + uZone, x);
    float right = smoothstep(uHalfWidth - uZone, uHalfWidth, x);
    float tear  = max(left, right) * uStrength;

    // Direction points away from the screen center
    float direction = x < 0.0 ? -1.0 : 1.0;
    float randomA = hash(aThread + uSeed * 57.0);
    float randomB = hash(aThread * 3.7 + uSeed * 91.0);
    vRandom = randomA;

    // Non-linear tear response keeping cards coherent in the center
    float t = pow(tear, 1.4);

    // Each ribbon escapes at its own hashed velocity
    float run = t * (60.0 + randomA * 420.0);
    run *= 0.85 + 0.15 * sin(uTime * (1.0 + randomB * 2.0) + randomA * 6.2831);
    world.x += direction * run;

    // Vertical row drift
    world.y += (randomA - 0.5) * 170.0 * t * t;

    // Loose-thread flutter wave traveling down the ribbon
    world.y += sin(world.x * 0.02 + uTime * (1.6 + randomA * 2.2) + randomA * 6.2831)
               * (5.0 + 13.0 * randomA) * t * uWobble;

    vTear = tear;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

export const UNWOVEN_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D uMap;
  uniform vec2 uCardSize;
  uniform float uRadius;
  uniform float uImageAspect;
  uniform float uBleach;
  uniform vec3 uBgColor;
  uniform float uOpacity;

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
    float rim  = abs(vRim); // 0 at ribbon core, 1 at edge

    // Shrink the visible band inside each ribbon as tear progresses
    float coreWidth = mix(0.8, 0.16 + vRandom * 0.12, smoothstep(0.0, 0.85, tear));
    float threadAlpha = 1.0 - smoothstep(coreWidth - 0.10, coreWidth + 0.06, rim);
    threadAlpha = mix(1.0, threadAlpha, smoothstep(0.03, 0.30, tear));

    // Card rounded silhouette
    vec2 p = (vUv - 0.5) * uCardSize;
    float cardAlpha = 1.0 - smoothstep(-1.5, 0.5, sdRoundBox(p, uCardSize * 0.5, uRadius));
    float fade = 1.0 - smoothstep(0.75, 1.0, tear) * 0.65;
    float alpha = cardAlpha * threadAlpha * fade * uOpacity;

    if (alpha < 0.003) discard;

    // Cover-fit image to card
    float cardAspect = uCardSize.x / max(uCardSize.y, 1.0);
    float imgAspect = max(uImageAspect, 0.001);
    vec2 scale = cardAspect > imgAspect
      ? vec2(1.0, imgAspect / cardAspect)
      : vec2(cardAspect / imgAspect, 1.0);
    vec3 color = texture2D(uMap, (vUv - 0.5) * scale + 0.5).rgb;

    // Tactile ribbon depth: rim shading & core specular glint
    color *= 1.0 - tear * 0.4 * rim * rim;
    color += tear * 0.18 * (1.0 - smoothstep(0.0, 0.45, rim));

    // Bleach into background page color as threads unravel
    color = mix(color, uBgColor, smoothstep(0.55, 1.0, tear) * uBleach);

    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
