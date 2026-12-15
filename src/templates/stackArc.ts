import type { CameraPose, LayerTransform, LayerTransform3D, Template, TransformCtx } from '@/lib/types';
import type { EasingSpec } from '@/lib/easing';
import { clamp, frac, smooth } from '@/lib/motion';
import { DEG } from '@/lib/tilt3d';
import { eulerQuat, mulQuat, rotateVec } from './refScene3d';
import { variant } from './variant';

const NATURAL: EasingSpec = { id: 'custom', bezier: [0.8, 0, 0.2, 1] };
const SMOOTH: EasingSpec = { id: 'smooth' };
const GLIDE: EasingSpec = { id: 'glide' };

const BASE = 340;

const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const pick = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback);

function stackArcPose(
  frame: number,
  index: number,
  count: number,
  v: Record<string, any>,
  ctx: TransformCtx,
): {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  scale: number;
  alpha: number;
  dim: number;
  exposure: number;
  depth: number;
} {
  const n = Math.max(2, Math.round(count));
  const vis = clamp(Math.round(num(v.visible, 5)), 1, n);
  const cardSize = clamp(num(v.cardSize, 20), 20, 500);
  const cardPx = (cardSize * 0.72 + 240) * (ctx.height / 1080);

  const gapPct = num(v.gap, 10) / 100;
  const horizPct = num(v.horizontal, 0) / 100;
  const vertPct = num(v.vertical, 0) / 100;
  const spreadDeg = num(v.spread, 30);
  const arcDirDeg = num(v.arcDirection, 40);
  const amp = num(v.amplitude, 95) / 100;
  const rollDeg = num(v.roll, 0);
  const fadeAmt = clamp(num(v.fade, 0) / 100, 0, 1);
  const fadeSolid = pick(v.fadeMode, 'alpha') === 'solid';
  const contrastAmt = clamp(num(v.contrast, 0) / 100, 0, 1);
  const radialMode = pick(v.arcMode, 'flat') === 'radial';
  const anchorComp = pick(v.anchor, 'center') === 'composition';
  const billboard = pick(v.face, 'cover') === 'billboard';

  // Stepped progression: each step advances 1 card; total N steps per loop.
  const actionSec = Math.max(0.05, num(v.action, 1.5));
  const pauseSec = Math.max(0, num(v.pause, 0));
  const staggerSec = v.staggerEnabled === 'on' ? Math.max(0, num(v.stagger, 0.03)) : 0;
  const staggerPush = pick(v.staggerMode, 'pull') === 'push';

  const stepTotal = actionSec + pauseSec;
  const loopProgress = ((frame / Math.max(1, ctx.totalFrames)) % 1 + 1) % 1;
  const pointer = loopProgress * n;
  const base = Math.floor(pointer);
  const rawStep = frac(pointer);

  // Convert step fraction into action + pause + stagger window
  const actionFrac = clamp(actionSec / Math.max(0.05, stepTotal), 0.1, 1);
  const L = ((index - base) % n + n) % n;

  const slotOrder = staggerPush ? Math.max(0, vis - 1 - L) : L;
  const stagDelay = clamp((slotOrder * staggerSec) / Math.max(0.1, stepTotal), 0, 0.65);

  let cs: number;
  if (L === 0) {
    const local = clamp(rawStep / actionFrac, 0, 1);
    cs = -ctx.ease(local);
  } else {
    const span = Math.max(0.08, actionFrac - stagDelay);
    const local = clamp((rawStep - stagDelay) / span, 0, 1);
    cs = L - ctx.ease(local);
  }

  // Hidden outside visible window
  if (cs > vis + 0.5 || cs < -1.05) {
    return { x: 0, y: 0, z: -2000, rx: 0, ry: 0, rz: 0, scale: 0, alpha: 0, dim: 0, exposure: 1, depth: -1000 };
  }

  // Arc curve geometry for slot position s >= 0
  const dirRad = -arcDirDeg * DEG; // canvas y is down, +40° points up-right
  const dirX = Math.cos(dirRad);
  const dirY = Math.sin(dirRad);
  const perpX = -dirY;
  const perpY = dirX;

  const stepDist = cardPx * (0.36 + gapPct * 1.45);
  const zStep = cardPx * (0.28 + gapPct * 0.9);

  const posAtSlot = (s: number) => {
    const clampedS = Math.max(0, s);
    const normS = clampedS / Math.max(1, vis - 1);
    const bendAngle = clampedS * (spreadDeg * 0.22) * DEG;
    const curveOffset = Math.sin(normS * Math.PI * 0.85) * stepDist * amp * (spreadDeg / 45);
    const along = clampedS * stepDist * (0.75 + 0.25 * Math.cos(bendAngle));
    const px = along * dirX + curveOffset * perpX + clampedS * horizPct * cardPx * 0.8;
    const py = along * dirY + curveOffset * perpY + clampedS * vertPct * cardPx * 0.8;
    const pz = -clampedS * zStep;
    return { px, py, pz, bendAngle };
  };

  const centerShift = anchorComp ? posAtSlot((vis - 1) * 0.45) : { px: 0, py: 0, pz: 0, bendAngle: 0 };

  let x = 0;
  let y = 0;
  let z = 0;
  let rx = 0;
  let ry = 0;
  let rz = 0;
  let alpha = 1;
  let scaleFactor = 1;

  if (cs < 0) {
    // Exiting front card (or In/Out transition)
    const ex = clamp(-cs, 0, 1);
    const isOut = pick(v.inOutDirection, 'out') === 'out';
    const progress = isOut ? ex : 1 - ex;
    const outSign = pick(v.outDir, 'down') === 'up' ? -1 : 1;
    const style = pick(v.inOutStyle, 'front');
    const travel = (num(v.travel, -35) / 100) * cardPx * 2.4;
    const angleRad = num(v.inOutAngle, 90) * DEG;
    const isMoveEntry = pick(v.inOutEntry, 'fade') === 'move';
    const flipRand = pick(v.inOutFlip, 'fixed') === 'random' ? (((index % 2) * 2) - 1) : 1;

    const p0 = posAtSlot(0);
    x = p0.px - centerShift.px;
    y = p0.py - centerShift.py;
    z = p0.pz - centerShift.pz;

    if (style === 'cut') {
      alpha = progress < 0.15 ? 1 : 0;
    } else if (style === 'fade') {
      alpha = 1 - smooth(progress);
      y += outSign * progress * Math.abs(travel) * 0.35;
    } else if (style === 'fall') {
      y += outSign * progress * (cardPx * 1.15 + Math.abs(travel));
      rx = outSign * progress * angleRad * 0.7;
      alpha = progress < 0.75 ? 1 : 1 - smooth((progress - 0.75) / 0.25);
    } else if (style === 'flip') {
      rx = outSign * progress * angleRad * flipRand;
      y += outSign * progress * Math.abs(travel) * 0.45;
      alpha = progress < 0.7 ? 1 : 1 - smooth((progress - 0.7) / 0.3);
    } else if (style === 'deck') {
      const side = Math.sin(angleRad) * travel * progress;
      x += side;
      y += outSign * progress * cardPx * 0.7;
      rz = progress * 0.28 * flipRand;
      alpha = progress < 0.8 ? 1 : 1 - smooth((progress - 0.8) / 0.2);
    } else {
      // 'front' (default): peels forward & drops down cleanly
      y += outSign * progress * (cardPx * 0.85 + Math.abs(travel) * 0.6);
      z += progress * cardPx * 0.22;
      rx = -outSign * progress * angleRad * 0.22;
      alpha = isMoveEntry
        ? (progress < 0.88 ? 1 : 1 - smooth((progress - 0.88) / 0.12))
        : (progress < 0.65 ? 1 : 1 - smooth((progress - 0.65) / 0.35));
    }
  } else {
    const slotPos = posAtSlot(cs);
    x = slotPos.px - centerShift.px;
    y = slotPos.py - centerShift.py;
    z = slotPos.pz - centerShift.pz;

    rz = radialMode ? slotPos.bendAngle : cs * rollDeg * DEG;

    // Entering card at back of visible stack
    if (cs > vis - 1) {
      const ep = clamp(vis - cs, 0, 1);
      alpha = smooth(ep);
      scaleFactor = 0.92 + 0.08 * ep;
    }

    // Trailing fade
    if (fadeAmt > 0 && !fadeSolid) {
      const tNorm = clamp(cs / Math.max(1, vis - 1), 0, 1);
      alpha *= clamp(1 - tNorm * fadeAmt, 0, 1);
    }
  }

  // Apply 3D stack orientation (rotX / rotY / rotZ)
  const stackRotX = num(v.rotX, 0) * DEG;
  const stackRotY = num(v.rotY, 0) * DEG;
  const stackRotZ = num(v.rotZ, 0) * DEG;
  if (stackRotX !== 0 || stackRotY !== 0 || stackRotZ !== 0) {
    const qStack = eulerQuat(stackRotX, stackRotY, stackRotZ);
    const rotated = rotateVec({ x, y, z }, qStack);
    x = rotated.x;
    y = rotated.y;
    z = rotated.z;
    if (!billboard) {
      rx += stackRotX;
      ry += stackRotY;
      rz += stackRotZ;
    }
  }

  const slotNorm = clamp(Math.max(0, cs) / Math.max(1, vis - 1), 0, 1);
  const dim = fadeSolid ? clamp(slotNorm * fadeAmt, 0, 0.92) : 0;
  const exposure = 1 - contrastAmt * slotNorm * 0.35;

  return {
    x,
    y,
    z,
    rx,
    ry,
    rz,
    scale: (cardPx / BASE) * scaleFactor,
    alpha,
    dim,
    exposure,
    depth: -cs,
  };
}

