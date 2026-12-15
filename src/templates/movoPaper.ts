import type { CameraPose, LayerTransform, LayerTransform3D, Template, TransformCtx } from '@/lib/types';
import type { EasingSpec } from '@/lib/easing';
import type { PaperRenderConfig, PaperShadowConfig } from '@/lib/paper';
import { clamp, frac, smooth } from '@/lib/motion';
import { DEG } from '@/lib/tilt3d';
import { eulerQuat, mulQuat, rotateVec } from './refScene3d';
import { variant } from './variant';

const PAPER_BACK_MATERIALS = [
  'holographic-foil',
  'brushed-metal',
  'metallic-foil',
  'frosted-glass',
  'matte-ceramic',
  'acrylic-sleeve',
  'liquid-mercury',
] as const;

const PAPER_BACK_MATERIAL_LABELS: Record<string, string> = {
  'holographic-foil': 'Holographic Foil',
  'brushed-metal': 'Brushed Metal',
  'metallic-foil': 'Crinkled Foil',
  'frosted-glass': 'Frosted Glass',
  'matte-ceramic': 'Matte Ceramic',
  'acrylic-sleeve': 'Acrylic Clearcoat',
  'liquid-mercury': 'Liquid Mercury',
};

const BASE = 340;
const SMOOTH: EasingSpec = { id: 'smooth' };
const GLIDE: EasingSpec = { id: 'glide' };

const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const pick = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback);

function seededAxis(seed: number): [number, number, number] {
  const h1 = Math.sin(seed * 127.1 + 31.7) * 43758.5453;
  const h2 = Math.sin(seed * 269.5 + 18.3) * 43758.5453;
  const h3 = Math.sin(seed * 419.2 + 73.1) * 43758.5453;
  const ax = (h1 - Math.floor(h1)) * 2 - 1;
  const ay = (h2 - Math.floor(h2)) * 2 - 1;
  const az = (h3 - Math.floor(h3)) * 2 - 1;
  const len = Math.max(1e-4, Math.hypot(ax, ay, az));
  return [ax / len, ay / len, az / len];
}

function buildShadowConfig(v: Record<string, any>): PaperShadowConfig {
  return {
    enabled: v.shadow === 'on',
    lightAngle: num(v.lightAngle, -30),
    distance: num(v.shadowDistance, 1),
    blur: num(v.shadowBlur, 30),
    opacity: num(v.shadowOpacity, 15),
    color: String(v.shadowColor || '#000000'),
  };
}

