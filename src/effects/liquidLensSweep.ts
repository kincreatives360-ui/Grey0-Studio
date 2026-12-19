import type { Effect } from '@/lib/types';
import { parseHexColor } from './adapters/glsl';

export const liquidLensSweep: Effect = {
  meta: { id: 'liquid-lens-sweep', name: 'Liquid Lens (Sweep)', defaultScope: 'artwork' },
  controls: [
    { key: 'shape', label: 'Shape', type: 'pills', options: ['pill', 'circle', 'rect'], default: 'pill' },
    { key: 'w', label: 'Width', type: 'slider', min: 0.2, max: 2, step: 0.01, default: 1.05, unit: '×' },
    { key: 'h', label: 'Height', type: 'slider', min: 0.1, max: 1, step: 0.01, default: 0.46, unit: '×' },
    { key: 'refraction', label: 'Refraction', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.55 },
    { key: 'dispersion', label: 'Dispersion', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.6 },
    { key: 'bevel', label: 'Bevel', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.6 },
    { key: 'frost', label: 'Frost', type: 'slider', min: 0, max: 1, step: 0.01, default: 0 },
    { key: 'magnify', label: 'Magnify', type: 'slider', min: 0, max: 0.1, step: 0.001, default: 0.02 },
    { key: 'highlight', label: 'Highlight', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.9 },
    { key: 'shadow', label: 'Shadow', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.45 },
    { key: 'motion', label: 'Motion', type: 'pills', options: ['sweep', 'follow', 'static'], default: 'sweep' },
    { key: 'tintA', label: 'Tint Alpha', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.03 },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0.2, max: 3, step: 0.02, default: 1, unit: '×' },
    { key: 'lensColor', label: 'Lens tint', type: 'color', default: '#ffffff' },
    { key: 'tintStrength', label: 'Tint mix', type: 'slider', min: 0, max: 100, step: 1, default: 10, unit: '%' },
  ],
  shader: {
    uniformTypes: {
      uShape: 'float',
      uW: 'float',
      uH: 'float',
      uRefraction: 'float',
      uDispersion: 'float',
      uBevel: 'float',
      uFrost: 'float',
      uMagnify: 'float',
      uHighlight: 'float',
      uShadow: 'float',
      uMotion: 'float',
      uTintA: 'float',
      uSpeed: 'float',
      uLensColor: 'vec3',
      uTintStrength: 'float',
    },
    uniforms: (v) => {
      const [r, g, b] = parseHexColor(String(v.lensColor ?? '#ffffff'));
      return {
        uShape: v.shape === 'circle' ? 0 : (v.shape === 'rect' ? 2 : 1),
        uW: Math.max(0.1, Number(v.w ?? 1.05)),
        uH: Math.max(0.05, Number(v.h ?? 0.46)),
        uRefraction: Math.max(0, Number(v.refraction ?? 0.55)),
        uDispersion: Math.max(0, Number(v.dispersion ?? 0.6)),
        uBevel: Math.max(0, Number(v.bevel ?? 0.6)),
        uFrost: Math.max(0, Number(v.frost ?? 0)),
        uMagnify: Math.max(0, Number(v.magnify ?? 0.02)),
        uHighlight: Math.max(0, Number(v.highlight ?? 0.9)),
        uShadow: Math.max(0, Number(v.shadow ?? 0.45)),
        uMotion: v.motion === 'follow' ? 1 : (v.motion === 'static' ? 2 : 0),
        uTintA: Math.max(0, Number(v.tintA ?? 0.03)),
        uSpeed: Math.max(0.1, Number(v.speed ?? 1)),
        uLensColor: [r, g, b],
        uTintStrength: Math.max(0, Math.min(1, Number(v.tintStrength ?? 10) / 100)),
      };
    },
    fragment: `vec4 fxMain(vec2 p) {
  vec4 base = fxSample(p);
  
  // Lens shape parameters
  float aspect = uResolution.x / uResolution.y;
  float lensW = uW * min(uResolution.x, uResolution.y) * 0.5;
  float lensH = uH * min(uResolution.x, uResolution.y) * 0.5;
  
  // Lens center position based on motion mode
  float cycleLen = 4.0;
  float rawT = uTime * uSpeed;
  float phase = fract(rawT / cycleLen);
  float travel = phase * 2.0 - 1.0; // -1 to 1
  
  float lensX, lensY;
  if (uMotion == 0.0) {
    // Sweep: horizontal sweep across screen
    lensX = mix(0.12, 0.88, 0.5 - 0.5 * cos(travel * 3.14159265));
    lensY = 0.5;
  } else if (uMotion == 1.0) {
    // Follow: would need mouse position - for now same as sweep
    lensX = mix(0.12, 0.88, 0.5 - 0.5 * cos(travel * 3.14159265));
    lensY = 0.5;
  } else {
    // Static: center
    lensX = 0.5;
    lensY = 0.5;
  }
  
  vec2 center = vec2(uResolution.x * lensX, uResolution.y * lensY);
  vec2 d = p - center;
  float dist;
  
  // Shape SDF
  if (uShape == 0.0) {
    // Circle
    dist = length(d);
    float nd = dist / max(lensW, lensH);
    if (nd > 1.05) return base;
  } else if (uShape == 2.0) {
    // Rectangle
    vec2 q = abs(d) - vec2(lensW, lensH);
    dist = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
    if (dist > max(lensW, lensH) * 0.05) return base;
  } else {
    // Pill (rounded rectangle)
    vec2 q = abs(d) - vec2(lensW - lensH, 0.0);
    float r = lensH;
    float nd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
    if (nd > max(lensW, lensH) * 0.05) return base;
    dist = nd;
  }
  
  // Normalized distance
  float nd = dist / max(lensW, lensH);
  float inside = 1.0 - smoothstep(0.92, 1.0, nd);
  
  // Refraction
  vec2 dir = normalize(d + vec2(1e-5));
  float pull = inside * uRefraction * 0.35 * (1.0 - nd * nd * 0.5);
  float magnifyPull = uMagnify * 0.5 * (1.0 - nd);
  vec2 sampleP = center + d * (1.0 - pull - magnifyPull);
  
  // Rim for dispersion
  float rim = smoothstep(0.5, 1.0, clamp(nd, 0.0, 1.0)) * inside;
  vec2 disp = dir * rim * max(lensW, lensH) * 0.12 * uDispersion;
  
  // Sample R, G, B with chromatic aberration
  vec4 cR = fxSample(sampleP + disp);
  vec4 cG = fxSample(sampleP);
  vec4 cB = fxSample(sampleP - disp);
  vec3 refracted = vec3(cR.r, cG.g, cB.b);
  
  // Bevel highlight
  float bevel = pow(1.0 - nd, 2.0) * uBevel * 0.5 * inside;
  
  // Frost effect (frosted glass blur)
  float frostAmt = uFrost * 0.02 * inside;
  if (frostAmt > 0.001) {
    vec3 frosted = vec3(0.0);
    float fWeight = 0.0;
    for (int i = 0; i < 8; i++) {
      float ang = float(i) * 0.785398;
      for (int r = 1; r <= 3; r++) {
        vec2 o = vec2(cos(ang), sin(ang)) * frostAmt * float(r);
        float w = 1.0 - float(r) * 0.25;
        frosted += fxSample(sampleP + o).rgb * w;
        fWeight += w;
      }
    }
    refracted = mix(refracted, frosted / max(fWeight, 0.001), frostAmt * 50.0);
  }
  
  // Highlight on rim
  float spec1 = pow(max(0.0, dot(dir, normalize(vec2(-0.6, -0.8)))), 8.0) * rim * uHighlight * 0.8;
  float spec2 = pow(max(0.0, dot(dir, normalize(vec2(0.8, 0.6)))), 12.0) * rim * uHighlight * 0.4;
  float halo = exp(-pow(max(0.0, nd - 0.9) * 5.0, 2.0)) * uHighlight * 0.2;
  
  // Shadow under lens
  float shadow = (1.0 - nd) * uShadow * 0.3 * inside;
  
  // Tint
  vec3 lensCol = mix(refracted, mix(refracted, uLensColor, 0.5), uTintStrength * inside);
  lensCol += uLensColor * (spec1 + spec2 + halo);
  lensCol += vec3(0.0) * shadow;
  
  // Bevel highlight
  lensCol += vec3(bevel);
  
  // Combine
  float a = clamp(inside + halo, 0.0, 1.0);
  vec3 outRgb = mix(base.rgb, lensCol, a);
  float outA = max(base.a, max(cG.a * inside, halo * 0.5));
  
  return vec4(outRgb, outA);
}`,
  },
};