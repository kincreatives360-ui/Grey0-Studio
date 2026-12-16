import type { ControlDef } from '@/lib/types';
import type { Pose3D } from '@/lib/behaviors/types';

export type StudioLayoutId =
  | 'strip'
  | 'grid'
  | 'parallax'
  | 'ring'
  | 'arc'
  | 'sphere'
  | 'helix'
  | 'stack'
  | 'scatter'
  | 'spline';

export interface LayoutEvalContext {
  width: number;
  height: number;
  timeSec: number;
  durationSec: number;
  cardAspect: number;
}

export interface LayoutDef {
  id: StudioLayoutId;
  label: string;
  group: 'Linear & Grid' | 'Radial & 3D' | 'Organic & Path';
  description: string;
  controls: ControlDef[];
  evaluate: (
    index: number,
    count: number,
    values: Record<string, any>,
    ctx: LayoutEvalContext,
  ) => Pose3D;
}

export function neutralPose(patch: Partial<Pose3D> = {}): Pose3D {
  return {
    x: 0,
    y: 0,
    z: 0,
    rx: 0,
    ry: 0,
    rz: 0,
    scale: 0.72,
    scaleX: 1,
    scaleY: 1,
    alpha: 1,
    dim: 0,
    bend: 0,
    curl: 0,
    ...patch,
  };
}
