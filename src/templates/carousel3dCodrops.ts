import type { Template, LayerTransform, LayerTransform3D, CameraPose, TransformCtx } from '@/lib/types';
import { clamp } from '@/lib/motion';
import { variant } from './variant';

interface CodropsPose3D {
  x: number;
  y: number;
  z: number;
  rotationX: number;
  rotationY: number;
  rotationZ: number;
  scale: number;
  alpha: number;
  dim: number;
  depth: number;
  bend: number;
}

/** Symmetrically wraps a delta diff within [-total/2, total/2] */
function wrapDelta(diff: number, total: number): number {
  let d = ((diff % total) + total) % total;
  if (d > total / 2) d -= total;
  return d;
}

/**
 * Calculates the exact 3D pose for a card according to Codrops 3D Carousel dynamics:
 * - Orbital 3D cylindrical ring arrangement
 * - Group-based vertical float up / exit motion
 * - Focal card flattening and zoom transition
 * - Depth dimming for distant cards
 */
function computeCodropsPose(
  frame: number,
  index: number,
  count: number,
  v: Record<string, any>,
  ctx: TransformCtx,
): CodropsPose3D {
  // 1. Normalized progress t in [0, 1]
  const linearT = ctx.linearProgress ?? (ctx.totalFrames > 0 ? (frame % ctx.totalFrames) / ctx.totalFrames : 0);
  const easedT = ctx.ease(linearT);
  const dir = v.direction === 'reverse' ? -1 : 1;

  // 2. Group Calculation
  const groupSize = Math.max(1, Math.round(v.groupSize ?? 3));
  const totalGroups = Math.max(1, Math.ceil(count / groupSize));
  const cardGroupIndex = Math.floor(index / groupSize);
  const cardInGroupIndex = index % groupSize;

  // Active floating group position across clip progression
  const isLoop = v.loop !== 'off' && v.loop !== false;
  let groupDelta: number;
  if (isLoop && totalGroups > 1) {
    const activeGroupPos = dir * easedT * totalGroups;
    groupDelta = wrapDelta(cardGroupIndex - activeGroupPos, totalGroups);
  } else {
    const activeGroupPos = dir * easedT * Math.max(1, totalGroups - 1);
    groupDelta = cardGroupIndex - activeGroupPos;
  }

  // 3. Vertical Y-Float Motion
  const groupYSpacing = v.groupYSpacing ?? 700;
  // Positive Y sits below, negative Y floats up & away
  const floatY = groupDelta * groupYSpacing;

  // Focal proximity (1 when group is centered at Y=0, 0 when far away)
  const groupFocusFactor = Math.max(0, 1 - Math.min(1, Math.abs(groupDelta)));

  // Parallax intra-group staggering
  const intraGroupOffset = (cardInGroupIndex - (groupSize - 1) / 2) * (v.intraGroupOffset ?? 50);
  const y = floatY + intraGroupOffset * (1 - groupFocusFactor * 0.7) + (v.offsetY ?? 0);

  // 4. Orbital Horizontal Angle within Group
  const cycles = v.cycles ?? 1.5;
  const totalRotation = dir * cycles * Math.PI * 2 * linearT;
  const angleSpan = ((v.angleSpan ?? 140) * Math.PI) / 180;
  const angleInGroup =
    groupSize > 1
      ? ((cardInGroupIndex / (groupSize - 1)) - 0.5) * angleSpan
      : 0;
  const angle = totalRotation + angleInGroup;

  // 5. 3D Spatial Position (X, Z)
  const radius = v.radius ?? 550;
  const x = Math.sin(angle) * radius + (v.offsetX ?? 0);

  // Push non-focused groups farther back in Z
  const zGroupDepth = -Math.abs(groupDelta) * (v.depthGap ?? 350);
  const z = Math.cos(angle) * radius - radius + zGroupDepth;

  // 6. Card Focal Proximity (horizontal facing camera)
  const normalizedAngle = Math.abs(((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
  const distFromFront = Math.abs(Math.sin(normalizedAngle / 2));
  const focusWidth = Math.max(0.1, v.focusWidth ?? 0.8);
  const cardFocusFactor = Math.pow(Math.max(0, 1 - distFromFront / focusWidth), 2);

  // Combined Focus Factor (both group in view AND card facing camera)
  const totalFocus = groupFocusFactor * cardFocusFactor;

  // 7. Rotations & Page Transition Flattening
  const baseTilt = ((v.tilt ?? 10) * Math.PI) / 180;
  const exitTiltRad = ((v.exitTilt ?? 28) * Math.PI) / 180;

  // Past groups tilt backward as they float UP and off screen
  const exitTilt = groupDelta < 0 ? groupDelta * exitTiltRad : 0;
  const rotationX = baseTilt + exitTilt;

  // Flatten Y-rotation when card reaches active front focal zone
  const flattenFactor = v.flattenFocus === 'off' || v.flattenFocus === false ? 1 : (1 - totalFocus * 0.85);
  const rotationY = -angle * flattenFactor;
  const rotationZ = (cardInGroupIndex - (groupSize - 1) / 2) * ((v.fanAngle ?? 4) * Math.PI / 180) * (1 - totalFocus);

  // 8. Scale, Alpha, and Depth Dimming
  const baseScale = (v.cardScale ?? 100) / 100;
  const focusExpand = (v.focusExpand ?? 40) / 100;
  const magnifyBoost = 1 + ((v.focusMagnify ?? 1.25) - 1.0) * totalFocus;
  const scale = baseScale * (1 + totalFocus * focusExpand) * magnifyBoost * Math.max(0.55, 1 - Math.abs(groupDelta) * 0.22);

  const depthDimming = (v.depthDimming ?? 60) / 100;
  const blurDim = (v.apertureBlur ?? 0) > 0 ? (1 - totalFocus) * ((v.apertureBlur ?? 0) / 20) * 0.4 : 0;
  const dim = clamp((1 - totalFocus) * depthDimming + blurDim, 0, 1);

  const alpha = Math.max(0, 1 - Math.pow(Math.abs(groupDelta) / 1.8, 2));

  const zBoost = totalFocus * (v.radius ?? 550) * 0.15 * ((v.focusMagnify ?? 1.25) - 1.0);
  const adjustedZ = z + zBoost;

  const rawBend = v.curveCards === 'on' || v.curveCards === true ? 0.2 : 0;
  const meshBendPct = v.meshBend !== undefined ? (v.meshBend / 100) * 0.35 : rawBend;
  const bend = clamp(meshBendPct, -0.45, 0.45);

  return {
    x,
    y,
    z: adjustedZ,
    rotationX,
    rotationY,
    rotationZ,
    scale,
    alpha,
    dim,
    depth: adjustedZ,
    bend,
  };
}

export const carousel3dCodropsBase: Template = {
  meta: {
    id: 'carousel3d-codrops-base',
    name: 'Codrops 3D Carousel',
    group: 'Carousel',
    catalog3d: true,
    engine: 'webgl',
    animationMode: 'loop',
    cardAspect: 3 / 4,
  },

  controls: [
    {
      key: 'direction',
      label: 'Direction',
      type: 'pills',
      options: ['forward', 'reverse'],
      default: 'forward',
      section: 'Motion',
    },
    {
      key: 'loop',
      label: 'Seamless Loop',
      type: 'toggle',
      options: ['on', 'off'],
      default: 'on',
      section: 'Motion',
      description: 'Wraps card clusters continuously through the vertical float cycle.',
    },
    {
      key: 'groupSize',
      label: 'Group Size',
      type: 'slider',
      min: 1,
      max: 6,
      step: 1,
      default: 3,
      section: 'Layout',
      description: 'Number of cards that float together as a cluster.',
    },
    {
      key: 'groupYSpacing',
      label: 'Vertical Float Gap',
      type: 'slider',
      min: 300,
      max: 1400,
      step: 20,
      default: 700,
      section: 'Layout',
      description: 'Vertical distance between floating card tiers.',
    },
    {
      key: 'radius',
      label: 'Ring Radius',
      type: 'slider',
      min: 200,
      max: 1200,
      step: 10,
      default: 550,
      section: 'Layout',
    },
    {
      key: 'cycles',
      label: 'Rotations',
      type: 'slider',
      min: 0.25,
      max: 4,
      step: 0.25,
      default: 1.5,
      section: 'Motion',
    },
    {
      key: 'cardScale',
      label: 'Card Size',
      type: 'slider',
      min: 40,
      max: 200,
      step: 1,
      default: 100,
      unit: '%',
      section: 'Layout',
    },
    {
      key: 'focusExpand',
      label: 'Focus Zoom',
      type: 'slider',
      min: 0,
      max: 100,
      step: 5,
      default: 40,
      unit: '%',
      section: 'Depth',
      description: 'Scale expansion when card enters central focus.',
    },
    {
      key: 'depthDimming',
      label: 'Depth Dim',
      type: 'slider',
      min: 0,
      max: 95,
      step: 5,
      default: 60,
      unit: '%',
      section: 'Depth',
      description: 'Darkening factor for background/receding cards.',
    },
    {
      key: 'tilt',
      label: 'Perspective Tilt',
      type: 'slider',
      min: -45,
      max: 45,
      step: 1,
      default: 10,
      unit: '°',
      section: 'Depth',
    },
    {
      key: 'exitTilt',
      label: 'Exit Tilt',
      type: 'slider',
      min: 0,
      max: 60,
      step: 1,
      default: 28,
      unit: '°',
      section: 'Depth',
      description: 'Backward tilt as groups float upward out of view.',
    },
    {
      key: 'angleSpan',
      label: 'Cluster Spread',
      type: 'slider',
      min: 30,
      max: 240,
      step: 5,
      default: 140,
      unit: '°',
      section: 'Layout',
    },
    {
      key: 'flattenFocus',
      label: 'Flatten Active',
      type: 'toggle',
      options: ['on', 'off'],
      default: 'on',
      section: 'Depth',
      description: 'Flattens active card towards screen plane when focused.',
    },
    {
      key: 'focusMagnify',
      label: 'Focus Magnify',
      type: 'slider',
      min: 1.0,
      max: 2.5,
      step: 0.05,
      default: 1.25,
      unit: '×',
      precision: 2,
      section: 'Depth',
      description: 'Amplifies front-most focal card scale and camera elevation.',
    },
    {
      key: 'apertureBlur',
      label: 'Depth Falloff',
      type: 'slider',
      min: 0,
      max: 20,
      step: 0.5,
      default: 0,
      unit: 'px',
      precision: 1,
      section: 'Depth',
      description: 'Optical focus blur falloff on receding cards in the ring.',
    },
    {
      key: 'curveCards',
      label: 'Curve Cards',
      type: 'toggle',
      options: ['off', 'on'],
      default: 'off',
      section: 'Finish',
      description: 'Bends card mesh onto the cylindrical ring.',
    },
    {
      key: 'meshBend',
      label: 'Mesh Bend',
      type: 'slider',
      min: -100,
      max: 100,
      step: 5,
      default: 0,
      unit: '%',
      section: 'Finish',
      description: 'Fine continuous mesh bending onto the cylindrical path (-100% to +100%).',
    },
    {
      key: 'thickness',
      label: 'Thickness',
      type: 'slider',
      min: 0,
      max: 24,
      step: 1,
      default: 4,
      unit: 'px',
      section: 'Finish',
      advanced: true,
    },
    {
      key: 'shadow',
      label: 'Shadow',
      type: 'toggle',
      options: ['off', 'on'],
      default: 'off',
      section: 'Finish',
    },
    {
      key: 'count',
      label: 'Count',
      type: 'slider',
      min: 3,
      max: 18,
      step: 1,
      default: 9,
      section: 'Layout',
    },
  ],

  // 2D Projection Fallback for thumbnails or non-WebGL renderer
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const pose = computeCodropsPose(frame, index, count, v, ctx);
    const focal = 1000;
    const depth = Math.max(10, 1000 - pose.z);
    const scaleProj = focal / depth;

    return {
      x: pose.x * scaleProj,
      y: pose.y * scaleProj,
      scale: pose.scale * scaleProj,
      rotation: pose.rotationY * 0.4,
      alpha: pose.alpha,
      dim: pose.dim,
      depth: pose.z,
    };
  },

  // Full 3D WebGL Transform
  transform3d: (frame, index, count, v, ctx): LayerTransform3D => {
    const pose = computeCodropsPose(frame, index, count, v, ctx);
    return {
      x: pose.x,
      y: pose.y,
      z: pose.z,
      rotationX: pose.rotationX,
      rotationY: pose.rotationY,
      rotationZ: pose.rotationZ,
      scale: pose.scale,
      alpha: pose.alpha,
      dim: pose.dim,
      bend: pose.bend,
      thickness: v.thickness ?? 4,
      shadowStrength: v.shadow === 'on' ? 1 : 0,
    };
  },

  // Camera Rig setup
  camera: (v, ctx): CameraPose => {
    return {
      fov: 45,
      distance: 1.2,
      position: { x: 0, y: 0, z: 900 },
      target: { x: 0, y: 0, z: -(v.radius ?? 550) * 0.4 },
    };
  },
};

// Preset Variants for the Catalogue
export const carousel3dCodropsVariants: Template[] = [
  variant(
    carousel3dCodropsBase,
    'carousel3d-codrops-01',
    'Codrops 3D Carousel 01 — Cluster Float',
    {
      groupSize: 3,
      groupYSpacing: 700,
      radius: 550,
      cycles: 1.5,
      focusExpand: 40,
      depthDimming: 60,
      tilt: 10,
      exitTilt: 28,
      count: 9,
    },
    { id: 'smooth' },
  ),
  variant(
    carousel3dCodropsBase,
    'carousel3d-codrops-02',
    'Codrops 3D Carousel 02 — Cascade Tier',
    {
      groupSize: 4,
      groupYSpacing: 850,
      radius: 650,
      cycles: 2,
      focusExpand: 50,
      depthDimming: 70,
      tilt: 18,
      exitTilt: 35,
      angleSpan: 180,
      count: 12,
      curveCards: 'on',
    },
    { id: 'glide' },
  ),
  variant(
    carousel3dCodropsBase,
    'carousel3d-codrops-03',
    'Codrops 3D Carousel 03 — Deep Stage',
    {
      groupSize: 2,
      groupYSpacing: 600,
      radius: 480,
      cycles: 1.25,
      focusExpand: 35,
      depthDimming: 50,
      tilt: 5,
      exitTilt: 20,
      angleSpan: 110,
      count: 8,
    },
    { id: 'flow' },
  ),
];
