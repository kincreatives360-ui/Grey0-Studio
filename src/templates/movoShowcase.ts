import type { CameraPose, LayerTransform, LayerTransform3D, Template, TransformCtx } from '@/lib/types';
import type { EasingSpec } from '@/lib/easing';
import { clamp, frac } from '@/lib/motion';
import { DEG } from '@/lib/tilt3d';
import { eulerQuat, mulQuat, rotateVec } from './refScene3d';
import { variant } from './variant';

const BASE = 340;
const SMOOTH: EasingSpec = { id: 'smooth' };

const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const pick = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback);

function movoShowcasePose(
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
  depth: number;
} {
  const n = Math.max(2, Math.round(count));
  const sizePx = clamp(num(v.cardSize, 702), 10, 1000) * (ctx.height / 1440);
  const gapPct = clamp(num(v.gap, 134), 40, 160) / 100;
  const angleDeg = Number(v.angle ?? -51) || 0;
  const dirSign = pick(v.direction, 'left') === 'right' ? 1 : -1;

  const actionSec = Math.max(0.05, num(v.action, 0.8));
  const pauseSec = Math.max(0, num(v.pause, 0.25));
  const actFrac = clamp(actionSec / Math.max(0.05, actionSec + pauseSec), 0.1, 1);
  const staggerSec = v.staggerEnabled === 'on' ? Math.max(0, num(v.stagger, 0.05)) : 0;
  const stagPush = pick(v.staggerMode, 'pull') === 'push';

  const loop = ((frame / Math.max(1, ctx.totalFrames)) % 1 + 1) % 1;
  const pointer = loop * n;
  const base = Math.floor(pointer);
  const rawStep = frac(pointer);

  const stagOrder = stagPush ? (n - 1 - index) : index;
  const stagDelay = clamp((stagOrder * staggerSec) / Math.max(0.1, actionSec + pauseSec), 0, 0.45);
  const local = ctx.ease(clamp((rawStep - stagDelay) / Math.max(0.1, actFrac - stagDelay), 0, 1));

  const head = (base + local) * dirSign;
  let d = index - head;
  while (d > n / 2) d -= n;
  while (d < -n / 2) d += n;

  const pitch = sizePx * gapPct * 0.82;
  let x = d * pitch;
  let y = 0;
  let z = 0;
  let rx = 0;
  let ry = angleDeg * DEG;
  let rz = 0;

  const gx = num(v.rotX, 30) * DEG;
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

  return { x, y, z, rx, ry, rz, scale: sizePx / BASE, alpha: 1, depth: z };
}

