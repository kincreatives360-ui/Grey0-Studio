import { clamp } from '@/lib/motion';
import type { BehaviorEvalContext, Pose3D } from './types';

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;

const num = (v: unknown, fallback = 0): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

export type BehaviorEvalFn = (
  pose: Pose3D,
  values: Record<string, any>,
  ctx: BehaviorEvalContext,
) => Pose3D;

export const MOTION_BEHAVIOR_EVALUATORS: Record<string, BehaviorEvalFn> = {
  rotate: (pose, v, ctx) => {
    const t = ctx.timeSec;
    const stagger = num(v.stagger, 0) * ctx.index;
    return {
      ...pose,
      rx: pose.rx + num(v.speedX, 0) * DEG * (t + stagger),
      ry: pose.ry + num(v.speedY, 45) * DEG * (t + stagger),
      rz: pose.rz + num(v.speedZ, 0) * DEG * (t + stagger),
    };
  },

  pendulum: (pose, v, ctx) => {
    const freq = num(v.frequency, 0.8);
    const phase = ctx.timeSec * freq * TAU + ctx.index * num(v.stagger, 0.35);
    const s = Math.sin(phase);
    const axis = String(v.axis ?? 'y');
    const amp = num(v.angle, 24) * DEG;
    return {
      ...pose,
      rx: pose.rx + (axis === 'x' ? s * amp : 0),
      ry: pose.ry + (axis === 'y' ? s * amp : 0),
      rz: pose.rz + (axis === 'z' ? s * amp : 0),
    };
  },

  lookAt: (pose, v, ctx) => {
    const strength = clamp(num(v.strength, 100) / 100, 0, 1);
    const camPan = ctx.cameraPanRad ?? 0;
    const camTilt = ctx.cameraTiltRad ?? 0;
    return {
      ...pose,
      rx: pose.rx * (1 - strength) + -camTilt * strength,
      ry: pose.ry * (1 - strength) + -camPan * strength,
    };
  },

  drift: (pose, v, ctx) => {
    const speed = num(v.speed, 120);
    const dir = String(v.direction ?? 'left');
    const wrapW = Math.max(200, ctx.width * 1.4);
    const wrapH = Math.max(200, ctx.height * 1.4);
    const delta = ctx.timeSec * speed;
    let x = pose.x;
    let y = pose.y;
    let z = pose.z;
    if (dir === 'left') x = ((((x - delta + wrapW / 2) % wrapW) + wrapW) % wrapW) - wrapW / 2;
    else if (dir === 'right') x = ((((x + delta + wrapW / 2) % wrapW) + wrapW) % wrapW) - wrapW / 2;
    else if (dir === 'up') y = ((((y - delta + wrapH / 2) % wrapH) + wrapH) % wrapH) - wrapH / 2;
    else if (dir === 'down') y = ((((y + delta + wrapH / 2) % wrapH) + wrapH) % wrapH) - wrapH / 2;
    else if (dir === 'z-forward') z += delta;
    return { ...pose, x, y, z };
  },

  wave: (pose, v, ctx) => {
    const freq = num(v.frequency, 1.2);
    const phase = ctx.timeSec * freq * TAU + ctx.index * num(v.stagger, 0.55);
    const amp = num(v.amplitude, 40);
    const axis = String(v.axis ?? 'y');
    const offset = Math.sin(phase) * amp;
    return {
      ...pose,
      x: pose.x + (axis === 'x' ? offset : 0),
      y: pose.y + (axis === 'y' ? offset : 0),
      z: pose.z + (axis === 'z' ? offset : 0),
      scale: pose.scale * (axis === 'scale' ? Math.max(0.1, 1 + Math.sin(phase) * (amp / 100)) : 1),
    };
  },

  float: (pose, v, ctx) => {
    const speed = num(v.speed, 0.9);
    const amp = num(v.amplitude, 18);
    const tilt = num(v.tilt, 6) * DEG;
    const seed = (ctx.index + 1) * 1.731;
    const t = ctx.timeSec * speed;
    return {
      ...pose,
      x: pose.x + Math.sin(t * 0.9 + seed) * amp * 0.65,
      y: pose.y + Math.cos(t * 1.15 + seed * 1.3) * amp,
      z: pose.z + Math.sin(t * 0.75 + seed * 2.1) * amp * 0.8,
      rx: pose.rx + Math.sin(t * 0.8 + seed) * tilt,
      ry: pose.ry + Math.cos(t * 0.95 + seed * 1.4) * tilt,
      rz: pose.rz + Math.sin(t * 0.65 + seed * 0.9) * tilt * 0.7,
    };
  },

  orbit: (pose, v, ctx) => {
    const radius = num(v.radius, 220);
    const speed = num(v.speed, 0.45);
    const tilt = num(v.tilt, 18) * DEG;
    const spread = (ctx.index / Math.max(1, ctx.count)) * TAU;
    const theta = ctx.timeSec * speed * TAU + spread;
    const ox = Math.cos(theta) * radius;
    const oz = Math.sin(theta) * radius;
    const oy = oz * Math.sin(tilt);
    return {
      ...pose,
      x: pose.x + ox,
      y: pose.y + oy,
      z: pose.z + oz * Math.cos(tilt),
    };
  },

  spring: (pose, v, ctx) => {
    const bounce = clamp(num(v.bounce, 0.45), 0, 0.95);
    const delay = ctx.index * num(v.stagger, 0.08);
    const t = Math.max(0, ctx.timeSec - delay);
    const decay = Math.exp(-(4.5 - bounce * 3.2) * t);
    const osc = Math.cos(t * 10 * (1 + bounce));
    const scaleBoost = 1 + decay * osc * num(v.amount, 0.18);
    return {
      ...pose,
      scale: pose.scale * Math.max(0.05, scaleBoost),
    };
  },

  parallaxDepth: (pose, v, ctx) => {
    const strength = num(v.strength, 1.0);
    const depthFactor = clamp(-pose.z / 600, -1.5, 1.5);
    const sway = Math.sin(ctx.timeSec * num(v.swaySpeed, 0.4) * TAU) * num(v.swayAmount, 45);
    return {
      ...pose,
      x: pose.x + sway * depthFactor * strength,
      y: pose.y + Math.cos(ctx.timeSec * num(v.swaySpeed, 0.4) * TAU) * num(v.swayAmount, 45) * 0.35 * depthFactor * strength,
    };
  },

  depthFade: (pose, v) => {
    const startZ = num(v.startZ, -120);
    const endZ = num(v.endZ, -900);
    const maxDim = clamp(num(v.amount, 75) / 100, 0, 1);
    const span = Math.max(1, Math.abs(endZ - startZ));
    const t = clamp((startZ - pose.z) / span, 0, 1);
    return {
      ...pose,
      dim: clamp(Math.max(pose.dim, t * maxDim), 0, 1),
    };
  },

  deformBend: (pose, v) => ({
    ...pose,
    bend: clamp(pose.bend + num(v.bend, 0.15), -0.45, 0.45),
    curl: clamp(pose.curl + num(v.curl, 0) * DEG, -Math.PI * 2, Math.PI * 2),
  }),
};
