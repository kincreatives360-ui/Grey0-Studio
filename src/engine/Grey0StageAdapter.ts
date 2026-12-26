import { CanvasTexture, Euler, NoColorSpace, Quaternion } from 'three';
import { Grey0Engine } from './Grey0Engine';
import { evaluateGrey0Choreography } from './generators/choreography/Grey0ChoreographyGenerator';
import { findGrey0ChoreographyTemplateOrNull } from './generators/choreography/templates/registry';
import { evaluateGrey0Blueprint, GREY0_BLUEPRINT_FAMILIES, parseGrey0Blueprint, type Grey0BlueprintFamily } from './generators/blueprints';
import { generateGrey0StudioFrame } from './generators/studio';
import type { Grey0Frame, Grey0Node } from './ir/types';
import { grey0EffectId } from './postfx/effectPass';
import { GREY0_ENGINE_DEFAULTS } from './constants';
import type { IRenderer } from '@/lib/rendererTypes';
import { resolveEasing } from '@/lib/easing';
import type { LayerTransform, LayerTransform3D, TransformCtx } from '@/lib/types';
import {
  applyEntrance2D,
  applyEntrance3D,
  applyExit2D,
  applyExit3D,
  resolveTrackKeyframeState,
  resolveTrackTime,
  trackAssetIndices,
  type MotionTrack,
} from '@/lib/tracks';
import {
  applySecondaryDynamics2D,
  applySecondaryDynamics3D,
  morphPose2D,
  morphPose3D,
  resolveMorphWindow,
} from '@/lib/morph';
import { getTemplate } from '@/templates';
import { useSceneStore } from '@/store/useSceneStore';
import type { StudioComposition, StudioShot, StudioTransform3D } from '@/lib/studio/types';

export type Grey0GizmoMode = 'off' | 'translate' | 'rotate' | 'scale';

function hexToRgb01(hex: string, fallback: [number, number, number] = [1, 1, 1]): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex || '').trim());
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function mapCardMaterialKind(kind?: string): Grey0Frame['nodes'][number]['material']['id'] {
  if (!kind) return 'grey0-optical-card';
  if (kind.startsWith('grey0-')) return kind as Grey0Frame['nodes'][number]['material']['id'];
  return `grey0-${kind.replace(/([A-Z])/g, '-$1').toLowerCase()}` as Grey0Frame['nodes'][number]['material']['id'];
}

const BG_MODE_MAP: Record<string, number> = {
  solid: 0,
  linear: 1,
  radial: 2,
  'twin-radial': 2,
  mesh: 3,
  'warped-field': 9,
  aurora: 4,
  grid: 5,
  dots: 6,
  holo: 7,
  conic: 7,
  spotlight: 8,
  plasma: 9,
};

function resolveBackgroundFrame(
  state: ReturnType<typeof useSceneStore.getState>,
  timeSec: number,
  duration: number,
): Grey0Frame['background'] {
  const bg = state.background;
  const c0 = hexToRgb01(bg.color, [1, 1, 1]);
  const c1 = hexToRgb01(bg.color2 || bg.color, c0);
  const spec = bg.gradientSpec;
  const stops = spec?.stops;
  const c2 = stops?.[2]?.color ? hexToRgb01(stops[2].color, c1) : c0;
  const c3 = stops?.[3]?.color ? hexToRgb01(stops[3].color, c2) : c1;
  let mode = bg.gradient ? 1 : 0;
  if (spec?.shape && spec.shape in BG_MODE_MAP) {
    mode = BG_MODE_MAP[spec.shape];
  }
  const angleRad = ((spec?.angle ?? 34) * Math.PI) / 180;
  return {
    mode,
    colors: [c0, c1, c2, c3],
    phase: (timeSec / Math.max(0.1, duration)) % 1,
    cycles: 1,
    scale: 1,
    angleRadians: angleRad,
    amount: 1,
    transparent: bg.source === 'transparent' || bg.alpha === 0,
    ...(bg.source === 'shader' && bg.shaderId
      ? { shaderId: bg.shaderId, shaderValues: bg.shaderValues ?? {} }
      : {}),
  };
}

