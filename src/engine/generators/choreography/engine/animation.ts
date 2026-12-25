import type { Grey0AnimationState } from '../state/types';
import { ease } from './math';

const wrapPhase = (value: number, length: number) => ((value % length) + length) % length;

export function isPreviewFrameDue(lastDrawAt: number, now: number, fps: number, urgent: boolean): boolean {
  return urgent || !Number.isFinite(lastDrawAt) || now - lastDrawAt >= 1000 / Math.max(1, fps);
}

/** Duration of a complete forward (or forward/reverse) cycle. */
export function animationLoopDuration(templateDuration: number, animation: Grey0AnimationState): number {
  const base = Math.max(0.5, animation.duration > 0 ? animation.duration : templateDuration);
  return base * (animation.alternate ? 2 : 1);
}

/** Resolve the shared motion settings into a stable, periodic phase. */
export function animationPhaseAt(
  time: number,
  templateDuration: number,
  animation: Grey0AnimationState,
  cardCount: number,
): number {
  const duration = Math.max(0.5, animation.duration > 0 ? animation.duration : templateDuration);
  const playback = wrapPhase(time * Math.max(0.05, animation.speed), duration * (animation.alternate ? 2 : 1));
  let phase = playback / duration;

  if (animation.alternate && phase > 1) phase = 2 - phase;
  else phase = wrapPhase(phase, 1);

  if (animation.direction === 'reverse') phase = wrapPhase(1 - phase, 1);
  if (animation.movement === 'steps') {
    const steps = Math.max(1, Math.round(cardCount));
    phase = Math.floor(phase * steps) / steps;
  } else if (animation.movement === 'cycle') {
    phase = wrapPhase(phase * Math.max(1, Math.round(cardCount)), 1);
  }
  return phase;
}

/** Per-card delay for Cycle/Random movement, constrained by the selected window. */
export function animationCardPhase(
  phase: number,
  index: number,
  count: number,
  animation: Grey0AnimationState,
  seed: number,
): number {
  if (animation.movement !== 'cycle' && animation.movement !== 'random') return phase;
  const order = animationCardOrder(count, animation.movement, seed);
  const rank = order.indexOf(index);
  const spread = animation.window;
  return wrapPhase(phase + (rank / Math.max(1, count)) * spread, 1);
}

/** Blend a chosen curve with linear motion using the shared intensity setting. */
export function animationEase(value: number, animation: Grey0AnimationState, fallback: (t: number) => number): number {
  const t = Math.max(0, Math.min(1, value));
  const selected = animation.easingCurve === 'default'
    ? fallback
    : ease[animation.easingCurve as keyof typeof ease] ?? fallback;
  const eased = selected(t);
  const shaped = animation.inOut
    ? (t < 0.5 ? selected(t * 2) / 2 : 1 - selected((1 - t) * 2) / 2)
    : eased;
  const intensity = Math.max(0, Math.min(1, animation.easingIntensity));
  return t + (shaped - t) * intensity;
}

/** Deterministic card order used by the shared Random movement mode. */
export function animationCardOrder(count: number, movement: Grey0AnimationState['movement'], seed: number): number[] {
  const order = Array.from({ length: Math.max(0, Math.floor(count)) }, (_, index) => index);
  if (movement !== 'random') return order;

  let state = seed >>> 0;
  for (let i = order.length - 1; i > 0; i--) {
    state = (Math.imul(state ^ (state >>> 15), 1 | state) + 0x6d2b79f5) >>> 0;
    const random = ((state ^ (state >>> 14)) >>> 0) / 4294967296;
    const j = Math.floor(random * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}



