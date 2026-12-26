import type { CameraPose, LayerTransform, LayerTransform3D, Template, TransformCtx } from '@/lib/types';
import type { EasingSpec } from '@/lib/easing';
import { clamp, frac, smooth } from '@/lib/motion';
import { DEG } from '@/lib/tilt3d';
import { eulerQuat, mulQuat, rotateVec } from './refScene3d';
import { variant } from './variant';

const BASE = 340;
const NATURAL: EasingSpec = { id: 'custom', bezier: [0.8, 0, 0.2, 1] };

const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const pick = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback);

function twistPose(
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
  bend: number;
  bendY: number;
  alpha: number;
  depth: number;
} {
  const n = Math.max(2, Math.round(count));
  const sizePx = clamp(num(v.cardSize, isCarousel ? 90 : 75), 20, 500) * (ctx.height / 180);
  const isHorizAxis = pick(v.axis, 'vertical') === 'horizontal';
  const flex = clamp(num(v.flex, 100) / 100, 0, 1);
  const naturalTorsion = pick(v.torsion, 'natural') === 'natural';
  const returnTurn = pick(v.turn, 'return') === 'return';
  const dirSign = pick(v.direction, 'forward') === 'reverse' ? -1 : 1;

  const actionSec = Math.max(0.05, num(v.action, isCarousel ? 1.5 : 1.75));
  const pauseSec = Math.max(0, num(v.pause, isCarousel ? 0.6 : 0));
  const actFrac = clamp(actionSec / Math.max(0.05, actionSec + pauseSec), 0.1, 1);
  const staggerSec = v.staggerEnabled === 'on' ? Math.max(0, num(v.stagger, 0.05)) : 0;
  const stagPush = pick(v.staggerMode, 'pull') === 'push';

  const loop = ((frame / Math.max(1, ctx.totalFrames)) % 1 + 1) % 1;
  const pointer = loop * n;
  const base = Math.floor(pointer);
  const rawStep = frac(pointer);

  let x = 0;
  let y = 0;
  let z = 0;
  let rx = 0;
  let ry = 0;
  let rz = 0;
  let bend = 0;
  let bendY = 0;
  let alpha = 1;

  if (!isCarousel) {
    // Twist — Single: active card twists to 90° edge-on at local=0.5, hands off to next card which lands upright at 0°
    const slot = ((index - base) % n + n) % n;
    if (slot > 1) {
      return { x: 0, y: 0, z: -1500, rx: 0, ry: 0, rz: 0, scale: 0, bend: 0, bendY: 0, alpha: 0, depth: -1000 };
    }
    const local = ctx.ease(clamp(rawStep / actFrac, 0, 1));
    const isCurrent = slot === 0;
    const effective = isCurrent
      ? local * Math.PI * dirSign
      : returnTurn
        ? (1 - local) * Math.PI * dirSign
        : (local - 1) * Math.PI * dirSign;

    if (isHorizAxis) rx = effective;
    else ry = effective;

    const twistPeak = Math.sin(local * Math.PI);
    const flexAmt = clamp(twistPeak * flex * (naturalTorsion ? 0.34 : 0.22) * dirSign, -0.4, 0.4);
    if (isHorizAxis) bendY = flexAmt;
    else bend = flexAmt;
    if (naturalTorsion) rz = twistPeak * 0.14 * flex * dirSign;
    alpha = isCurrent ? (local < 0.5 ? 1 : 0) : (local >= 0.5 ? 1 : 0);
  } else {
    // Twist — Carousel: strip of twisting cards travelling vertically or horizontally
    const gapPct = num(v.gap, 20) / 100;
    const isHorizTravel = pick(v.travel, 'vertical') === 'horizontal';
    const angleDeg = num(v.angle, 0) * DEG;
    const stagOrder = stagPush ? (n - 1 - index) : index;
    const stagDelay = clamp((stagOrder * staggerSec) / Math.max(0.1, actionSec + pauseSec), 0, 0.45);
    const local = ctx.ease(clamp((rawStep - stagDelay) / Math.max(0.1, actFrac - stagDelay), 0, 1));

    const head = (base + local) * dirSign;
    let d = index - head;
    while (d > n / 2) d -= n;
    while (d < -n / 2) d += n;

    const pitch = sizePx * (1 + gapPct);
    const along = d * pitch;
    x = isHorizTravel ? along * Math.cos(angleDeg) : along * Math.sin(angleDeg);
    y = isHorizTravel ? along * Math.sin(angleDeg) : along * Math.cos(angleDeg);
    z = -Math.abs(d) * sizePx * 0.12;

    const twistAngle = returnTurn
      ? Math.sin(local * Math.PI) * (Math.PI * 0.45) * dirSign + d * 0.28
      : (base + local) * Math.PI * dirSign + d * 0.28;
    if (isHorizAxis) rx = twistAngle;
    else ry = twistAngle;
    const flexAmt = clamp(Math.sin(local * Math.PI) * flex * (naturalTorsion ? 0.32 : 0.2), -0.4, 0.4);
    if (isHorizAxis) bendY = flexAmt;
    else bend = flexAmt;
    alpha = Math.abs(d) > n * 0.45 ? smooth(clamp((n * 0.5 - Math.abs(d)) / (n * 0.05), 0, 1)) : 1;
  }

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

  return { x, y, z, rx, ry, rz, scale: sizePx / BASE, bend, bendY, alpha, depth: z };
}

