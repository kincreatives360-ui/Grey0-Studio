import type { CameraPose, LayerTransform, LayerTransform3D, Template, TransformCtx } from '@/lib/types';
import type { EasingSpec } from '@/lib/easing';
import { TAU, clamp, frac } from '@/lib/motion';
import { DEG } from '@/lib/tilt3d';
import { eulerQuat, mulQuat, rotateVec } from './refScene3d';
import { variant } from './variant';

const BASE = 340;
const LINEAR: EasingSpec = { id: 'linear' };
const SMOOTH: EasingSpec = { id: 'smooth' };
const GLIDE: EasingSpec = { id: 'glide' };
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const pick = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback);

function spherePose(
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
  bend: number;
  alpha: number;
  dim: number;
  exposure: number;
  depth: number;
} {
  const n = Math.max(5, Math.round(count));
  const diameter = clamp(num(v.diameter, 640), 400, 2400) * (ctx.height / 1440);
  const radius = diameter / 2;
  const sizePx = clamp(num(v.cardSize, 81), 20, 500) * (ctx.height / 1080);
  const contrast = clamp(num(v.contrast, 50) / 100, 0, 2);
  const fadeAmt = clamp(num(v.fade, 0) / 100, 0, 1);
  const roll = num(v.roll, 0) * DEG;
  const billboard = pick(v.face, 'cover') === 'billboard';
  const wrap = !billboard && pick(v.surface, 'flat') === 'wrap';

  // Fibonacci sphere point distribution
  const yNorm = 1 - ((index + 0.5) / n) * 2;
  const ringR = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
  const theta = index * GOLDEN_ANGLE;

  let sx = Math.cos(theta) * ringR * radius;
  let sy = yNorm * radius;
  let sz = Math.sin(theta) * ringR * radius;

  // Motion: Linear or Wave, with optional Snap stops
  const tNorm = ((frame / Math.max(1, ctx.totalFrames)) % 1 + 1) % 1;
  const spinMode = pick(v.spin, 'wave');
  const snap = v.snap === 'on';
  const stops = Math.max(1, Math.round(num(v.stops, 12)));
  const isVert = pick(v.orientation, 'horizontal') === 'vertical';
  const dirSign = pick(v.direction, 'forward') === 'reverse' ? -1 : 1;

  let spinPhase = tNorm;
  if (snap) {
    const p = tNorm * stops;
    const whole = Math.floor(p);
    const local = frac(p);
    const actionSec = Math.max(0.05, num(v.action, 2.5));
    const pauseSec = Math.max(0, num(v.pause, 0));
    const actFrac = clamp(actionSec / Math.max(0.05, actionSec + pauseSec), 0.15, 1);
    spinPhase = (whole + ctx.ease(clamp(local / actFrac, 0, 1))) / stops;
  }

  let spinX = num(v.rotX, 0) * DEG;
  let spinY = num(v.rotY, 0) * DEG;
  let spinZ = num(v.rotZ, 0) * DEG;

  if (spinMode === 'wave') {
    spinY += spinPhase * TAU * dirSign;
    spinX += Math.sin(spinPhase * TAU) * 0.45;
  } else if (isVert) {
    spinX += spinPhase * TAU * dirSign;
  } else {
    spinY += spinPhase * TAU * dirSign;
  }

  const qSpin = eulerQuat(spinX, spinY, spinZ);
  const rotated = rotateVec({ x: sx, y: sy, z: sz }, qSpin);
  sx = rotated.x;
  sy = rotated.y;
  sz = rotated.z;

  // Frontface / Backface visibility
  const frontVisible = pick(v.frontface, 'show') !== 'hide';
  const backVisible = pick(v.backface, 'show') !== 'hide';
  let alpha = 1;
  if (sz > 0 && !frontVisible) alpha = 0;
  if (sz < 0 && !backVisible) alpha = 0;

  let rx = 0;
  let ry = 0;
  let rz = roll;
  if (!billboard) {
    ry = Math.atan2(sx, sz);
    rx = -Math.asin(clamp(sy / Math.max(1, radius), -1, 1));
  }

  const depthNorm = clamp((radius - sz) / Math.max(1, diameter), 0, 1);
  const dim = clamp(fadeAmt * depthNorm, 0, 1);
  const exposure = clamp(1.15 - contrast * 0.35 * depthNorm, 0.35, 1.5);
  const bend = wrap ? clamp(sizePx / Math.max(1, radius * 2.5), -0.38, 0.38) : 0;

  return {
    x: sx,
    y: sy,
    z: sz,
    rx,
    ry,
    rz,
    scale: sizePx / BASE,
    bend,
    alpha,
    dim,
    exposure,
    depth: sz,
  };
}

