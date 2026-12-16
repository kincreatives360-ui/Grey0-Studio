// ============================================================
//  TRANSITIONS & LIFECYCLE ENGINE — Universal Entrance & Exit Math
//
//  Provides card-level and track-level choreography for:
//  - Simple 2D fades, slides, pops, and staggered cascades
//  - Complex 3D fly-ins, spine-hinged magazine unfoldings,
//    page-curl peel entrances, and depth rotations
//  - Deterministic linear timeline progression [0, 1] without breaking
//    seamless cyclic loop presets.
// ============================================================

import type { LayerTransform, LayerTransform3D, TransformCtx, TransformLifecycle } from './types';
import { type EasingSpec, resolveEasing } from './easing';
import { clamp, lerp } from './motion';

export const ENTRANCE_PRESETS = [
  { id: 'none', label: 'None' },
  { id: 'fade-up', label: 'Fade Up (Rise)' },
  { id: 'fade-down', label: 'Fade Down (Drop)' },
  { id: 'slide-in-left', label: 'Slide in Left' },
  { id: 'slide-in-right', label: 'Slide in Right' },
  { id: 'pop-scale', label: 'Pop & Scale (Elastic)' },
  { id: 'elastic-drop', label: 'Elastic Drop' },
  { id: 'fly-3d-front', label: '3D Fly-In (Camera)' },
  { id: 'fly-3d-back', label: '3D Fly-In (Deep Space)' },
  { id: 'flip-cascade', label: '3D Flip Cascade' },
  { id: 'spiral-in', label: '3D Spiral In' },
  { id: 'magazine-unfold', label: '3D Magazine Unfold' },
  { id: 'zoom-blur', label: 'Zoom Inflow' },
  { id: 'split-reveal', label: 'Split Reveal' },
  { id: 'stagger-stair', label: 'Staircase Cascade' },
] as const;

export type EntrancePresetId = (typeof ENTRANCE_PRESETS)[number]['id'];

export const EXIT_PRESETS = [
  { id: 'none', label: 'None' },
  { id: 'fade-down', label: 'Fade Down (Drop)' },
  { id: 'fade-up', label: 'Fade Up (Rise)' },
  { id: 'slide-out-left', label: 'Slide out Left' },
  { id: 'slide-out-right', label: 'Slide out Right' },
  { id: 'pop-dissolve', label: 'Pop Dissolve' },
  { id: 'fly-3d-out', label: '3D Fly-Out' },
  { id: 'flip-out', label: '3D Flip Out' },
  { id: 'magazine-close', label: '3D Magazine Close' },
  { id: 'spiral-out', label: '3D Spiral Out' },
  { id: 'sink-collapse', label: 'Sink Collapse' },
] as const;

export type ExitPresetId = (typeof EXIT_PRESETS)[number]['id'];

export type StaggerOrder = 'forward' | 'reverse' | 'center-out' | 'random';

export interface TrackTransitionSpec {
  preset: string;
  duration: number;   // seconds (e.g. 0.8)
  stagger: number;    // seconds per card (e.g. 0.05)
  easing?: EasingSpec;
  order?: StaggerOrder;
  distance?: number;  // spatial multiplier 0.2 .. 3.0 (default 1)
  depth?: number;     // 3D depth multiplier 0.2 .. 3.0 (default 1)
}

export const DEFAULT_ENTRANCE_SPEC: TrackTransitionSpec = {
  preset: 'none',
  duration: 0.8,
  stagger: 0.05,
  easing: { id: 'cubicOut' },
  order: 'forward',
  distance: 1,
  depth: 1,
};

export const DEFAULT_EXIT_SPEC: TrackTransitionSpec = {
  preset: 'none',
  duration: 0.8,
  stagger: 0.05,
  easing: { id: 'cubicIn' },
  order: 'forward',
  distance: 1,
  depth: 1,
};

/**
 * Compute the card timing index based on stagger order
 */