const twistSingle: Template = {
  meta: {
    id: 'twist-01',
    name: 'Twist 01',
    group: 'Twist',
    engine: 'webgl',
    isNew: true,
    cardAspect: 4 / 5,
    repeatAssets: true,
    defaultEasing: NATURAL,
  },
  controls: [
    { key: 'count', label: 'Count', type: 'slider', min: 2, max: 12, step: 1, default: 8, section: 'Layout' },
    { key: 'cardSize', label: 'Size', type: 'slider', min: 20, max: 500, step: 1, default: 75, section: 'Layout' },
    { key: 'cornerRadius', label: 'Corner', type: 'slider', min: 0, max: 100, step: 1, default: 0, unit: '%', section: 'Finish' },
    { key: 'shape', label: 'Shape', type: 'toggle', options: ['normal', 'squircle'], optionLabels: { normal: 'Normal', squircle: 'Squircle' }, default: 'squircle', section: 'Finish' },
    { key: 'axis', label: 'Axis', type: 'toggle', options: ['vertical', 'horizontal'], optionLabels: { vertical: 'Vertical', horizontal: 'Horizontal' }, default: 'vertical', section: 'Motion' },
    { key: 'flex', label: 'Flex', type: 'slider', min: 0, max: 100, step: 1, default: 100, unit: '%', section: 'Motion' },
    { key: 'torsion', label: 'Torsion', type: 'toggle', options: ['normal', 'natural'], optionLabels: { normal: 'Normal', natural: 'Natural' }, default: 'natural', section: 'Motion' },
    { key: 'turn', label: 'Turn', type: 'toggle', options: ['regular', 'return'], optionLabels: { regular: 'Regular', return: 'Return' }, default: 'return', section: 'Motion' },
    { key: 'rotX', label: 'Rotate X', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°', section: 'Depth', advanced: true },
    { key: 'rotY', label: 'Rotate Y', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°', section: 'Depth', advanced: true },
    { key: 'rotZ', label: 'Rotate Z', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°', section: 'Depth', advanced: true },
    { key: 'zoom', label: 'Zoom', type: 'slider', min: 25, max: 400, step: 1, default: 50, unit: '%', section: 'Depth' },
    { key: 'perspective', label: 'Perspective', type: 'slider', min: 0, max: 2000, step: 10, default: 1500, section: 'Depth' },
    { key: 'offsetX', label: 'Offset X', type: 'slider', min: -100, max: 100, step: 1, default: 0, unit: '%', section: 'Depth', advanced: true },
    { key: 'offsetY', label: 'Offset Y', type: 'slider', min: -100, max: 100, step: 1, default: 0, unit: '%', section: 'Depth', advanced: true },
    { key: 'action', label: 'Action', type: 'slider', min: 0.1, max: 3, step: 0.05, default: 1.75, unit: 's', precision: 2, section: 'Motion' },
    { key: 'pause', label: 'Pause', type: 'slider', min: 0, max: 3, step: 0.05, default: 0, unit: 's', precision: 2, section: 'Motion' },
    { key: 'direction', label: 'Direction', type: 'toggle', options: ['forward', 'reverse'], default: 'forward', section: 'Motion' },
  ],
  camera: (v, ctx): CameraPose => {
    const persp = clamp(num(v.perspective, 1500), 0, 2000);
    const fov = 16 + (persp / 2000) * 60;
    const zoom = clamp(num(v.zoom, 50), 25, 400);
    const offX = (num(v.offsetX, 0) / 100) * ctx.width * 0.5;
    const offY = (num(v.offsetY, 0) / 100) * ctx.height * 0.5;
    const d = (ctx.height / 2) / Math.tan((fov * Math.PI) / 360);
    const dist = 50 / zoom;
    return { fov, distance: dist, position: { x: -offX, y: -offY, z: d * dist }, target: { x: -offX, y: -offY, z: 0 } };
  },
  transform3d: (frame, index, count, v, ctx): LayerTransform3D => {
    const p = twistPose(frame, index, count, v, ctx, false);
    const q = mulQuat(eulerQuat(0, 0, p.rz), mulQuat(eulerQuat(0, p.ry, 0), eulerQuat(p.rx, 0, 0)));
    return { x: p.x, y: p.y, z: p.z, quaternion: q, scale: p.scale, bend: p.bend, bendY: p.bendY, alpha: p.alpha, shadowStrength: v.shadow === 'on' ? 1 : 0 };
  },
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const p = twistPose(frame, index, count, v, ctx, false);
    return { x: p.x, y: p.y, scale: p.scale, rotation: p.rz, alpha: p.alpha, depth: p.depth };
  },
};

const twistCarousel: Template = {
  ...twistSingle,
  meta: {
    ...twistSingle.meta,
    id: 'twist-03',
    name: 'Twist 03',
  },
  controls: [
    ...twistSingle.controls.map((c) => {
      if (c.key === 'cardSize') return { ...c, default: 90 };
      if (c.key === 'torsion') return { ...c, default: 'normal' };
      if (c.key === 'turn') return { ...c, default: 'regular' };
      if (c.key === 'zoom') return { ...c, default: 25 };
      if (c.key === 'perspective') return { ...c, default: 2000 };
      if (c.key === 'action') return { ...c, default: 1.5 };
      if (c.key === 'pause') return { ...c, default: 0.6 };
      return c;
    }),
    { key: 'gap', label: 'Gap', type: 'slider', min: 0, max: 200, step: 1, default: 20, unit: '%', section: 'Layout' },
    { key: 'travel', label: 'Travel', type: 'toggle', options: ['vertical', 'horizontal'], optionLabels: { vertical: 'Vertical', horizontal: 'Horizontal' }, default: 'vertical', section: 'Layout' },
    { key: 'sides', label: 'Sides', type: 'toggle', options: ['one', 'two'], optionLabels: { one: 'One', two: 'Two' }, default: 'two', section: 'Finish' },
    { key: 'angle', label: 'Angle', type: 'slider', min: -90, max: 90, step: 1, default: 0, unit: '°', section: 'Layout' },
    { key: 'staggerEnabled', label: 'Stagger', type: 'toggle', options: ['off', 'on'], default: 'on', section: 'Motion' },
    { key: 'stagger', label: 'Stagger Time', type: 'slider', min: 0, max: 0.15, step: 0.01, default: 0.05, unit: 's', precision: 2, section: 'Motion', visibleWhen: { key: 'staggerEnabled', equals: 'on' } },
    { key: 'staggerMode', label: 'Stagger Mode', type: 'toggle', options: ['pull', 'push'], optionLabels: { pull: 'Pull', push: 'Push' }, default: 'pull', section: 'Motion', visibleWhen: { key: 'staggerEnabled', equals: 'on' } },
  ],
  transform3d: (frame, index, count, v, ctx): LayerTransform3D => {
    const p = twistPose(frame, index, count, v, ctx, true);
    const q = mulQuat(eulerQuat(0, 0, p.rz), mulQuat(eulerQuat(0, p.ry, 0), eulerQuat(p.rx, 0, 0)));
    return { x: p.x, y: p.y, z: p.z, quaternion: q, scale: p.scale, bend: p.bend, bendY: p.bendY, alpha: p.alpha, shadowStrength: v.shadow === 'on' ? 1 : 0 };
  },
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const p = twistPose(frame, index, count, v, ctx, true);
    return { x: p.x, y: p.y, scale: p.scale, rotation: p.rz, alpha: p.alpha, depth: p.depth };
  },
};

export const movoTwistVariants: Template[] = [
  // Twist — Single (01–02)
  twistSingle,
  variant(twistSingle, 'twist-02', 'Twist 02', { axis: 'horizontal', torsion: 'normal', turn: 'regular' }, NATURAL),

  // Twist — Carousel (03–06)
  twistCarousel,
  variant(twistCarousel, 'twist-04', 'Twist 04', { axis: 'horizontal', flex: 75, torsion: 'natural', turn: 'return', travel: 'vertical', angle: 90 }, NATURAL),
  variant(twistCarousel, 'twist-05', 'Twist 05', { axis: 'horizontal', flex: 75, torsion: 'natural', turn: 'return', travel: 'horizontal', angle: 0 }, NATURAL),
  variant(twistCarousel, 'twist-06', 'Twist 06', { axis: 'vertical', flex: 75, torsion: 'natural', turn: 'return', travel: 'horizontal', angle: 0, rotY: -30, offsetX: 6 }, NATURAL),
];