function evaluatePoseForTrack(
  track: MotionTrack,
  values: Record<string, any>,
  frameIndex: number,
  totalFrames: number,
  width: number,
  height: number,
  fps: number,
  duration: number,
  assetIds: string[],
  nodePrefix: string,
  allTracks: MotionTrack[],
): {
  nodes: Grey0Node[];
  camera?: Grey0Frame['camera'];
  maxShadow: number;
  alignFrame?: Grey0Frame;
} {
  const rawId = track.templateId || 'carousel';
  const tpl = getTemplate(rawId);
  const isAlignEngine = tpl.meta.engine === 'align';
  const grey0Id = rawId.startsWith('grey0-') ? rawId : `grey0-${rawId}`;
  const grey0Template = isAlignEngine ? findGrey0ChoreographyTemplateOrNull(grey0Id) : null;
  const trackTime = resolveTrackTime(track, frameIndex, totalFrames);
  if (!trackTime.active) {
    return { nodes: [], maxShadow: 0 };
  }

  const kfState = resolveTrackKeyframeState(track, frameIndex, totalFrames);
  const mergedValues = { ...values, ...kfState.values };
  const trackOpacity = Math.max(0, Math.min(1, kfState.opacity * trackTime.envelope));

  const bpFamily = rawId.startsWith('grey0-blueprint-')
    ? rawId.slice('grey0-blueprint-'.length)
    : (tpl.meta as { engine?: string }).engine === 'blueprint'
      ? rawId
      : null;
  if (bpFamily && (GREY0_BLUEPRINT_FAMILIES as readonly string[]).includes(bpFamily)) {
    const bpDoc = mergedValues.blueprint
      ? parseGrey0Blueprint(mergedValues.blueprint)
      : {
          id: rawId,
          name: rawId,
          layout: { type: bpFamily, count: Number(mergedValues.count ?? 6) },
          params: Object.fromEntries(
            Object.entries(mergedValues).map(([k, v]) => [k, { value: v }]),
          ),
        };
    const bpFrame = evaluateGrey0Blueprint({
      family: bpFamily as Grey0BlueprintFamily,
      presetId: rawId,
      blueprint: bpDoc,
      timeSec: trackTime.localFrame / Math.max(1, fps),
      width,
      height,
      assetIds: assetIds.length > 0 ? assetIds : Array.from({ length: 10 }, (_, idx) => `__demo_${idx}`),
    });
    for (const node of bpFrame.nodes) {
      node.id = `${nodePrefix}-${node.id}`;
      node.opacity *= trackOpacity;
    }
    return {
      nodes: bpFrame.nodes,
      camera: bpFrame.camera,
      maxShadow: bpFrame.shadow.enabled ? bpFrame.shadow.alpha : 0,
      alignFrame: bpFrame,
    };
  }

  if (grey0Template) {
    const safeParams = { ...mergedValues };
    if (safeParams.fade === 0) delete safeParams.fade;
    const alignAssetIds = assetIds.length > 0
      ? assetIds
      : Array.from({ length: 10 }, (_, idx) => `__demo_${idx}`);
    const alignStyle: Record<string, any> = {};
    if (
      mergedValues.cornerRadius !== undefined ||
      mergedValues.backSide !== undefined ||
      mergedValues.backColor !== undefined ||
      mergedValues.brightness !== undefined
    ) {
      alignStyle.card = {
        ...((grey0Template.style?.card as Record<string, any> | undefined) ?? {}),
        ...(mergedValues.cornerRadius !== undefined ? { radius: Number(mergedValues.cornerRadius) / 100 } : {}),
        ...(mergedValues.backSide !== undefined ? { back: mergedValues.backSide === 'color' ? 'solid' : 'mirror' } : {}),
        ...(mergedValues.backColor !== undefined ? { backColor: String(mergedValues.backColor) } : {}),
        ...(mergedValues.brightness !== undefined ? { brightness: Number(mergedValues.brightness) / 100 } : {}),
      };
    }
    if (mergedValues.shadow !== undefined) {
      alignStyle.shadow = {
        ...((grey0Template.style?.shadow as Record<string, any> | undefined) ?? {}),
        on: Boolean(mergedValues.shadow),
      };
    }
    const alignFrame = evaluateGrey0Choreography({
      project: {
        templateId: grey0Id,
        params: safeParams,
        style: Object.keys(alignStyle).length > 0 ? alignStyle : undefined,
        animation: {
          duration: duration || 8,
          alternate: Boolean(mergedValues.alternate),
          movement: (mergedValues.movement as 'continuous' | 'cycle' | 'random') ?? 'continuous',
          direction: (mergedValues.direction as 'forward' | 'reverse') ?? 'forward',
          speed: Number(mergedValues.speed ?? 1),
          window: Number(mergedValues.window ?? 0.65),
          tilt: Boolean(mergedValues.tilt),
          easingIntensity: Number(mergedValues.easingIntensity ?? 1),
          easingCurve: (mergedValues.easingCurve as 'default' | 'linear' | 'smooth' | 'snappy' | 'elastic') ?? 'default',
          inOut: Boolean(mergedValues.inOut),
        },
        composition: {
          padding: Number(mergedValues.padding ?? 0),
          displacement: mergedValues.displacement === 'organic' ? 'organic' : 'normal',
          distribution: {
            enabled: Boolean(mergedValues.distributionEnabled),
            axis: (mergedValues.distributionAxis as 'horizontal' | 'vertical') ?? 'horizontal',
            fill: Boolean(mergedValues.distributionFill),
            gap: Number(mergedValues.distributionGap ?? 0.12),
            columns: Number(mergedValues.distributionColumns ?? 3),
            symmetry: Number(mergedValues.distributionSymmetry ?? 1),
            fade: Number(mergedValues.distributionFade ?? 0),
            x: Number(mergedValues.distributionX ?? 0),
            y: Number(mergedValues.distributionY ?? 0),
            z: Number(mergedValues.distributionZ ?? 0),
          },
        },
        media: { seed: 4201 },
        frame: { aspect: `${width}:${height}` },
      },
      timeSec: trackTime.localFrame / Math.max(1, fps),
      width,
      height,
      assetIds: alignAssetIds,
    });
    const pxToWorld = 2 / height;
    const tx = kfState.transform.x * pxToWorld;
    const ty = -kfState.transform.y * pxToWorld;
    const ts = kfState.transform.scale;
    const trot = -(kfState.transform.rotation * Math.PI) / 180;
    const rotQuat = new Quaternion().setFromEuler(new Euler(0, 0, trot));
    for (const node of alignFrame.nodes) {
      node.id = `${nodePrefix}-${node.id}`;
      node.opacity *= trackOpacity;
      node.transform.position[0] = node.transform.position[0] * ts + tx;
      node.transform.position[1] = node.transform.position[1] * ts + ty;
      node.transform.scale[0] *= ts;
      node.transform.scale[1] *= ts;
      node.transform.scale[2] *= ts;
      if (trot !== 0) {
        const q = new Quaternion(...node.transform.rotation).premultiply(rotQuat);
        node.transform.rotation = [q.x, q.y, q.z, q.w];
      }
      if (mergedValues.cardMaterial && mergedValues.cardMaterial !== 'none') {
        node.material.id = mapCardMaterialKind(String(mergedValues.cardMaterial));
      }
    }
    return {
      nodes: alignFrame.nodes,
      camera: alignFrame.camera,
      maxShadow: alignFrame.shadow.enabled ? alignFrame.shadow.alpha : 0,
      alignFrame,
    };
  }

  const easeFn = resolveEasing(track.easing);
  const cardAspect = tpl.meta.cardAspect === 'canvas'
    ? width / height
    : (typeof tpl.meta.cardAspect === 'number' && tpl.meta.cardAspect > 0 ? tpl.meta.cardAspect : 0.8);
  const ctx: TransformCtx = {
    fps,
    width,
    height,
    duration: duration || 8,
    totalFrames: trackTime.localTotal,
    cardAspect,
    ease: easeFn,
    easedPhase: (phase: number) => Math.floor(phase) + easeFn(phase - Math.floor(phase)),
  };
  const rawCount = tpl.layerCount
    ? tpl.layerCount(mergedValues, { width, height, cardAspect })
    : Number(mergedValues.count ?? (tpl.meta as { defaultCount?: number }).defaultCount ?? 6);
  const count = Math.max(1, Math.min(300, Number.isFinite(rawCount) ? Math.round(rawCount) : 6));

  const camPose = tpl.camera?.(mergedValues, ctx);
  const fovDeg = camPose?.fov && Number.isFinite(camPose.fov) ? camPose.fov : 45;
  const fovRad = (fovDeg * Math.PI) / 180;
  const pxToWorld = 2 / height;
  const defaultFitDist = 1 / Math.tan(fovRad / 2);
  const camPos: [number, number, number] = camPose?.position
    ? [camPose.position.x * pxToWorld, -camPose.position.y * pxToWorld, camPose.position.z * pxToWorld]
    : [0, 0, defaultFitDist * (camPose?.distance ?? 1)];
  const camTarget: [number, number, number] = camPose?.target
    ? [camPose.target.x * pxToWorld, -camPose.target.y * pxToWorld, camPose.target.z * pxToWorld]
    : [0, 0, 0];

  const baseCardH = 340 * pxToWorld;
  const baseCardW = baseCardH * cardAspect;
  const cornerPct = Number.isFinite(Number(mergedValues.cornerRadius))
    ? Number(mergedValues.cornerRadius)
    : (tpl.meta.engine === 'webgl' ? 0 : 6);
  const cardRadius = Math.max(0, Math.min(0.45, cornerPct / 100)) * Math.min(baseCardW, baseCardH);
  const nodes: Grey0Node[] = [];
  const euler = new Euler(0, 0, 0, 'XYZ');
  const quat = new Quaternion();
  let maxShadow = 0;

  const morphWin = resolveMorphWindow(track, frameIndex, totalFrames);
  const morphTargetTrack = morphWin ? allTracks.find((t) => t.id === morphWin.targetTrackId) : undefined;
  const morphTpl = morphTargetTrack ? getTemplate(morphTargetTrack.templateId || 'carousel') : null;
  const trackTimeSec = trackTime.linearFrame / Math.max(1, fps);
  const trackTotalSec = trackTime.localTotal / Math.max(1, fps);
  const dyn = track.dynamics;
  const selectedMaterial = mergedValues.cardMaterial && mergedValues.cardMaterial !== 'none'
    ? String(mergedValues.cardMaterial)
    : undefined;
  const backSide = String(mergedValues.backSide ?? 'image');
  const backColorHex = String(mergedValues.backColor ?? '#1a1a1d');

  for (let i = 0; i < count; i++) {
    let pose3d = tpl.transform3d?.(trackTime.localFrame, i, count, mergedValues, ctx);
    let pose2d = !pose3d ? tpl.transform(trackTime.localFrame, i, count, mergedValues, ctx) : null;

    if (morphWin && morphTargetTrack && morphTpl) {
      const targetTime = resolveTrackTime(morphTargetTrack, frameIndex, totalFrames);
      const targetValues = morphTargetTrack.values ?? {};
      if (pose3d && morphTpl.transform3d) {
        const b3d = morphTpl.transform3d(targetTime.localFrame, i, count, targetValues, ctx);
        pose3d = morphPose3D(pose3d, b3d, i, count, morphWin.progress, morphWin.spec);
      } else if (pose2d && morphTpl.transform) {
        const b2d = morphTpl.transform(targetTime.localFrame, i, count, targetValues, ctx);
        pose2d = morphPose2D(pose2d, b2d, i, count, morphWin.progress, morphWin.spec);
      }
    }

    if (pose3d) {
      if (dyn) {
        pose3d = applySecondaryDynamics3D(pose3d, i, trackTimeSec, dyn);
        if (dyn.orbitX || dyn.orbitY || dyn.orbitZ) {
          pose3d = {
            ...pose3d,
            rotationX: (pose3d.rotationX ?? 0) + trackTimeSec * (dyn.orbitX ?? 0),
            rotationY: (pose3d.rotationY ?? 0) + trackTimeSec * (dyn.orbitY ?? 0),
            rotationZ: (pose3d.rotationZ ?? 0) + trackTimeSec * (dyn.orbitZ ?? 0),
          };
        }
      }
      if (track.entrance && track.entrance.preset !== 'none') {
        pose3d = applyEntrance3D(pose3d, track.entrance, i, count, trackTimeSec, trackTotalSec);
      }
      if (track.exit && track.exit.preset !== 'none') {
        pose3d = applyExit3D(pose3d, track.exit, i, count, trackTimeSec, trackTotalSec);
      }

      if (pose3d.quaternion) {
        quat.set(pose3d.quaternion.x, pose3d.quaternion.y, pose3d.quaternion.z, pose3d.quaternion.w);
      } else {
        euler.set(pose3d.rotationX ?? 0, pose3d.rotationY ?? 0, -(pose3d.rotationZ ?? 0) - (kfState.transform.rotation * Math.PI) / 180);
        quat.setFromEuler(euler);
      }
      const s = (Number.isFinite(pose3d.scale) ? pose3d.scale : 1) * kfState.transform.scale;
      const sx = s * (pose3d.scaleX ?? 1);
      const sy = s * (pose3d.scaleY ?? 1);
      const alpha = Math.max(0, Math.min(1, (Number.isFinite(pose3d.alpha) ? pose3d.alpha : 1) * trackOpacity));
      const brightness = (pose3d.materialExposure ?? 1) * (1 - Math.max(0, Math.min(1, pose3d.dim ?? 0)) * 0.85);
      maxShadow = Math.max(maxShadow, pose3d.shadowStrength ?? 0);

      const posX = ((Number.isFinite(pose3d.x) ? pose3d.x : 0) * kfState.transform.scale + kfState.transform.x) * pxToWorld;
      const posY = -((Number.isFinite(pose3d.y) ? pose3d.y : 0) * kfState.transform.scale + kfState.transform.y) * pxToWorld;
      const posZ = (Number.isFinite(pose3d.z) ? pose3d.z : 0) * pxToWorld;
      const resolvedMatId = mapCardMaterialKind(pose3d.material?.id ?? selectedMaterial);
      const assetId = assetIds.length > 0 ? assetIds[i % assetIds.length] : `__placeholder_${i + 1}`;

      if (pose3d.cloth?.enabled) {
        nodes.push({
          id: `${nodePrefix}-slot-${i}`,
          kind: 'deformable-sheet',
          transform: { position: [posX, posY, posZ], rotation: [quat.x, quat.y, quat.z, quat.w], scale: [sx, sy, s] },
          material: {
            id: resolvedMatId,
            parameters: {
              solver: 'cloth',
              seed: pose3d.cloth.seed,
              wind: pose3d.cloth.wind,
              stiffness: pose3d.cloth.stiffness,
              carryLag: pose3d.cloth.carryLag,
              drape: pose3d.cloth.drape,
              flutter: pose3d.cloth.flutter,
              fold: pose3d.cloth.fold,
              weave: pose3d.cloth.weave,
              sheen: pose3d.cloth.sheen,
              gloss: pose3d.cloth.gloss,
              radius: pose3d.cloth.radius / 340,
              velocityX: pose3d.cloth.velocityX,
              velocityY: pose3d.cloth.velocityY,
              dim: pose3d.dim ?? 0,
            },
          },
          geometry: { width: baseCardW, height: baseCardH, depth: 0.01, radius: 0 },
          assetId,
          opacity: alpha,
          fallbackFeatures: [],
        });
      } else if (pose3d.paper?.enabled) {
        nodes.push({
          id: `${nodePrefix}-slot-${i}`,
          kind: 'deformable-sheet',
          transform: { position: [posX, posY, posZ], rotation: [quat.x, quat.y, quat.z, quat.w], scale: [sx, sy, s] },
          material: {
            id: 'grey0-paper-pbr',
            parameters: {
              solver: 'paper-pbd',
              seed: pose3d.paper.variantIndex ?? i,
              crumple: pose3d.paper.amount ?? 0.65,
              memory: pose3d.paper.memory ?? 0,
              creased: (pose3d.paper.memory ?? 0) > 0.1,
              density: pose3d.paper.density ?? 10,
              sharpness: pose3d.paper.sharpness ?? 0.55,
              texture: pose3d.paper.texture ?? 0.35,
              variants: pose3d.paper.variants ?? 6,
              faces: pose3d.paper.faces ?? 'single',
              backfaceColor: pose3d.paper.backfaceColor ?? '#ffffff',
              backfaceMaterial: pose3d.paper.backfaceMaterial,
              cornerRadius: pose3d.paper.cornerRadius ?? 0,
              squircle: Boolean(pose3d.paper.squircle),
              dim: pose3d.dim ?? 0,
            },
          },
          geometry: { width: baseCardW, height: baseCardH, depth: 0.01, radius: 0 },
          assetId,
          opacity: alpha,
          fallbackFeatures: [],
        });
      } else if (pose3d.unwoven) {
        const cardHpx = Number(values.cardHeight ?? 440);
        const cardWpx = cardHpx * cardAspect;
        const uCardW = cardWpx * pxToWorld;
        const uCardH = cardHpx * pxToWorld;
        nodes.push({
          id: `${nodePrefix}-slot-${i}`,
          kind: 'mesh',
          transform: { position: [posX, posY, posZ], rotation: [quat.x, quat.y, quat.z, quat.w], scale: [sx, sy, s] },
          material: {
            id: 'grey0-unwoven',
            parameters: {
              threads: pose3d.unwovenThreads ?? 26,
              segments: pose3d.unwovenSegments ?? 20,
              zone: (pose3d.unwovenZone ?? 105) * pxToWorld,
              halfWidth: (width * 0.5) * pxToWorld,
              wobble: pose3d.unwovenWobble ?? 1,
              strength: pose3d.unwovenTearStrength ?? 1,
              seed: pose3d.unwovenSeed ?? (i + 1) * 0.731,
              pxToWorld,
              cardWidthPx: cardWpx,
              cardHeightPx: cardHpx,
              radius: pose3d.unwovenRadius ?? 18,
              bleach: Number(pose3d.unwovenBleach ?? 80) / 100,
              bgColor: [1, 1, 1],
              imageAssetId: assetIds.length > 0 ? assetIds[i % assetIds.length] : `__placeholder_${i + 1}`,
            },
          },
          geometry: { width: uCardW, height: uCardH, depth: 0, radius: 0 },
          assetId: 'grey0-ribbon',
          opacity: alpha,
          fallbackFeatures: [],
        });
      } else {
        const useSolidBack = backSide === 'color' || Boolean(pose3d.backfaceColor);
        const isTunnel = rawId === 'tunnel-01';
        const tunnelStep = isTunnel ? Math.floor(i / 4) * 0.0008 : 0;
        const side = i % 4;
        const adjX = isTunnel ? posX + (side === 0 ? tunnelStep : side === 1 ? -tunnelStep : 0) : posX;
        const adjY = isTunnel ? posY + (side === 2 ? -tunnelStep : side === 3 ? tunnelStep : 0) : posY;
        nodes.push({
          id: `${nodePrefix}-slot-${i}`,
          kind: 'card',
          transform: { position: [adjX, adjY, posZ], rotation: [quat.x, quat.y, quat.z, quat.w], scale: [sx, sy, s] },
          material: {
            id: resolvedMatId,
            parameters: {
              radius: cardRadius,
              opacity: alpha,
              brightness,
              backMix: useSolidBack ? 0 : 1,
              backColor: hexToRgb01(pose3d.backfaceColor ?? backColorHex, [0.1, 0.1, 0.12]),
              glare: pose3d.glare ?? 0,
              glarePhase: pose3d.glareP ?? 0,
              blur: pose3d.blur ?? 0,
              zBias: pose3d.zBias ?? 0,
              squircle: String(mergedValues.shape ?? '') === 'squircle',
              mirror: String(mergedValues.mirror ?? '') === 'inverted',
              backHide: backSide === 'none' || String(mergedValues.backface ?? '') === 'none',
              strokeWidth: Number(mergedValues.strokeWeight ?? 0) * pxToWorld,
              strokeColor: hexToRgb01(String(mergedValues.strokeColor ?? '#000000'), [0, 0, 0]),
              strokeAlpha: Number(mergedValues.strokeOpacity ?? 100) / 100,
              strokePosition: String(mergedValues.strokePosition ?? 'inside'),
              mediaGlow: Number(mergedValues.mediaGlow ?? 0) / 100,
              intensity: Number(mergedValues.materialStrength ?? 75) / 100,
              scale: Number(mergedValues.materialDetail ?? 50) / 100,
            },
          },
          geometry: {
            width: baseCardW,
            height: baseCardH,
            depth: rawId === 'tunnel-01' ? 0 : Math.max(0, (pose3d.thickness ?? 0) * pxToWorld),
            radius: cardRadius,
            bend: pose3d.bend ?? 0,
            bendY: pose3d.bendY ?? 0,
            curl: pose3d.curl ?? (mergedValues.curl ? Number(mergedValues.curl) / 100 : undefined),
            cornerPeel: pose3d.cornerPeel,
            peelAngle: pose3d.peelAngle,
            peelDirection: pose3d.peelDirection,
            peelSoftness: pose3d.peelSoftness,
            stickerPeelFront: pose3d.stickerPeelFront,
            stickerCurlRadius: pose3d.stickerCurlRadius,
          },
          assetId,
          opacity: alpha,
          fallbackFeatures: [],
        });
      }
    } else if (pose2d) {
      if (dyn) {
        pose2d = applySecondaryDynamics2D(pose2d, i, trackTimeSec, dyn);
      }
      if (track.entrance && track.entrance.preset !== 'none') {
        pose2d = applyEntrance2D(pose2d, track.entrance, i, count, trackTimeSec, trackTotalSec);
      }
      if (track.exit && track.exit.preset !== 'none') {
        pose2d = applyExit2D(pose2d, track.exit, i, count, trackTimeSec, trackTotalSec);
      }

      euler.set(0, 0, -(Number.isFinite(pose2d.rotation) ? pose2d.rotation : 0) - (kfState.transform.rotation * Math.PI) / 180);
      quat.setFromEuler(euler);
      const s = (Number.isFinite(pose2d.scale) ? pose2d.scale : 1) * kfState.transform.scale;
      const sx = s * (pose2d.scaleX ?? 1);
      const sy = s * (pose2d.scaleY ?? 1);
      const alpha = Math.max(0, Math.min(1, (Number.isFinite(pose2d.alpha) ? pose2d.alpha : 1) * trackOpacity));
      const brightness = 1 - Math.max(0, Math.min(1, pose2d.dim ?? 0)) * 0.85;
      const posX = ((Number.isFinite(pose2d.x) ? pose2d.x : 0) * kfState.transform.scale + kfState.transform.x) * pxToWorld;
      const posY = -((Number.isFinite(pose2d.y) ? pose2d.y : 0) * kfState.transform.scale + kfState.transform.y) * pxToWorld;
      const rawDepth = Number.isFinite(pose2d.depth) ? pose2d.depth : 0;
      const posZ = Math.tanh(rawDepth / 3000) * 0.35;
      nodes.push({
        id: `${nodePrefix}-slot-${i}`,
        kind: 'card',
        transform: { position: [posX, posY, posZ], rotation: [quat.x, quat.y, quat.z, quat.w], scale: [sx, sy, s] },
        material: {
          id: selectedMaterial ? mapCardMaterialKind(selectedMaterial) : 'grey0-optical-card',
          parameters: {
            radius: cardRadius,
            opacity: alpha,
            brightness,
            backMix: backSide === 'color' ? 0 : 1,
            backColor: hexToRgb01(backColorHex, [0.1, 0.1, 0.12]),
            squircle: String(mergedValues.shape ?? '') === 'squircle',
            mirror: String(mergedValues.mirror ?? '') === 'inverted',
            backHide: backSide === 'none' || String(mergedValues.backface ?? '') === 'none',
            strokeWidth: Number(mergedValues.strokeWeight ?? 0) * pxToWorld,
            strokeColor: hexToRgb01(String(mergedValues.strokeColor ?? '#000000'), [0, 0, 0]),
            strokeAlpha: Number(mergedValues.strokeOpacity ?? 100) / 100,
            strokePosition: String(mergedValues.strokePosition ?? 'inside'),
            mediaGlow: Number(mergedValues.mediaGlow ?? 0) / 100,
          },
        },
        geometry: { width: baseCardW, height: baseCardH, depth: 0, radius: cardRadius, taper: pose2d.taper },
        assetId: assetIds.length > 0 ? assetIds[i % assetIds.length] : `__placeholder_${i + 1}`,
        opacity: alpha,
        fallbackFeatures: [],
      });
    }
  }

  if (rawId.startsWith('k95-') && mergedValues.centerpiece !== 'none') {
    const sculptSize = Number(mergedValues.sculptSize ?? 260) * pxToWorld;
    const sculptDepth = Number(mergedValues.sculptDepth ?? 46) * pxToWorld;
    const sculptSpin = Number(mergedValues.sculptSpin ?? 0.6);
    const sculptTiltZ = (Number(mergedValues.sculptTiltZ ?? -11.5) * Math.PI) / 180;
    const sculptTiltX = (Number(mergedValues.sculptTiltX ?? 0) * Math.PI) / 180;
    const spinY = (frameIndex / Math.max(1, totalFrames)) * Math.PI * 2 * sculptSpin;
    euler.set(sculptTiltX, spinY, sculptTiltZ);
    quat.setFromEuler(euler);
    nodes.push({
      id: `${nodePrefix}-k95-rose`,
      kind: 'mesh',
      transform: {
        position: [0, Number(mergedValues.sculptYOffset ?? 0) * pxToWorld, 0],
        rotation: [quat.x, quat.y, quat.z, quat.w],
        scale: [1, 1, 1],
      },
      material: {
        id: 'grey0-holographic-foil',
        parameters: { tint: String(mergedValues.sculptTint ?? '#98a3f8'), intensity: 0.7 },
      },
      geometry: { width: sculptSize, height: sculptSize, depth: sculptDepth, radius: 0 },
      assetId: 'grey0-voxel-rose',
      opacity: Number(mergedValues.sculptOpacity ?? 1),
      fallbackFeatures: [],
    });
  }

  return {
    nodes,
    camera: { fovRadians: fovRad, position: camPos, target: camTarget },
    maxShadow,
  };
}