export function getCardStaggerRank(index: number, count: number, order: StaggerOrder = 'forward'): number {
  if (count <= 1) return 0;
  switch (order) {
    case 'reverse':
      return count - 1 - index;
    case 'center-out': {
      const mid = (count - 1) / 2;
      return Math.abs(index - mid);
    }
    case 'random': {
      // Deterministic pseudo-random shuffle
      const hash = ((index * 2654435761) ^ (count * 1013904223)) >>> 0;
      return (hash % count);
    }
    case 'forward':
    default:
      return index;
  }
}

/**
 * Evaluate normalized card progress (0..1) during an entrance or exit window
 */
export function evaluateCardTransitionProgress(
  cardIndex: number,
  totalCards: number,
  trackTimeSec: number,
  trackTotalSec: number,
  spec: TrackTransitionSpec,
  isExit: boolean,
): { t: number; active: boolean; isBefore: boolean; isAfter: boolean } {
  const duration = Math.max(0.05, spec.duration || 0.8);
  const stagger = Math.max(0, spec.stagger || 0);
  const rank = getCardStaggerRank(cardIndex, totalCards, spec.order);
  const cardStartSec = isExit
    ? Math.max(0, trackTotalSec - duration - (totalCards - 1) * stagger) + rank * stagger
    : rank * stagger;

  const ease = resolveEasing(spec.easing ?? (isExit ? { id: 'cubicIn' } : { id: 'cubicOut' }));

  if (!isExit) {
    // Entrance: 0 at start, 1 when assembled
    if (trackTimeSec < cardStartSec) {
      return { t: 0, active: true, isBefore: true, isAfter: false };
    }
    const raw = clamp((trackTimeSec - cardStartSec) / duration, 0, 1);
    const t = ease(raw);
    return { t, active: raw < 1, isBefore: false, isAfter: raw >= 1 };
  } else {
    // Exit: 0 when assembled, 1 when fully exited
    if (trackTimeSec < cardStartSec) {
      return { t: 0, active: false, isBefore: true, isAfter: false };
    }
    const raw = clamp((trackTimeSec - cardStartSec) / duration, 0, 1);
    const t = ease(raw);
    return { t, active: true, isBefore: false, isAfter: raw >= 1 };
  }
}

/**
 * Build a high-level TransformLifecycle for templates to inspect if they choose.
 */
export function buildTransformLifecycle(
  trackTimeSec: number,
  trackTotalSec: number,
  entranceSpec?: TrackTransitionSpec,
  exitSpec?: TrackTransitionSpec,
): TransformLifecycle {
  const progress = clamp(trackTotalSec > 0 ? trackTimeSec / trackTotalSec : 0, 0, 1);
  const entDur = (entranceSpec && entranceSpec.preset !== 'none') ? entranceSpec.duration : 0;
  const exitDur = (exitSpec && exitSpec.preset !== 'none') ? exitSpec.duration : 0;

  const isEntrance = entDur > 0 && trackTimeSec < entDur;
  const isExit = exitDur > 0 && trackTimeSec >= (trackTotalSec - exitDur);
  const isSustain = !isEntrance && !isExit;

  const entranceT = entDur > 0 ? clamp(trackTimeSec / entDur, 0, 1) : 1;
  const exitT = exitDur > 0 ? clamp((trackTimeSec - (trackTotalSec - exitDur)) / exitDur, 0, 1) : 0;
  const sustainDur = Math.max(0.001, trackTotalSec - entDur - exitDur);
  const sustainT = clamp((trackTimeSec - entDur) / sustainDur, 0, 1);

  let phase: TransformLifecycle['phase'] = 'loop';
  if (entDur > 0 || exitDur > 0) {
    if (isEntrance) phase = 'entrance';
    else if (isExit) phase = 'exit';
    else phase = 'sustain';
  }

  return {
    phase,
    progress,
    entranceT,
    exitT,
    sustainT,
    isEntrance,
    isExit,
    isSustain,
    cardProgress: (cardIndex: number, totalCards: number, staggerSec = 0.05, durationSec = 0.8) => {
      const rank = getCardStaggerRank(cardIndex, totalCards);
      const start = rank * staggerSec;
      return clamp((trackTimeSec - start) / Math.max(1e-4, durationSec), 0, 1);
    },
  };
}

