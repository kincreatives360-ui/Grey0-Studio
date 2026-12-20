import type { Effect } from '@/lib/types';

export const asciiFx: Effect = {
  meta: { id: 'ascii', name: 'ASCII Matrix' },
  controls: [
    { key: 'cellSize', label: 'Cell Size', type: 'slider', min: 4, max: 28, step: 1, default: 10, unit: 'px' },
    { key: 'contrast', label: 'Contrast', type: 'slider', min: 50, max: 220, step: 5, default: 120, unit: '%' },
    { key: 'colorMode', label: 'Color Mode', type: 'pills', options: ['Color', 'Mono'], default: 'Color' },
    { key: 'inkColor', label: 'Mono Ink', type: 'color', default: '#9ad013', visibleWhen: { key: 'colorMode', equals: 'Mono' } },
    { key: 'mix', label: 'Mix', type: 'slider', min: 0, max: 100, step: 1, default: 100, unit: '%' },
  ],
  shader: {
    uniformTypes: {
      uCell: 'float',
      uContrast: 'float',
      uMono: 'float',
      uInk: 'vec3',
      uMix: 'float',
    },
    uniforms: (v) => {
      const hex = String(v.inkColor ?? '#9ad013').replace('#', '');
      const n = parseInt(hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex, 16) || 0x9ad013;
      return {
        uCell: Math.max(4, Number(v.cellSize ?? 10)),
        uContrast: Math.max(0.5, Number(v.contrast ?? 120) / 100),
        uMono: v.colorMode === 'Mono' ? 1 : 0,
        uInk: [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255],
        uMix: Math.max(0, Math.min(1, Number(v.mix ?? 100) / 100)),
      };
    },
    fragment: `
      float glyphMask(vec2 p, float lum) {
        vec2 c = abs(p - 0.5) * 2.0;
        if (lum < 0.14) return 0.0;
        if (lum < 0.28) return step(max(c.x, c.y), 0.22);
        if (lum < 0.45) return max(step(c.x, 0.16) * step(c.y, 0.72), step(c.y, 0.16) * step(c.x, 0.72));
        if (lum < 0.65) {
          float ring = abs(length(p - 0.5) - 0.28);
          return 1.0 - smoothstep(0.08, 0.14, ring);
        }
        if (lum < 0.82) return step(abs(c.x - c.y), 0.24);
        return step(max(c.x, c.y), 0.78);
      }

      vec4 fxMain(vec2 p) {
        vec4 src = fxSample(p);
        vec2 cell = floor(p / uCell);
        vec2 sampleP = clamp((cell + 0.5) * uCell, vec2(0.5), uResolution - vec2(0.5));
        vec4 col = fxSample(sampleP);
        float lum = dot(col.rgb, vec3(0.299, 0.587, 0.114));
        lum = clamp((lum - 0.5) * uContrast + 0.5, 0.0, 1.0);
        vec2 localUv = fract(p / uCell);
        float g = clamp(glyphMask(localUv, lum), 0.0, 1.0);
        vec3 fg = mix(col.rgb, uInk, uMono);
        vec3 bg = fg * 0.08;
        vec3 outRgb = mix(bg, fg, g);
        return vec4(mix(src.rgb, outRgb, uMix), src.a);
      }
    `,
  },
};
