export type Grey0ParameterValue = number | string | boolean;

export type Grey0Aspect =
  | '16:9'
  | '9:16'
  | '1:1'
  | '4:5'
  | '5:4'
  | '4:3'
  | '3:4'
  | '21:9'
  | '2:3';

export type Grey0StyleTree = Record<string, unknown>;

export interface Grey0AnimationState {
  duration: number;
  alternate: boolean;
  movement: 'auto' | 'continuous' | 'steps' | 'cycle' | 'random';
  direction: 'forward' | 'reverse';
  speed: number;
  window: number;
  tilt: boolean;
  easingIntensity: number;
  easingCurve: string;
  inOut: boolean;
}

export interface Grey0DistributionState {
  enabled: boolean;
  axis: 'vertical' | 'horizontal';
  fill: boolean;
  gap: number;
  columns: number;
  symmetry: number;
  fade: number;
  x: number;
  y: number;
  z: number;
}

export interface Grey0Project {
  templateId: string;
  params: Record<string, Grey0ParameterValue>;
  animation: Grey0AnimationState;
  composition: { padding: number; displacement: 'normal' | 'organic'; distribution: Grey0DistributionState };
  export?: { duration?: number; seamless?: boolean };
  media: { seed: number };
}