// ----------------------------------------------------------------------
// 3D TRANSITIONS BLENDER (Three.js / WebGL)
// ----------------------------------------------------------------------

export function applyEntrance3D(
  base: LayerTransform3D,
  spec: TrackTransitionSpec,
  cardIndex: number,
  totalCards: number,
  timeSec: number,
  totalSec: number,
): LayerTransform3D {
  if (!spec || spec.preset === 'none') return base;
  const { t, isBefore, isAfter } = evaluateCardTransitionProgress(cardIndex, totalCards, timeSec, totalSec, spec, false);
  if (isAfter) return base;

  const dist = spec.distance ?? 1;
  const depthK = spec.depth ?? 1;
  const invT = 1 - t; // 1 -> 0 as card enters

  // If before start, hide completely
  if (isBefore) {
    return { ...base, alpha: 0, scale: 0.0001 };
  }

  let x = base.x;
  let y = base.y;
  let z = base.z;
  let scale = base.scale;
  let alpha = base.alpha * t;
  let rotationX = base.rotationX ?? 0;
  let rotationY = base.rotationY ?? 0;
  let rotationZ = base.rotationZ ?? 0;
  let curl = base.curl;
  let bend = base.bend;
  let pivot = base.pivot;

  switch (spec.preset) {
    case 'fade-up':
      y += invT * 140 * dist;
      break;

    case 'fade-down':
      y -= invT * 140 * dist;
      break;

    case 'slide-in-left':
      x -= invT * 700 * dist;
      break;

    case 'slide-in-right':
      x += invT * 700 * dist;
      break;

    case 'pop-scale': {
      // Elastic pop
      const popScale = lerp(0.05, 1.0, t);
      scale *= popScale;
      break;
    }

    case 'elastic-drop':
      y -= invT * 450 * dist;
      rotationZ += invT * 0.15;
      break;

    case 'fly-3d-front':
      z += invT * 750 * depthK;
      rotationX -= invT * 0.45;
      scale *= (1 + invT * 0.4);
      break;

    case 'fly-3d-back':
      z -= invT * 1100 * depthK;
      rotationY += invT * 0.6;
      scale *= (1 - invT * 0.6);
      break;

    case 'flip-cascade':
      rotationY += invT * (Math.PI / 2);
      z -= invT * 300 * depthK;
      break;

    case 'spiral-in':
      z -= invT * 600 * depthK;
      rotationZ += invT * Math.PI;
      rotationY += invT * (Math.PI / 2);
      scale *= lerp(0.1, 1.0, t);
      break;

    case 'magazine-unfold': {
      // Spine hinge anchor at x = -0.5 (left edge)
      pivot = { x: -0.5, y: 0, z: 0 };
      // Flips open from 90° closed cover to 0° open
      const swingAngle = invT * (Math.PI / 2);
      rotationY += (cardIndex % 2 === 0 ? -swingAngle : swingAngle);
      // Dynamic page curl that settles flat
      const curlAmount = Math.sin(invT * Math.PI) * 0.45;
      curl = (curl ?? 0) + curlAmount;
      z += invT * 60 * depthK;
      break;
    }

    case 'zoom-blur':
      scale *= lerp(2.4, 1.0, t);
      alpha = base.alpha * Math.pow(t, 2);
      break;

    case 'split-reveal':
      x += (cardIndex % 2 === 0 ? -1 : 1) * invT * 500 * dist;
      break;

    case 'stagger-stair':
      x += invT * 200 * dist;
      y += invT * 200 * dist;
      z -= invT * 300 * depthK;
      break;

    default:
      alpha = base.alpha * t;
      break;
  }

  return {
    ...base,
    x, y, z,
    scale,
    alpha: clamp(alpha, 0, 1),
    rotationX,
    rotationY,
    rotationZ,
    curl,
    bend,
    pivot,
  };
}

