import type { Effect } from '@/lib/types';

// Lens Distortion: square or circular magnifying lens with chromatic aberration
// (radial RGB split), edge feathering, glass rim highlight, and autonomous wandering.
//
// Based on Tomoyuki Nakata's Pointer Square Lens Distortion (Codrops / Three.js GLSL):
// - Inside the lens mask, radial barrel distortion magnifies the image toward center
//   and converges smoothly to undistorted space at the perimeter (no edge tearing).
// - Chromatic aberration (RGB shift) radiates outward, intensifying toward the lens edge.
// - Autonomous harmonic motion ensures organic, smooth, and seamless wandering across
//   the canvas without requiring mouse hover, guaranteeing optimal video/GIF exports.
// - Supports both 'square' and 'circle' mask geometries with adjustable edge feathering.
export const lensDistortion: Effect = {
  meta: { id: 'lens-distortion', name: 'Lens Distortion' },
  controls: [
    {
      key: 'shape',
      label: 'Mask Shape',
      type: 'pills',
      options: ['square', 'circle'],
      default: 'square',
    },
    {
      key: 'movement',
      label: 'Movement',
      type: 'pills',
      options: ['wander', 'pulse', 'fixed'],
      default: 'wander',
    },
    {
      key: 'size',
      label: 'Lens Size',
      type: 'slider',
      min: 120,
      max: 900,
      step: 10,
      default: 440,
      unit: 'px',
    },
    {
      key: 'distortion',
      label: 'Distortion',
      type: 'slider',
      min: -1.0,
      max: 2.0,
      step: 0.05,
      default: 0.7,
    },
    {
      key: 'rgbShift',
      label: 'RGB Shift',
      type: 'slider',
      min: 0,
      max: 40,
      step: 0.5,
      default: 10,
      unit: 'px',
    },
    {
      key: 'speed',
      label: 'Speed',
      type: 'slider',
      min: 0.1,
      max: 4.0,
      step: 0.1,
      default: 1.0,
    },
    {
      key: 'feather',
      label: 'Edge Feather',
      type: 'slider',
      min: 0,
      max: 60,
      step: 1,
      default: 8,
      unit: 'px',
    },
    {
      key: 'rim',
      label: 'Glass Rim',
      type: 'slider',
      min: 0,
      max: 100,
      step: 1,
      default: 35,
      unit: '%',
    },
    {
      key: 'seed',
      label: 'Wander Seed',
      type: 'slider',
      min: 1,
      max: 10,
      step: 1,
      default: 1,
    },
  ],
  shader: {
    uniformTypes: {
      uCenter: 'vec2',
      uLensSize: 'float',
      uShape: 'float',
      uDistortion: 'float',
      uRgbShift: 'float',
      uFeather: 'float',
      uRim: 'float',
    },
    uniforms: (v, ctx) => {
      const shape = (v.shape ?? 'square') === 'circle' ? 1.0 : 0.0;
      const movement = v.movement ?? 'wander';
      const baseSize = Math.max(60, Number(v.size ?? 440));
      const speed = Math.max(0, Number(v.speed ?? 1.0));
      const seed = Math.max(1, Number(v.seed ?? 1));
      const distortion = Number(v.distortion ?? 0.7);
      const rgbShift = Math.max(0, Number(v.rgbShift ?? 10));
      const feather = Math.max(0.5, Number(v.feather ?? 8));
      const rim = Math.max(0, Math.min(100, Number(v.rim ?? 35))) / 100;

      const t = (ctx.time ?? 0) * speed;
      let currentSize = baseSize;

      let cx = ctx.width * 0.5;
      let cy = ctx.height * 0.5;

      if (movement === 'wander' || movement === 'pulse') {
        const p1 = seed * 1.4142;
        const p2 = seed * 2.7182;
        const p3 = seed * 3.1415;
        const p4 = seed * 4.6692;

        const dx = Math.sin(t * 0.72 + p1) * 0.62 + Math.sin(t * 1.43 + p2) * 0.38;
        const dy = Math.cos(t * 0.58 + p3) * 0.62 + Math.cos(t * 1.27 + p4) * 0.38;

        const pad = baseSize * 0.42;
        const rangeX = Math.max(30, ctx.width * 0.5 - pad);
        const rangeY = Math.max(30, ctx.height * 0.5 - pad);

        cx = ctx.width * 0.5 + dx * rangeX;
        cy = ctx.height * 0.5 + dy * rangeY;

        if (movement === 'pulse') {
          const pulse = Math.sin(t * 1.8 + p1) * 0.2;
          currentSize = baseSize * (1.0 + pulse);
        }
      }

      return {
        uCenter: [cx, cy],
        uLensSize: currentSize,
        uShape: shape,
        uDistortion: distortion,
        uRgbShift: rgbShift,
        uFeather: feather,
        uRim: rim,
      };
    },
    fragment: `
vec4 fxMain(vec2 p) {
  vec2 d = p - uCenter;
  
  // Distance from center:
  // uShape > 0.5 -> Euclidean circle radius
  // uShape <= 0.5 -> Chebyshev square box half-extent
  float dist = (uShape > 0.5) ? length(d) : max(abs(d.x), abs(d.y));
  
  float halfSize = uLensSize * 0.5;
  float feather = max(uFeather, 0.5);
  
  // Mask factor: 1.0 inside lens, fading to 0.0 at perimeter
  float mask = 1.0 - smoothstep(halfSize - feather, halfSize, dist);
  
  if (mask <= 0.0001) {
    return fxSample(p);
  }
  
  // Normalized coordinates within lens radius
  vec2 normCoord = d / max(halfSize, 1.0);
  float r2 = dot(normCoord, normCoord);
  
  // Smooth radial barrel distortion / magnification:
  // Center is magnified when uDistortion > 0;
  // Converges seamlessly to undistorted coordinates at boundary (1.0 - r2 = 0)
  float distFactor = 1.0 - uDistortion * 0.45 * (1.0 - clamp(r2, 0.0, 1.0)) * mask;
  vec2 sampleCenter = uCenter + d * distFactor;
  
  // Radial chromatic aberration (RGB split) intensifying towards lens perimeter
  vec2 dir = (length(d) > 0.001) ? normalize(d) : vec2(0.0);
  float shiftAmt = uRgbShift * clamp(r2, 0.0, 1.2) * mask;
  vec2 shift = dir * shiftAmt;
  
  vec4 rCol = fxSample(sampleCenter + shift);
  vec4 gCol = fxSample(sampleCenter);
  vec4 bCol = fxSample(sampleCenter - shift);
  vec4 lensCol = vec4(rCol.r, gCol.g, bCol.b, gCol.a);
  
  // Subtle optical glass rim highlight
  float rimWidth = max(feather * 0.75, 2.0);
  float rimBand = smoothstep(halfSize - rimWidth, halfSize - 0.5, dist) * (1.0 - smoothstep(halfSize - 0.5, halfSize, dist));
  vec2 lightDir = normalize(vec2(-0.707, -0.707));
  float rimShine = dot(dir, lightDir) * 0.5 + 0.5;
  vec3 rimHighlight = vec3(1.0) * (rimBand * uRim * (0.35 + 0.65 * rimShine));
  lensCol.rgb += rimHighlight;
  
  vec4 bgCol = fxSample(p);
  return mix(bgCol, lensCol, mask);
}`,
  },
};
