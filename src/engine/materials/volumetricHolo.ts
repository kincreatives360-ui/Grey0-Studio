import {
  Color,
  DoubleSide,
  GLSL3,
  ShaderMaterial,
  type Side,
  type Texture,
  type Data3DTexture,
  Vector3,
} from 'three';

export const GREY0_VOLUMETRIC_KINDS = [
  'grey0-volumetric-prism',
  'grey0-volumetric-nebula',
  'grey0-volumetric-sparkle',
  'grey0-volumetric-shatter',
  'grey0-volumetric-volume',
  'grey0-volumetric-vortex',
  'grey0-volumetric-emboss',
] as const;

export type Grey0VolumetricKind = (typeof GREY0_VOLUMETRIC_KINDS)[number];

const MODE_INDEX: Record<Grey0VolumetricKind, number> = {
  'grey0-volumetric-prism': 0,
  'grey0-volumetric-nebula': 1,
  'grey0-volumetric-sparkle': 2,
  'grey0-volumetric-shatter': 3,
  'grey0-volumetric-volume': 4,
  'grey0-volumetric-vortex': 5,
  'grey0-volumetric-emboss': 6,
};

export interface Grey0VolumetricParameters {
  volume?: Data3DTexture | null;
  bumpMap?: Texture | null;
  stickerMap?: Texture | null;
  embossMap?: Texture | null;
  map?: Texture | null;
  tint?: string;
  timeSec?: number;
  intensity?: number;
  bumpStrength?: number;
  bumpTiling?: number;
  embossPitch?: number;
  embossDepth?: number;
  prismPitch?: number;
  opacity?: number;
  stickerBounds?: [number, number, number, number];
  volumeScale?: [number, number, number];
  [key: string]: unknown;
}

