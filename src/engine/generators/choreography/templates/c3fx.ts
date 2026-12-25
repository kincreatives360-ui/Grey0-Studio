import { TAU, clamp01, smoother, wrap } from '../engine/math';
import { num } from './kit';
import type { Grey0CardPose, Grey0TemplateEnvironment, Grey0TemplateParameters, Grey0Template } from './types';

function secs(t: Grey0Template, Grey0TemplateParameters: Grey0TemplateParameters): number {
  const count = t.fixedN ? t.n : num(Grey0TemplateParameters.count, t.n);
  const base = t.step ? (t.perCard || 1.4) * count : (t.dur || 10);
  return base / (num(Grey0TemplateParameters.speed, 1) || 1);
}

function posOf(L: Grey0CardPose): [number, number, number] {
  return L.m ? [L.m[12], L.m[13], L.m[14]] : [L.x || 0, L.y || 0, L.z || 0];
}

export interface Grey0CineOpts {
  mb?: number;
  max?: number;
  fps?: number;
}

/** Wrap a template's layout with shutter motion blur from real on-screen travel. */
export function cine<T extends Grey0Template>(t: T, opts: Grey0CineOpts = {}): T {
  const inner = t.layout;
  const mb0 = opts.mb ?? 1;
  const max = opts.max ?? 0.55;
  const fps = opts.fps ?? 30;
  t.layout = (i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose => {
    const L = inner(i, Grey0TemplateParameters, E);
    const k = mb0 * num(Grey0TemplateParameters.mblur, 1);
    if (!L || k <= 0 || (L.o ?? 1) < 0.01) return L;
    const dp = 1 / (2 * fps) / Math.max(0.5, secs(t, Grey0TemplateParameters));
    const L0 = inner(i, Grey0TemplateParameters, { ...E, p: wrap(E.p - dp, 1) });
    if (!L0) return L;
    const a = posOf(L);
    const b = posOf(L0);
    const cz = E.D;
    const pa = cz / Math.max(0.2, cz - a[2]);
    const pb = cz / Math.max(0.2, cz - b[2]);
    let d = Math.hypot(a[0] * pa - b[0] * pb, a[1] * pa - b[1] * pb);
    const sz = E.h * (L.s ?? 1) * pa;
    if (!L.m) {
      d +=
        (Math.abs((L.rx || 0) - (L0.rx || 0)) +
          Math.abs((L.ry || 0) - (L0.ry || 0)) +
          Math.abs((L.rz || 0) - (L0.rz || 0))) *
        sz *
        0.5;
    }
    d += Math.abs((L.s ?? 1) - (L0.s ?? 1)) * E.h * pa;
    const add = Math.min(max, Math.max(0, d - 0.004) * 9 * k);
    return add > 0.002 ? { ...L, blur: clamp01((L.blur || 0) + add) } : L;
  };
  return t;
}

export function speedRamp(q: number, slow = 0.7): number {
  const c = clamp01(q);
  const s = c - 0.5;
  return 0.5 + s * (1 - slow) + slow * 4 * s * s * s;
}

export function expoOut(q: number): number {
  const c = clamp01(q);
  return c >= 1 ? 1 : 1 - Math.pow(2, -10 * c);
}

export function expoIn(q: number): number {
  const c = clamp01(q);
  return c <= 0 ? 0 : Math.pow(2, 10 * (c - 1));
}

export function expoInOut(q: number): number {
  const c = clamp01(q);
  return c < 0.5 ? expoIn(c * 2) / 2 : 0.5 + expoOut(c * 2 - 1) / 2;
}

export function spring(q: number, zeta = 0.45, w = 2.2): number {
  const c = Math.max(0, q);
  if (c >= 1.6) return 1;
  const om = TAU * w;
  const wd = om * Math.sqrt(Math.max(1e-4, 1 - zeta * zeta));
  return 1 - Math.exp(-zeta * om * c) * (Math.cos(wd * c) + (zeta * om / wd) * Math.sin(wd * c));
}

export function windowed(q: number, a: number, b: number, f: number): number {
  return Math.min(smoother(a, a + f, q), 1 - smoother(b - f, b, q));
}

export function wobble(p: number, seed: number, cycles = 1): number {
  return (
    Math.sin(TAU * (cycles * p + seed)) * 0.6 +
    Math.sin(TAU * (2 * cycles * p + seed * 1.7)) * 0.3 +
    Math.sin(TAU * (3 * cycles * p + seed * 2.3)) * 0.1
  );
}

export const STUDIO = { shadow: { on: false } } as const;



