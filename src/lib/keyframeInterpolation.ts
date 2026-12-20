// ============================================================
//  KEYFRAME & INTERPOLATION ENGINE
//  Robust keyframing, multi-channel interpolation, shortest-path
//  angular lerp, cubic-bezier tangents, and physics easing.
// ============================================================

import { cubicBezier, resolveEasing, type Bezier } from './easing';
import { clamp } from './motion';
import type { MotionTrack } from './tracks';

export type KeyframeEasing =
  | 'linear'
  | 'easeIn'
  | 'easeOut'
  | 'easeInOut'
  | 'bezier'
  | 'step'
  | 'spring'
  | 'bounce'
  | 'overshoot';

export interface Keyframe<T = number> {
  id: string;
  frame: number;             // Frame index on scene timeline (0 ... totalFrames - 1)
  value: T;                  // Numeric value, hex color string, or tuple
  easing?: KeyframeEasing;   // Transition curve to next keyframe
  bezier?: Bezier;           // Custom [x1, y1, x2, y2] when easing === 'bezier'
}

export interface PropertyChannelMeta {
  key: string;
  label: string;
  group: 'transform' | 'style' | 'text' | 'template';
  defaultValue: any;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  type: 'number' | 'color' | 'angle';
}

export const ANIMATABLE_PROPERTIES: PropertyChannelMeta[] = [
  { key: 'opacity', label: 'Opacity', group: 'style', defaultValue: 1, min: 0, max: 1, step: 0.01, unit: '%', type: 'number' },
  { key: 'transform.x', label: 'Position X', group: 'transform', defaultValue: 0, min: -1000, max: 1000, step: 1, unit: 'px', type: 'number' },
  { key: 'transform.y', label: 'Position Y', group: 'transform', defaultValue: 0, min: -1000, max: 1000, step: 1, unit: 'px', type: 'number' },
  { key: 'transform.scale', label: 'Scale', group: 'transform', defaultValue: 1, min: 0.05, max: 5, step: 0.01, unit: 'x', type: 'number' },
  { key: 'transform.rotation', label: 'Rotation', group: 'transform', defaultValue: 0, min: -360, max: 360, step: 1, unit: '°', type: 'angle' },
  { key: 'fontSize', label: 'Font Size', group: 'text', defaultValue: 48, min: 12, max: 240, step: 1, unit: 'px', type: 'number' },
  { key: 'letterSpacing', label: 'Tracking', group: 'text', defaultValue: 0, min: -300, max: 300, step: 1, unit: 'px', type: 'number' },
  { key: 'color', label: 'Text Color', group: 'text', defaultValue: '#ffffff', type: 'color' },
];

export const EASING_OPTIONS: { id: KeyframeEasing; label: string; description: string }[] = [
  { id: 'linear', label: 'Linear', description: 'Constant velocity across keyframes' },
  { id: 'easeInOut', label: 'Ease In-Out', description: 'Smooth acceleration and deceleration' },
  { id: 'easeIn', label: 'Ease In', description: 'Slow start, accelerating to target' },
  { id: 'easeOut', label: 'Ease Out', description: 'Fast start, smoothly settling into target' },
  { id: 'spring', label: 'Spring', description: 'Natural physics harmonic spring oscillation' },
  { id: 'bounce', label: 'Bounce', description: 'Elastic bounce settle effect' },
  { id: 'overshoot', label: 'Overshoot', description: 'Snaps past the value and eases back' },
  { id: 'bezier', label: 'Bezier', description: 'Custom cubic-bezier(x1, y1, x2, y2) curve' },
  { id: 'step', label: 'Step / Hold', description: 'Holds current value until the next keyframe' },
];

// Resolves normalized progress t in [0, 1] through an easing curve
export function evaluateEasing(t: number, easing: KeyframeEasing = 'easeInOut', customBezier?: Bezier): number {
  const clampedT = clamp(t, 0, 1);
  switch (easing) {
    case 'linear':
      return clampedT;
    case 'easeIn':
      return clampedT * clampedT * clampedT;
    case 'easeOut':
      return 1 - Math.pow(1 - clampedT, 3);
    case 'easeInOut':
      return clampedT < 0.5
        ? 4 * clampedT * clampedT * clampedT
        : 1 - Math.pow(-2 * clampedT + 2, 3) / 2;
    case 'bezier': {
      const bez = customBezier || [0.25, 0.1, 0.25, 1.0];
      return cubicBezier(bez[0], bez[1], bez[2], bez[3])(clampedT);
    }
    case 'spring':
    case 'bounce':
    case 'overshoot':
      return resolveEasing({ id: easing })(clampedT);
    case 'step':
      return clampedT >= 1 ? 1 : 0;
    default:
      return clampedT;
  }
}

/**
 * Evaluates numeric keyframes at an arbitrary frame using binary search & easing curves.
 */
function ensureSortedKeyframes<T>(keyframes: Keyframe<T>[]): Keyframe<T>[] {
  for (let i = 1; i < keyframes.length; i++) {
    if (keyframes[i].frame < keyframes[i - 1].frame) {
      return [...keyframes].sort((a, b) => a.frame - b.frame);
    }
  }
  return keyframes;
}