const movoShowcaseBase: Template = {
  meta: {
    id: 'movo-showcase-01',
    name: 'Showcase 01',
    group: '3D & Perspective',
    engine: 'webgl',
    isNew: true,
    cardAspect: 4 / 5,
    repeatAssets: true,
    defaultEasing: SMOOTH,
  },
  controls: [
    { key: 'count', label: 'Count', type: 'slider', min: 2, max: 40, step: 1, default: 7, section: 'Layout' },
    { key: 'cardSize', label: 'Size', type: 'slider', min: 10, max: 1000, step: 1, default: 702, section: 'Layout' },
    { key: 'cornerRadius', label: 'Corner', type: 'slider', min: 0, max: 100, step: 1, default: 10, unit: '%', section: 'Finish' },
    { key: 'shape', label: 'Shape', type: 'toggle', options: ['normal', 'squircle'], optionLabels: { normal: 'Normal', squircle: 'Squircle' }, default: 'squircle', section: 'Finish' },
    { key: 'gap', label: 'Gap', type: 'slider', min: 40, max: 160, step: 1, default: 134, unit: '%', section: 'Layout' },
    { key: 'angle', label: 'Angle', type: 'pills', options: ['0', '-51', '90', '51'], optionLabels: { '0': '0°', '-51': '-51°', '90': '90°', '51': '+51°' }, default: '-51', section: 'Layout' },
    { key: 'rotX', label: 'Rotate X', type: 'slider', min: -180, max: 180, step: 1, default: 30, unit: '°', section: 'Depth' },
    { key: 'rotY', label: 'Rotate Y', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°', section: 'Depth' },
    { key: 'rotZ', label: 'Rotate Z', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°', section: 'Depth' },
    { key: 'zoom', label: 'Zoom', type: 'slider', min: 25, max: 400, step: 1, default: 100, unit: '%', section: 'Depth' },
    { key: 'perspective', label: 'Perspective', type: 'slider', min: 1, max: 2000, step: 1, default: 139, section: 'Depth' },
    { key: 'shadow', label: 'Shadow', type: 'toggle', options: ['off', 'on'], default: 'on', section: 'Depth' },
    { key: 'action', label: 'Action', type: 'slider', min: 0.1, max: 3, step: 0.05, default: 0.8, unit: 's', precision: 2, section: 'Motion' },
    { key: 'pause', label: 'Pause', type: 'slider', min: 0, max: 3, step: 0.05, default: 0.25, unit: 's', precision: 2, section: 'Motion' },
    { key: 'direction', label: 'Direction', type: 'toggle', options: ['right', 'left'], optionLabels: { right: 'Right', left: 'Left' }, default: 'left', section: 'Motion' },
    { key: 'staggerEnabled', label: 'Stagger', type: 'toggle', options: ['off', 'on'], default: 'on', section: 'Motion' },
    { key: 'stagger', label: 'Stagger Time', type: 'slider', min: 0, max: 0.15, step: 0.01, default: 0.05, unit: 's', precision: 2, section: 'Motion', visibleWhen: { key: 'staggerEnabled', equals: 'on' } },
    { key: 'staggerMode', label: 'Stagger Mode', type: 'toggle', options: ['pull', 'push'], optionLabels: { pull: 'Pull', push: 'Push' }, default: 'pull', section: 'Motion', visibleWhen: { key: 'staggerEnabled', equals: 'on' } },
  ],
  camera: (v): CameraPose => {
    const persp = clamp(num(v.perspective, 139), 1, 2000);
    const fov = 16 + (persp / 2000) * 62;
    const zoom = clamp(num(v.zoom, 100), 25, 400);
    return { fov, distance: 100 / zoom };
  },
  transform3d: (frame, index, count, v, ctx): LayerTransform3D => {
    const p = movoShowcasePose(frame, index, count, v, ctx);
    const q = mulQuat(eulerQuat(0, 0, p.rz), mulQuat(eulerQuat(0, p.ry, 0), eulerQuat(p.rx, 0, 0)));
    return { x: p.x, y: p.y, z: p.z, quaternion: q, scale: p.scale, alpha: p.alpha, shadowStrength: v.shadow === 'on' ? 1 : 0 };
  },
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const p = movoShowcasePose(frame, index, count, v, ctx);
    return { x: p.x, y: p.y, scale: p.scale, rotation: p.rz, alpha: p.alpha, depth: p.depth };
  },
};

export const movoShowcaseVariants: Template[] = [
  movoShowcaseBase,
  variant(movoShowcaseBase, 'movo-showcase-02', 'Showcase 02', { count: 5, cardSize: 829, gap: 160 }, SMOOTH),
  variant(movoShowcaseBase, 'movo-showcase-03', 'Showcase 03', { count: 6, cardSize: 379, gap: 160, zoom: 273 }, SMOOTH),
  variant(movoShowcaseBase, 'movo-showcase-04', 'Showcase 04', { count: 6, cardSize: 379, gap: 160, angle: '90', zoom: 273 }, SMOOTH),
  variant(movoShowcaseBase, 'movo-showcase-05', 'Showcase 05', { count: 6, cardSize: 379, gap: 160, angle: '0', rotX: 30, rotY: -30, zoom: 273, direction: 'right' }, SMOOTH),
  variant(movoShowcaseBase, 'movo-showcase-06', 'Showcase 06', { count: 6, cardSize: 379, gap: 160, angle: '51', rotX: 30, rotY: -30, zoom: 221, perspective: 915, direction: 'right' }, SMOOTH),
];
