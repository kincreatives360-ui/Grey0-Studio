import type { Grey0Aspect, Grey0ParameterValue, Grey0StyleTree } from '../state/types';
import type { Grey0ControlDefinition } from '../state/controls';

export type Grey0ChoreographyCategory =
  | 'signature'
  | 'transitions'
  | 'carousel'
  | 'ring'
  | 'stack'
  | '3d'
  | 'glass'
  | 'gallery'
  | 'kinetic'
  | 'sculpture'
  | 'choreo'
  | 'cinematic'
  | 'unfold'
  | 'twist'
  | 'deck';

export interface Grey0ChoreographyCategoryInfo {
  id: Grey0ChoreographyCategory;
  label: string;
}

/** Everything a template's layout function can see. */
export interface Grey0TemplateEnvironment {
  /** Loop phase 0→1, wrapping. Everything must be periodic in this. */
  p: number;
  n: number;
  /** Screen aspect (width ÷ height). */
  asp: number;
  /** Card width / height in world units. */
  w: number;
  h: number;
  /** How far the view extends. */
  vx: number;
  vy: number;
  /** Deterministic per-card random. */
  rnd: (i: number, k?: number) => number;
  /** The active easing curve. */
  ez: (t: number) => number;
  /** Hold fraction for stepped motion. */
  hold: number;
  /** Distance to view plane. */
  D: number;
  /** Number of media blocks (for fill). */
  mb: number;
  /** Total cards after fill. */
  m: number;
  [key: string]: unknown;
}

/** Where one card sits at a given moment. */
export interface Grey0CardPose {
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  s?: number;
  o?: number;
  blur?: number;
  b?: number;
  glare?: number;
  zBias?: number;
  bend?: number;
  aspect?: number;
  /** Override which media item this card shows. */
  img?: number;
  /** Or supply a full transform matrix instead of x/y/z/rx/ry/rz. */
  m?: Float32Array;
  /** For wave displacement */
  h?: number;
  w?: number;
  /** For crumple */
  crumple?: number;
  crSeed?: number;
  /** For glare phase */
  glareP?: number;
  /** For bend axis */
  bendY?: number;
}

export type Grey0TemplateParameters = Record<string, Grey0ParameterValue>;

/** A recipe that turns (card index, params, phase) into a pose. */
export interface Grey0Template {
  id: string;
  name: string;
  cat: Grey0ChoreographyCategory;
  desc?: string;
  isNew?: boolean;
  pro?: boolean;

  /** Default card count. */
  n: number;
  /** Card width ÷ height. */
  aspect: number;
  /** The frame shape this was designed for. */
  frame: Grey0Aspect;
  /** Field of view in degrees. */
  fov?: number;
  /** Card height in world units. */
  cardH?: number;

  /** Continuous templates: seconds per loop. */
  dur?: number;
  /** Stepped templates hand cards off one at a time. */
  step?: boolean;
  perCard?: number;
  /** Card count is fixed — hide the Cards slider. */
  fixedN?: boolean;

  /** Texture resolution multiplier. */
  resBoost?: number;

  /** The look this template wants, layered over the default. */
  style?: Grey0DeepPartial<Grey0StyleTree>;

  /** This template's own controls. */
  params: Grey0ControlDefinition[];

  /** Fixed parameter values, applied last. */
  mods?: Record<string, Grey0ParameterValue>;

  /** Multiply or derive the card slots. */
  fill?: (params: Grey0TemplateParameters, env: Grey0TemplateEnvironment) => Record<string, unknown>;

  /** The camera for this template. */
  camera?: (params: Grey0TemplateParameters, env: Grey0TemplateEnvironment) => { eye: Grey0Vector3; target: Grey0Vector3 };

  /** Special template kind (e.g., 'flare') */
  kind?: string;

  /** ★ The animation: where is card `i` at loop phase `env.p`? */
  layout: (i: number, params: Grey0TemplateParameters, env: Grey0TemplateEnvironment) => Grey0CardPose;
}

export type Grey0Vector3 = [number, number, number];

/** An object whose nested values may themselves be partial. */
export type Grey0DeepPartial<T> = {
  [K in keyof T]?: T[K] extends object ? Grey0DeepPartial<T[K]> : T[K];
};