export function applyExit3D(
  base: LayerTransform3D,
  spec: TrackTransitionSpec,
  cardIndex: number,
  totalCards: number,
  timeSec: number,
  totalSec: number,
): LayerTransform3D {
  if (!spec || spec.preset === 'none') return base;
  const { t, isBefore, isAfter } = evaluateCardTransitionProgress(cardIndex, totalCards, timeSec, totalSec, spec, true);
  if (isBefore) return base;

  const dist = spec.distance ?? 1;
  const depthK = spec.depth ?? 1;

  // If completed exit, hide completely
  if (isAfter) {
    return { ...base, alpha: 0, scale: 0.0001 };
  }

  let x = base.x;
  let y = base.y;
  let z = base.z;
  let scale = base.scale;
  let alpha = base.alpha * (1 - t);
  let rotationX = base.rotationX ?? 0;
  let rotationY = base.rotationY ?? 0;
  let rotationZ = base.rotationZ ?? 0;
  let curl = base.curl;
  let pivot = base.pivot;

  switch (spec.preset) {
    case 'fade-down':
      y += t * 140 * dist;
      break;

    case 'fade-up':
      y -= t * 140 * dist;
      break;

    case 'slide-out-left':
      x -= t * 700 * dist;
      break;

    case 'slide-out-right':
      x += t * 700 * dist;
      break;

    case 'pop-dissolve':
      scale *= (1 + t * 0.4);
      alpha = base.alpha * Math.max(0, 1 - t * 1.5);
      break;

    case 'fly-3d-out':
      z += t * 850 * depthK;
      rotationX += t * 0.4;
      scale *= (1 + t * 0.5);
      break;

    case 'flip-out':
      rotationY += t * (Math.PI / 2);
      z -= t * 300 * depthK;
      break;

    case 'magazine-close': {
      pivot = { x: -0.5, y: 0, z: 0 };
      const swingAngle = t * (Math.PI / 2);
      rotationY += (cardIndex % 2 === 0 ? -swingAngle : swingAngle);
      curl = (curl ?? 0) + Math.sin(t * Math.PI) * 0.45;
      break;
    }

    case 'spiral-out':
      z -= t * 700 * depthK;
      rotationZ -= t * Math.PI;
      rotationY -= t * (Math.PI / 2);
      scale *= lerp(1.0, 0.1, t);
      break;

    case 'sink-collapse':
      y += t * 400 * dist;
      scale *= (1 - t * 0.5);
      break;

    default:
      alpha = base.alpha * (1 - t);
      break;
  }

  return {
    ...base,
    x, y, z,
    scale,
    alpha: clamp(alpha, 0, 1),
    rotationX,
    rotationY,
    rotationZ,
    curl,
    pivot,
  };
}

// ----------------------------------------------------------------------
// 2D TRANSITIONS BLENDER (PixiJS)
// ----------------------------------------------------------------------

