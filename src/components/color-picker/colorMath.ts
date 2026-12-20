import type { ColorOrGradient, GradientStopItem, GradientValue } from './types';

export function isGradientValue(v: unknown): v is GradientValue {
  return Boolean(v && typeof v === 'object' && (v as GradientValue).g === true);
}

export function normalizeGradientStops(grad: GradientValue): GradientStopItem[] {
  if (Array.isArray(grad.stops) && grad.stops.length >= 2) {
    return grad.stops
      .map((s, idx) => ({
        id: s.id || `stop-${idx}`,
        color: s.color || '#ffffff',
        position: Math.max(0, Math.min(1, Number.isFinite(s.position) ? s.position : idx / (grad.stops!.length - 1))),
        opacity: s.opacity == null ? 1 : Math.max(0, Math.min(1, s.opacity)),
      }))
      .sort((a, b) => a.position - b.position);
  }
  return [
    { id: 'stop-0', color: grad.c1 || '#ffffff', position: 0, opacity: 1 },
    { id: 'stop-1', color: grad.c2 || '#1a1a1e', position: 1, opacity: 1 },
  ];
}

function stopCssColor(s: GradientStopItem): string {
  const op = s.opacity == null ? 1 : Math.max(0, Math.min(1, s.opacity));
  if (op >= 0.999) return s.color;
  const [r, g, b] = hexToRgb(s.color);
  return `rgba(${r}, ${g}, ${b}, ${op.toFixed(2)})`;
}

export function gradientStopsCss(stops: GradientStopItem[]): string {
  return stops.map((s) => `${stopCssColor(s)} ${Math.round(s.position * 100)}%`).join(', ');
}

export function interpolateHexAt(stops: GradientStopItem[], pos: number): string {
  const sorted = [...stops].sort((a, b) => a.position - b.position);
  if (sorted.length === 0) return '#ffffff';
  if (pos <= sorted[0].position) return sorted[0].color;
  if (pos >= sorted[sorted.length - 1].position) return sorted[sorted.length - 1].color;
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (pos >= a.position && pos <= b.position) {
      const span = Math.max(0.0001, b.position - a.position);
      const t = (pos - a.position) / span;
      const [r1, g1, b1] = hexToRgb(a.color);
      const [r2, g2, b2] = hexToRgb(b.color);
      return rgbToHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
    }
  }
  return sorted[0].color;
}

export function colorOrGradientCss(v: ColorOrGradient | undefined, fallback = '#0c0c0e'): string {
  if (!v) return fallback;
  if (isGradientValue(v)) {
    const stops = normalizeGradientStops(v);
    const css = gradientStopsCss(stops);
    if (v.shape === 'radial' || v.shape === 'diamond' || v.shape === 'twin-radial') {
      return `radial-gradient(circle at 50% 50%, ${css})`;
    }
    if (v.shape === 'conic') {
      return `conic-gradient(from ${v.ang ?? 0}deg at 50% 50%, ${css})`;
    }
    return `linear-gradient(${v.ang ?? 0}deg, ${css})`;
  }
  return v;
}

export function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

export function hexToRgb(hex: string): [number, number, number] {
  let h = String(hex || '#000000')
    .replace('#', '')
    .trim();
  if (h.length === 3 || h.length === 4) {
    h = h
      .split('')
      .map((c) => c + c)
      .join('');
  }
  if (!/^[0-9a-fA-F]{6}/.test(h)) return [0, 0, 0];
  const n = Number.parseInt(h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const to = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

export function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return [h, s, max];
}

export function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

export function hexToHsv(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHsv(r, g, b);
}

export function hsvToHex(h: number, s: number, v: number): string {
  const [r, g, b] = hsvToRgb(h, s, v);
  return rgbToHex(r, g, b);
}