function findBracketIndex<T>(sorted: Keyframe<T>[], frame: number): number {
  let low = 0;
  let high = sorted.length - 2;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (sorted[mid].frame <= frame) {
      if (sorted[mid + 1].frame > frame) return mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return -1;
}

export function evaluateNumericKeyframes(
  keyframes: Keyframe<number>[] | undefined,
  frame: number,
  fallback: number
): number {
  if (!keyframes || keyframes.length === 0) return fallback;
  if (keyframes.length === 1) return keyframes[0].value;

  const sorted = ensureSortedKeyframes(keyframes);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];

  if (frame <= first.frame) return first.value;
  if (frame >= last.frame) return last.value;

  const idx = findBracketIndex(sorted, frame);
  if (idx < 0) return fallback;
  const kPrev = sorted[idx];
  const kNext = sorted[idx + 1];
  const span = kNext.frame - kPrev.frame;
  if (span <= 0) return kPrev.value;
  const alpha = (frame - kPrev.frame) / span;
  const easedAlpha = evaluateEasing(alpha, kPrev.easing ?? 'easeInOut', kPrev.bezier);
  return kPrev.value + (kNext.value - kPrev.value) * easedAlpha;
}

/**
 * Shortest-path angular interpolation (degrees) to prevent 360-degree spinning artifacts.
 */
export function evaluateAngleKeyframes(
  keyframes: Keyframe<number>[] | undefined,
  frame: number,
  fallback: number
): number {
  if (!keyframes || keyframes.length === 0) return fallback;
  if (keyframes.length === 1) return keyframes[0].value;

  const sorted = ensureSortedKeyframes(keyframes);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];

  if (frame <= first.frame) return first.value;
  if (frame >= last.frame) return last.value;

  const idx = findBracketIndex(sorted, frame);
  if (idx < 0) return fallback;
  const kPrev = sorted[idx];
  const kNext = sorted[idx + 1];
  const span = kNext.frame - kPrev.frame;
  if (span <= 0) return kPrev.value;
  const alpha = (frame - kPrev.frame) / span;
  const easedAlpha = evaluateEasing(alpha, kPrev.easing ?? 'easeInOut', kPrev.bezier);

  // Shortest path angular difference
  let diff = (kNext.value - kPrev.value) % 360;
  if (diff > 180) diff -= 360;
  if (diff < -180) diff += 360;

  return kPrev.value + diff * easedAlpha;
}

/**
 * Color interpolation in sRGB space.
 */
export function evaluateColorKeyframes(
  keyframes: Keyframe<string>[] | undefined,
  frame: number,
  fallback: string
): string {
  if (!keyframes || keyframes.length === 0) return fallback;
  if (keyframes.length === 1) return keyframes[0].value;

  const sorted = ensureSortedKeyframes(keyframes);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];

  if (frame <= first.frame) return first.value;
  if (frame >= last.frame) return last.value;

  const idx = findBracketIndex(sorted, frame);
  if (idx < 0) return fallback;
  const kPrev = sorted[idx];
  const kNext = sorted[idx + 1];
  const span = kNext.frame - kPrev.frame;
  if (span <= 0) return kPrev.value;
  const alpha = (frame - kPrev.frame) / span;
  const easedAlpha = evaluateEasing(alpha, kPrev.easing ?? 'easeInOut', kPrev.bezier);

  const c1 = parseHexToRgb(kPrev.value);
  const c2 = parseHexToRgb(kNext.value);
  const r = Math.max(0, Math.min(255, Math.round(c1.r + (c2.r - c1.r) * easedAlpha)));
  const g = Math.max(0, Math.min(255, Math.round(c1.g + (c2.g - c1.g) * easedAlpha)));
  const b = Math.max(0, Math.min(255, Math.round(c1.b + (c2.b - c1.b) * easedAlpha)));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function parseHexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(clean)) {
    return {
      r: parseInt(clean[0] + clean[0], 16),
      g: parseInt(clean[1] + clean[1], 16),
      b: parseInt(clean[2] + clean[2], 16),
    };
  }
  if (/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(clean)) {
    const rgb = clean.slice(0, 6);
    const num = parseInt(rgb, 16);
    return {
      r: (num >> 16) & 255,
      g: (num >> 8) & 255,
      b: num & 255,
    };
  }
  return { r: 255, g: 255, b: 255 };
}

export interface ResolvedTrackKeyframeState {
  opacity: number;
  transform: {
    x: number;
    y: number;
    scale: number;
    rotation: number;
  };
  fontSize?: number;
  color?: string;
  lineHeight?: number;
  letterSpacing?: number;
  cornerRadius?: number;
  values: Record<string, any>;
}

/**
 * Resolves all animated keyframe channels for a track at `frame`.
 * Seamlessly falls back to static track properties when no keyframes exist on a channel.
 */