export function evaluateGrey0SceneFrame(
  state: ReturnType<typeof useSceneStore.getState>,
  frameIndex: number,
  width: number,
  height: number,
): Grey0Frame {
  const fps = Math.max(1, state.fps || 30);
  const timeSec = frameIndex / fps;
  const duration = state.duration || 8;
  const totalFrames = Math.max(1, Math.round(duration * fps));
  const visibleTracks = state.tracks.filter((t) => t.visible !== false);
  const defaultFovRad = (GREY0_ENGINE_DEFAULTS.cameraFieldOfView * Math.PI) / 180;
  const background = resolveBackgroundFrame(state, timeSec, duration);

  const emptyPostFx = {
    grain: 0, vignette: 0, bloom: 0, chroma: 0, contrast: 1, saturation: 1, exposure: 1,
    edgeGlassEnabled: false, edge: [0, 0, 0, 0], edgeWidth: 0, edgeRefraction: 0, edgeDispersion: 0,
    edgeSoften: 0, edgeFeather: 0, edgeHighlight: 0, edgeBulge: 0, edgeStretch: 0, edgeCurve: 0,
    edgeTint: [1, 1, 1], lensEnabled: false, lensMode: 0, lensCenter: [0.5, 0.5], lensSize: [0.3, 0.3],
    lensRoundness: 1, lensRefraction: 0, lensFrost: 0, lensDispersion: 0, lensBevel: 0,
    lensHighlight: 0, lensMagnify: 0, lensShadow: 0, lensTint: [1, 1, 1], lensTintAmount: 0,
    edgeBlur: 0, labelsEnabled: false,
  };

  if (visibleTracks.length === 0) {
    return {
      timeSec,
      loopProgress: 0,
      viewport: { width, height, aspect: width / height },
      camera: { fovRadians: defaultFovRad, position: [0, 0, GREY0_ENGINE_DEFAULTS.cameraDistance], target: [0, 0, 0] },
      lightingPreset: state.studioLighting,
      background,
      nodes: [],
      shadow: { enabled: false, alpha: 0, softness: 0.18, offset: 0.04, color: [0, 0, 0] },
      flare: null,
      postFx: emptyPostFx,
      diagnostics: [],
    };
  }

  const pxToWorld = 2 / Math.max(1, height);
  const allNodes: Grey0Node[] = [];
  let primaryCamera: Grey0Frame['camera'] | undefined;
  let primaryAlignFrame: Grey0Frame | undefined;
  let maxShadow = 0;
  let primaryValues: Record<string, any> = {};

  for (let tIdx = 0; tIdx < visibleTracks.length; tIdx++) {
    const track = visibleTracks[tIdx];
    const trackTime = resolveTrackTime(track, frameIndex, totalFrames);
    if (!trackTime.active) continue;

    if (track.kind === 'text') {
      if (!track.text) continue;
      const kfState = resolveTrackKeyframeState(track, frameIndex, totalFrames);
      const opacity = Math.max(0, Math.min(1, kfState.opacity * trackTime.envelope));
      const rotZ = -(kfState.transform.rotation * Math.PI) / 180;
      const q = new Quaternion().setFromEuler(new Euler(0, 0, rotZ));
      allNodes.push({
        id: `grey0-text-${track.id}`,
        kind: 'text',
        transform: {
          position: [kfState.transform.x * pxToWorld, -kfState.transform.y * pxToWorld, 0.35 + tIdx * 0.01],
          rotation: [q.x, q.y, q.z, q.w],
          scale: [kfState.transform.scale, kfState.transform.scale, 1],
        },
        material: {
          id: 'grey0-optical-card',
          parameters: {
            text: track.text,
            color: kfState.color || track.color || '#ffffff',
            fontFamily: track.font || 'Inter',
            fontSize: kfState.fontSize || track.fontSize || 48,
            lineHeight: kfState.lineHeight || track.lineHeight || 120,
            letterSpacing: kfState.letterSpacing ?? track.letterSpacing ?? 0,
            fontWeight: track.style === 'Light' ? 300 : track.style === 'Medium' ? 500 : track.style === 'Bold' ? 700 : 400,
            align: track.align || 'center',
            kineticJson: track.kinetic ? JSON.stringify(track.kinetic) : '',
          },
        },
        geometry: { width: 1.5, height: 0.4, depth: 0, radius: 0 },
        opacity,
        fallbackFeatures: [],
      });
      continue;
    }

    if (track.kind === 'image') {
      if (!track.imageUrl) continue;
      const kfState = resolveTrackKeyframeState(track, frameIndex, totalFrames);
      const opacity = Math.max(0, Math.min(1, kfState.opacity * trackTime.envelope));
      const rotZ = -(kfState.transform.rotation * Math.PI) / 180;
      const q = new Quaternion().setFromEuler(new Euler(0, 0, rotZ));
      const cardH = 340 * pxToWorld;
      const cardW = cardH * (width / Math.max(1, height));
      const cornerPct = kfState.cornerRadius ?? track.cornerRadius ?? 0;
      const radius = Math.max(0, Math.min(0.45, cornerPct / 100)) * Math.min(cardW, cardH);
      allNodes.push({
        id: `grey0-image-${track.id}`,
        kind: 'card',
        transform: {
          position: [kfState.transform.x * pxToWorld, -kfState.transform.y * pxToWorld, tIdx * 0.01],
          rotation: [q.x, q.y, q.z, q.w],
          scale: [kfState.transform.scale, kfState.transform.scale, 1],
        },
        material: {
          id: 'grey0-optical-card',
          parameters: { radius, opacity, brightness: 1, backMix: 1, backColor: [0.1, 0.1, 0.12] },
        },
        geometry: { width: cardW, height: cardH, depth: 0.01, radius },
        assetId: `__track_img_${track.id}`,
        opacity,
        fallbackFeatures: [],
      });
      continue;
    }

    if (track.kind === 'adjustment') {
      continue;
    }

    const indices = trackAssetIndices(track, state.assets);
    const trackAssetIds = indices.map((idx) => state.assets[idx]?.id).filter(Boolean) as string[];
    const evaluated = evaluatePoseForTrack(
      track,
      track.values ?? {},
      frameIndex,
      totalFrames,
      width,
      height,
      fps,
      duration,
      trackAssetIds,
      `grey0-trk-${track.id}`,
      state.tracks,
    );
    allNodes.push(...evaluated.nodes);
    maxShadow = Math.max(maxShadow, evaluated.maxShadow);
    if (!primaryCamera && evaluated.camera) {
      primaryCamera = evaluated.camera;
      primaryValues = track.values ?? {};
    }
    if (!primaryAlignFrame && evaluated.alignFrame) {
      primaryAlignFrame = evaluated.alignFrame;
    }
  }

  const camera: Grey0Frame['camera'] = primaryCamera
    ? {
        fovRadians: primaryCamera.fovRadians,
        position: [...primaryCamera.position] as [number, number, number],
        target: [...primaryCamera.target] as [number, number, number],
      }
    : { fovRadians: defaultFovRad, position: [0, 0, GREY0_ENGINE_DEFAULTS.cameraDistance], target: [0, 0, 0] };

  if (primaryValues.customCamera) {
    if (typeof primaryValues.cameraFov === 'number' && Number.isFinite(primaryValues.cameraFov)) {
      camera.fovRadians = (Math.max(5, Math.min(170, primaryValues.cameraFov)) * Math.PI) / 180;
    }
    const dx = Number(primaryValues.dollyX ?? 0) * pxToWorld;
    const dy = -Number(primaryValues.dollyY ?? 0) * pxToWorld;
    const dz = Number(primaryValues.dollyZ ?? 0) * pxToWorld;
    camera.position[0] += dx;
    camera.position[1] += dy;
    camera.position[2] += dz;
    camera.target[0] += dx;
    camera.target[1] += dy;
  }

  const shakeAmp = Number(primaryValues.cameraShake ?? 0) / 100;
  if (shakeAmp > 0) {
    camera.position[0] += Math.sin(timeSec * 17.3) * 0.04 * shakeAmp;
    camera.position[1] += Math.cos(timeSec * 23.1) * 0.04 * shakeAmp;
  }

  const hasCustomLighting = primaryValues.lightingMode || primaryValues.studio || primaryValues.keyLight !== undefined || primaryValues.exposure !== undefined || primaryValues.mediaGlow !== undefined;
  const lighting: Grey0Frame['lighting'] = hasCustomLighting
    ? {
        mode: primaryValues.lightingMode === 'pro' ? 'pro' : 'basic',
        studio: (primaryValues.studio as 'soft' | 'bright' | 'contrast' | 'warm' | undefined) ?? 'soft',
        keyPosition: primaryValues.lightX !== undefined || primaryValues.lightY !== undefined || primaryValues.lightZ !== undefined
          ? [Number(primaryValues.lightX ?? 50) * 0.05, Number(primaryValues.lightY ?? 86) * 0.05, Number(primaryValues.lightZ ?? 40) * 0.05]
          : undefined,
        keyIntensity: primaryValues.keyLight !== undefined ? Number(primaryValues.keyLight) : undefined,
        ambientIntensity: primaryValues.ambientLight !== undefined ? Number(primaryValues.ambientLight) : undefined,
        exposure: primaryValues.exposure !== undefined ? Number(primaryValues.exposure) : undefined,
        mediaGlow: primaryValues.mediaGlow !== undefined ? Number(primaryValues.mediaGlow) / 100 : undefined,
        tone: (primaryValues.lightingTone as 'off' | 'cinematic' | 'natural' | 'neutral' | undefined) ?? 'off',
      }
    : undefined;

  const shadowOn = primaryValues.shadow === 'on' || primaryValues.shadow === true;
  const frame: Grey0Frame = primaryAlignFrame
    ? {
        ...primaryAlignFrame,
        nodes: allNodes,
        camera,
        lightingPreset: state.studioLighting,
        lighting,
        background,
      }
    : {
        timeSec,
        loopProgress: (timeSec / Math.max(0.1, duration)) % 1,
        viewport: { width, height, aspect: width / height },
        camera,
        lightingPreset: state.studioLighting,
        lighting,
        background,
        nodes: allNodes,
        shadow: { enabled: maxShadow > 0 || shadowOn, alpha: Math.max(0.25 * maxShadow, shadowOn ? 0.25 : 0), softness: 0.18, offset: 0.04, color: [0, 0, 0] },
        flare: null,
        postFx: emptyPostFx,
        diagnostics: [],
      };

  const postPasses: NonNullable<Grey0Frame['postPasses']> = [];
  if (primaryValues.dofEnabled) {
    postPasses.push({
      id: 'grey0-depth-of-field',
      enabled: true,
      order: -10,
      parameters: {
        focusDistance: Number(primaryValues.dofFocusDistance ?? 1100) * pxToWorld,
        strength: Number(primaryValues.dofFocusBlur ?? 45) / 100,
      },
    });
  }

  const enabledEffects = state.effects.filter((e) => e.enabled);
  for (let idx = 0; idx < enabledEffects.length; idx++) {
    const e = enabledEffects[idx];
    postPasses.push({
      id: grey0EffectId(e.effectId),
      enabled: true,
      order: idx,
      parameters: e.values ?? {},
    });
  }
  if (postPasses.length > 0) {
    frame.postPasses = postPasses;
  }

  return frame;
}

