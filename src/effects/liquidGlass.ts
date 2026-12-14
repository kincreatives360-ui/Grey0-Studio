import type { Effect } from '@/lib/types';
import { AREA_CODE, AREA_UNIFORM_TYPES } from './area';
import { parseHexColor } from './adapters/glsl';

const MAX_SAMPLES = 16;

export const liquidGlass: Effect = {
  meta: { id: 'liquid-glass', name: 'Liquid Glass', defaultScope: 'artwork' },
  controls: [
    { key: 'area', label: 'Applies at', type: 'pills', options: ['Corners', 'Edges', 'Lens'], default: 'Edges' },
    {
      key: 'reach', label: 'Reach', type: 'slider', min: 2, max: 100, step: 1, default: 22, unit: '%',
      visibleWhen: { key: 'area', not: 'Lens' },
    },
    {
      key: 'position', label: 'Position', type: 'xypad', max: 540, default: { x: 0, y: 0 },
      visibleWhen: { key: 'area', equals: 'Lens' },
    },
    {
      key: 'size', label: 'Size', type: 'slider', min: 4, max: 80, step: 1, default: 26, unit: '%',
      visibleWhen: { key: 'area', equals: 'Lens' },
    },
    {
      key: 'shape', label: 'Shape', type: 'pills', options: ['Circle', 'Square'], default: 'Circle',
      visibleWhen: { key: 'area', equals: 'Lens' },
    },
    {
      key: 'rounding', label: 'Rounding', type: 'slider', min: 0, max: 100, step: 1, default: 30, unit: '%',
      visibleWhen: { key: 'shape', equals: 'Square' },
    },
    { key: 'refraction', label: 'Refraction', type: 'slider', min: 0, max: 100, step: 1, default: 45, unit: '%' },
    { key: 'dispersion', label: 'Dispersion', type: 'slider', min: 0, max: 100, step: 1, default: 30, unit: '%' },
    { key: 'ripple', label: 'Ripple', type: 'slider', min: 0, max: 100, step: 1, default: 18, unit: '%' },
    { key: 'glow', label: 'Glow', type: 'slider', min: 0, max: 100, step: 1, default: 35, unit: '%' },
    { key: 'ring', label: 'Ring', type: 'slider', min: 0, max: 100, step: 1, default: 22, unit: '%' },
    { key: 'ringColor', label: 'Ring colour', type: 'color', default: '#009dff' },
    { key: 'shimmer', label: 'Shimmer', type: 'slider', min: 0, max: 100, step: 1, default: 25, unit: '%', advanced: true },
    { key: 'edgeBlur', label: 'Edge blur', type: 'slider', min: 0, max: 40, step: 1, default: 6, unit: 'px', advanced: true },
    { key: 'rotation', label: 'Rotation', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°', advanced: true },
  ],
  shader: {
    uniformTypes: {
      uCenter: 'vec2',
      uHalf: 'vec2',
      uZoom: 'float',
      uDispersion: 'float',
      uRipple: 'float',
      uGlow: 'float',
      uRing: 'float',
      uRingColor: 'vec3',
      uShimmer: 'float',
      uBlur: 'float',
      uRotation: 'float',
      uShape: 'float',
      uRound: 'float',
      uSamples: 'float',
      ...AREA_UNIFORM_TYPES,
    },
    uniforms: (v, ctx) => {
      const pos = (v.position ?? { x: 0, y: 0 }) as { x: number; y: number };
      const meia = (Math.max(4, Number(v.size ?? 26)) / 100) * ctx.height * 0.5;
      const [rc, gc, bc] = parseHexColor(String(v.ringColor ?? '#009dff'));
      return {
        uCenter: [ctx.width / 2 + Number(pos.x ?? 0), ctx.height / 2 + Number(pos.y ?? 0)],
        uHalf: [meia, meia],
        uZoom: Math.max(0, Number(v.refraction ?? 45)) / 100,
        uDispersion: Math.max(0, Number(v.dispersion ?? 30)) / 100,
        uRipple: Math.max(0, Number(v.ripple ?? 18)) / 100,
        uGlow: Math.max(0, Number(v.glow ?? 35)) / 100,
        uRing: Math.max(0, Number(v.ring ?? 22)) / 100,
        uRingColor: [rc, gc, bc],
        uShimmer: Math.max(0, Number(v.shimmer ?? 25)) / 100,
        uBlur: Math.max(0, Number(v.edgeBlur ?? 6)),
        uRotation: (Number(v.rotation ?? 0) * Math.PI) / 180,
        uShape: v.shape === 'Square' ? 1 : 0,
        uRound: Math.max(0, Math.min(1, Number(v.rounding ?? 30) / 100)),
        uSamples: MAX_SAMPLES,
        uArea: String(v.area ?? 'Edges') === 'Lens' ? 0 : (AREA_CODE[String(v.area ?? 'Edges')] ?? 1),
        uBand: Math.max(0, Math.min(1, Number(v.reach ?? 22) / 100)),
      };
    },
    fragment: `const int LG_MAX = ${MAX_SAMPLES};
float lg_sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}
vec4 fxMain(vec2 p) {
  vec4 base = fxSample(p);
  bool lente = uArea < 0.5;
  vec2 centro = lente ? uCenter : uResolution * 0.5;
  vec2 d = p - centro;
  float ca = cos(uRotation), sa = sin(uRotation);
  vec2 q = mat2(ca, -sa, sa, ca) * d;
  float rad;
  float shapeND;
  float rPix;
  if (lente) {
    float nd = length(q / uHalf);
    float maskND = nd;
    if (uShape > 0.5) {
      float corner = min(uHalf.x, uHalf.y) * uRound;
      maskND = 1.0 + lg_sdRoundBox(q, uHalf, corner) / min(uHalf.x, uHalf.y);
    }
    if (maskND > 1.0) return base;
    shapeND = clamp(maskND, 0.0, 1.0);
    rad = clamp(nd, 0.0, 1.0);
    rPix = (uHalf.x + uHalf.y) * 0.5;
  } else {
    rad = fx_areaMask(p, uArea, uBand);
    if (rad <= 0.001) return base;
    shapeND = rad;
    rPix = uBand * min(uResolution.x, uResolution.y) * 0.5;
  }
  vec2 radialDir = normalize(d + vec2(1e-6));
  vec2 tangentDir = vec2(-radialDir.y, radialDir.x);
  float angle = atan(q.y, q.x);
  float pull = uZoom * 0.30 * (rad * rad);
  float rimStrength = smoothstep(0.578, 1.0, rad);
  float fluid = sin(angle * 2.0) * 0.55 + sin(angle * 1.0) * 0.25;
  vec2 rimOff = tangentDir * fluid * rimStrength * rPix * uRipple * 1.8;
  vec2 baseP = centro + d * (1.0 - pull) + rimOff;
  float rimMask = smoothstep(0.55, 1.0, rad);
  vec2 dispDir = radialDir * uDispersion * rPix * 0.19 * rimMask;
  int N = int(uSamples);
  if (N < 2) N = 2;
  if (N > LG_MAX) N = LG_MAX;
  vec3 col = vec3(0.0);
  vec3 wsum = vec3(0.0);
  for (int i = 0; i < LG_MAX; i++) {
    if (i >= N) break;
    float t = float(i) / float(N - 1);
    vec3 s = fxSample(baseP + dispDir * (t - 0.5)).rgb;
    vec3 w = vec3(
      exp(-pow((t - 0.00) / 0.38, 2.0)),
      exp(-pow((t - 0.50) / 0.38, 2.0)),
      exp(-pow((t - 1.00) / 0.38, 2.0))
    );
    col += s * w;
    wsum += w;
  }
  col /= max(wsum, vec3(0.001));
  float blurFade = 1.0 - smoothstep(0.72, 0.98, rad);
  if (uBlur > 0.01 && blurFade > 0.01) {
    vec2 blurRad = vec2(uBlur) * blurFade;
    vec3 bcol = vec3(0.0);
    float btw = 0.0;
    for (int a = 0; a < 6; a++) {
      float ang = float(a) * 1.0471975;
      for (int rr = 0; rr < 3; rr++) {
        float k = 0.4 + float(rr) * 0.3;
        vec2 o = vec2(cos(ang), sin(ang)) * blurRad * k;
        float w = 1.0 - k * 0.38;
        bcol += fxSample(baseP + o).rgb * w;
        btw += w;
      }
    }
    col = mix(bcol / btw, col, rimMask);
  }
  float luz = base.a;
  col *= mix(0.91, 1.0, smoothstep(0.0, 0.38, shapeND));
  if (lente) {
    float r2 = shapeND * shapeND * 0.25;
    float gs = max(uGlow * 0.43, 0.004);
    float nova = (exp(-r2 / gs) + exp(-r2 / (gs * 7.0)) * 0.18) * uGlow * 0.23;
    col += vec3(nova) * luz;
  }
  float dC = shapeND * 0.5;
  float tR = 0.49;
  float rW = 0.014;
  float ring = exp(-pow((dC - tR) / rW, 2.0)) * uRing * 6.7;
  if (uShimmer > 0.001) {
    ring *= sin(angle * 12.0 + uTime * uShimmer * 6.2831853) * 0.12 + 0.88;
  }
  float aura = exp(-pow((dC - tR) / (rW * 6.0), 2.0)) * 0.28 * uRing * 2.5;
  float ganhoAnel = lente ? 1.0 : 0.3;
  col += uRingColor * (ring + aura) * ganhoAnel * luz;
  col += vec3(exp(-pow((dC - 0.488) / 0.003, 2.0)) * uRing * (lente ? 3.5 : 1.2) * luz);
  float a = lente ? smoothstep(1.0, 0.93, shapeND) : rad;
  return vec4(mix(base.rgb, col, a), base.a);
}`,
  },
};
