import type { ControlDef } from '@/lib/types';

export type StudioKeyframeTarget =
  | { kind: 'layer'; id: string; prop: string }
  | { kind: 'camera'; id: string; prop: string };

export interface ControlRowProps {
  def: ControlDef & { propertyKey?: string; noKeyframe?: boolean };
  value: any;
  onChange: (val: any) => void;
  propertyKey?: string;
  noKeyframe?: boolean;
  studioKeyframeTarget?: StudioKeyframeTarget;
}