export class Grey0StageAdapter implements IRenderer {
  private engine: Grey0Engine | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ready = false;
  private captureScale = 1;
  private width = 1280;
  private height = 720;
  private readonly loadedAssetUrls = new Map<string, string>();
  private placeholderMax = 0;
  private demosSeeded = false;
  onDirty?: () => void;

  async init(canvas: HTMLCanvasElement): Promise<void> {
    this.canvas = canvas;
    this.engine = new Grey0Engine(canvas);
    await this.engine.initialize();
    this.seedPlaceholders(24);
    this.ready = true;
    this.onDirty?.();
  }

  private seedPlaceholders(maxCount: number): void {
    if (!this.engine || maxCount <= this.placeholderMax || typeof document === 'undefined') return;
    const start = this.placeholderMax + 1;
    this.placeholderMax = maxCount;
    for (let i = start; i <= maxCount; i++) {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 320;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#3a3a3a';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = '#7a7a7a';
        ctx.font = '600 56px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(i), c.width / 2, c.height / 2);
      }
      const tex = new CanvasTexture(c);
      tex.colorSpace = NoColorSpace;
      tex.flipY = false;
      tex.needsUpdate = true;
      this.engine.setNodeTexture(`__placeholder_${i}`, tex);
    }
  }

  resize(width: number, height: number, resolution?: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.engine?.resize(this.width, this.height, (resolution ?? 1) * this.captureScale);
  }

  getFrameState(_frame: number): void {
    // Frame evaluation happens deterministically in renderFrame.
  }

  private loadedBgImageUrl: string | null = null;
  private readonly loadedTrackImages = new Map<string, string>();

  private syncAssetTextures(): void {
    if (!this.engine) return;
    const state = useSceneStore.getState();
    const assets = state.assets;
    if (assets.length === 0 && !this.demosSeeded) {
      this.demosSeeded = true;
      for (let i = 0; i < 10; i++) {
        const url = `/demo/demo-${String(i + 1).padStart(2, '0')}.jpg`;
        void this.engine.loadTexture(url, 'srgb').then((tex) => {
          if (!this.engine || !this.ready) return;
          this.engine.setNodeTexture(`__demo_${i}`, tex);
          this.onDirty?.();
        }).catch(() => {});
      }
    }
    for (const asset of assets) {
      if (asset.kind !== 'image' || !asset.url) continue;
      if (this.loadedAssetUrls.get(asset.id) === asset.url) continue;
      this.loadedAssetUrls.set(asset.id, asset.url);
      void this.engine.loadTexture(asset.url, 'srgb').then((tex) => {
        if (!this.engine || !this.ready) return;
        this.engine.setNodeTexture(asset.id, tex);
        this.onDirty?.();
      }).catch(() => {
        // Keep placeholder texture if asset URL fails to load.
      });
    }
    if (state.background.source === 'image' && state.background.imageUrl) {
      if (this.loadedBgImageUrl !== state.background.imageUrl) {
        this.loadedBgImageUrl = state.background.imageUrl;
        void this.engine.loadTexture(state.background.imageUrl, 'srgb').then((tex) => {
          if (!this.engine || !this.ready) return;
          this.engine.setBackgroundImage(tex);
          this.onDirty?.();
        }).catch(() => {});
      }
    } else if (this.loadedBgImageUrl !== null) {
      this.loadedBgImageUrl = null;
      this.engine.setBackgroundImage(null);
    }
    for (const track of state.tracks) {
      if (track.kind !== 'image' || !track.imageUrl) continue;
      if (this.loadedTrackImages.get(track.id) === track.imageUrl) continue;
      this.loadedTrackImages.set(track.id, track.imageUrl);
      void this.engine.loadTexture(track.imageUrl, 'srgb').then((tex) => {
        if (!this.engine || !this.ready) return;
        this.engine.setNodeTexture(`__track_img_${track.id}`, tex);
        this.onDirty?.();
      }).catch(() => {});
    }
  }

  renderFrame(frameIndex: number): void {
    if (!this.engine || !this.ready) return;
    const state = useSceneStore.getState();
    const width = Math.max(1, state.width || this.width);
    const height = Math.max(1, state.height || this.height);
    if (width !== this.width || height !== this.height) {
      this.resize(width, height);
    }
    this.syncAssetTextures();
    const frame = evaluateGrey0SceneFrame(state, frameIndex, width, height);
    if (frame.nodes.length > this.placeholderMax && state.assets.length === 0) {
      this.seedPlaceholders(frame.nodes.length);
    }
    this.engine.renderAt({ timeSec: frame.timeSec, frame });
  }

  captureFrame(frameIndex: number, format: 'png' | 'jpeg' = 'png'): string {
    this.renderFrame(frameIndex);
    if (!this.canvas) return '';
    return this.canvas.toDataURL(format === 'jpeg' ? 'image/jpeg' : 'image/png');
  }

  setCaptureScale(k: number): void {
    this.captureScale = Math.max(0.25, Number.isFinite(k) ? k : 1);
    this.engine?.resize(this.width, this.height, this.captureScale);
  }

  extractCanvas(): HTMLCanvasElement {
    return this.engine?.getCanvas() ?? this.canvas!;
  }

  syncAssets(): void {
    this.onDirty?.();
  }

  getEngine(): Grey0Engine | null {
    return this.engine;
  }

  destroy(): void {
    this.ready = false;
    this.engine?.dispose();
    this.engine = null;
    this.canvas = null;
  }
}

