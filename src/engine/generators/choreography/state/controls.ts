export type Grey0ControlDefinition =
  | { type: 'header'; label: string }
  | { type: 'toggle'; path: string; label: string; def: boolean; hint?: string }
  | { type: 'segment' | 'select'; path: string; label: string; options: Array<{ value: string; label: string }>; def: string; hint?: string }
  | { type: 'range'; path: string; label: string; min: number; max: number; step: number; def: number; unit?: string; format?: 'percent' | 'multiplier' | 'seconds' | 'none'; zeroLabel?: string; hint?: string };

export type Grey0RangeControl = Extract<Grey0ControlDefinition, { type: 'range' }>;

export interface Grey0ControlSection {
  id: string;
  title: string;
  controls: Grey0ControlDefinition[];
}