const stackArc: Template = {
  meta: {
    id: 'stack-arc-01',
    name: 'Stack Arc 01',
    group: 'Shuffle',
    engine: 'webgl',
    isNew: true,
    cardAspect: 1,
    repeatAssets: true,
    defaultEasing: { id: 'custom', bezier: [0.8, 0, 0.2, 1] },
  },

  controls: [
    // Cards
    { key: 'count', label: 'Count', type: 'slider', min: 2, max: 24, step: 1, default: 9, section: 'Layout' },
    { key: 'visible', label: 'Visible', type: 'slider', min: 1, max: 24, step: 1, default: 5, section: 'Layout' },
    { key: 'cardSize', label: 'Size', type: 'slider', min: 20, max: 500, step: 1, default: 20, section: 'Layout' },
    { key: 'contrast', label: 'Contrast', type: 'slider', min: 0, max: 100, step: 1, default: 0, unit: '%', section: 'Finish' },
    { key: 'cornerRadius', label: 'Corner', type: 'slider', min: 0, max: 100, step: 1, default: 20, unit: '%', section: 'Finish' },
    { key: 'shape', label: 'Shape', type: 'toggle', options: ['normal', 'squircle'], optionLabels: { normal: 'Normal', squircle: 'Squircle' }, default: 'squircle', section: 'Finish' },
    { key: 'roll', label: 'Roll', type: 'slider', min: 0, max: 20, step: 1, default: 0, unit: '°', section: 'Layout' },
    { key: 'face', label: 'Face', type: 'toggle', options: ['cover', 'billboard'], optionLabels: { cover: 'Cover', billboard: 'Billboard' }, default: 'cover', section: 'Layout' },

    // Distribution
    { key: 'anchor', label: 'Anchor', type: 'toggle', options: ['center', 'composition'], optionLabels: { center: 'Center', composition: 'Composition' }, default: 'center', section: 'Layout' },
    { key: 'gap', label: 'Gap', type: 'slider', min: 10, max: 200, step: 1, default: 10, unit: '%', section: 'Layout' },
    { key: 'horizontal', label: 'Horizontal', type: 'slider', min: -60, max: 60, step: 1, default: 0, unit: '%', section: 'Layout', advanced: true },
    { key: 'vertical', label: 'Vertical', type: 'slider', min: -60, max: 60, step: 1, default: 0, unit: '%', section: 'Layout', advanced: true },
    { key: 'fade', label: 'Fade', type: 'slider', min: 0, max: 100, step: 1, default: 0, unit: '%', section: 'Depth' },
    { key: 'fadeMode', label: 'Fade Mode', type: 'toggle', options: ['alpha', 'solid'], optionLabels: { alpha: 'Alpha', solid: 'Solid' }, default: 'alpha', section: 'Depth', visibleWhen: { key: 'fade', not: 0 } },
    { key: 'spread', label: 'Spread', type: 'slider', min: -180, max: 180, step: 1, default: 30, unit: '°', section: 'Depth' },
    { key: 'arcMode', label: 'Mode', type: 'toggle', options: ['flat', 'radial'], optionLabels: { flat: 'Flat', radial: 'Radial' }, default: 'flat', section: 'Depth' },
    { key: 'arcDirection', label: 'Direction', type: 'slider', min: -180, max: 180, step: 1, default: 40, unit: '°', section: 'Depth' },
    { key: 'amplitude', label: 'Amplitude', type: 'slider', min: 0, max: 300, step: 1, default: 95, unit: '%', section: 'Depth' },
    { key: 'rotX', label: 'Rotate X', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°', section: 'Depth', advanced: true },
    { key: 'rotY', label: 'Rotate Y', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°', section: 'Depth', advanced: true },
    { key: 'rotZ', label: 'Rotate Z', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°', section: 'Depth', advanced: true },

    // Camera
    { key: 'zoom', label: 'Zoom', type: 'slider', min: 25, max: 400, step: 1, default: 100, unit: '%', section: 'Depth' },
    { key: 'perspective', label: 'Perspective', type: 'slider', min: 0, max: 2000, step: 10, default: 100, section: 'Depth' },
    { key: 'offsetX', label: 'Offset X', type: 'slider', min: -100, max: 100, step: 1, default: 0, unit: '%', section: 'Depth', advanced: true },
    { key: 'offsetY', label: 'Offset Y', type: 'slider', min: -100, max: 100, step: 1, default: 0, unit: '%', section: 'Depth', advanced: true },

    // Motion & In/Out
    { key: 'action', label: 'Action', type: 'slider', min: 0.1, max: 3.23, step: 0.01, default: 1.5, unit: 's', precision: 2, section: 'Motion' },
    { key: 'pause', label: 'Pause', type: 'slider', min: 0, max: 3, step: 0.01, default: 0, unit: 's', precision: 2, section: 'Motion' },
    { key: 'inOutDirection', label: 'In / Out', type: 'toggle', options: ['in', 'out'], optionLabels: { in: 'In', out: 'Out' }, default: 'out', section: 'Motion' },
    { key: 'outDir', label: 'Out', type: 'toggle', options: ['down', 'up'], optionLabels: { down: 'Down', up: 'Up' }, default: 'down', section: 'Motion' },
    { key: 'inOutStyle', label: 'Style', type: 'pills', options: ['fall', 'flip', 'cut', 'fade', 'deck', 'front'], default: 'front', section: 'Motion' },
    { key: 'inOutAngle', label: 'Angle', type: 'slider', min: -360, max: 360, step: 1, default: 90, unit: '°', section: 'Motion' },
    { key: 'inOutFlip', label: 'Flip', type: 'toggle', options: ['fixed', 'random'], optionLabels: { fixed: 'Fixed', random: 'Random' }, default: 'fixed', section: 'Motion', advanced: true },
    { key: 'inOutEntry', label: 'Entry', type: 'toggle', options: ['fade', 'move'], optionLabels: { fade: 'Fade', move: 'Move' }, default: 'fade', section: 'Motion', advanced: true },
    { key: 'travel', label: 'Travel', type: 'slider', min: -100, max: 100, step: 1, default: -35, unit: '%', section: 'Motion' },
    { key: 'staggerEnabled', label: 'Stagger', type: 'toggle', options: ['off', 'on'], default: 'off', section: 'Motion' },
    { key: 'stagger', label: 'Stagger Time', type: 'slider', min: 0, max: 0.15, step: 0.01, default: 0.03, unit: 's', precision: 2, section: 'Motion', visibleWhen: { key: 'staggerEnabled', equals: 'on' } },
    { key: 'staggerMode', label: 'Stagger Mode', type: 'toggle', options: ['pull', 'push'], optionLabels: { pull: 'Pull', push: 'Push' }, default: 'pull', section: 'Motion', visibleWhen: { key: 'staggerEnabled', equals: 'on' } },
  ],

  camera: (v, ctx): CameraPose => {
    const persp = clamp(num(v.perspective, 100), 0, 2000);
    const fov = 16 + (persp / 2000) * 60;
    const zoom = clamp(num(v.zoom, 100), 25, 400);
    const offX = (num(v.offsetX, 0) / 100) * ctx.width * 0.5;
    const offY = (num(v.offsetY, 0) / 100) * ctx.height * 0.5;
    const d = (ctx.height / 2) / Math.tan((fov * Math.PI) / 360);
    const dist = 100 / zoom;
    return {
      fov,
      distance: dist,
      position: { x: -offX, y: -offY, z: d * dist },
      target: { x: -offX, y: -offY, z: 0 },
    };
  },

  transform3d: (frame, index, count, v, ctx): LayerTransform3D => {
    const p = stackArcPose(frame, index, count, v, ctx);
    const q = mulQuat(eulerQuat(0, 0, p.rz), mulQuat(eulerQuat(0, p.ry, 0), eulerQuat(p.rx, 0, 0)));
    return {
      x: p.x,
      y: p.y,
      z: p.z,
      quaternion: q,
      scale: p.scale,
      alpha: p.alpha,
      dim: p.dim,
      materialExposure: p.exposure,
      shadowStrength: v.shadow === 'on' ? 1 : 0,
    };
  },

  transform: (frame, index, count, v, ctx): LayerTransform => {
    const p = stackArcPose(frame, index, count, v, ctx);
    return {
      x: p.x,
      y: p.y,
      scale: p.scale,
      rotation: p.rz,
      alpha: p.alpha,
      dim: p.dim,
      depth: p.depth,
    };
  },
};

const INFINITE_BASE = {
  count: 10, visible: 10, cardSize: 20, contrast: 20, cornerRadius: 0,
  anchor: 'center', spread: 0, arcMode: 'flat', arcDirection: 0, amplitude: 0,
  zoom: 100, action: 1.25, pause: 0, inOutDirection: 'out', outDir: 'down',
  inOutStyle: 'fall', inOutEntry: 'fade', travel: 0,
};

export const stackArcVariants: Template[] = [
  stackArc,
  // Stack — Stairs 01
  variant(stackArc, 'stack-stairs-01', 'Stairs 01', {
    count: 9, visible: 5, cardSize: 20, contrast: 0, cornerRadius: 20, anchor: 'center',
    gap: 30, vertical: 22, spread: -52, arcMode: 'radial', arcDirection: 0, amplitude: 90,
    zoom: 100, perspective: 100, action: 1.5, pause: 0, inOutDirection: 'out', outDir: 'down',
    inOutStyle: 'front', inOutAngle: 90, inOutFlip: 'fixed', inOutEntry: 'fade', travel: -35,
  }, NATURAL, { cardAspect: 4 / 5 }),
  // Stack — Radial 01
  variant(stackArc, 'stack-radial-01', 'Radial 01', {
    count: 10, visible: 10, cardSize: 20, contrast: 0, cornerRadius: 0, anchor: 'center',
    gap: 10, vertical: 0, spread: 120, arcMode: 'flat', arcDirection: 0, amplitude: 0,
    zoom: 100, perspective: 0, action: 0.25, pause: 0, inOutDirection: 'in', outDir: 'down',
    inOutStyle: 'cut', inOutEntry: 'fade', travel: 0,
  }, SMOOTH, { cardAspect: 4 / 5 }),
  // Stack — Infinite 01–04
  variant(stackArc, 'stack-infinite-01', 'Infinite 01', {
    ...INFINITE_BASE, gap: 60, vertical: 35, rotX: 30, rotY: 0, rotZ: 0, perspective: 600,
  }, GLIDE, { cardAspect: 1 }),
  variant(stackArc, 'stack-infinite-02', 'Infinite 02', {
    ...INFINITE_BASE, gap: 200, vertical: 35, rotX: 15, rotY: 0, rotZ: 0, perspective: 600,
  }, GLIDE, { cardAspect: 1 }),
  variant(stackArc, 'stack-infinite-03', 'Infinite 03', {
    ...INFINITE_BASE, gap: 127, vertical: 0, rotX: -38, rotY: -15, rotZ: 0, perspective: 893,
  }, GLIDE, { cardAspect: 1 }),
  variant(stackArc, 'stack-infinite-04', 'Infinite 04', {
    ...INFINITE_BASE, gap: 130, vertical: 0, rotX: -12, rotY: -30, rotZ: 0, perspective: 875,
  }, GLIDE, { cardAspect: 1 }),
];