export class Grey0StudioAdapter {
  private engine: Grey0Engine | null = null;
  private ready = false;
  private width = 1280;
  private height = 720;
  renderPass: 'beauty' | 'alpha' | 'depth' = 'beauty';
  fxBypass = false;
  fxSplitX: number | null = null;
  directorAzimuth = 0.46;
  directorElevation = 0.18;
  directorZoom = 1.15;
  directorPanX = 0;
  directorPanY = 0;
  directorPanZ = 0;
  onDirty?: () => void;

  init(canvas: HTMLCanvasElement, width = 1280, height = 720): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.engine = new Grey0Engine(canvas);
    void this.engine.initialize().then(() => {
      if (!this.engine) return;
      this.ready = true;
      this.engine.resize(this.width, this.height);
      this.onDirty?.();
    });
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.engine?.resize(this.width, this.height);
  }

  syncGizmo(_mode: Grey0GizmoMode, _target: Partial<StudioTransform3D> | null, _onChange: ((next: Partial<StudioTransform3D>) => void) | null): void {
    // Gizmo overlay state is tracked by the viewport UI.
  }

  isDraggingGizmo(): boolean {
    return false;
  }

  getSceneFocusCenter(): { x: number; y: number; z: number } {
    return { x: 0, y: 0, z: 0 };
  }

  panDirector(dx: number, dy: number): void {
    this.directorPanX -= dx * 0.005;
    this.directorPanY += dy * 0.005;
  }

  hitTest(ndcX: number, ndcY: number): { layerId: string; cardIndex: number | null; distance: number } | null {
    const hit = this.engine?.pickNode(ndcX, ndcY);
    if (!hit) return null;
    const slotMatch = /-slot-(\d+)$/.exec(hit.id);
    return {
      layerId: hit.id,
      cardIndex: slotMatch ? parseInt(slotMatch[1], 10) : null,
      distance: hit.distance ?? 1,
    };
  }

  pickDof(ndcX: number, ndcY: number): number | null {
    return this.engine?.pickDepth(ndcX, ndcY) ?? null;
  }

  renderMorph(
    comp: StudioComposition,
    fromShot: StudioShot,
    _toShot: StudioShot,
    _bridge: unknown,
    _progress: number,
    fromFrame: number,
    _toFrame: number,
    assets: unknown,
    cameraView?: unknown,
    bgColor?: string,
    effects?: unknown,
    background?: unknown,
  ): void {
    this.render(comp, fromShot, fromFrame, assets, cameraView, bgColor, effects, background);
  }

  render(
    comp: StudioComposition,
    shot: StudioShot,
    frameIndex: number,
    _assets: unknown,
    _cameraView?: unknown,
    _bgColor?: string,
    _effects?: unknown,
    _background?: unknown,
  ): void {
    if (!this.engine || !this.ready) return;
    const fps = Math.max(1, comp.fps || 30);
    const timeSec = frameIndex / fps;
    const layers = shot.layers
      .filter((l) => l.visible !== false)
      .map((l) => ({
        id: l.id,
        kind: (l.kind === 'model3d' ? 'mesh' : l.kind === 'text' ? 'text' : 'card') as 'card' | 'mesh' | 'text',
        position: [l.transform.x * 0.01, l.transform.y * 0.01, l.transform.z * 0.01] as [number, number, number],
        rotationEuler: [
          (l.transform.rx * Math.PI) / 180,
          (l.transform.ry * Math.PI) / 180,
          (l.transform.rz * Math.PI) / 180,
        ] as [number, number, number],
        scale: [l.transform.scale, l.transform.scale, l.transform.scale] as [number, number, number],
        opacity: l.transform.opacity,
        materialParams: l.textConfig ? { text: l.textConfig.content, color: l.textConfig.color, fontSize: l.textConfig.fontSize } : undefined,
      }));

    const frame = generateGrey0StudioFrame({
      timeSec,
      width: this.width,
      height: this.height,
      layers: layers.length > 0 ? layers : [{ id: 'studio-default', kind: 'card', position: [0, 0, 0] }],
    });
    this.engine.renderAt({ timeSec, frame });
  }

  getEngine(): Grey0Engine | null {
    return this.engine;
  }

  destroy(): void {
    this.ready = false;
    this.engine?.dispose();
    this.engine = null;
  }
}