const sphereBrace: Template = {
  meta: {
    id: 'sphere-brace-01',
    name: 'Brace 01',
    group: 'Sphere',
    engine: 'webgl',
    isNew: true,
    cardAspect: 4 / 5,
    repeatAssets: true,
    defaultEasing: LINEAR,
  },
  controls: [
    { key: 'count', label: 'Count', type: 'slider', min: 5, max: 100, step: 1, default: 40, section: 'Layout' },
    { key: 'cardSize', label: 'Size', type: 'slider', min: 20, max: 500, step: 1, default: 81, section: 'Layout' },
    { key: 'contrast', label: 'Contrast', type: 'slider', min: 0, max: 200, step: 1, default: 50, unit: '%', section: 'Finish' },
    { key: 'cornerRadius', label: 'Corner', type: 'slider', min: 0, max: 100, step: 1, default: 10, unit: '%', section: 'Finish' },
    { key: 'shape', label: 'Shape', type: 'toggle', options: ['normal', 'squircle'], optionLabels: { normal: 'Normal', squircle: 'Squircle' }, default: 'squircle', section: 'Finish' },
    { key: 'roll', label: 'Roll', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°', section: 'Layout' },
    { key: 'face', label: 'Face', type: 'toggle', options: ['cover', 'billboard'], optionLabels: { cover: 'Cover', billboard: 'Billboard' }, default: 'cover', section: 'Layout' },
    { key: 'surface', label: 'Surface', type: 'toggle', options: ['flat', 'wrap'], optionLabels: { flat: 'Flat', wrap: 'Wrap' }, default: 'flat', section: 'Layout', visibleWhen: { key: 'face', equals: 'cover' } },
    { key: 'diameter', label: 'Diameter', type: 'slider', min: 400, max: 2400, step: 10, default: 640, section: 'Layout' },
    { key: 'fade', label: 'Fade', type: 'slider', min: 0, max: 100, step: 1, default: 0, unit: '%', section: 'Depth' },
    { key: 'frontface', label: 'Frontface', type: 'toggle', options: ['show', 'hide'], optionLabels: { show: 'Show', hide: 'Hide' }, default: 'show', section: 'Depth' },
    { key: 'backface', label: 'Backface', type: 'toggle', options: ['show', 'hide'], optionLabels: { show: 'Show', hide: 'Hide' }, default: 'show', section: 'Depth' },
    { key: 'rotX', label: 'Rotate X', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°', section: 'Depth', advanced: true },
    { key: 'rotY', label: 'Rotate Y', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°', section: 'Depth', advanced: true },
    { key: 'rotZ', label: 'Rotate Z', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°', section: 'Depth', advanced: true },
    { key: 'zoom', label: 'Zoom', type: 'slider', min: 10, max: 1000, step: 5, default: 650, section: 'Depth' },
    { key: 'perspective', label: 'Perspective', type: 'slider', min: 0, max: 2000, step: 10, default: 500, section: 'Depth' },
    { key: 'offsetX', label: 'Offset X', type: 'slider', min: -100, max: 100, step: 1, default: 0, unit: '%', section: 'Depth', advanced: true },
    { key: 'offsetY', label: 'Offset Y', type: 'slider', min: -100, max: 100, step: 1, default: 0, unit: '%', section: 'Depth', advanced: true },
    { key: 'spin', label: 'Spin', type: 'toggle', options: ['linear', 'wave'], optionLabels: { linear: 'Linear', wave: 'Wave' }, default: 'wave', section: 'Motion' },
    { key: 'snap', label: 'Snap', type: 'toggle', options: ['off', 'on'], default: 'off', section: 'Motion' },
    { key: 'action', label: 'Action', type: 'slider', min: 0.1, max: 3, step: 0.05, default: 2.5, unit: 's', precision: 2, section: 'Motion', visibleWhen: { key: 'snap', equals: 'on' } },
    { key: 'pause', label: 'Pause', type: 'slider', min: 0, max: 3, step: 0.05, default: 0, unit: 's', precision: 2, section: 'Motion', visibleWhen: { key: 'snap', equals: 'on' } },
    { key: 'stops', label: 'Stops', type: 'slider', min: 1, max: 40, step: 1, default: 12, section: 'Motion', visibleWhen: { key: 'snap', equals: 'on' } },
    { key: 'focus', label: 'Focus', type: 'toggle', options: ['none', 'center'], optionLabels: { none: 'None', center: 'Center' }, default: 'center', section: 'Motion', visibleWhen: { key: 'snap', equals: 'on' } },
    { key: 'distanceMode', label: 'Distance', type: 'toggle', options: ['closer', 'loco'], optionLabels: { closer: 'Closer', loco: 'Loco' }, default: 'closer', section: 'Motion', visibleWhen: { key: 'snap', equals: 'on' } },
    { key: 'orientation', label: 'Orientation', type: 'toggle', options: ['horizontal', 'vertical'], optionLabels: { horizontal: 'Horizontal', vertical: 'Vertical' }, default: 'horizontal', section: 'Motion', visibleWhen: { key: 'spin', equals: 'linear' } },
    { key: 'direction', label: 'Direction', type: 'toggle', options: ['forward', 'reverse'], default: 'forward', section: 'Motion', visibleWhen: { key: 'spin', equals: 'linear' } },
  ],
  camera: (v, ctx): CameraPose => {
    const persp = clamp(num(v.perspective, 500), 0, 2000);
    const fov = 18 + (persp / 2000) * 60;
    const zoomVal = clamp(num(v.zoom, 650), 10, 1000);
    const dist = 650 / zoomVal;
    const offX = (num(v.offsetX, 0) / 100) * ctx.width * 0.5;
    const offY = (num(v.offsetY, 0) / 100) * ctx.height * 0.5;
    const d = (ctx.height / 2) / Math.tan((fov * Math.PI) / 360);
    return { fov, distance: dist, position: { x: -offX, y: -offY, z: d * dist }, target: { x: -offX, y: -offY, z: 0 } };
  },
  transform3d: (frame, index, count, v, ctx): LayerTransform3D => {
    const p = spherePose(frame, index, count, v, ctx);
    const q = mulQuat(eulerQuat(0, 0, p.rz), mulQuat(eulerQuat(0, p.ry, 0), eulerQuat(p.rx, 0, 0)));
    return {
      x: p.x, y: p.y, z: p.z, quaternion: q, scale: p.scale, bend: p.bend, alpha: p.alpha,
      dim: p.dim, materialExposure: p.exposure, shadowStrength: v.shadow === 'on' ? 1 : 0,
    };
  },
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const p = spherePose(frame, index, count, v, ctx);
    return { x: p.x, y: p.y, scale: p.scale, rotation: p.rz, alpha: p.alpha, dim: p.dim, depth: p.depth };
  },
};

const GEN_BASE = {
  count: 100, cardSize: 100, contrast: 150, face: 'billboard', diameter: 700,
  frontface: 'show', backface: 'show', zoom: 450, perspective: 2000,
  spin: 'linear', snap: 'off', orientation: 'horizontal', direction: 'forward',
};

export const movoSphereVariants: Template[] = [
  // Sphere — Brace (01–03)
  sphereBrace,
  variant(sphereBrace, 'sphere-brace-02', 'Brace 02', {
    snap: 'on', action: 2.5, pause: 0, stops: 12, focus: 'center', distanceMode: 'closer',
  }, SMOOTH),
  variant(sphereBrace, 'sphere-brace-03', 'Brace 03', {
    cardSize: 500, contrast: 10, surface: 'wrap', diameter: 1220, frontface: 'hide', backface: 'show',
    zoom: 700, perspective: 700, snap: 'on', action: 2.5, pause: 0, stops: 12, focus: 'center', distanceMode: 'closer',
  }, SMOOTH),

  // Sphere — Generative (01–04)
  variant(sphereBrace, 'sphere-gen-01', 'Generative 01', GEN_BASE, LINEAR),
  variant(sphereBrace, 'sphere-gen-02', 'Generative 02', { ...GEN_BASE, spin: 'wave' }, LINEAR),
  variant(sphereBrace, 'sphere-gen-03', 'Generative 03', { ...GEN_BASE, orientation: 'vertical' }, LINEAR),
  variant(sphereBrace, 'sphere-gen-04', 'Generative 04', { ...GEN_BASE, snap: 'on', stops: 1 }, GLIDE),
];
