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

const TAU = Math.PI * 2;
const D2R = Math.PI / 180;

function sampleCubicBezier(t: number, curve: number[]): number {
  if (!Array.isArray(curve) || curve.length < 4) return t;
  const [, y1, , y2] = curve;
  const u = Math.max(0, Math.min(1, t));
  const inv = 1 - u;
  return 3 * inv * inv * u * y1 + 3 * inv * u * u * y2 + u * u * u;
}

function paramStr(bp: Grey0ComponentBlueprint, key: string, fallback: string): string {
  const entry = bp.params?.[key];
  const raw = entry?.value ?? entry?.default;
  return typeof raw === 'string' && raw ? raw : fallback;
}

function evaluateComponentNodes(
  comp: Grey0ComponentBlueprint,
  family: Grey0BlueprintFamily,
  safeTime: number,
  assetIds: string[],
): { nodes: Grey0Node[]; phase: number } {
  const rawCount = Number(comp.layout.count ?? comp.content?.count ?? paramNum(comp, 'count', 6));
  const count = Math.max(1, Math.min(64, Math.round(Number.isFinite(rawCount) ? rawCount : 6)));
  const hold = Number(comp.timing?.hold ?? 0.5);
  const transition = Number(comp.timing?.transition ?? 1.0);
  const duration = Math.max(1, (hold + transition) * Math.min(6, count));
  const rawPhase = ((safeTime % duration) + duration) % duration / duration;
  const easingCurve = (comp.timing as { easing?: number[] } | undefined)?.easing;
  const phase = easingCurve ? sampleCubicBezier(rawPhase, easingCurve) : rawPhase;

  const cardSizeScale = paramNum(comp, 'cardSize', 1);
  const cardHeight = 1.0 * (comp.layout.type === 'universe' ? 1 : Math.max(0.2, Math.min(3, cardSizeScale)));
  const cardWidth = cardHeight * parseAspect(paramStr(comp, 'aspect', comp.content?.aspect ?? '4:5'));
  const cornerRadius = Math.max(0, Math.min(0.45, paramNum(comp, 'corner', 0.08))) * Math.min(cardWidth, cardHeight);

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

  // Universal Surface modifiers
  const tiltX = (comp.pose?.tilt?.x ?? 0) * D2R;
  const tiltY = (comp.pose?.tilt?.y ?? 0) * D2R;
  const tiltZ = (comp.pose?.tilt?.z ?? 0) * D2R;
  const stagRadial = comp.pose?.stagger?.radial ?? 0;
  const stagVertical = comp.pose?.stagger?.vertical ?? 0;
  const posX = paramNum(comp, 'posX', 0) * 0.25;
  const posY = paramNum(comp, 'posY', 0) * 0.25;
  const viewScale = paramNum(comp, 'viewScale', 1);

  const cTiltX = paramNum(comp, 'cardTiltX', 0) * D2R;
  const cTiltY = paramNum(comp, 'cardTiltY', 0) * D2R;
  const cTiltZ = paramNum(comp, 'cardTiltZ', 0) * D2R;
  const cStagger = paramNum(comp, 'cardStagger', 0) !== 0;
  const cStaggerStep = paramNum(comp, 'cardStaggerStep', 0) * D2R;

  const cardBend = paramNum(comp, 'cardBend', 0);
  const bendAxis = paramStr(comp, 'bendAxis', 'auto');

  const dispZ = paramNum(comp, 'dispZ', 0);
  const dispY = paramNum(comp, 'dispY', 0);
  const dispSpeed = paramNum(comp, 'dispSpeed', 1);
  const dispOffset = paramNum(comp, 'dispOffset', 0.4);

  const waveDepth = paramNum(comp, 'waveDepth', 0);
  const waveFreq = paramNum(comp, 'waveFreq', 1);
  const waveSpeed = paramNum(comp, 'waveSpeed', 1);
  const waveRadial = paramNum(comp, 'waveRadial', 0) !== 0;
  const waveVert = paramNum(comp, 'waveVert', 0) !== 0;

  const freeOrbit = paramNum(comp, 'freeOrbit', 0) !== 0;
  const orbitX = freeOrbit ? paramNum(comp, 'orbitX', 0) * safeTime : 0;
  const orbitY = freeOrbit ? paramNum(comp, 'orbitY', 1) * safeTime : 0;
  const orbitZ = freeOrbit ? paramNum(comp, 'orbitZ', 0) * safeTime : 0;

  const panX = paramNum(comp, 'panX', 0);
  const panZ = paramNum(comp, 'panZ', 0);
  const panSpeed = paramNum(comp, 'panSpeed', 1);
  const panPhase = phase * TAU * Math.max(0.1, panSpeed);
  const groupPanX = panX ? Math.sin(panPhase) * panX * 0.25 : 0;
  const groupPanZ = panZ ? (Math.cos(panPhase) - 1) * panZ * 0.25 : 0;

  const animOn = paramNum(comp, 'animOn', 0) !== 0;
  const animType = paramStr(comp, 'animType', 'Fade');
  const animDir = paramNum(comp, 'animDir', 1);
  const backColorHex = paramStr(comp, 'backColor', '');

  const nodes: Grey0Node[] = poses.map((pose, index) => {
    const odd = index % 2 === 0 ? 1 : -1;
    let px = pose.position[0] + posX + groupPanX;
    let py = pose.position[1] + posY + (stagVertical ? odd * stagVertical * 0.2 : 0);
    let pz = pose.position[2] + groupPanZ + (stagRadial ? odd * stagRadial * 0.2 : 0);

    if (dispY || dispZ) {
      const dw = Math.sin(phase * TAU * Math.max(0.1, dispSpeed) + index * dispOffset);
      py += dispY * dw * 0.35;
      pz += dispZ * dw * 0.35;
    }

    let waveBend = 0;
    if (waveDepth) {
      const coord = waveRadial ? Math.hypot(px, py) : waveVert ? py : px;
      const w = Math.sin(coord * waveFreq * 2 + phase * TAU * Math.max(0.1, waveSpeed));
      pz += w * waveDepth * 0.35;
      waveBend = w * waveDepth * 0.25;
    }

    let animOpacity = pose.opacity;
    let animScale = 1;
    let animRotZ = 0;
    if (animOn) {
      const rank = index * 0.06;
      const tIn = Math.max(0, Math.min(1, (safeTime - rank) / 0.6));
      const eIn = 1 - Math.pow(1 - tIn, 3);
      if (animType === 'Fade') animOpacity *= eIn;
      else if (animType === 'Scale') animScale *= 0.2 + 0.8 * eIn;
      else if (animType === 'Rotate') animRotZ += (1 - eIn) * 0.65 * (animDir === 3 ? -1 : 1);
      else if (animType === 'Position') {
        const dist = (1 - eIn) * 1.2;
        if (animDir === 2) py += dist;
        else if (animDir === 3) px -= dist;
        else if (animDir === 4) px += dist;
        else py -= dist;
      }
      animOpacity *= Math.min(1, tIn * 2);
    }

    const stagTilt = cStagger ? index * cStaggerStep : 0;
    const quat = new Quaternion().setFromEuler(
      new Euler(
        pose.euler[0] + tiltX + cTiltX + orbitX,
        pose.euler[1] + tiltY + cTiltY + orbitY + stagTilt,
        pose.euler[2] + tiltZ + cTiltZ + orbitZ + animRotZ,
        'XYZ',
      ),
    );

    const effectiveBendX = pose.bend ?? (bendAxis === 'v' ? 0 : cardBend + waveBend);
    const effectiveBendY = pose.bendY ?? (bendAxis === 'h' ? 0 : cardBend);
    const imgIdx = pose.img ?? index;
    const assetId = assetIds.length > 0 ? assetIds[imgIdx % assetIds.length] : undefined;

    return {
      id: `grey0-bp-${family}-${comp.id}-${index}`,
      kind: 'card',
      transform: {
        position: [px * viewScale, py * viewScale, pz],
        rotation: [quat.x, quat.y, quat.z, quat.w],
        scale: [
          pose.scale[0] * viewScale * animScale,
          pose.scale[1] * viewScale * animScale,
          pose.scale[2] * viewScale * animScale,
        ],
      },
      material: {
        id: 'grey0-optical-card',
        parameters: {
          radius: pose.radius,
          opacity: animOpacity,
          brightness: pose.brightness ?? 1,
          ...(backColorHex ? { backMix: 0 } : {}),
        },
      },
      geometry: {
        width: pose.width,
        height: pose.height,
        depth: 0.03,
        radius: pose.radius,
        bend: effectiveBendX,
        bendY: effectiveBendY,
      },
      assetId,
      opacity: animOpacity,
      fallbackFeatures: [],
    };
  });

  return { nodes, phase };
}

export function evaluateGrey0Blueprint(request: Grey0BlueprintRequest): Grey0Frame {
  const safeTime = Number.isFinite(request.timeSec) ? request.timeSec : 0;
  const width = Math.max(1, request.width);
  const height = Math.max(1, request.height);
  const aspect = width / height;
  const assetIds = request.assetIds ?? [];

  const isUniverse = isUniverseBlueprint(request.blueprint);
  const defs: Grey0ComponentBlueprint[] = isUniverse
    ? Object.values(request.blueprint.defs ?? {})
    : [request.blueprint];

  const allNodes: Grey0Node[] = [];
  let phase = 0;
  for (const comp of defs) {
    const res = evaluateComponentNodes(comp, request.family, safeTime, assetIds);
    allNodes.push(...res.nodes);
    phase = res.phase;
  }
  const nodes = allNodes;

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
