import { Euler, Quaternion } from 'three';
import { deconstructTemplateToShotFrame } from '../../../lib/studio/templateDeconstructor';
import type { Grey0Frame, Grey0Node } from '../../ir/types';

export interface Grey0StudioLayerSpec {
  id: string;
  kind: Grey0Node['kind'];
  position?: [number, number, number];
  rotationEuler?: [number, number, number];
  scale?: [number, number, number];
  size?: { width: number; height: number; depth?: number; radius?: number };
  materialId?: string;
  materialParams?: Record<string, number | string | boolean | number[]>;
  assetId?: string;
  opacity?: number;
}

export interface Grey0StudioSceneSpec {
  timeSec: number;
  width: number;
  height: number;
  cameraPosition?: [number, number, number];
  cameraTarget?: [number, number, number];
  fovRadians?: number;
  background?: Grey0Frame['background'];
  layers: Grey0StudioLayerSpec[];
  postPasses?: Grey0Frame['postPasses'];
}

export function generateGrey0StudioFrame(spec: Grey0StudioSceneSpec): Grey0Frame {
  const aspect = Math.max(0.1, spec.width) / Math.max(1, spec.height);
  const nodes: Grey0Node[] = spec.layers.map((layer) => {
    const euler = layer.rotationEuler ?? [0, 0, 0];
    const quat = new Quaternion().setFromEuler(new Euler(euler[0], euler[1], euler[2], 'XYZ'));
    return {
      id: layer.id.startsWith('grey0-') ? layer.id : `grey0-${layer.id}`,
      kind: layer.kind,
      transform: {
        position: layer.position ?? [0, 0, 0],
        rotation: [quat.x, quat.y, quat.z, quat.w],
        scale: layer.scale ?? [1, 1, 1],
      },
      material: {
        id: layer.materialId ?? (layer.kind === 'deformable-sheet' ? 'grey0-paper-pbr' : 'grey0-optical-card'),
        parameters: { ...(layer.materialParams ?? {}) },
      },
      geometry: {
        width: layer.size?.width ?? 1.25,
        height: layer.size?.height ?? 1.65,
        depth: layer.size?.depth ?? 0.04,
        radius: layer.size?.radius ?? 0.08,
      },
      assetId: layer.assetId,
      opacity: layer.opacity ?? 1,
      fallbackFeatures: [],
    };
  });

  return {
    timeSec: Number.isFinite(spec.timeSec) ? spec.timeSec : 0,
    loopProgress: 0,
    viewport: { width: spec.width, height: spec.height, aspect },
    camera: {
      fovRadians: spec.fovRadians ?? Math.PI / 4,
      position: spec.cameraPosition ?? [0, 0, 5.5],
      target: spec.cameraTarget ?? [0, 0, 0],
    },
    background: spec.background ?? {
      mode: 0,
      colors: [[0.09, 0.1, 0.12]],
      phase: 0,
      cycles: 1,
      scale: 1,
      angleRadians: 0,
      amount: 1,
      transparent: false,
    },
    nodes,
    shadow: { enabled: false, alpha: 0, softness: 0, offset: 0, color: [0, 0, 0] },
    flare: null,
    postFx: {},
    postPasses: spec.postPasses,
    diagnostics: [],
  };
}

export function deconstructGrey0Template(
  templateId: string,
  overrideValues?: Record<string, unknown>,
  dims: { width: number; height: number } = { width: 1080, height: 1350 },
) {
  const sourceId = templateId.startsWith('grey0-') ? templateId.slice(6) : templateId;
  return deconstructTemplateToShotFrame(sourceId, overrideValues, dims);
}
