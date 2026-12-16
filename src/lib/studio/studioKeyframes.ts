import {
  evaluateAngleKeyframes,
  evaluateNumericKeyframes,
} from '@/lib/keyframeInterpolation';
import type { Keyframe } from '@/lib/tracks';
import type { StudioCameraRig, StudioDisplacement, StudioLayer, StudioShot, StudioTransform3D } from './types';

export type StudioKeyframeProp = 'x' | 'y' | 'z' | 'rx' | 'ry' | 'rz' | 'scale' | 'opacity';

export const STUDIO_KEYFRAME_PROPS: Array<{ key: StudioKeyframeProp; label: string }> = [
  { key: 'x', label: 'Position X' },
  { key: 'y', label: 'Position Y' },
  { key: 'z', label: 'Depth Z' },
  { key: 'rx', label: 'Rotate X' },
  { key: 'ry', label: 'Rotate Y' },
  { key: 'rz', label: 'Rotate Z' },
  { key: 'scale', label: 'Scale' },
  { key: 'opacity', label: 'Opacity' },
];

export function evaluateStudioProp(
  keyframes: Record<string, Keyframe<number>[]> | undefined,
  prop: string,
  frame: number,
  fallback: number,
  isAngle = false,
): number {
  const ch = keyframes?.[prop];
  if (!ch || ch.length === 0) return fallback;
  return isAngle ? evaluateAngleKeyframes(ch, frame, fallback) : evaluateNumericKeyframes(ch, frame, fallback);
}

/**
 * Evaluates a StudioLayer's transform at a given frame using its keyframe tracks.
 * Zero-cost fast path when the layer has no keyframes.
 */
export function evaluateLayerTransformAtFrame(
  layer: Pick<StudioLayer, 'transform' | 'keyframes'>,
  frame: number,
): StudioTransform3D {
  const kfs = layer.keyframes;
  if (!kfs) return layer.transform;

  const base = layer.transform;
  return {
    ...base,
    x: kfs.x?.length ? evaluateNumericKeyframes(kfs.x, frame, base.x) : base.x,
    y: kfs.y?.length ? evaluateNumericKeyframes(kfs.y, frame, base.y) : base.y,
    z: kfs.z?.length ? evaluateNumericKeyframes(kfs.z, frame, base.z) : base.z,
    rx: kfs.rx?.length ? evaluateAngleKeyframes(kfs.rx, frame, base.rx) : base.rx,
    ry: kfs.ry?.length ? evaluateAngleKeyframes(kfs.ry, frame, base.ry) : base.ry,
    rz: kfs.rz?.length ? evaluateAngleKeyframes(kfs.rz, frame, base.rz) : base.rz,
    scale: kfs.scale?.length ? evaluateNumericKeyframes(kfs.scale, frame, base.scale) : base.scale,
    opacity: kfs.opacity?.length ? evaluateNumericKeyframes(kfs.opacity, frame, base.opacity) : base.opacity,
  };
}

/** Evaluates entity-level displacement at a given frame. */
export function evaluateLayerDisplacementAtFrame(
  layer: Pick<StudioLayer, 'displacement' | 'keyframes'>,
  frame: number,
): StudioDisplacement {
  const d = layer.displacement ?? { x: 0, y: 0, z: 0, spread: 1, twist: 0 };
  const kfs = layer.keyframes;
  if (!kfs) return d;
  return {
    x: evaluateStudioProp(kfs, 'disp.x', frame, d.x ?? 0),
    y: evaluateStudioProp(kfs, 'disp.y', frame, d.y ?? 0),
    z: evaluateStudioProp(kfs, 'disp.z', frame, d.z ?? 0),
    spread: evaluateStudioProp(kfs, 'disp.spread', frame, d.spread ?? 1),
    twist: evaluateStudioProp(kfs, 'disp.twist', frame, d.twist ?? 0, true),
  };
}

/** Evaluates a Shot's camera rig at a given frame using shot.cameraKeyframes. */
export function evaluateShotCameraAtFrame(
  shot: Pick<StudioShot, 'camera' | 'cameraKeyframes'>,
  frame: number,
): StudioCameraRig {
  const kfs = shot.cameraKeyframes;
  if (!kfs) return shot.camera;
  const c = shot.camera;
  return {
    ...c,
    fov: evaluateStudioProp(kfs, 'fov', frame, c.fov),
    distance: evaluateStudioProp(kfs, 'distance', frame, c.distance),
    x: evaluateStudioProp(kfs, 'x', frame, c.x),
    y: evaluateStudioProp(kfs, 'y', frame, c.y),
    z: evaluateStudioProp(kfs, 'z', frame, c.z),
    pan: evaluateStudioProp(kfs, 'pan', frame, c.pan, true),
    tilt: evaluateStudioProp(kfs, 'tilt', frame, c.tilt, true),
    roll: evaluateStudioProp(kfs, 'roll', frame, c.roll, true),
    focusDistance: evaluateStudioProp(kfs, 'focusDistance', frame, c.focusDistance),
    aperture: evaluateStudioProp(kfs, 'aperture', frame, c.aperture),
  };
}
