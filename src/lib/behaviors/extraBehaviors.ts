import { clamp, smooth } from '@/lib/motion';
import type { BehaviorDef, BehaviorEvalContext, Pose3D } from './types';
import type { BehaviorEvalFn } from './motionBehaviors';

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const num = (v: unknown, fb = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);

export const EXTRA_BEHAVIOR_DEFS: BehaviorDef[] = [
  {
    id: 'staggerReveal',
    label: 'Stagger Reveal',
    category: 'motion',
    description: 'Cascading entrance fade, slide, and scale reveal by card order.',
    appliesTo: 'all',
    params: [
      { key: 'order', label: 'Order', type: 'select', options: ['ltr', 'rtl', 'center', 'random'], optionLabels: { ltr: 'Left to Right', rtl: 'Right to Left', center: 'Center Out', random: 'Random' }, default: 'ltr' },
      { key: 'duration', label: 'Reveal Time', type: 'slider', min: 0.15, max: 3, step: 0.05, default: 0.7, unit: 's' },
      { key: 'stagger', label: 'Stagger', type: 'slider', min: 0, max: 0.5, step: 0.02, default: 0.08, unit: 's' },
      { key: 'slideY', label: 'Slide Y', type: 'slider', min: -300, max: 300, step: 5, default: 80, unit: 'px' },
    ],
  },
  {
    id: 'scalePulse',
    label: 'Scale Pulse / Breathe',
    category: 'motion',
    description: 'Rhythmic scale pulse with optional per-item phase stagger.',
    appliesTo: 'all',
    params: [
      { key: 'amount', label: 'Amount', type: 'slider', min: 0, max: 60, step: 1, default: 14, unit: '%' },
      { key: 'frequency', label: 'Frequency', type: 'slider', min: 0.1, max: 5, step: 0.05, default: 1.0 },
      { key: 'stagger', label: 'Stagger', type: 'slider', min: 0, max: 2, step: 0.05, default: 0.3 },
    ],
  },
  {
    id: 'opacityPulse',
    label: 'Opacity Pulse / Blink',
    category: 'motion',
    description: 'Smoothly pulses opacity between min and full visibility.',
    appliesTo: 'all',
    params: [
      { key: 'minOpacity', label: 'Min Opacity', type: 'slider', min: 0, max: 90, step: 1, default: 25, unit: '%' },
      { key: 'frequency', label: 'Frequency', type: 'slider', min: 0.1, max: 6, step: 0.05, default: 1.2 },
      { key: 'stagger', label: 'Stagger', type: 'slider', min: 0, max: 2, step: 0.05, default: 0.4 },
    ],
  },
  {
    id: 'followPath',
    label: 'Follow Path (Spline)',
    category: 'motion',
    description: 'Moves the object continuously along a Figure-8, Circle, or Wave path.',
    appliesTo: 'all',
    params: [
      { key: 'shape', label: 'Path', type: 'select', options: ['figure8', 'circle', 'wave'], optionLabels: { figure8: 'Figure-8', circle: 'Circle', wave: 'Wave' }, default: 'figure8' },
      { key: 'radiusX', label: 'Width', type: 'slider', min: 20, max: 600, step: 10, default: 240, unit: 'px' },
      { key: 'radiusY', label: 'Height', type: 'slider', min: 20, max: 600, step: 10, default: 140, unit: 'px' },
      { key: 'speed', label: 'Speed', type: 'slider', min: -2, max: 2, step: 0.05, default: 0.35 },
    ],
  },
  {
    id: 'velocitySquash',
    label: 'Squash & Stretch',
    category: 'deform',
    description: 'Elastic rhythmic squash-and-stretch deformation.',
    appliesTo: 'all',
    params: [
      { key: 'amount', label: 'Amount', type: 'slider', min: 0, max: 45, step: 1, default: 14, unit: '%' },
      { key: 'frequency', label: 'Frequency', type: 'slider', min: 0.2, max: 5, step: 0.05, default: 1.4 },
      { key: 'stagger', label: 'Stagger', type: 'slider', min: 0, max: 2, step: 0.05, default: 0.25 },
    ],
  },
  {
    id: 'randomJitter',
    label: 'Organic Scatter / Jitter',
    category: 'depth',
    description: 'Deterministic per-item 3D offset and tilt variation.',
    appliesTo: 'all',
    params: [
      { key: 'pos', label: 'Position', type: 'slider', min: 0, max: 250, step: 5, default: 40, unit: 'px' },
      { key: 'depth', label: 'Z Spread', type: 'slider', min: 0, max: 400, step: 10, default: 90, unit: 'px' },
      { key: 'tilt', label: 'Tilt', type: 'slider', min: 0, max: 45, step: 1, default: 10, unit: '°' },
      { key: 'seed', label: 'Seed', type: 'slider', min: 1, max: 50, step: 1, default: 3 },
    ],
  },
  {
    id: 'spiralClimb',
    label: 'Spiral Climb 3D',
    category: 'depth',
    description: 'Continuously climbs and orbits in a 3D ascending helix.',
    appliesTo: 'all',
    params: [
      { key: 'radius', label: 'Radius', type: 'slider', min: 40, max: 600, step: 10, default: 180, unit: 'px' },
      { key: 'riseSpeed', label: 'Climb Speed', type: 'slider', min: -300, max: 300, step: 5, default: 90, unit: 'px' },
      { key: 'spinSpeed', label: 'Spin Speed', type: 'slider', min: -2, max: 2, step: 0.05, default: 0.3 },
    ],
  },
];

