import type { ControlDef } from '@/lib/types';

export interface ControlRowProps {
  def: ControlDef & { propertyKey?: string; noKeyframe?: boolean };
  value: any;
  onChange: (val: any) => void;
  propertyKey?: string;
  noKeyframe?: boolean;
}
