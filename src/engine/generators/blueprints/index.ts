import { Euler, Quaternion } from 'three';
import { applyGrey0BrandKitToFrame } from '../../assets/BrandKit';
import type { Grey0Frame, Grey0Node } from '../../ir/types';
import { evaluatePlanarBlueprint } from './families/planar';
import { evaluatePhysicsAndUniverseBlueprint } from './families/physicsAndUniverse';
import { evaluateSpatialBlueprint } from './families/spatial';
import {
  GREY0_BLUEPRINT_FAMILIES,
  type Grey0BlueprintDocument,
  type Grey0BlueprintEvalContext,
  type Grey0BlueprintFamily,
  type Grey0BlueprintRequest,
  type Grey0ComponentBlueprint,
  type Grey0UniverseBlueprint,
} from './types';

export { GREY0_BLUEPRINT_FAMILIES, type Grey0BlueprintDocument, type Grey0BlueprintFamily, type Grey0BlueprintRequest };

function parseAspect(aspectStr: string | undefined): number {
  if (!aspectStr) return 0.8;
  const parts = aspectStr.split(':').map(Number);
  if (parts.length === 2 && parts[0] > 0 && parts[1] > 0) return parts[0] / parts[1];
  return 0.8;
}

function paramNum(bp: Grey0ComponentBlueprint, key: string, fallback: number): number {
  const entry = bp.params?.[key];
  const raw = entry?.value ?? entry?.default;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

function isUniverseBlueprint(doc: Grey0BlueprintDocument): doc is Grey0UniverseBlueprint {
  return (doc as Grey0UniverseBlueprint).type === 'quint-composition';
}

export function parseGrey0Blueprint(raw: unknown): Grey0BlueprintDocument {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid Grey0 blueprint: expected JSON object.');
  }
  const obj = raw as Record<string, unknown>;
  if (obj.type === 'quint-composition') {
    if (!obj.defs || typeof obj.defs !== 'object') {
      throw new Error('Invalid universe blueprint: missing defs.');
    }
    return obj as unknown as Grey0UniverseBlueprint;
  }
  if (!obj.layout || typeof obj.layout !== 'object' || typeof (obj.layout as Record<string, unknown>).type !== 'string') {
    throw new Error(`Invalid component blueprint: missing layout.type (${String(obj.id ?? 'unknown')}).`);
  }
  return obj as unknown as Grey0ComponentBlueprint;
}

export function evaluateGrey0Blueprint(request: Grey0BlueprintRequest): Grey0Frame {
  const safeTime = Number.isFinite(request.timeSec) ? request.timeSec : 0;
  const width = Math.max(1, request.width);
  const height = Math.max(1, request.height);
  const aspect = width / height;

  const isUniverse = isUniverseBlueprint(request.blueprint);
  const comp: Grey0ComponentBlueprint = isUniverse
    ? Object.values(request.blueprint.defs ?? {})[0] ?? { id: 'universe', name: request.blueprint.name, layout: { type: 'universe', frames: 1 } }
    : request.blueprint;

  const rawCount = Number(comp.layout.count ?? comp.content?.count ?? paramNum(comp, 'count', 6));
  const count = Math.max(1, Math.min(48, Math.round(Number.isFinite(rawCount) ? rawCount : 6)));
  const hold = Number(comp.timing?.hold ?? 0.5);
  const transition = Number(comp.timing?.transition ?? 1.0);
  const duration = Math.max(1, (hold + transition) * Math.min(6, count));
  const phase = ((safeTime % duration) + duration) % duration / duration;

  const cardHeight = 1.0;
  const cardWidth = cardHeight * parseAspect(comp.content?.aspect);
  const cornerRadius = Math.max(0, Math.min(0.45, paramNum(comp, 'corner', 0.08)));

  const ctx: Grey0BlueprintEvalContext = {
    count,
    phase,
    timeSec: safeTime,
    cardWidth,
    cardHeight,
    cornerRadius,
    gap: paramNum(comp, 'gap', Number(comp.layout.gap ?? 1.0)),
    radius: paramNum(comp, 'radius', Number(comp.layout.radius ?? 3.5)),
    direction: comp.behaviour?.direction === 'reverse' ? -1 : 1,
    bp: comp,
  };

  const layoutType = comp.layout.type;
  const poses =
    evaluatePhysicsAndUniverseBlueprint(layoutType, ctx) ??
    evaluateSpatialBlueprint(layoutType, ctx) ??
    evaluatePlanarBlueprint(layoutType, ctx);

  const tiltX = ((comp.pose?.tilt?.x ?? 0) * Math.PI) / 180;
  const tiltY = ((comp.pose?.tilt?.y ?? 0) * Math.PI) / 180;
  const tiltZ = ((comp.pose?.tilt?.z ?? 0) * Math.PI) / 180;

  const nodes: Grey0Node[] = poses.map((pose, index) => {
    const quat = new Quaternion().setFromEuler(
      new Euler(pose.euler[0] + tiltX, pose.euler[1] + tiltY, pose.euler[2] + tiltZ, 'XYZ'),
    );
    return {
      id: `grey0-bp-${request.family}-${index}`,
      kind: 'card',
      transform: {
        position: pose.position,
        rotation: [quat.x, quat.y, quat.z, quat.w],
        scale: pose.scale,
      },
      material: {
        id: 'grey0-optical-card',
        parameters: { radius: pose.radius, opacity: pose.opacity },
      },
      geometry: { width: pose.width, height: pose.height, depth: 0.03, radius: pose.radius },
      opacity: pose.opacity,
      fallbackFeatures: [],
    };
  });

  const diagnostics: string[] = [];
  if (isUniverse && request.blueprint.textsOn && Array.isArray(request.blueprint.texts)) {
    request.blueprint.texts.forEach((entry, idx) => {
      nodes.push({
        id: `grey0-bp-${request.family}-text-${idx}`,
        kind: 'text',
        transform: { position: [0, 1.15 - idx * 0.35, 0.4], rotation: [0, 0, 0, 1], scale: [0.45, 0.45, 0.45] },
        material: {
          id: 'grey0-text',
          parameters: {
            text: String(entry.text ?? request.blueprint.name ?? 'GREY0'),
            color: String(entry.color ?? '#ffffff'),
            fontSize: Number(entry.size ?? 48),
          },
        },
        geometry: { width: 1, height: 1, depth: 0, radius: 0 },
        opacity: 1,
        fallbackFeatures: [],
      });
    });
  }

  const frame: Grey0Frame = {
    timeSec: safeTime,
    loopProgress: phase,
    viewport: { width, height, aspect },
    camera: {
      fovRadians: Math.PI / 4,
      position: [0, 0, 5.5],
      target: [0, 0, 0],
    },
    background: {
      mode: 0,
      colors: [[0.09, 0.1, 0.14], [0.22, 0.28, 0.4], [0.35, 0.42, 0.55], [0.9, 0.92, 0.96]],
      phase,
      cycles: 1,
      scale: 1,
      angleRadians: 0.6,
      amount: 1,
      transparent: false,
    },
    nodes,
    shadow: { enabled: false, alpha: 0, softness: 0, offset: 0, color: [0, 0, 0] },
    flare: null,
    postFx: {},
    diagnostics,
  };

  if (request.brandKit) {
    applyGrey0BrandKitToFrame(frame, request.brandKit);
  }
  return frame;
}