export const EXTRA_BEHAVIOR_EVALUATORS: Record<string, BehaviorEvalFn> = {
  staggerReveal: (pose: Pose3D, v: Record<string, any>, ctx: BehaviorEvalContext) => {
    const order = String(v.order ?? 'ltr');
    const n = Math.max(1, ctx.count);
    let rank = ctx.index;
    if (order === 'rtl') rank = n - 1 - ctx.index;
    else if (order === 'center') rank = Math.abs(ctx.index - (n - 1) / 2);
    else if (order === 'random') {
      const h = Math.sin((ctx.index + 1) * 91.7) * 43758.5453;
      rank = (h - Math.floor(h)) * n;
    }
    const delay = rank * num(v.stagger, 0.08);
    const dur = Math.max(0.05, num(v.duration, 0.7));
    const p = smooth(clamp((ctx.timeSec - delay) / dur, 0, 1));
    return {
      ...pose,
      y: pose.y + (1 - p) * num(v.slideY, 80),
      scale: pose.scale * (0.72 + 0.28 * p),
      alpha: pose.alpha * p,
    };
  },

  scalePulse: (pose, v, ctx) => {
    const amp = num(v.amount, 14) / 100;
    const phase = ctx.timeSec * num(v.frequency, 1.0) * TAU + ctx.index * num(v.stagger, 0.3);
    return {
      ...pose,
      scale: pose.scale * Math.max(0.1, 1 + Math.sin(phase) * amp),
    };
  },

  opacityPulse: (pose, v, ctx) => {
    const minOp = clamp(num(v.minOpacity, 25) / 100, 0, 1);
    const phase = ctx.timeSec * num(v.frequency, 1.2) * TAU + ctx.index * num(v.stagger, 0.4);
    const k = minOp + (1 - minOp) * (0.5 + 0.5 * Math.sin(phase));
    return { ...pose, alpha: pose.alpha * k };
  },

  followPath: (pose, v, ctx) => {
    const shape = String(v.shape ?? 'figure8');
    const rx = num(v.radiusX, 240);
    const ry = num(v.radiusY, 140);
    const t = ctx.timeSec * num(v.speed, 0.35) * TAU + (ctx.index / Math.max(1, ctx.count)) * TAU;
    if (shape === 'circle') {
      return { ...pose, x: pose.x + Math.cos(t) * rx, y: pose.y + Math.sin(t) * ry };
    }
    if (shape === 'wave') {
      return { ...pose, x: pose.x + Math.sin(t * 0.5) * rx, y: pose.y + Math.sin(t * 2) * ry };
    }
    return { ...pose, x: pose.x + Math.sin(t) * rx, y: pose.y + Math.sin(t * 2) * ry };
  },

  velocitySquash: (pose, v, ctx) => {
    const amp = clamp(num(v.amount, 14) / 100, 0, 0.5);
    const phase = ctx.timeSec * num(v.frequency, 1.4) * TAU + ctx.index * num(v.stagger, 0.25);
    const s = Math.sin(phase) * amp;
    return {
      ...pose,
      scaleX: pose.scaleX * (1 + s),
      scaleY: pose.scaleY * (1 - s),
    };
  },

  randomJitter: (pose, v, ctx) => {
    const seed = num(v.seed, 3) * 19.37;
    const h = (k: number) => {
      const n = Math.sin((ctx.index + 1) * k + seed) * 43758.5453;
      return (n - Math.floor(n) - 0.5) * 2;
    };
    const pos = num(v.pos, 40);
    const tilt = num(v.tilt, 10) * DEG;
    return {
      ...pose,
      x: pose.x + h(12.9898) * pos,
      y: pose.y + h(78.233) * pos,
      z: pose.z + h(39.425) * num(v.depth, 90),
      rx: pose.rx + h(51.17) * tilt,
      ry: pose.ry + h(93.71) * tilt,
      rz: pose.rz + h(27.83) * tilt,
    };
  },

  spiralClimb: (pose, v, ctx) => {
    const r = num(v.radius, 180);
    const t = ctx.timeSec * num(v.spinSpeed, 0.3) * TAU + ctx.index * 0.6;
    const wrapH = Math.max(400, ctx.height * 1.2);
    const rawY = pose.y - ctx.timeSec * num(v.riseSpeed, 90);
    const y = ((((rawY + wrapH / 2) % wrapH) + wrapH) % wrapH) - wrapH / 2;
    return {
      ...pose,
      x: pose.x + Math.sin(t) * r,
      y,
      z: pose.z + Math.cos(t) * r,
    };
  },
};