export function applyEntrance2D(
  base: LayerTransform,
  spec: TrackTransitionSpec,
  cardIndex: number,
  totalCards: number,
  timeSec: number,
  totalSec: number,
): LayerTransform {
  if (!spec || spec.preset === 'none') return base;
  const { t, isBefore, isAfter } = evaluateCardTransitionProgress(cardIndex, totalCards, timeSec, totalSec, spec, false);
  if (isAfter) return base;

  if (isBefore) {
    return { ...base, alpha: 0, scale: 0.0001 };
  }

  const dist = spec.distance ?? 1;
  const invT = 1 - t;

  let x = base.x;
  let y = base.y;
  let scale = base.scale;
  let alpha = base.alpha * t;
  let rotation = base.rotation;
  let skewX = base.skewX ?? 0;
  let skewY = base.skewY ?? 0;
  let pivot = base.pivot;

  switch (spec.preset) {
    case 'fade-up':
      y += invT * 140 * dist;
      break;

    case 'fade-down':
      y -= invT * 140 * dist;
      break;

    case 'slide-in-left':
      x -= invT * 700 * dist;
      break;

    case 'slide-in-right':
      x += invT * 700 * dist;
      break;

    case 'pop-scale':
      scale *= lerp(0.05, 1.0, t);
      break;

    case 'elastic-drop':
      y -= invT * 450 * dist;
      rotation += invT * 0.15;
      break;

    case 'flip-cascade':
    case 'fly-3d-front':
    case 'fly-3d-back':
      scale *= lerp(0.2, 1.0, t);
      skewX += invT * 0.4;
      break;

    case 'spiral-in':
      rotation += invT * Math.PI;
      scale *= lerp(0.1, 1.0, t);
      break;

    case 'magazine-unfold':
      pivot = { x: -0.5, y: 0 };
      skewY += (cardIndex % 2 === 0 ? -1 : 1) * invT * 0.5;
      scale *= lerp(0.5, 1.0, t);
      break;

    case 'zoom-blur':
      scale *= lerp(2.2, 1.0, t);
      alpha = base.alpha * Math.pow(t, 2);
      break;

    case 'split-reveal':
      x += (cardIndex % 2 === 0 ? -1 : 1) * invT * 500 * dist;
      break;

    case 'stagger-stair':
      x += invT * 200 * dist;
      y += invT * 200 * dist;
      break;

    default:
      alpha = base.alpha * t;
      break;
  }

  return {
    ...base,
    x, y,
    scale,
    alpha: clamp(alpha, 0, 1),
    rotation,
    skewX,
    skewY,
    pivot,
  };
}

export function applyExit2D(
  base: LayerTransform,
  spec: TrackTransitionSpec,
  cardIndex: number,
  totalCards: number,
  timeSec: number,
  totalSec: number,
): LayerTransform {
  if (!spec || spec.preset === 'none') return base;
  const { t, isBefore, isAfter } = evaluateCardTransitionProgress(cardIndex, totalCards, timeSec, totalSec, spec, true);
  if (isBefore) return base;

  if (isAfter) {
    return { ...base, alpha: 0, scale: 0.0001 };
  }

  const dist = spec.distance ?? 1;
  let x = base.x;
  let y = base.y;
  let scale = base.scale;
  let alpha = base.alpha * (1 - t);
  let rotation = base.rotation;
  let skewX = base.skewX ?? 0;
  let skewY = base.skewY ?? 0;
  let pivot = base.pivot;

  switch (spec.preset) {
    case 'fade-down':
      y += t * 140 * dist;
      break;

    case 'fade-up':
      y -= t * 140 * dist;
      break;

    case 'slide-out-left':
      x -= t * 700 * dist;
      break;

    case 'slide-out-right':
      x += t * 700 * dist;
      break;

    case 'pop-dissolve':
      scale *= (1 + t * 0.4);
      alpha = base.alpha * Math.max(0, 1 - t * 1.5);
      break;

    case 'flip-out':
    case 'fly-3d-out':
      scale *= (1 - t * 0.6);
      skewX += t * 0.4;
      break;

    case 'magazine-close':
      pivot = { x: -0.5, y: 0 };
      skewY += (cardIndex % 2 === 0 ? -1 : 1) * t * 0.5;
      break;

    case 'spiral-out':
      rotation -= t * Math.PI;
      scale *= lerp(1.0, 0.1, t);
      break;

    case 'sink-collapse':
      y += t * 400 * dist;
      scale *= (1 - t * 0.5);
      break;

    default:
      alpha = base.alpha * (1 - t);
      break;
  }

  return {
    ...base,
    x, y,
    scale,
    alpha: clamp(alpha, 0, 1),
    rotation,
    skewX,
    skewY,
    pivot,
  };
}
