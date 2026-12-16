import type { ControlDef } from '@/lib/types';

export type BehaviorCategory =
  | 'layout'
  | 'motion'
  | 'deform'
  | 'depth'
  | 'surface'
  | 'mask'
  | 'fx'
  | 'driver';

export interface BehaviorDef {
  id: string;
  label: string;
  category: BehaviorCategory;
  description: string;
  /** Which layer kinds this behavior applies to ('all' = Cards, Media, Text, Shapes). */
  appliesTo: 'all' | Array<'card-array' | 'media' | 'text' | 'shape' | 'model3d'>;
  params: ControlDef[];
}

export interface BehaviorInstance {
  instanceId: string;
  behaviorId: string;
  enabled: boolean;
  values: Record<string, any>;
}

export interface Pose3D {
  x: number;
  y: number;
  z: number;
  rx: number; // radians
  ry: number; // radians
  rz: number; // radians
  scale: number;
  scaleX: number;
  scaleY: number;
  alpha: number;
  dim: number;
  bend: number;
  curl: number;
}

export interface BehaviorEvalContext {
  timeSec: number;
  durationSec: number;
  frame: number;
  fps: number;
  index: number;
  count: number;
  width: number;
  height: number;
  cameraPanRad?: number;
  cameraTiltRad?: number;
}
