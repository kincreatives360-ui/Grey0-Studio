import {
  evaluateAngleKeyframes,
  evaluateNumericKeyframes,
} from '@/lib/keyframeInterpolation';
import type { StudioLayer, StudioTransform3D } from './types';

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
