// ============================================================
//  TEMPLATE MORPHING & SECONDARY DYNAMICS
//  Pure pose-level interpolation between two templates (2D & 3D)
//  plus composable secondary motion (wave, float, velocity bend).
// ============================================================

import type { LayerTransform, LayerTransform3D } from './types';
import { clamp, lerp } from './motion';

export type MorphEasing = 'quint' | 'cubic' | 'expo' | 'spring';

export interface TrackMorphSpec {
  targetTrackId: string;
  durationFrames: number;
  stagger: number; // 0..0.7
  arc: number;     // px arc lift during transition
  easing: MorphEasing;
}

export interface TrackDynamics {
  waveDepth?: number;    // 0..1.5
  waveFreq?: number;     // 0.2..4
  waveSpeed?: number;    // 0..4
  dispY?: number;        // 0..120 px
  dispZ?: number;        // 0..240 px
  dispSpeed?: number;    // 0..4
  dispOffset?: number;   // 0..2
  velocityBend?: number; // 0..2
  orbitX?: number;       // -2..2
  orbitY?: number;       // -2..2
  orbitZ?: number;       // -2..2
}

export const DEFAULT_MORPH_SPEC: Omit<TrackMorphSpec, 'targetTrackId'> = {
  durationFrames: 24,
  stagger: 0.28,
  arc: 110,
  easing: 'quint',
};

export const DEFAULT_TRACK_DYNAMICS: Required<TrackDynamics> = {
  waveDepth: 0,
  waveFreq: 1.2,
  waveSpeed: 1.2,
  dispY: 0,
  dispZ: 0,
  dispSpeed: 1.2,
  dispOffset: 0.55,
  velocityBend: 0,
  orbitX: 0,
  orbitY: 0,
  orbitZ: 0,
};

export function resolveMorphWindow(
  track: { inFrame: number; outFrame: number; morphTo?: TrackMorphSpec },
  frame: number,
  totalFrames: number,
): { targetTrackId: string; progress: number; spec: TrackMorphSpec } | null {
  const spec = track.morphTo;
  if (!spec || !spec.targetTrackId) return null;
  const total = Math.max(1, Math.round(totalFrames));
  const inF = clamp(Math.round(track.inFrame), 0, total - 1);
  const outF = clamp(Math.round(track.outFrame), inF + 1, total);
  const length = outF - inF;
  const dur = clamp(Math.round(spec.durationFrames || 24), 2, Math.max(2, length));
  const start = outF - dur;
  if (frame < start || frame >= outF) return null;
  return {
    targetTrackId: spec.targetTrackId,
    progress: clamp((frame - start) / dur, 0, 1),
    spec,
  };
}

export function morphEase(t: number, easing: MorphEasing = 'quint'): number {
  const x = clamp(t, 0, 1);
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  switch (easing) {
    case 'cubic':
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    case 'expo':
      return x < 0.5
        ? Math.pow(2, 20 * x - 10) / 2
        : (2 - Math.pow(2, -20 * x + 10)) / 2;
    case 'spring': {
      // Smoothly settled spring curve reaching 1.0 at x = 1
      const raw = 1 - Math.exp(-6.5 * x) * Math.cos(x * Math.PI * 2.5);
      const endVal = 1 - Math.exp(-6.5) * Math.cos(Math.PI * 2.5);
      return raw / endVal;
    }
    case 'quint':
    default:
      return x < 0.5 ? 16 * x ** 5 : 1 - Math.pow(-2 * x + 2, 5) / 2;
  }
}

function lerpAngle(a: number, b: number, t: number): number {
  const tau = Math.PI * 2;
  let diff = ((b - a) % tau + tau) % tau;
  if (diff > Math.PI) diff -= tau;
  return a + diff * t;
}

type Quat = { x: number; y: number; z: number; w: number };

