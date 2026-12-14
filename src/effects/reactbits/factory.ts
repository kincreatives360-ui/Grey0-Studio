import type { ControlDef, Effect, EffectContext } from '@/lib/types';
import { AREA_CODE, AREA_OPTIONS, AREA_UNIFORM_TYPES } from '../area';
import { parseHexColor } from '../adapters/glsl';

export const RB_BLEND_OPTIONS = ['Mix', 'Screen', 'Add', 'Overlay', 'Multiply'] as const;
const RB_BLEND_CODE: Record<string, number> = {
  Mix: 0,
  Screen: 1,
  Add: 2,
  Overlay: 3,
  Multiply: 4,
};

export const RB_GLSL_COMMON = `
float rb_hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float rb_noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = rb_hash(i);
  float b = rb_hash(i + vec2(1.0, 0.0));
  float c = rb_hash(i + vec2(0.0, 1.0));
  float d = rb_hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float rb_fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * rb_noise(p);
    p = rot * p * 2.02;
    a *= 0.5;
  }
  return v;
}

vec2 rb_rot(vec2 p, float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c) * p;
}

vec3 rb_blend(vec3 base, vec3 top, float mode) {
  if (mode < 0.5) return top;
  if (mode < 1.5) return 1.0 - (1.0 - base) * (1.0 - top);
  if (mode < 2.5) return clamp(base + top, 0.0, 1.0);
  if (mode < 3.5) {
    return mix(2.0 * base * top, 1.0 - 2.0 * (1.0 - base) * (1.0 - top), step(0.5, base));
  }
  return base * top;
}
`;

export interface ReactBitsSpec {
  id: string;
  name: string;
  controls: ControlDef[];
  uniformTypes: Record<string, 'float' | 'vec2' | 'vec3' | 'vec4'>;
  uniforms: (v: Record<string, any>, ctx: EffectContext) => Record<string, number | number[]>;
  /** Must define `vec3 rbColor(vec2 uv, vec2 aspectUv, float t)` */
  glsl: string;
}

export function makeReactBitsEffect(spec: ReactBitsSpec): Effect {
  const fullControls: ControlDef[] = [
    ...spec.controls,
    { key: 'blend', label: 'Blend', type: 'pills', options: [...RB_BLEND_OPTIONS], default: 'Mix' },
    { key: 'mix', label: 'Intensity', type: 'slider', min: 0, max: 100, step: 1, default: 85, unit: '%' },
    { key: 'area', label: 'Applies at', type: 'pills', options: AREA_OPTIONS, default: 'Full frame' },
    {
      key: 'reach', label: 'Reach', type: 'slider', min: 2, max: 100, step: 1, default: 35, unit: '%',
      visibleWhen: { key: 'area', not: 'Full frame' },
    },
  ];

  return {
    meta: { id: `rb-${spec.id}`, name: spec.name, defaultScope: 'artwork' },
    controls: fullControls,
    shader: {
      uniformTypes: {
        ...spec.uniformTypes,
        uSpeed: 'float',
        uMix: 'float',
        uBlendMode: 'float',
        ...AREA_UNIFORM_TYPES,
      },
      uniforms: (v, ctx) => ({
        ...spec.uniforms(v, ctx),
        uSpeed: Number(v.speed ?? 1),
        uMix: Math.max(0, Math.min(1, Number(v.mix ?? 85) / 100)),
        uBlendMode: RB_BLEND_CODE[String(v.blend ?? 'Mix')] ?? 0,
        uArea: AREA_CODE[String(v.area ?? 'Full frame')] ?? 0,
        uBand: Math.max(0.02, Math.min(1, Number(v.reach ?? 35) / 100)),
      }),
      fragment: `
${RB_GLSL_COMMON}
${spec.glsl}

vec4 fxMain(vec2 p) {
  vec4 src = fxSample(p);
  float areaMask = fx_areaMask(p, uArea, uBand);
  if (areaMask <= 0.001 || uMix <= 0.001) return src;
  vec2 uv = p / max(uResolution, vec2(1.0));
  vec2 aspectUv = (uv - 0.5) * vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
  vec3 rb = clamp(rbColor(uv, aspectUv, uTime * uSpeed), 0.0, 1.0);
  vec3 unprem = src.a > 0.001 ? src.rgb / src.a : vec3(0.0);
  vec3 blended = rb_blend(unprem, rb, uBlendMode);
  vec3 outRgb = mix(unprem, blended, uMix * areaMask);
  float outA = max(src.a, uMix * areaMask * 0.0);
  return vec4(outRgb * src.a, src.a > 0.0 ? src.a : outA);
}
`,
    },
  };
}

export { parseHexColor };
