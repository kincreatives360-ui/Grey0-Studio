/** Timing utilities for the timeline and export panel.
 * These are pure functions derived from the reference `main.js` / `ui.js` logic.
 * No WebGL, no project state mutation.
 */
import type { Grey0Project } from '../state/types';
import { findGrey0ChoreographyTemplate } from '../templates/registry';
import { animationLoopDuration } from './animation';

/** A finite number, or `fallback`. `Number(undefined) ?? x` is NaN, never x, so we check explicitly. */
export function numOr(v: unknown, fallback: number): number {
  if (v === undefined || v === null || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

type Grey0TimedTemplate = { dur?: number; step?: boolean; perCard?: number; fixedN?: boolean; n: number };

/** The template's base duration in seconds (one full loop). Shared by the timeline and the frame builder. */
export function durationRef(t: Grey0TimedTemplate, Grey0TemplateParameters: Record<string, unknown>): number {
  if (t.step) {
    const n = t.fixedN ? t.n : numOr(Grey0TemplateParameters.count, t.n) || t.n;
    const per = t.perCard ?? 1.4;
    return per * n;
  }
  return t.dur ?? 10;
}

/** Get the clip duration in seconds. */
export function clipLength(state: Grey0Project): number {
  const t = findGrey0ChoreographyTemplate(state.templateId);
  if (!t) return 10;
  const d = durationRef(t, state.params);
  return animationLoopDuration(d, state.animation);
}

/** Get clip info: { loop, clip, rate, loops } — same shape as the reference. */
export function clipInfo(state: Grey0Project): { loop: number; clip: number; rate: number; loops: number } {
  const t = findGrey0ChoreographyTemplate(state.templateId);
  const loop = t ? animationLoopDuration(durationRef(t, state.params), state.animation) : 10;
  const ex = state.export;
  const clip = Math.max(0.5, ex?.duration || loop);
  if (!ex?.seamless) {
    return { loop, clip, rate: 1, loops: clip / loop };
  }
  const loops = Math.max(1, Math.round(clip / loop));
  return { loop, clip, rate: (loops * loop) / clip, loops };
}

/** Wrap `t` into [0, clipLength). */
export function wrapTime(t: number, len: number): number {
  if (!(len > 0)) return 0;
  return ((t % len) + len) % len;
}

/** Format `t` as m:ss.t, e.g. 0:05.3. Rounds first so 59.96 reads 1:00.0, never 0:60.0. */
export function formatTime(t: number, _len: number): string {
  const tenths = Math.max(0, Math.round(t * 10));
  const minutes = Math.floor(tenths / 600);
  const seconds = (tenths % 600) / 10;
  return `${minutes}:${seconds.toFixed(1).padStart(4, '0')}`;
}



