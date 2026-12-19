import { TAU, clamp01, lerp, sstep, smoother, sin2, wrap, ease, expoIn, expoOut, expoInOut, spring, windowed, speedRamp, E0, launch, land, beat, transit, stepU, rel, dU, sgn, ab, wrapFade, stripFill, laneFill, fillSlots, FILL_X, FILL_Y, M, T, RX, RY, RZ, applyMatrix4, decomposeMatrix, frame3, bezier3, hash2, rnd, eyeZ, fitS } from '../templates/alignCanvasMath';

export interface BeatTimingConfig {
  hold: number;
  beats: number;
  n: number;
  pre?: number;
}

export interface BeatTimingResult {
  beatProgress: number;      // 0..1 within current beat
  isTransit: boolean;        // true during transition, false during hold
  transitProgress: number;   // 0..1 during transition
  holdProgress: number;      // 0..1 during hold
  beatIndex: number;         // current beat index
  globalProgress: number;    // 0..1 overall
}

export interface CineConfig {
  hold: number;              // fraction of beat spent holding (0..1)
  mblur: number;             // motion blur strength (0..2)
  shutterAngle: number;      // shutter angle in degrees (0..360)
  sampleCount: number;       // velocity samples
  overshoot: number;         // overshoot amount (0..1)
  settle: number;            // settle time factor (0..1)
  anticipation: number;      // anticipation/backwards dip (0..1)
}

export interface CineCameraConfig {
  follow: number;            // how much camera follows subject (0..1)
  creep: number;             // how much camera pushes in during hold (0..1)
  handheld: number;          // handheld shake amount (0..1)
  rollFactor: number;        // roll with sideways motion (0..1)
}

/**
 * Computes beat-based timing for a card at index i
 * Based on AlignCanvas's beat() and transit() functions
 */
export function computeBeatTiming(
  i: number,
  p: number,
  n: number,
  hold: number,
  pre: number = 1
): BeatTimingResult {
  const cardBeat = wrap(p * n - i + pre, n) - pre;
  const tr = Math.min(0.85, Math.max(0.2, 1 - hold));
  const Te = tr * 1.3;  // entrance duration (including settle)
  const Tx = tr * 0.6;  // exit duration
  const tx0 = 1 - Te - Tx * 0.3;  // exit start

  const e = (cardBeat + Te) / Te;  // entrance progress
  const f = (cardBeat - tx0) / Tx; // exit progress

  const isEntrance = cardBeat < 0;
  const isHold = cardBeat >= 0 && cardBeat < tx0;
  const isExit = cardBeat >= tx0 && cardBeat < 1;
  const isAfter = cardBeat >= 1;

  let beatProgress = 0;
  let transitProgress = 0;
  let holdProgress = 0;

  if (isEntrance) {
    beatProgress = clamp01((cardBeat + Te) / Te);
    transitProgress = clamp01(Math.pow(beatProgress, 1.5));
  } else if (isHold) {
    beatProgress = 1;
    holdProgress = clamp01(cardBeat / tx0);
  } else if (isExit) {
    beatProgress = 1;
    transitProgress = clamp01(f);
  } else {
    beatProgress = 0;
  }

  return {
    beatProgress,
    isTransit: isEntrance || isExit,
    transitProgress,
    holdProgress,
    beatIndex: Math.floor(p * n) % n,
    globalProgress: p,
  };
}

/**
 * AlignCanvas-style landing function: expo-out with overshoot and settle
 */
export function cineLand(q: number, os: number = 0.03, k: number = 8): number {
  if (q <= 0) return 0;
  if (q >= 1) return 1;
  const w = lerp(3, 10, Math.sqrt(clamp01(os / 0.08)));
  const v = 1 - Math.exp(-k * q) * Math.cos(w * q);
  return lerp(v, 1, smoother(0.75, 1, q));
}

/**
 * AlignCanvas-style launch function: expo-in with anticipation dip
 */
export function cineLaunch(q: number, ant: number = 0): number {
  q = clamp01(q);
  return ((expoIn(q) - E0) / (1 - E0) + q * q * q) / 2 - ant * sin2(Math.min(1, q / 0.55)) * (q < 0.55 ? 1 : 0);
}

/**
 * AlignCanvas-style windowed function for effects that only apply during part of a beat
 */
export function cineWindowed(t: number, start: number, end: number, falloff = 0): number {
  if (t <= start) return 0;
  if (t >= end) return 1;
  const p = (t - start) / (end - start);
  return falloff > 0 ? 1 - Math.pow(1 - p, falloff) : p;
}

/**
 * Virtual camera applied inside the layout (so motion blur sees what the camera sees)
 * Based on AlignCanvas's view() function
 */
export interface VirtualCamera {
  x: number;
  y: number;
  z: number;
  r: number;
}

export function applyVirtualCamera(
  layout: { x?: number; y?: number; z?: number; rz?: number; rx?: number; ry?: number; s?: number },
  cam: VirtualCamera
): typeof layout {
  const x = (layout.x || 0) - cam.x;
  const y = (layout.y || 0) - cam.y;
  const c = Math.cos(cam.r);
  const s = Math.sin(cam.r);
  return {
    ...layout,
    x: x * c + y * s,
    y: -x * s + y * c,
    z: (layout.z || 0) + cam.z,
    rz: (layout.rz || 0) - cam.r,
  };
}

