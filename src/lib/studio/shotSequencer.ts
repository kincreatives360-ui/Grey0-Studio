import { clamp } from '@/lib/motion';
import type { Pose3D } from '@/lib/behaviors/types';
import type {
  StudioCameraRig,
  StudioComposition,
  StudioMorphBridge,
  StudioShot,
} from './types';

export interface SequenceSegment {
  kind: 'shot' | 'morph';
  id: string;
  label: string;
  startFrame: number;
  endFrame: number;
  shotId?: string;
  bridge?: StudioMorphBridge;
  fromShotId?: string;
  toShotId?: string;
}

export interface CompositionTimeline {
  totalFrames: number;
  totalSec: number;
  segments: SequenceSegment[];
}

export type ResolvedCompositionFrame =
  | { kind: 'shot'; shot: StudioShot; localFrame: number }
  | {
      kind: 'morph';
      fromShot: StudioShot;
      toShot: StudioShot;
      bridge: StudioMorphBridge;
      progress: number;
      fromFrame: number;
      toFrame: number;
    };

export function evalMorphEasing(t: number, easing: StudioMorphBridge['easing']): number {
  const x = clamp(t, 0, 1);
  if (easing === 'cubic') return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  if (easing === 'expo') return x === 0 ? 0 : x === 1 ? 1 : x < 0.5 ? Math.pow(2, 20 * x - 10) / 2 : (2 - Math.pow(2, -20 * x + 10)) / 2;
  if (easing === 'spring') {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const raw = 1 - Math.exp(-6 * x) * Math.cos(2.5 * Math.PI * x);
    return clamp(raw, 0, 1.08);
  }
  // quint (default)
  return x < 0.5 ? 16 * Math.pow(x, 5) : 1 - Math.pow(-2 * x + 2, 5) / 2;
}

export function effectiveShotDuration(shot: StudioShot): number {
  const inS = Math.max(0, shot.inSec ?? 0);
  const outS = Math.min(shot.durationSec, shot.outSec ?? shot.durationSec);
  return Math.max(0.25, outS - inS);
}

export function resolveCompositionTimeline(comp: StudioComposition): CompositionTimeline {
  const fps = Math.max(1, comp.fps);
  const segments: SequenceSegment[] = [];
  let cursor = 0;

  for (let i = 0; i < comp.shots.length; i++) {
    const shot = comp.shots[i];
    const shotFrames = Math.max(1, Math.round(effectiveShotDuration(shot) * fps));
    segments.push({
      kind: 'shot',
      id: shot.id,
      label: shot.name,
      startFrame: cursor,
      endFrame: cursor + shotFrames,
      shotId: shot.id,
    });
    cursor += shotFrames;

    const nextShot = comp.shots[i + 1];
    if (nextShot) {
      const bridge = comp.morphs.find((m) => m.fromShotId === shot.id && m.toShotId === nextShot.id);
      if (bridge && bridge.style !== 'cut' && bridge.durationSec > 0.02) {
        const morphFrames = Math.max(1, Math.round(bridge.durationSec * fps));
        segments.push({
          kind: 'morph',
          id: bridge.id,
          label: `Morph (${bridge.style})`,
          startFrame: cursor,
          endFrame: cursor + morphFrames,
          bridge,
          fromShotId: shot.id,
          toShotId: nextShot.id,
        });
        cursor += morphFrames;
      }
    }
  }

  const totalFrames = Math.max(1, cursor);
  return { totalFrames, totalSec: totalFrames / fps, segments };
}

