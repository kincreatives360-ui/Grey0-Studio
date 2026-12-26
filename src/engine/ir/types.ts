export interface Grey0RenderContext {
  timeSec: number;
  frame?: Grey0Frame;
  scrollProgress?: number;
  pointer?: { x: number; y: number; down: boolean };
  audioBands?: { bass: number; mid: number; treble: number; rms: number; peak?: number };
}

export interface Grey0Viewport {
  width: number;
  height: number;
  pixelRatio: number;
  aspect: number;
}

export interface Grey0ResourceCounts {
  geometries: number;
  textures: number;
  materials: number;
}

export interface Grey0CardDefinition {
  width: number;
  height: number;
  depth: number;
  cornerRadius: number;
  color: number;
  bend?: number;
  bendY?: number;
  curl?: number;
  cornerPeel?: number;
  peelAngle?: number;
  peelDirection?: number;
  peelSoftness?: number;
  stickerPeelFront?: number;
  stickerCurlRadius?: number;
  taper?: { edge: 'top' | 'bottom' | 'left' | 'right'; ratio: number };
}

export type Grey0Vector3Tuple = [number, number, number];
export type Grey0QuaternionTuple = [number, number, number, number];

export interface Grey0NodeTransform {
  position: Grey0Vector3Tuple;
  rotation: Grey0QuaternionTuple;
  scale: Grey0Vector3Tuple;
}

export interface Grey0MaterialBinding {
  id: string;
  parameters: Record<string, number | string | boolean | number[]>;
}

export interface Grey0Node {
  id: string;
  kind: 'card' | 'mesh' | 'deformable-sheet' | 'text' | 'particles';
  transform: Grey0NodeTransform;
  material: Grey0MaterialBinding;
  geometry: {
    width: number;
    height: number;
    depth: number;
    radius: number;
    bend?: number;
    bendY?: number;
    curl?: number;
    cornerPeel?: number;
    peelAngle?: number;
    peelDirection?: number;
    peelSoftness?: number;
    stickerPeelFront?: number;
    stickerCurlRadius?: number;
    taper?: { edge: 'top' | 'bottom' | 'left' | 'right'; ratio: number };
  };
  assetId?: string;
  clickUrl?: string;
  opacity: number;
  fallbackFeatures: string[];
}

export interface Grey0LightingConfig {
  mode?: 'basic' | 'pro';
  studio?: 'soft' | 'bright' | 'contrast' | 'warm';
  keyPosition?: Grey0Vector3Tuple;
  keyIntensity?: number;
  backlightIntensity?: number;
  ambientIntensity?: number;
  exposure?: number;
  mediaGlow?: number;
  tone?: 'off' | 'cinematic' | 'natural' | 'neutral';
}

export interface Grey0Frame {
  timeSec: number;
  loopProgress: number;
  viewport: { width: number; height: number; aspect: number };
  camera: { fovRadians: number; position: Grey0Vector3Tuple; target: Grey0Vector3Tuple };
  lightingPreset?: 'softbox' | 'twilight' | 'warm';
  lighting?: Grey0LightingConfig;
  background: {
    mode: number;
    colors: number[][];
    phase: number;
    cycles: number;
    scale: number;
    angleRadians: number;
    amount: number;
    transparent: boolean;
    shaderId?: string;
    shaderValues?: Record<string, unknown>;
  };
  nodes: Grey0Node[];
  shadow: { enabled: boolean; alpha: number; softness: number; offset: number; color: number[] };
  flare: Record<string, unknown> | null;
  postFx: Record<string, number | boolean | number[]>;
  postPasses?: Grey0PostPass[];
  diagnostics: string[];
}

export interface Grey0PostPass {
  id: string;
  enabled: boolean;
  order: number;
  parameters?: Record<string, unknown>;
  maskAssetId?: string;
}