function paperPose(
  frame: number,
  index: number,
  count: number,
  v: Record<string, any>,
  ctx: TransformCtx,
  isCarousel: boolean,
): {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  scale: number;
  alpha: number;
  depth: number;
  paper: PaperRenderConfig;
} {
  const n = Math.max(2, Math.round(count));
  const crumpleAmt = clamp(num(v.crumple, isCarousel ? 0.2 : 0.9), 0, 1);
  const memory = clamp(num(v.memory, 0), 0, 1);
  const density = clamp(Math.round(num(v.density, isCarousel ? 15 : 16)), 3, 16);
  const sharpness = clamp(num(v.sharpness, isCarousel ? 0.85 : 1), 0, 1);
  const texture = clamp(num(v.texture, isCarousel ? 0.2 : 0.35), 0, 1);
  const variants = clamp(Math.round(num(v.variants, 6)), 1, 6);
  const tilt = clamp(num(v.tilt, isCarousel ? 1 : 0.4), 0, 1);
  const roll = clamp(num(v.roll, 0.25), 0, 1);
  const baseRot = num(v.rotation, 0) * DEG;
  const rawFaces = pick(v.faces, isCarousel ? 'single' : 'double');
  const faces: 'single' | 'double' | 'material' =
    rawFaces === 'material' ? 'material' : rawFaces === 'double' ? 'double' : 'single';
  const backfaceColor = String(v.backfaceColor || '#ffffff');
  const backfaceMaterial = faces === 'material' ? String(v.backMaterial || 'holographic-foil') : undefined;
  const cornerRadius = clamp(num(v.cornerRadius, 0), 0, 100);
  const squircle = pick(v.shape, 'normal') === 'squircle';

  const actionSec = Math.max(0.05, num(v.action, isCarousel ? 1.5 : 1.4));
  const pauseSec = Math.max(0, num(v.pause, isCarousel ? 0 : 0.6));
  const stepTotal = actionSec + pauseSec;
  const actionFrac = clamp(actionSec / Math.max(0.05, stepTotal), 0.1, 1);

  const loop = ((frame / Math.max(1, ctx.totalFrames)) % 1 + 1) % 1;
  const pointer = loop * n;
  const base = Math.floor(pointer);
  const rawStep = frac(pointer);
  const e = clamp(rawStep / actionFrac, 0, 1);
  const cardPx = ctx.height * (isCarousel ? 0.44 : 0.56);

  let x = 0;
  let y = 0;
  let z = 0;
  let rx = 0;
  let ry = 0;
  let rz = baseRot;
  let scale = cardPx / BASE;
  let alpha = 1;
  let amount = 0;
  let swapProgress = 0;
  let variantIndex = index % variants;

  if (!isCarousel) {
    // Paper Ball (MOVO Single mode):
    // 0.00-0.42 crumple (0->1), 0.42-0.58 wad hold (1), 0.58-1.00 unfold (1->0)
    const slot = ((index - base) % n + n) % n;
    const activeSlot = e < 0.5 ? 0 : 1;
    if (slot !== activeSlot) {
      return {
        x: 0, y: 0, z: -1500, rx: 0, ry: 0, rz: 0, scale: 0, alpha: 0, depth: -1000,
        paper: {
          enabled: true, amount: 0, memory, density, sharpness, texture, variants, variantIndex,
          faces, backfaceColor, backfaceMaterial, cornerRadius, squircle, shadow: buildShadowConfig(v),
        },
      };
    }

    variantIndex = base % variants;
    let wadEnv = 0;
    if (e < 0.42) {
      wadEnv = ctx.ease(clamp(e / 0.42, 0, 1));
    } else if (e <= 0.58) {
      wadEnv = 1;
    } else {
      wadEnv = 1 - ctx.ease(clamp((e - 0.58) / 0.42, 0, 1));
    }
    amount = wadEnv * crumpleAmt;
    swapProgress = smooth(clamp((e - 0.36) / 0.26, 0, 1));

    // Seeded pseudo-random tilt axis per round
    const [tx, ty, tz] = seededAxis(base + 1);
    const tiltEnv = 0.35 * tilt * smooth(clamp(e / 0.42, 0, 1)) * (1 - smooth(clamp((e - 0.58) / 0.252, 0, 1)));
    rx = tx * tiltEnv * Math.PI;
    ry = ty * tiltEnv * Math.PI;
    rz += tz * tiltEnv * Math.PI;

    // Double-sided flips 180° around Y during the round
    if (faces === 'double') {
      const flipAngle = ctx.ease(e) * Math.PI;
      ry += activeSlot === 0 ? flipAngle : flipAngle - Math.PI;
    }
  } else {
    // Paper Carousel (MOVO Carousel mode):
    const visRaw = clamp(Math.round(num(v.visible, 5)), 1, n);
    const visOdd = visRaw % 2 === 0 ? Math.min(n, visRaw + 1) : visRaw;
    const gapPct = num(v.gap, 15) / 100;
    const dir = pick(v.direction, 'right');
    const isVert = dir === 'up' || dir === 'down';
    const dirSign = (dir === 'left' || dir === 'up') ? -1 : 1;

    const head = (base + ctx.ease(e)) * dirSign;
    let d = index - head;
    while (d > n / 2) d -= n;
    while (d < -n / 2) d += n;

    const halfVis = (visOdd - 1) / 2;
    alpha = clamp(1 - (Math.abs(d) - halfVis), 0, 1);
    if (alpha <= 0.001) {
      return {
        x: 0, y: 0, z: -1500, rx: 0, ry: 0, rz: 0, scale: 0, alpha: 0, depth: -1000,
        paper: {
          enabled: true, amount: 0, memory, density, sharpness, texture, variants, variantIndex,
          faces, backfaceColor, backfaceMaterial, cornerRadius, squircle, shadow: buildShadowConfig(v),
        },
      };
    }

    const progressive = pick(v.wads, 'progressive') === 'progressive';
    const wadFactor = progressive
      ? crumpleAmt + (1 - crumpleAmt) * clamp(Math.abs(d) / Math.max(1, Math.floor(n / 2)), 0, 1)
      : crumpleAmt;
    amount = clamp(Math.abs(d) / 0.7, 0, 1) * wadFactor;

    const cardAspect = Math.max(0.25, ctx.cardAspect ?? 4 / 5);
    const pitch = cardPx * ((isVert ? 1 / cardAspect : 1) * 0.5 + 0.22 + gapPct);

    x = isVert ? 0 : d * pitch;
    y = isVert ? -d * pitch : 0;

    // Screen-space anti-clip Z-push: more crumpled neighbors step back slightly while keeping apparent size
    const zPush = Math.abs(d) * cardPx * 0.28 + amount * cardPx * 0.32;
    z = -zPush;

    // Seeded tilt + directional roll
    const [tx, ty, tz] = seededAxis(index + 1);
    const tiltAmt = 0.35 * tilt * clamp(Math.abs(d) / 0.7, 0, 1);
    rx = tx * tiltAmt * 1.4;
    ry = ty * tiltAmt * 1.4;
    rz += tz * tiltAmt * 1.2;

    const rollAmt = roll * d * dirSign * 2.4 * Math.min(1, 1.5 * amount);
    if (isVert) rx -= rollAmt;
    else ry += rollAmt;
  }

  // Distribution 3D XYZ rotation
  const gx = num(v.rotX, 0) * DEG;
  const gy = num(v.rotY, 0) * DEG;
  const gz = num(v.rotZ, 0) * DEG;
  if (gx !== 0 || gy !== 0 || gz !== 0) {
    const q = eulerQuat(gx, gy, gz);
    const p = rotateVec({ x, y, z }, q);
    x = p.x;
    y = p.y;
    z = p.z;
    rx += gx;
    ry += gy;
    rz += gz;
  }

  return {
    x,
    y,
    z,
    rx,
    ry,
    rz,
    scale,
    alpha,
    depth: z,
    paper: {
      enabled: true,
      amount,
      memory,
      density,
      sharpness,
      texture,
      variants,
      variantIndex,
      faces,
      backfaceColor,
      backfaceMaterial,
      swapProgress,
      cornerRadius,
      squircle,
      shadow: buildShadowConfig(v),
    },
  };
}