export function resolveCompositionFrame(
  comp: StudioComposition,
  globalFrame: number,
): ResolvedCompositionFrame {
  const tl = resolveCompositionTimeline(comp);
  const safeFrame = Number.isFinite(globalFrame) ? globalFrame : 0;
  const f = ((safeFrame % tl.totalFrames) + tl.totalFrames) % tl.totalFrames;
  const fps = Math.max(1, Number.isFinite(comp.fps) ? comp.fps : 30);

  for (const seg of tl.segments) {
    if (f >= seg.startFrame && f < seg.endFrame) {
      if (seg.kind === 'shot' && seg.shotId) {
        const shot = comp.shots.find((s) => s.id === seg.shotId) ?? comp.shots[0];
        const inFrames = Math.max(0, Math.round((shot.inSec ?? 0) * fps));
        return { kind: 'shot', shot, localFrame: (f - seg.startFrame) + inFrames };
      }
      if (seg.kind === 'morph' && seg.bridge && seg.fromShotId && seg.toShotId) {
        const fromShot = comp.shots.find((s) => s.id === seg.fromShotId) ?? comp.shots[0];
        const toShot = comp.shots.find((s) => s.id === seg.toShotId) ?? comp.shots[0];
        const span = Math.max(1, seg.endFrame - seg.startFrame);
        const progress = span > 1 ? clamp((f - seg.startFrame) / (span - 1), 0, 1) : 1;
        const fromEnd = Math.max(0, Math.round((fromShot.outSec ?? fromShot.durationSec) * fps) - 1);
        const toStart = Math.max(0, Math.round((toShot.inSec ?? 0) * fps));
        return {
          kind: 'morph',
          fromShot,
          toShot,
          bridge: seg.bridge,
          progress,
          fromFrame: fromEnd,
          toFrame: toStart,
        };
      }
    }
  }

  return { kind: 'shot', shot: comp.shots[0], localFrame: 0 };
}

export function interpolateMorphPose(
  from: Pose3D,
  to: Pose3D,
  progress: number,
  index: number,
  count: number,
  bridge: StudioMorphBridge,
): Pose3D {
  const stagger = clamp(bridge.stagger, 0, 0.75);
  const normIdx = count > 1 ? index / (count - 1) : 0;
  const localT =
    stagger > 0.001
      ? clamp((progress - normIdx * stagger) / Math.max(0.05, 1 - stagger), 0, 1)
      : clamp(progress, 0, 1);
  const e = evalMorphEasing(localT, bridge.easing);
  const bell = Math.sin(clamp(localT, 0, 1) * Math.PI);

  let x = from.x + (to.x - from.x) * e;
  let y = from.y + (to.y - from.y) * e;
  let z = from.z + (to.z - from.z) * e;
  let ry = from.ry + (to.ry - from.ry) * e;
  let rz = from.rz + (to.rz - from.rz) * e;

  if (bridge.style === 'arc') {
    y -= bridge.arcLift * bell;
    z += Math.abs(bridge.arcLift) * 0.45 * bell;
  } else if (bridge.style === 'swirl') {
    const theta = bell * Math.PI * 0.65 * (index % 2 === 0 ? 1 : -1);
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const nx = x * cos - z * sin;
    const nz = x * sin + z * cos;
    x = nx;
    z = nz + bridge.arcLift * 0.5 * bell;
    ry += theta * 0.5;
  } else if (bridge.style === 'cascade') {
    y -= bridge.arcLift * 0.65 * bell * (0.4 + 0.6 * normIdx);
    rz += 0.25 * bell * (normIdx - 0.5);
  }

  return {
    x,
    y,
    z,
    rx: from.rx + (to.rx - from.rx) * e,
    ry,
    rz,
    scale: Math.max(0.01, from.scale + (to.scale - from.scale) * e),
    scaleX: from.scaleX + (to.scaleX - from.scaleX) * e,
    scaleY: from.scaleY + (to.scaleY - from.scaleY) * e,
    alpha: clamp(from.alpha + (to.alpha - from.alpha) * e, 0, 1),
    dim: clamp(from.dim + (to.dim - from.dim) * e, 0, 1),
    bend: from.bend + (to.bend - from.bend) * e,
    curl: from.curl + (to.curl - from.curl) * e,
  };
}

export function interpolateMorphCamera(
  a: StudioCameraRig,
  b: StudioCameraRig,
  progress: number,
  easing: StudioMorphBridge['easing'],
): StudioCameraRig {
  const e = evalMorphEasing(progress, easing);
  const lerp = (u: number, v: number) => u + (v - u) * e;
  return {
    ...a,
    mode: e < 0.5 ? a.mode : b.mode,
    fov: lerp(a.fov, b.fov),
    distance: lerp(a.distance, b.distance),
    x: lerp(a.x, b.x),
    y: lerp(a.y, b.y),
    z: lerp(a.z, b.z),
    tilt: lerp(a.tilt, b.tilt),
    pan: lerp(a.pan, b.pan),
    roll: lerp(a.roll, b.roll),
    dofEnabled: a.dofEnabled || b.dofEnabled,
    focusDistance: lerp(a.focusDistance, b.focusDistance),
    aperture: lerp(a.aperture, b.aperture),
    bokehShape: e < 0.5 ? a.bokehShape : b.bokehShape,
  };
}
