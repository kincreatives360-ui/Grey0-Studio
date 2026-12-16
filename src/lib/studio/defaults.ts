import { layoutDefaultsFor } from '@/lib/layouts';
import type {
  StudioCameraRig,
  StudioComposition,
  StudioFrame,
  StudioLayer,
  StudioLayerKind,
  StudioLightingRig,
  StudioMorphBridge,
  StudioShot,
  StudioTransform3D,
} from './types';

let studioIdSeq = 0;

export function nextStudioId(prefix: string): string {
  studioIdSeq += 1;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${studioIdSeq.toString(36)}`;
}

export function createStudioTransform(patch: Partial<StudioTransform3D> = {}): StudioTransform3D {
  return {
    x: 0,
    y: 0,
    z: 0,
    rx: 0,
    ry: 0,
    rz: 0,
    scale: 1,
    opacity: 1,
    ...patch,
  };
}

export function createStudioCamera(patch: Partial<StudioCameraRig> = {}): StudioCameraRig {
  return {
    mode: 'static',
    fov: 45,
    distance: 1,
    x: 0,
    y: 0,
    z: 0,
    tilt: 0,
    pan: 0,
    roll: 0,
    dofEnabled: false,
    focusDistance: 800,
    focusLayerId: null,
    aperture: 2.8,
    bokehShape: 'circle',
    ...patch,
  };
}

export function createStudioLighting(patch: Partial<StudioLightingRig> = {}): StudioLightingRig {
  return {
    preset: 'softbox',
    intensity: 1,
    angle: -30,
    reflectiveFloor: false,
    floorOpacity: 0.55,
    floorTint: '#101116',
    floorOffsetY: 0,
    ...patch,
  };
}

export function createStudioFrame(name: string, patch: Partial<StudioFrame> = {}): StudioFrame {
  return {
    id: nextStudioId('frame'),
    name,
    visible: true,
    collapsed: false,
    transform: createStudioTransform(),
    ...patch,
  };
}

export function createStudioLayer(
  kind: StudioLayerKind,
  name: string,
  patch: Partial<StudioLayer> = {},
): StudioLayer {
  const base: StudioLayer = {
    id: nextStudioId('layer'),
    name,
    kind,
    parentFrameId: null,
    visible: true,
    locked: false,
    keep2DOverlay: false,
    blend: 'normal',
    transform: createStudioTransform(),
    inFrame: 0,
    outFrame: 1_000_000,
    behaviors: [],
  };

  if (kind === 'text' && !patch.textConfig) {
    base.textConfig = {
      content: 'Heading',
      font: 'Inter',
      style: 'Bold',
      fontSize: 64,
      lineHeight: 115,
      align: 'center',
      color: '#ffffff',
    };
  }
  if (kind === 'shape' && !patch.shapeConfig) {
    base.shapeConfig = {
      shape: 'pill',
      width: 280,
      height: 120,
      fill: '#ffffff',
      cornerRadius: 24,
    };
  }
  if (kind === 'card-array') {
    if (patch.cardCount === undefined) base.cardCount = 8;
    if (!patch.templateId && !patch.layoutId) {
      base.layoutId = 'strip';
      base.layoutValues = layoutDefaultsFor('strip');
    }
  }

  return { ...base, ...patch };
}

export function createStudioShot(name = 'Shot 1', patch: Partial<StudioShot> = {}): StudioShot {
  return {
    id: nextStudioId('shot'),
    name,
    durationSec: 6,
    shared3DWorld: true,
    camera: createStudioCamera(),
    lighting: createStudioLighting(),
    frames: [],
    layers: [],
    activeLayerId: null,
    ...patch,
  };
}

export function createMorphBridge(
  fromShotId: string,
  toShotId: string,
  patch: Partial<StudioMorphBridge> = {},
): StudioMorphBridge {
  return {
    id: nextStudioId('morph'),
    fromShotId,
    toShotId,
    durationSec: 0.75,
    style: 'arc',
    arcLift: 90,
    stagger: 0.28,
    easing: 'quint',
    ...patch,
  };
}

export function createStudioComposition(name = 'Untitled Studio'): StudioComposition {
  const shot = createStudioShot('Shot 1');
  return {
    id: nextStudioId('comp'),
    name,
    fps: 30,
    width: 1080,
    height: 1350,
    aspect: '4:5',
    shots: [shot],
    morphs: [],
    activeShotId: shot.id,
  };
}