function eulerXYZToQuat(rx: number, ry: number, rz: number): Quat {
  const cx = Math.cos(rx * 0.5);
  const sx = Math.sin(rx * 0.5);
  const cy = Math.cos(ry * 0.5);
  const sy = Math.sin(ry * 0.5);
  const cz = Math.cos(rz * 0.5);
  const sz = Math.sin(rz * 0.5);
  return {
    x: sx * cy * cz + cx * sy * sz,
    y: cx * sy * cz - sx * cy * sz,
    z: cx * cy * sz + sx * sy * cz,
    w: cx * cy * cz - sx * sy * sz,
  };
}

function slerpQuat(a: Quat, b: Quat, t: number): Quat {
  let bx = b.x, by = b.y, bz = b.z, bw = b.w;
  let dot = a.x * bx + a.y * by + a.z * bz + a.w * bw;
  if (dot < 0) {
    dot = -dot;
    bx = -bx;
    by = -by;
    bz = -bz;
    bw = -bw;
  }
  if (dot > 0.9995) {
    const x = lerp(a.x, bx, t);
    const y = lerp(a.y, by, t);
    const z = lerp(a.z, bz, t);
    const w = lerp(a.w, bw, t);
    const len = Math.hypot(x, y, z, w) || 1;
    return { x: x / len, y: y / len, z: z / len, w: w / len };
  }
  const theta0 = Math.acos(clamp(dot, -1, 1));
  const theta = theta0 * t;
  const sinTheta = Math.sin(theta);
  const sinTheta0 = Math.sin(theta0);
  const s0 = Math.cos(theta) - (dot * sinTheta) / sinTheta0;
  const s1 = sinTheta / sinTheta0;
  return {
    x: s0 * a.x + s1 * bx,
    y: s0 * a.y + s1 * by,
    z: s0 * a.z + s1 * bz,
    w: s0 * a.w + s1 * bw,
  };
}

function cardMorphT(index: number, count: number, progress: number, spec: TrackMorphSpec): number {
  const stagger = clamp(spec.stagger ?? 0.28, 0, 0.75);
  const delay = count > 1 ? (index / (count - 1)) * stagger : 0;
  const lp = clamp((progress - delay) / Math.max(0.05, 1 - stagger), 0, 1);
  return morphEase(lp, spec.easing);
}

export function morphPose2D(
  a: LayerTransform,
  b: LayerTransform,
  index: number,
  count: number,
  progress: number,
  spec: TrackMorphSpec,
): LayerTransform {
  const e = cardMorphT(index, count, progress, spec);
  const arcLift = Math.sin(e * Math.PI) * (spec.arc ?? 0);
  return {
    x: lerp(a.x, b.x, e),
    y: lerp(a.y, b.y, e) - arcLift,
    scale: lerp(a.scale, b.scale, e),
    rotation: lerpAngle(a.rotation, b.rotation, e),
    alpha: lerp(a.alpha, b.alpha, e),
    skewX: lerp(a.skewX ?? 0, b.skewX ?? 0, e),
    skewY: lerp(a.skewY ?? 0, b.skewY ?? 0, e),
    scaleX: lerp(a.scaleX ?? 1, b.scaleX ?? 1, e),
    scaleY: lerp(a.scaleY ?? 1, b.scaleY ?? 1, e),
    dim: lerp(a.dim ?? 0, b.dim ?? 0, e),
    depth: lerp(a.depth, b.depth, e),
    pivot: e < 0.5 ? a.pivot : b.pivot,
    clip: e < 0.5 ? a.clip : b.clip,
    taper: e < 0.5 ? a.taper : b.taper,
  };
}