/**
 * Computes virtual camera position based on layout contributions
 * Based on AlignCanvas's cometPan/cometCam functions
 */
export function computeVirtualCamera(
  layouts: Array<{ x?: number; y?: number; z?: number; _e?: number; _f?: number } | null>,
  config: CineCameraConfig,
  p: number,
  n: number
): VirtualCamera {
  let x = 0, y = 0, z = 0;
  
  for (let k = 0; k < n; k++) {
    const L = layouts[k];
    if (!L) continue;
    
    const pr = 1 / Math.max(0.5, 1 - (L.z || 0));
    const a = smoother(0.2, 0.55, L._e || 0) * (1 - smoother(0, 0.45, L._f || 0));
    x += a * (L.x || 0) * pr;
    y += a * (L.y || 0) * pr;
    z += smoother(-0.5, 0.5, k) * (1 - smoother(0, 0.5, L._f || 0));
  }
  
  // Handheld shake
  const hh = config.handheld;
  const wobble = (t: number, freq: number, octaves: number) => {
    let sum = 0, amp = 1;
    for (let i = 0; i < octaves; i++) {
      sum += amp * Math.sin(t * freq * (i + 1) * TAU);
      amp *= 0.5;
    }
    return sum;
  };
  
  return {
    x: x * config.follow * 0.3 + hh * 0.02 * wobble(p, 0.3, 3),
    y: y * config.follow * 0.22 + hh * 0.015 * wobble(p, 0.7, 3),
    z: z * config.creep * 0.32,
    r: -Math.max(-0.06, Math.min(0.06, 0)) * config.follow + hh * 0.006 * wobble(p, 0.1, 2),
  };
}

/**
 * Higher-order function that wraps a layout function with cine motion blur
 * The wrapper samples layout at p ± Δp to compute velocity for motion blur
 */
export interface CineWrapperOptions {
  config: CineConfig;
  cameraConfig?: CineCameraConfig;
  n: number;
}

export function createCineWrapper(
  layoutFn: (i: number, P: any, E: any) => any,
  options: CineWrapperOptions
): (i: number, P: any, E: any) => any {
  const { config, cameraConfig, n } = options;
  
  return (i: number, P: any, E: any) => {
    // This would be called during render with velocity buffer
    // For now, return the base layout with cine metadata
    const result = layoutFn(i, P, E);
    
    // Add cine metadata for velocity computation
    return {
      ...result,
      _cine: {
        hold: config.hold,
        mblur: config.mblur,
        shutterAngle: config.shutterAngle,
        sampleCount: config.sampleCount,
      },
    };
  };
}

/**
 * Speed ramp for beat-synchronized easing
 * Based on AlignCanvas's speedRamp function
 */
export function cineSpeedRamp(t: number, hold: number): number {
  const tr = Math.min(0.85, Math.max(0.2, 1 - hold));
  if (t < tr * 0.5) return expoIn(t / (tr * 0.5)) * 0.5;
  if (t < tr) return 0.5 + expoOut((t - tr * 0.5) / (tr * 0.5)) * 0.5;
  return 1;
}

/**
 * Spring function for ripple effects
 */
export function cineSpring(t: number, damping: number = 0.55, stiffness: number = 1.05): number {
  const w = Math.sqrt(stiffness);
  const d = damping * w;
  if (d >= 1) return 1 - Math.exp(-d * w * t) * (1 + d * w * t);
  const wd = w * Math.sqrt(1 - d * d);
  return 1 - Math.exp(-d * w * t) * (Math.cos(wd * t) + (d * w / wd) * Math.sin(wd * t));
}

/**
 * AlignCanvas-style wobble for handheld camera
 */
export function cineWobble(t: number, freq: number, octaves: number = 3): number {
  let sum = 0, amp = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * Math.sin(t * freq * (i + 1) * TAU);
    amp *= 0.5;
  }
  return sum;
}

/**
 * Studio preset: pre-configured cine settings for cinematic templates
 */
export const CINE_STUDIO = {
  hold: 0.45,
  mblur: 1.0,
  shutterAngle: 180,
  sampleCount: 16,
  overshoot: 0.03,
  settle: 0.75,
  anticipation: 0.0,
};

/**
 * Creates a complete cine configuration from AlignCanvas template params
 */
export function createCineConfigFromParams(params: Record<string, any>): CineConfig {
  return {
    hold: params.hold ?? 0.5,
    mblur: params.mblur ?? 1,
    shutterAngle: params.shutterAngle ?? 180,
    sampleCount: params.sampleCount ?? 16,
    overshoot: params.overshoot ?? 0.03,
    settle: params.settle ?? 0.75,
    anticipation: params.anticipation ?? 0,
  };
}

export function createCineCameraConfigFromParams(params: Record<string, any>): CineCameraConfig {
  return {
    follow: params.follow ?? 0.5,
    creep: params.creep ?? 0.5,
    handheld: params.handheld ?? 0,
    rollFactor: params.rollFactor ?? 0.5,
  };
}