const GREY0_VOLUMETRIC_VERTEX_SHADER = `
  out vec2 vUv;
  out vec3 vLocalPos;
  out vec3 vLocalCam;
  out vec3 vWorldNormal;
  out vec3 vViewDir;

  void main() {
    vUv = uv;
    vLocalPos = position;
    vLocalCam = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const GREY0_VOLUMETRIC_FRAGMENT_SHADER = `
  precision highp float;
  precision highp sampler3D;

  uniform sampler3D uGrey0Volume;
  uniform sampler2D uGrey0BumpMap;
  uniform sampler2D uGrey0StickerMap;
  uniform sampler2D uGrey0EmbossMap;
  uniform sampler2D uGrey0Map;
  uniform float uGrey0HasVolume;
  uniform float uGrey0HasBump;
  uniform float uGrey0HasSticker;
  uniform float uGrey0HasEmboss;
  uniform float uGrey0HasMap;
  uniform int uGrey0VolMode;
  uniform float uGrey0Time;
  uniform float uGrey0Intensity;
  uniform float uGrey0BumpStrength;
  uniform float uGrey0BumpTiling;
  uniform float uGrey0EmbossPitch;
  uniform float uGrey0EmbossDepth;
  uniform float uGrey0PrismPitch;
  uniform float uGrey0Opacity;
  uniform vec4 uGrey0StickerBounds;
  uniform vec3 uGrey0Tint;
  uniform vec3 uGrey0VolumeBounds;

  in vec2 vUv;
  in vec3 vLocalPos;
  in vec3 vLocalCam;
  in vec3 vWorldNormal;
  in vec3 vViewDir;
  out vec4 outColor;

  vec3 grey0Spectral(float t) {
    return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
  }

  float grey0SampleSdf(vec3 p) {
    vec3 uvw = p / max(uGrey0VolumeBounds, vec3(0.05)) + 0.5;
    if (any(lessThan(uvw, vec3(0.0))) || any(greaterThan(uvw, vec3(1.0)))) {
      return 0.5;
    }
    if (uGrey0HasVolume > 0.5) {
      return texture(uGrey0Volume, uvw).r;
    }
    return length(p) - 0.32;
  }

  vec3 grey0SdfNormal(vec3 p) {
    float e = 0.015;
    return normalize(vec3(
      grey0SampleSdf(p + vec3(e, 0.0, 0.0)) - grey0SampleSdf(p - vec3(e, 0.0, 0.0)),
      grey0SampleSdf(p + vec3(0.0, e, 0.0)) - grey0SampleSdf(p - vec3(0.0, e, 0.0)),
      grey0SampleSdf(p + vec3(0.0, 0.0, e)) - grey0SampleSdf(p - vec3(0.0, 0.0, e))
    ));
  }

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(vViewDir);
    if (uGrey0HasBump > 0.5) {
      vec2 buv = fract(vUv * uGrey0BumpTiling);
      float e = 0.006;
      float h0 = texture(uGrey0BumpMap, buv).r;
      float hx = texture(uGrey0BumpMap, fract(buv + vec2(e, 0.0))).r;
      float hy = texture(uGrey0BumpMap, fract(buv + vec2(0.0, e))).r;
      vec3 bumpPerturb = vec3((h0 - hx), (h0 - hy), 0.0) * (uGrey0BumpStrength * 28.0);
      N = normalize(N + bumpPerturb);
    }
    float embossRelief = 0.0;
    if (uGrey0HasEmboss > 0.5) {
      float e = 0.006;
      float e0 = texture(uGrey0EmbossMap, vUv).r;
      float ex = texture(uGrey0EmbossMap, vUv + vec2(e, 0.0)).r;
      float ey = texture(uGrey0EmbossMap, vUv + vec2(0.0, e)).r;
      N = normalize(N + vec3((e0 - ex), (e0 - ey), 0.0) * (uGrey0EmbossDepth * 24.0));
      embossRelief = e0 * uGrey0EmbossDepth;
    }

    vec3 ro = vLocalPos;
    vec3 rd = normalize(vLocalPos - vLocalCam);
    float hitT = -1.0;
    float accum = 0.0;
    float t = 0.0;
    for (int i = 0; i < 36; i++) {
      vec3 p = ro + rd * t;
      float d = grey0SampleSdf(p);
      accum += exp(-abs(d) * 18.0) * 0.045;
      if (d < 0.004 && hitT < 0.0) {
        hitT = t;
      }
      t += max(0.015, abs(d) * 0.65);
      if (t > 1.6) break;
    }

    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.4);
    float keyLight = max(0.1, dot(N, normalize(vec3(0.45, 0.55, 0.7))));
    float viewPhase = dot(N, V) * 2.2 + dot(vUv - 0.5, vec2(1.4, 0.9)) + uGrey0Time * 0.35;
    vec3 baseCol = uGrey0HasMap > 0.5 ? texture(uGrey0Map, vUv).rgb : vec3(0.08, 0.1, 0.14);
    vec3 volNorm = hitT >= 0.0 ? grey0SdfNormal(ro + rd * hitT) : N;
    float volShade = hitT >= 0.0 ? max(0.15, dot(volNorm, normalize(vec3(0.4, 0.7, 0.9)))) : 0.0;

    vec3 spectral = vec3(0.0);
    if (uGrey0VolMode == 0) {
      // Prism: diffraction grating + volumetric core
      float grating = sin((vUv.x * 0.8 + vUv.y * 0.6) * uGrey0PrismPitch * 0.02 + fresnel * 6.0);
      spectral = grey0Spectral(viewPhase + grating * 0.25) * (0.45 + fresnel * 0.7 + volShade * 0.55) * (0.65 + 0.55 * keyLight);
    } else if (uGrey0VolMode == 1) {
      // Nebula: layered volumetric glow
      spectral = mix(vec3(0.18, 0.32, 0.95), vec3(0.95, 0.28, 0.72), fract(viewPhase)) * (accum * 2.4 + volShade * 0.75 + fresnel * 0.5);
    } else if (uGrey0VolMode == 2) {
      // Sparkle: high-frequency micro-flakes
      float cell = fract(sin(dot(floor(vUv * 90.0), vec2(12.9898, 78.233))) * 43758.5453);
      float glint = step(0.86, cell) * pow(max(0.0, sin(cell * 40.0 + dot(N, V) * 14.0)), 4.0);
      spectral = grey0Spectral(cell + viewPhase) * (glint * 1.8 + volShade * 0.4 + fresnel * 0.35);
    } else if (uGrey0VolMode == 3) {
      // Shatter: faceted Voronoi-like planes
      float facet = fract(sin(dot(floor(vUv * 12.0 + volNorm.xy * 2.0), vec2(27.1, 61.7))) * 9137.3);
      spectral = grey0Spectral(facet + viewPhase * 0.7) * (0.35 + volShade * 0.7 + fresnel * 0.5);
    } else if (uGrey0VolMode == 4) {
      // Volume: pure SDF iso-surface + internal scatter
      spectral = uGrey0Tint * (volShade * 0.9 + accum * 1.6) + grey0Spectral(viewPhase) * fresnel * 0.45;
    } else if (uGrey0VolMode == 5) {
      // Vortex: radial twist
      vec2 c = vUv - 0.5;
      float swirl = atan(c.y, c.x) * 0.318 + length(c) * 4.0 - uGrey0Time * 0.5;
      spectral = grey0Spectral(swirl + fresnel * 0.5) * (0.4 + volShade * 0.65 + accum);
    } else {
      // Emboss: relief contour lines + metallic rim
      float lines = 0.5 + 0.5 * sin((vUv.y + volNorm.x * 0.15) * (40.0 + uGrey0EmbossPitch * 80.0));
      spectral = mix(uGrey0Tint * 0.6, grey0Spectral(viewPhase), 0.45 + lines * 0.35) * (0.45 + volShade * 0.75 + fresnel * 0.6);
    }

    vec3 finalCol = mix(baseCol, baseCol * 0.35 + spectral * uGrey0Tint, clamp(uGrey0Intensity, 0.0, 1.5));
    finalCol += vec3(0.18, 0.2, 0.24) * embossRelief;
    if (uGrey0HasSticker > 0.5) {
      vec2 suv = (vUv - uGrey0StickerBounds.xy) / max(uGrey0StickerBounds.zw, vec2(0.01));
      if (all(greaterThanEqual(suv, vec2(0.0))) && all(lessThanEqual(suv, vec2(1.0)))) {
        vec4 sticker = texture(uGrey0StickerMap, suv);
        finalCol = mix(finalCol, sticker.rgb, sticker.a);
      }
    }
    outColor = vec4(clamp(finalCol, 0.0, 1.0), clamp(uGrey0Opacity, 0.0, 1.0));
  }