export function morphPose3D(
  a: LayerTransform3D,
  b: LayerTransform3D,
  index: number,
  count: number,
  progress: number,
  spec: TrackMorphSpec,
): LayerTransform3D {
  const e = cardMorphT(index, count, progress, spec);
  const arcLift = Math.sin(e * Math.PI) * (spec.arc ?? 0);
  const qA = a.quaternion ?? eulerXYZToQuat(a.rotationX ?? 0, a.rotationY ?? 0, a.rotationZ ?? 0);
  const qB = b.quaternion ?? eulerXYZToQuat(b.rotationX ?? 0, b.rotationY ?? 0, b.rotationZ ?? 0);
  const q = slerpQuat(qA, qB, e);

  return {
    ...(e < 0.5 ? a : b),
    x: lerp(a.x, b.x, e),
    y: lerp(a.y, b.y, e) - arcLift,
    z: lerp(a.z, b.z, e) + arcLift * 0.45,
    quaternion: q,
    rotationX: undefined,
    rotationY: undefined,
    rotationZ: undefined,
    scale: lerp(a.scale, b.scale, e),
    scaleX: lerp(a.scaleX ?? 1, b.scaleX ?? 1, e),
    scaleY: lerp(a.scaleY ?? 1, b.scaleY ?? 1, e),
    alpha: lerp(a.alpha, b.alpha, e),
    dim: lerp(a.dim ?? 0, b.dim ?? 0, e),
    bend: lerp(a.bend ?? 0, b.bend ?? 0, e),
    thickness: lerp(a.thickness ?? 0, b.thickness ?? 0, e),
    materialExposure: lerp(a.materialExposure ?? 1, b.materialExposure ?? 1, e),
  };
}

export function applySecondaryDynamics2D(
  pose: LayerTransform,
  index: number,
  timeSec: number,
  dyn?: TrackDynamics,
): LayerTransform {
  if (!dyn) return pose;
  const dispY = dyn.dispY ?? 0;
  const waveDepth = dyn.waveDepth ?? 0;
  if (!dispY && !waveDepth) return pose;

  const next = { ...pose };
  if (dispY) {
    const w = Math.sin(timeSec * ((dyn.dispSpeed ?? 1.2) * 1.6) + index * (dyn.dispOffset ?? 0.55));
    next.y += dispY * w;
  }
  if (waveDepth) {
    const freq = (dyn.waveFreq ?? 1.2) * 0.008;
    const speed = (dyn.waveSpeed ?? 1.2) * 2.2;
    const wave = Math.sin(timeSec * speed - next.x * freq);
    next.y += wave * waveDepth * 18;
    next.scale *= 1 + wave * waveDepth * 0.04;
  }
  return next;
}

export function applySecondaryDynamics3D(
  pose: LayerTransform3D,
  index: number,
  timeSec: number,
  dyn?: TrackDynamics,
  velocity?: { dx: number; dy: number; dz: number },
): LayerTransform3D {
  if (!dyn) return pose;
  const dispY = dyn.dispY ?? 0;
  const dispZ = dyn.dispZ ?? 0;
  const waveDepth = dyn.waveDepth ?? 0;
  const velocityBend = dyn.velocityBend ?? 0;
  if (!dispY && !dispZ && !waveDepth && !velocityBend) return pose;

  const next = { ...pose };
  if (dispY || dispZ) {
    const w = Math.sin(timeSec * ((dyn.dispSpeed ?? 1.2) * 1.6) + index * (dyn.dispOffset ?? 0.55));
    next.y += dispY * w;
    next.z += dispZ * 0.5 * w;
  }
  if (waveDepth) {
    const freq = (dyn.waveFreq ?? 1.2) * 0.006;
    const speed = (dyn.waveSpeed ?? 1.2) * 2.2;
    const wave = Math.sin(timeSec * speed - next.x * freq);
    next.z += wave * waveDepth * 70;
    next.bend = clamp((next.bend ?? 0) + wave * waveDepth * 0.22, -0.45, 0.45);
  }
  if (velocityBend && velocity) {
    const speed = Math.hypot(velocity.dx, velocity.dy, velocity.dz);
    const sign = velocity.dx >= 0 ? 1 : -1;
    const flex = clamp((speed / 28) * velocityBend * 0.25, 0, 0.42) * sign;
    next.bend = clamp((next.bend ?? 0) + flex, -0.45, 0.45);
  }
  return next;
}