export function resolveTrackKeyframeState(
  track: MotionTrack,
  frame: number,
  _totalFrames: number
): ResolvedTrackKeyframeState {
  const kfs = track.keyframes;

  const baseOpacity = typeof track.opacity === 'number' ? track.opacity : 1;
  const rawOpacity = kfs?.['opacity']
    ? evaluateNumericKeyframes(kfs['opacity'], frame, baseOpacity)
    : baseOpacity;
  const opacity = rawOpacity > 1 ? rawOpacity / 100 : rawOpacity;

  const baseX = track.transform?.x ?? 0;
  const baseY = track.transform?.y ?? 0;
  const baseScale = track.transform?.scale ?? 1;
  const baseRot = track.transform?.rotation ?? 0;

  const x = kfs?.['transform.x']
    ? evaluateNumericKeyframes(kfs['transform.x'], frame, baseX)
    : baseX;

  const y = kfs?.['transform.y']
    ? evaluateNumericKeyframes(kfs['transform.y'], frame, baseY)
    : baseY;

  const scale = kfs?.['transform.scale']
    ? evaluateNumericKeyframes(kfs['transform.scale'], frame, baseScale)
    : baseScale;

  const rotation = kfs?.['transform.rotation']
    ? evaluateAngleKeyframes(kfs['transform.rotation'], frame, baseRot)
    : baseRot;

  let fontSize = track.fontSize;
  if (kfs?.['fontSize'] && typeof track.fontSize === 'number') {
    fontSize = evaluateNumericKeyframes(kfs['fontSize'], frame, track.fontSize);
  }

  let color = track.color;
  if (kfs?.['color'] && track.color) {
    color = evaluateColorKeyframes(kfs['color'] as unknown as Keyframe<string>[], frame, track.color);
  }

  let lineHeight = track.lineHeight;
  if (kfs?.['lineHeight']) {
    lineHeight = evaluateNumericKeyframes(kfs['lineHeight'], frame, track.lineHeight ?? 120);
  }

  let letterSpacing = track.letterSpacing;
  if (kfs?.['letterSpacing']) {
    letterSpacing = evaluateNumericKeyframes(kfs['letterSpacing'], frame, track.letterSpacing ?? 0);
  }

  let cornerRadius = track.cornerRadius;
  if (kfs?.['cornerRadius']) {
    cornerRadius = evaluateNumericKeyframes(kfs['cornerRadius'], frame, track.cornerRadius ?? 0);
  }

  // Template values interpolation (e.g. values.spacing, values.speed, values.fov)
  const resolvedValues: Record<string, any> = { ...track.values };
  if (kfs) {
    for (const [key, channel] of Object.entries(kfs)) {
      if (key.startsWith('values.')) {
        const valKey = key.replace('values.', '');
        const fallback = track.values?.[valKey] ?? 0;
        if (typeof fallback === 'number') {
          resolvedValues[valKey] = evaluateNumericKeyframes(channel, frame, fallback);
        }
      }
    }
  }

  return {
    opacity,
    transform: { x, y, scale, rotation },
    fontSize,
    color,
    lineHeight,
    letterSpacing,
    cornerRadius,
    values: resolvedValues,
  };
}

/**
 * Keyframe helper methods
 */
export function addOrUpdateKeyframe<T = number>(
  keyframes: Keyframe<T>[] = [],
  frame: number,
  value: T,
  easing: KeyframeEasing = 'easeInOut',
  bezier?: Bezier
): Keyframe<T>[] {
  const next = keyframes.filter((k) => k.frame !== frame);
  const id = `kf_${Math.random().toString(36).slice(2, 9)}`;
  next.push({ id, frame, value, easing, bezier });
  return next.sort((a, b) => a.frame - b.frame);
}

export function removeKeyframeById<T = number>(
  keyframes: Keyframe<T>[] = [],
  keyframeId: string
): Keyframe<T>[] {
  return keyframes.filter((k) => k.id !== keyframeId);
}

export function moveKeyframeToFrame<T = number>(
  keyframes: Keyframe<T>[] = [],
  keyframeId: string,
  targetFrame: number
): Keyframe<T>[] {
  const target = keyframes.find((k) => k.id === keyframeId);
  if (!target) return keyframes;
  const filtered = keyframes.filter((k) => k.id !== keyframeId && k.frame !== targetFrame);
  filtered.push({ ...target, frame: targetFrame });
  return filtered.sort((a, b) => a.frame - b.frame);
}

export function findKeyframeAtFrame<T = number>(
  keyframes: Keyframe<T>[] | undefined,
  frame: number,
  tolerance = 0
): Keyframe<T> | undefined {
  if (!keyframes) return undefined;
  return keyframes.find((k) => Math.abs(k.frame - frame) <= tolerance);
}

export function getNearestKeyframeFrames(
  keyframes: Keyframe<any>[] | undefined,
  currentFrame: number
): { prev?: number; next?: number } {
  if (!keyframes || keyframes.length === 0) return {};
  const sorted = [...keyframes].sort((a, b) => a.frame - b.frame);
  let prev: number | undefined;
  let next: number | undefined;

  for (const k of sorted) {
    if (k.frame < currentFrame) {
      prev = k.frame;
    } else if (k.frame > currentFrame && next === undefined) {
      next = k.frame;
      break;
    }
  }

  return { prev, next };
}