const SHADOW_CONTROLS = [
  { key: 'shadow', label: 'Shadow', type: 'toggle' as const, options: ['off', 'on'], default: 'off', section: 'Depth' as const },
  { key: 'lightAngle', label: 'Light Angle', type: 'slider' as const, min: -180, max: 180, step: 1, default: -30, unit: '°' as const, section: 'Depth' as const, visibleWhen: { key: 'shadow', equals: 'on' } },
  { key: 'shadowDistance', label: 'Distance', type: 'slider' as const, min: 0.2, max: 5.2, step: 0.1, default: 1, precision: 1, section: 'Depth' as const, visibleWhen: { key: 'shadow', equals: 'on' } },
  { key: 'shadowBlur', label: 'Blur', type: 'slider' as const, min: 0, max: 40, step: 1, default: 30, unit: 'px' as const, section: 'Depth' as const, visibleWhen: { key: 'shadow', equals: 'on' } },
  { key: 'shadowOpacity', label: 'Shadow Opacity', type: 'slider' as const, min: 0, max: 100, step: 1, default: 15, unit: '%' as const, section: 'Depth' as const, visibleWhen: { key: 'shadow', equals: 'on' } },
  { key: 'shadowColor', label: 'Shadow Color', type: 'color' as const, default: '#000000', section: 'Depth' as const, visibleWhen: { key: 'shadow', equals: 'on' } },
];