`;

export function isGrey0VolumetricKind(kind: string): kind is Grey0VolumetricKind {
  return (GREY0_VOLUMETRIC_KINDS as readonly string[]).includes(kind);
}

export function createGrey0VolumetricHoloMaterial(
  kind: Grey0VolumetricKind,
  parameters: Grey0VolumetricParameters = {},
  side: Side = DoubleSide,
): ShaderMaterial {
  const opacity = Number(parameters.opacity ?? 1);
  return new ShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: GREY0_VOLUMETRIC_VERTEX_SHADER,
    fragmentShader: GREY0_VOLUMETRIC_FRAGMENT_SHADER,
    uniforms: {
      uGrey0Volume: { value: parameters.volume ?? null },
      uGrey0BumpMap: { value: parameters.bumpMap ?? null },
      uGrey0StickerMap: { value: parameters.stickerMap ?? null },
      uGrey0EmbossMap: { value: parameters.embossMap ?? null },
      uGrey0Map: { value: parameters.map ?? null },
      uGrey0HasVolume: { value: parameters.volume ? 1 : 0 },
      uGrey0HasBump: { value: parameters.bumpMap ? 1 : 0 },
      uGrey0HasSticker: { value: parameters.stickerMap ? 1 : 0 },
      uGrey0HasEmboss: { value: parameters.embossMap ? 1 : 0 },
      uGrey0HasMap: { value: parameters.map ? 1 : 0 },
      uGrey0VolMode: { value: MODE_INDEX[kind] ?? 0 },
      uGrey0Time: { value: Number(parameters.timeSec ?? 0) },
      uGrey0Intensity: { value: Number(parameters.intensity ?? 0.95) },
      uGrey0BumpStrength: { value: Number(parameters.bumpStrength ?? 0.35) },
      uGrey0BumpTiling: { value: Number(parameters.bumpTiling ?? 2.5) },
      uGrey0EmbossPitch: { value: Number(parameters.embossPitch ?? 0.25) },
      uGrey0EmbossDepth: { value: Number(parameters.embossDepth ?? 0.4) },
      uGrey0PrismPitch: { value: Number(parameters.prismPitch ?? 1200) },
      uGrey0Opacity: { value: opacity },
      uGrey0StickerBounds: { value: parameters.stickerBounds ?? [0.2, 0.2, 0.6, 0.6] },
      uGrey0Tint: { value: new Color(String(parameters.tint ?? '#ffffff')) },
      uGrey0VolumeBounds: { value: new Vector3(...(parameters.volumeScale ?? [1.1, 1.4, 0.45])) },
    },
    side,
    transparent: opacity < 0.999,
    depthTest: true,
    depthWrite: true,
    toneMapped: false,
  });
}
