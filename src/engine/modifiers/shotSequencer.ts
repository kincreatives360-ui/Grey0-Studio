import { resolveCompositionFrame, resolveCompositionTimeline } from '../../lib/studio/shotSequencer';
import { evaluateCardTransitionProgress } from '../../lib/transitions';
import type { StudioComposition, StudioMorphBridge, StudioShot } from '../../lib/studio/types';
import type { Grey0Frame } from '../ir/types';

export type Grey0Shot = StudioShot;
export type Grey0ShotTransition = StudioMorphBridge;
export type Grey0Sequence = StudioComposition;

export interface Grey0ShotEvaluation {
  kind: 'shot' | 'morph';
  shotId: string;
  toShotId?: string;
  localFrame: number;
  progress: number;
  totalFrames: number;
  totalSec: number;
}

export function evaluateGrey0ShotSequence(sequence: Grey0Sequence, timeSec: number): Grey0ShotEvaluation {
  const safeTime = Number.isFinite(timeSec) ? timeSec : 0;
  const fps = Math.max(1, Number.isFinite(sequence.fps) ? sequence.fps : 30);
  const timeline = resolveCompositionTimeline(sequence);
  const globalFrame = safeTime * fps;
  const resolved = resolveCompositionFrame(sequence, globalFrame);

  if (resolved.kind === 'shot') {
    return {
      kind: 'shot',
      shotId: resolved.shot.id,
      localFrame: resolved.localFrame,
      progress: 0,
      totalFrames: timeline.totalFrames,
      totalSec: timeline.totalSec,
    };
  }
  return {
    kind: 'morph',
    shotId: resolved.fromShot.id,
    toShotId: resolved.toShot.id,
    localFrame: resolved.fromFrame,
    progress: resolved.progress,
    totalFrames: timeline.totalFrames,
    totalSec: timeline.totalSec,
  };
}

export function applyGrey0ShotModifier(
  frame: Grey0Frame,
  sequence: Grey0Sequence,
  timeSec: number,
  transitionSpec?: { preset: string; duration: number; stagger: number },
): Grey0Frame {
  const evaluation = evaluateGrey0ShotSequence(sequence, timeSec);
  const fromShot = sequence.shots.find((s) => s.id === evaluation.shotId);
  const toShot = evaluation.toShotId ? sequence.shots.find((s) => s.id === evaluation.toShotId) : undefined;

  if (fromShot?.camera) {
    const a: [number, number, number] = [fromShot.camera.x, fromShot.camera.y, fromShot.camera.distance];
    const b: [number, number, number] = toShot?.camera
      ? [toShot.camera.x, toShot.camera.y, toShot.camera.distance]
      : a;
    const t = evaluation.kind === 'morph' ? evaluation.progress : 0;
    frame.camera.position = [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
    ];
    const fovDeg = fromShot.camera.fov + ((toShot?.camera?.fov ?? fromShot.camera.fov) - fromShot.camera.fov) * t;
    frame.camera.fovRadians = (fovDeg * Math.PI) / 180;
  }

  if (transitionSpec && transitionSpec.preset !== 'none') {
    const count = Math.max(1, frame.nodes.length);
    for (let i = 0; i < frame.nodes.length; i++) {
      const progress = evaluateCardTransitionProgress(
        i,
        count,
        timeSec,
        evaluation.totalSec,
        transitionSpec,
        false,
      );
      if (progress.active || progress.isBefore) {
        frame.nodes[i].opacity *= Math.max(0, Math.min(1, progress.t));
      }
    }
  }

  return frame;
}