const paperBall: Template = {
  meta: {
    id: 'paper-ball-01',
    name: 'Paper Ball 01',
    group: 'Paper',
    engine: 'webgl',
    isNew: true,
    cardAspect: 4 / 5,
    repeatAssets: true,
    defaultEasing: SMOOTH,
  },
  controls: [
    { key: 'count', label: 'Count', type: 'slider', min: 2, max: 12, step: 1, default: 9, section: 'Layout' },
    { key: 'cornerRadius', label: 'Corner', type: 'slider', min: 0, max: 100, step: 1, default: 0, unit: '%', section: 'Finish' },
    { key: 'shape', label: 'Shape', type: 'toggle', options: ['normal', 'squircle'], optionLabels: { normal: 'Normal', squircle: 'Squircle' }, default: 'normal', section: 'Finish' },
    { key: 'crumple', label: 'Crumple', type: 'slider', min: 0.2, max: 1, step: 0.01, default: 0.9, precision: 2, section: 'Motion' },
    { key: 'memory', label: 'Memory', type: 'slider', min: 0, max: 1, step: 0.01, default: 0, precision: 2, section: 'Motion' },
    { key: 'density', label: 'Density', type: 'slider', min: 3, max: 16, step: 1, default: 16, section: 'Finish' },
    { key: 'sharpness', label: 'Sharpness', type: 'slider', min: 0, max: 1, step: 0.01, default: 1, precision: 2, section: 'Finish' },
    { key: 'texture', label: 'Texture', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.35, precision: 2, section: 'Finish' },
    { key: 'faces', label: 'Back Face', type: 'pills', options: ['single', 'double', 'material'], optionLabels: { single: 'Color', double: 'Image', material: 'Material' }, default: 'double', section: 'Finish' },
    { key: 'backfaceColor', label: 'Back Color', type: 'color', default: '#ffffff', section: 'Finish', visibleWhen: { key: 'faces', equals: 'single' } },
    { key: 'backMaterial', label: 'Back Material', type: 'select', options: [...PAPER_BACK_MATERIALS], optionLabels: PAPER_BACK_MATERIAL_LABELS, default: 'holographic-foil', section: 'Finish', visibleWhen: { key: 'faces', equals: 'material' } },
    { key: 'variants', label: 'Variants', type: 'slider', min: 1, max: 6, step: 1, default: 6, section: 'Layout', advanced: true },
    { key: 'tilt', label: 'Tilt', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.4, precision: 2, section: 'Depth' },
    { key: 'rotation', label: 'Rotation', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°', section: 'Layout' },
    { key: 'rotX', label: 'Rotate X', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°', section: 'Depth', advanced: true },
    { key: 'rotY', label: 'Rotate Y', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°', section: 'Depth', advanced: true },
    { key: 'rotZ', label: 'Rotate Z', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°', section: 'Depth', advanced: true },
    { key: 'zoom', label: 'Zoom', type: 'slider', min: 25, max: 400, step: 1, default: 125, unit: '%', section: 'Depth' },
    { key: 'perspective', label: 'Perspective', type: 'slider', min: 0, max: 2000, step: 10, default: 2000, section: 'Depth' },
    { key: 'offsetX', label: 'Offset X', type: 'slider', min: -100, max: 100, step: 1, default: 0, unit: '%', section: 'Depth', advanced: true },
    { key: 'offsetY', label: 'Offset Y', type: 'slider', min: -100, max: 100, step: 1, default: 0, unit: '%', section: 'Depth', advanced: true },
    ...SHADOW_CONTROLS,
    { key: 'action', label: 'Action', type: 'slider', min: 0.1, max: 3, step: 0.05, default: 1.4, unit: 's', precision: 2, section: 'Motion' },
    { key: 'pause', label: 'Pause', type: 'slider', min: 0, max: 3, step: 0.05, default: 0.6, unit: 's', precision: 2, section: 'Motion' },
  ],
  camera: (v, ctx): CameraPose => {
    const persp = clamp(num(v.perspective, 2000), 0, 2000);
    const fov = 16 + (persp / 2000) * 58;
    const zoom = clamp(num(v.zoom, 125), 25, 400);
    const offX = (num(v.offsetX, 0) / 100) * ctx.width * 0.5;
    const offY = (num(v.offsetY, 0) / 100) * ctx.height * 0.5;
    const d = (ctx.height / 2) / Math.tan((fov * Math.PI) / 360);
    const dist = 100 / zoom;
    return { fov, distance: dist, position: { x: -offX, y: -offY, z: d * dist }, target: { x: -offX, y: -offY, z: 0 } };
  },
  transform3d: (frame, index, count, v, ctx): LayerTransform3D => {
    const p = paperPose(frame, index, count, v, ctx, false);
    const q = mulQuat(eulerQuat(0, 0, p.rz), mulQuat(eulerQuat(0, p.ry, 0), eulerQuat(p.rx, 0, 0)));
    return {
      x: p.x, y: p.y, z: p.z, quaternion: q, scale: p.scale, alpha: p.alpha,
      paper: p.paper,
      shadowStrength: 0,
    };
  },
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const p = paperPose(frame, index, count, v, ctx, false);
    return { x: p.x, y: p.y, scale: p.scale, rotation: p.rz, alpha: p.alpha, depth: p.depth };
  },
};

const paperCarousel: Template = {
  meta: {
    id: 'paper-carousel-01',
    name: 'Paper Carousel 01',
    group: 'Paper',
    engine: 'webgl',
    isNew: true,
    cardAspect: 4 / 5,
    repeatAssets: true,
    defaultEasing: GLIDE,
  },
  controls: [
    { key: 'count', label: 'Count', type: 'slider', min: 2, max: 12, step: 1, default: 9, section: 'Layout' },
    { key: 'visible', label: 'Visible', type: 'slider', min: 1, max: 11, step: 1, default: 5, section: 'Layout' },
    { key: 'cornerRadius', label: 'Corner', type: 'slider', min: 0, max: 100, step: 1, default: 0, unit: '%', section: 'Finish' },
    { key: 'shape', label: 'Shape', type: 'toggle', options: ['normal', 'squircle'], optionLabels: { normal: 'Normal', squircle: 'Squircle' }, default: 'normal', section: 'Finish' },
    { key: 'crumple', label: 'Crumple', type: 'slider', min: 0.2, max: 1, step: 0.01, default: 0.2, precision: 2, section: 'Motion' },
    { key: 'memory', label: 'Memory', type: 'slider', min: 0, max: 1, step: 0.01, default: 0, precision: 2, section: 'Motion' },
    { key: 'density', label: 'Density', type: 'slider', min: 3, max: 16, step: 1, default: 15, section: 'Finish' },
    { key: 'sharpness', label: 'Sharpness', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.85, precision: 2, section: 'Finish' },
    { key: 'texture', label: 'Texture', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.2, precision: 2, section: 'Finish' },
    { key: 'faces', label: 'Back Face', type: 'pills', options: ['single', 'double', 'material'], optionLabels: { single: 'Color', double: 'Image', material: 'Material' }, default: 'single', section: 'Finish' },
    { key: 'backfaceColor', label: 'Back Color', type: 'color', default: '#ffffff', section: 'Finish', visibleWhen: { key: 'faces', equals: 'single' } },
    { key: 'backMaterial', label: 'Back Material', type: 'select', options: [...PAPER_BACK_MATERIALS], optionLabels: PAPER_BACK_MATERIAL_LABELS, default: 'holographic-foil', section: 'Finish', visibleWhen: { key: 'faces', equals: 'material' } },
    { key: 'variants', label: 'Variants', type: 'slider', min: 1, max: 6, step: 1, default: 6, section: 'Layout', advanced: true },
    { key: 'wads', label: 'Wads', type: 'toggle', options: ['uniform', 'progressive'], optionLabels: { uniform: 'Uniform', progressive: 'Progressive' }, default: 'progressive', section: 'Motion' },
    { key: 'gap', label: 'Gap', type: 'slider', min: 0, max: 200, step: 1, default: 15, unit: '%', section: 'Layout' },
    { key: 'tilt', label: 'Tilt', type: 'slider', min: 0, max: 1, step: 0.01, default: 1, precision: 2, section: 'Depth' },
    { key: 'roll', label: 'Roll', type: 'slider', min: 0, max: 1, step: 0.01, default: 0.25, precision: 2, section: 'Depth' },
    { key: 'rotation', label: 'Rotation', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°', section: 'Layout' },
    { key: 'rotX', label: 'Rotate X', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°', section: 'Depth', advanced: true },
    { key: 'rotY', label: 'Rotate Y', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°', section: 'Depth', advanced: true },
    { key: 'rotZ', label: 'Rotate Z', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°', section: 'Depth', advanced: true },
    { key: 'zoom', label: 'Zoom', type: 'slider', min: 25, max: 400, step: 1, default: 85, unit: '%', section: 'Depth' },
    { key: 'perspective', label: 'Perspective', type: 'slider', min: 0, max: 2000, step: 10, default: 990, section: 'Depth' },
    { key: 'offsetX', label: 'Offset X', type: 'slider', min: -100, max: 100, step: 1, default: 0, unit: '%', section: 'Depth', advanced: true },
    { key: 'offsetY', label: 'Offset Y', type: 'slider', min: -100, max: 100, step: 1, default: 0, unit: '%', section: 'Depth', advanced: true },
    ...SHADOW_CONTROLS.map((c) => (c.key === 'shadow' ? { ...c, default: 'on' } : c)),
    { key: 'action', label: 'Action', type: 'slider', min: 0.1, max: 3, step: 0.05, default: 1.5, unit: 's', precision: 2, section: 'Motion' },
    { key: 'pause', label: 'Pause', type: 'slider', min: 0, max: 3, step: 0.05, default: 0, unit: 's', precision: 2, section: 'Motion' },
    { key: 'direction', label: 'Direction', type: 'pills', options: ['right', 'left', 'up', 'down'], default: 'right', section: 'Motion' },
  ],
  camera: paperBall.camera,
  transform3d: (frame, index, count, v, ctx): LayerTransform3D => {
    const p = paperPose(frame, index, count, v, ctx, true);
    const q = mulQuat(eulerQuat(0, 0, p.rz), mulQuat(eulerQuat(0, p.ry, 0), eulerQuat(p.rx, 0, 0)));
    return {
      x: p.x, y: p.y, z: p.z, quaternion: q, scale: p.scale, alpha: p.alpha,
      paper: p.paper,
      shadowStrength: 0,
    };
  },
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const p = paperPose(frame, index, count, v, ctx, true);
    return { x: p.x, y: p.y, scale: p.scale, rotation: p.rz, alpha: p.alpha, depth: p.depth };
  },
};

export const movoPaperVariants: Template[] = [
  // Paper Ball (01–03)
  paperBall,
  variant(paperBall, 'paper-ball-02', 'Paper Ball 02', { tilt: 1, rotation: -5 }, SMOOTH),
  variant(paperBall, 'paper-ball-03', 'Paper Ball 03', { faces: 'single', backfaceColor: '#ffffff' }, SMOOTH),

  // Paper Carousel (01–07)
  paperCarousel,
  variant(paperCarousel, 'paper-carousel-02', 'Paper Carousel 02', {
    crumple: 0.29, memory: 0.15, density: 3, roll: 0.27, rotation: 10,
  }, GLIDE),
  variant(paperCarousel, 'paper-carousel-03', 'Paper Carousel 03', {
    visible: 11, gap: 25, tilt: 0, roll: 0.65, zoom: 40, perspective: 500, direction: 'up',
  }, GLIDE),
  variant(paperCarousel, 'paper-carousel-04', 'Paper Carousel 04', {
    visible: 11, sharpness: 1, rotation: 10, zoom: 40, perspective: 100, direction: 'left',
  }, GLIDE),
  variant(paperCarousel, 'paper-carousel-05', 'Paper Carousel 05', {
    visible: 3, crumple: 0.73, sharpness: 1, texture: 0.35, rotation: 10, zoom: 100, perspective: 100, direction: 'left',
  }, GLIDE),
  variant(paperCarousel, 'paper-carousel-06', 'Paper Carousel 06', {
    visible: 3, crumple: 0.73, sharpness: 1, texture: 0.35, rotation: 10, zoom: 100, perspective: 100, direction: 'up',
  }, GLIDE),
  variant(paperCarousel, 'paper-carousel-07', 'Paper Carousel 07', {
    visible: 11, sharpness: 1, rotation: 10, rotX: -6, rotY: 10, rotZ: 33, zoom: 87, perspective: 1090, shadow: 'off', direction: 'right',
  }, GLIDE),
];
