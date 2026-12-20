import type { BlendMode, Keyframe } from '@/lib/tracks';
import type { TrackTransitionSpec } from '@/lib/transitions';
import type { CardMaterialConfig } from '@/lib/materials/types';
import type { CustomMaterialPreset } from '@/lib/materials/customShader';
import type { BehaviorInstance } from '@/lib/behaviors/types';
import type { NodeGraph } from '@/lib/graph/types';
import type { StudioLayoutId } from '@/lib/layouts/types';

export type StudioLayerKind =
  | 'card-array'
  | 'media'
  | 'text'
  | 'shape'
  | 'model3d'
  | 'camera'
  | 'light'
  | 'adjustment';

export type StudioBackfaceMode = 'image' | 'color' | 'material';

export type StudioCameraMode =
  | 'static'
  | 'sway'
  | 'dolly'
  | 'orbit'
  | 'handheld'
  | 'keyframed';

export type StudioLightingPreset =
  | 'softbox'
  | 'twilight'
  | 'warm'
  | 'dramatic'
  | 'neon';

export type StudioMorphStyle =
  | 'direct'
  | 'arc'
  | 'swirl'
  | 'cascade'
  | 'cut'
  | 'crossfade'
  | 'dip'
  | 'slide'
  | 'push'
  | 'wipe'
  | 'zoom'
  | 'blur'
  | 'iris'
  | 'whip';

export type StudioShapeKind = 'rect' | 'pill' | 'circle' | 'arch' | 'line' | 'orb';

export type StudioMaskKind = 'none' | 'shape' | 'text' | 'media' | 'portal3d' | 'paint';

export interface StudioTransform3D {
  x: number;
  y: number;
  z: number;
  rx: number; // degrees
  ry: number; // degrees
  rz: number; // degrees
  scale: number;
  scaleX?: number;
  scaleY?: number;
  opacity: number; // 0..1
}

export interface StudioMaskConfig {
  kind: StudioMaskKind;
  enabled: boolean;
  invert: boolean;
  feather: number;
  shape?: 'circle' | 'pill' | 'rect' | 'arch' | 'star' | 'wipe';
  x?: number;
  y?: number;
  scale?: number;
  rotation?: number;
  sourceLayerId?: string;
  sourceAssetId?: string;
  portalAxis?: 'x' | 'y' | 'z';
  portalOffset?: number;
}

export interface StudioCardOverride {
  index: number;
  assetId?: string;
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  scale?: number;
  opacity?: number;
  material?: CardMaterialConfig;
  backfaceMode?: StudioBackfaceMode;
  backfaceColor?: string;
  backfaceMaterial?: CardMaterialConfig;
  detached?: boolean;
  behaviors?: BehaviorInstance[];
}

export interface StudioTextConfig {
  content: string;
  font: string;
  style: 'Light' | 'Regular' | 'Medium' | 'Bold';
  fontSize: number;
  lineHeight: number;
  align: 'left' | 'center' | 'right';
  color: string;
  strokeWidth?: number;
  strokeColor?: string;
  shadowBlur?: number;
  shadowColor?: string;
  pillBackground?: string;
}

export interface StudioShapeConfig {
  shape: StudioShapeKind;
  width: number;
  height: number;
  fill: string;
  strokeColor?: string;
  strokeWidth?: number;
  cornerRadius?: number;
}

export interface StudioLayer {
  id: string;
  name: string;
  kind: StudioLayerKind;
  parentFrameId?: string | null;
  visible: boolean;
  locked: boolean;
  solo?: boolean;
  /** When true, renders flat on top of the 3D depth buffer (ideal for HUD logos/captions). */
  keep2DOverlay?: boolean;
  blend: BlendMode;
  transform: StudioTransform3D;
  /** Optional entity-level displacement applied to the entire layer/template formation. */
  displacement?: StudioDisplacement;
  /** Timing inside the owning Shot (in frames). */
  inFrame: number;
  outFrame: number;
  /** Card Array fields (when kind === 'card-array'). */
  templateId?: string;
  templateValues?: Record<string, any>;
  layoutId?: StudioLayoutId;
  layoutValues?: Record<string, any>;
  cardCount?: number;
  cardOverrides?: Record<number, StudioCardOverride>;
  /** Standalone Media fields (when kind === 'media'). */
  mediaAssetId?: string;
  /** Text fields (when kind === 'text'). */
  textConfig?: StudioTextConfig;
  /** Shape fields (when kind === 'shape'). */
  shapeConfig?: StudioShapeConfig;
  /** 3D model URL (when kind === 'model3d'). */
  propUrl?: string;
  /** Shared Surface & Masking (works on Cards, Media, Text & Shapes). */
  material?: CardMaterialConfig;
  customMaterial?: CustomMaterialPreset;
  backfaceMode?: StudioBackfaceMode;
  backfaceColor?: string;
  backfaceMaterial?: CardMaterialConfig;
  mask?: StudioMaskConfig;
  /** Stackable modular behaviors evaluated in order. */
  behaviors: BehaviorInstance[];
  /** Optional entrance & exit animations (from Classic Transitions). */
  entrance?: TrackTransitionSpec;
  exit?: TrackTransitionSpec;
  /** Optional per-property numeric keyframes (x, y, z, rx, ry, rz, scale, opacity). */
  keyframes?: Record<string, Keyframe<number>[]>;
  /** Synced node subgraph backing this layer for Dual-View Graph Mode. */
  graph?: NodeGraph;
}

export interface StudioFrame {
  id: string;
  name: string;
  visible: boolean;
  collapsed: boolean;
  transform: StudioTransform3D;
  mask?: StudioMaskConfig;
  sourceTemplateId?: string;
}

export interface StudioCameraRig {
  mode: StudioCameraMode;
  fov: number;
  distance: number;
  x: number;
  y: number;
  z: number;
  tilt: number;
  pan: number;
  roll: number;
  dofEnabled: boolean;
  focusDistance: number;
  focusLayerId?: string | null;
  aperture: number;
  bokehShape: 'circle' | 'hex' | 'anamorphic';
}

export interface StudioLightingRig {
  preset: StudioLightingPreset;
  intensity: number;
  angle: number;
  reflectiveFloor: boolean;
  floorOpacity?: number;
  floorTint?: string;
  floorOffsetY?: number;
  particles?: 'none' | 'dust' | 'bokeh' | 'streaks';
  particleOpacity?: number;
}

export interface StudioDisplacement {
  x: number;
  y: number;
  z: number;
  spread?: number;
  twist?: number;
}

export interface StudioShot {
  id: string;
  name: string;
  durationSec: number;
  inSec?: number;
  outSec?: number;
  shared3DWorld: boolean;
  camera: StudioCameraRig;
  cameraKeyframes?: Record<string, Keyframe<number>[]>;
  lighting: StudioLightingRig;
  frames: StudioFrame[];
  layers: StudioLayer[];
  activeLayerId: string | null;
}

export interface StudioMorphBridge {
  id: string;
  fromShotId: string;
  toShotId: string;
  durationSec: number;
  style: StudioMorphStyle;
  arcLift: number;
  stagger: number;
  trajectory?: 'linear' | 'arc' | 'spiral';
  direction?: 'left' | 'right' | 'up' | 'down';
  easing: 'quint' | 'cubic' | 'expo' | 'spring';
}

export interface StudioComposition {
  id: string;
  name: string;
  fps: number;
  width: number;
  height: number;
  aspect: string;
  shots: StudioShot[];
  morphs: StudioMorphBridge[];
  activeShotId: string;
}
