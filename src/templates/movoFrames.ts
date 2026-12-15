import type { CameraPose, LayerTransform, LayerTransform3D, Template, TransformCtx } from '@/lib/types';
import type { EasingSpec } from '@/lib/easing';
import { TAU, clamp, frac } from '@/lib/motion';
import { DEG } from '@/lib/tilt3d';
import { eulerQuat, mulQuat, rotateVec } from './refScene3d';
import { variant } from './variant';

const BASE = 340;
const SMOOTH: EasingSpec = { id: 'smooth' };
const LINEAR: EasingSpec = { id: 'linear' };

const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const pick = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback);

function hash1(i: number, seed: number): number {
  const s = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function framesPose(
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
  depth: number;
} {
  const n = Math.max(2, Math.round(count));
  const isHoriz = pick(v.axis, 'vertical') === 'horizontal';
  const lanes = clamp(Math.round(num(v.lanes, 9)), 1, 30);
  const perLane = Math.max(1, Math.ceil(n / lanes));
  const lane = index % lanes;
  const posInLane = Math.floor(index / lanes);

  const sizePx = clamp(num(v.cardSize, 505), 80, 1600) * (ctx.height / 1440);
  const gapPx = clamp(num(v.gap, 62), 0, 400) * (ctx.height / 1440);
  const pitch = sizePx + gapPx;

  const symmetry = clamp(num(v.symmetry, 0) / 100, 0, 1);
  const dirSign = pick(v.direction, 'forward') === 'reverse' ? -1 : 1;
  const alternate = v.alternate === 'on';
  const laneDir = (alternate && lane % 2 === 1 ? -1 : 1) * dirSign;

  const tNorm = ((frame / Math.max(1, ctx.totalFrames)) % 1 + 1) % 1;
  const movement = pick(v.movement, 'continuous');
  const speed = num(v.speed, 2);
  const steps = Math.max(1, Math.round(num(v.steps, 6)));
  const pauseSec = Math.max(0, num(v.pause, 0));
  const staggerSec = Math.max(0, num(v.stagger, 0.1));
  const stagReverse = pick(v.staggerOrder, 'forward') === 'reverse';
  const stagIdx = stagReverse ? (n - 1 - index) : index;
  const stagDelay = clamp((stagIdx * staggerSec) / Math.max(1, ctx.duration), 0, 0.45);

  let laneAdvance = 0;
  let magBoost = 1;
  let tiltProg = 0;

  if (movement === 'continuous') {
    laneAdvance = tNorm * Math.max(0, speed) * perLane * laneDir;
  } else if (movement === 'cycle') {
    const u = clamp((tNorm - stagDelay) / Math.max(0.1, 1 - stagDelay), 0, 1);
    laneAdvance = ctx.ease(u) * Math.max(1, speed || 1) * perLane * laneDir;
  } else if (movement === 'steps') {
    const p = tNorm * steps;
    const whole = Math.floor(p);
    const local = frac(p);
    laneAdvance = (whole + ctx.ease(local)) * laneDir;
    tiltProg = ctx.ease(local);
  } else {
    // 'random'
    const p = tNorm * steps;
    const whole = Math.floor(p);
    const local = frac(p);
    const stepDur = Math.max(0.1, ctx.duration / steps);
    const moveFrac = clamp((stepDur - pauseSec) / stepDur, 0.2, 1);
    const eased = ctx.ease(clamp(local / moveFrac, 0, 1));
    const jump = (hash1(index, whole + 1) - 0.5) * 2;
    laneAdvance = (whole * 0.5 + eased * jump) * laneDir;
    const mag = num(v.magnify, 150) / 100;
    const pullSign = pick(v.randomMode, 'pull') === 'push' ? -1 : 1;
    const pulse = Math.sin(eased * Math.PI);
    magBoost = 1 + (mag - 1) * pulse * (0.4 + 0.6 * hash1(index, whole + 7)) * (pullSign > 0 ? 1 : 0.7);
    tiltProg = eased;
  }

  // Wrap smoothly within the lane span
  const span = perLane * pitch;
  const symOffset = (lane % 2 === 1 ? 0.5 : 0) * pitch * (1 - symmetry);
  let along = ((posInLane + laneAdvance) % perLane + perLane) % perLane;
  along = (along - (perLane - 1) / 2) * pitch + symOffset;
  if (along > span / 2) along -= span;
  if (along < -span / 2) along += span;

  const across = (lane - (lanes - 1) / 2) * pitch;

  let x = isHoriz ? along : across;
  let y = isHoriz ? across : along;
  let z = 0;
  let rx = 0;
  let ry = 0;
  let rz = 0;
  let bend = 0;

  // Organic displacement (Wave / Ripple / Globe)
  const isOrganic = pick(v.dispMode, 'normal') === 'organic';
  if (isOrganic) {
    const style = pick(v.dispStyle, 'wave');
    const wrap = pick(v.surface, 'wrap') === 'wrap';
    if (style === 'globe') {
      const curv = num(v.curvature, 20) / 100;
      const rad = Math.max(200, num(v.radius, 400)) * (ctx.height / 1080);
      const rNorm = Math.hypot(x, y) / Math.max(1, rad);
      z += -curv * rad * 0.45 * (1 - Math.cos(clamp(rNorm, 0, Math.PI)));
      if (wrap) {
        ry += (x / Math.max(1, rad)) * curv * 0.85;
        rx += -(y / Math.max(1, rad)) * curv * 0.85;
        bend = clamp(curv * 0.16, -0.35, 0.35);
      }
    } else {
      const form = pick(v.waveForm, 'ripple');
      const waveHoriz = pick(v.waveDir, 'horizontal') === 'horizontal';
      const depth = num(v.waveDepth, 0.05);
      const freq = num(v.frequency, 1);
      const waveSpeed = num(v.waveSpeed, 0.75);
      const orbit = num(v.orbit, 100) / 100;
      const phase = tNorm * TAU * Math.max(1, Math.round(waveSpeed * 2 || 1));
      const coord = form === 'ripple'
        ? Math.hypot(x, y) / Math.max(1, ctx.height * 0.45)
        : (waveHoriz ? x : y) / Math.max(1, ctx.height * 0.45);
      const wVal = Math.sin(coord * freq * TAU - phase);
      const wSlope = Math.cos(coord * freq * TAU - phase) * depth * 2.2;
      z += wVal * depth * ctx.height * 1.8;
      if (orbit > 0) {
        x += Math.cos(phase + index * 0.4) * orbit * 14 * depth;
        y += Math.sin(phase + index * 0.4) * orbit * 14 * depth;
      }
      if (wrap) {
        if (form === 'ripple') {
          const ang = Math.atan2(y, x);
          ry += Math.cos(ang) * wSlope;
          rx += -Math.sin(ang) * wSlope;
        } else if (waveHoriz) {
          ry += wSlope;
        } else {
          rx += -wSlope;
        }
        bend = clamp(wVal * depth * 1.4, -0.35, 0.35);
      }
    }
  }

  // Optional Tilt animation
  if (v.tiltEnabled === 'on') {
    const reachMul = pick(v.tiltReach, 'step') === 'cycle' ? tNorm : tiltProg;
    const tPulse = Math.sin(reachMul * Math.PI);
    rx += num(v.tiltX, 90) * DEG * tPulse;
    ry += num(v.tiltY, 90) * DEG * tPulse;
    rz += num(v.tiltZ, 0) * DEG * tPulse;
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

  // Backface hide when Organic + Backface=Hide
  let alpha = 1;
  if (isOrganic && pick(v.backface, 'show') === 'hide') {
    const facing = Math.cos(rx) * Math.cos(ry);
    if (facing < -0.05) alpha = 0;
  }

  const fadeAmt = clamp(num(v.fade, 0) / 100, 0, 1);
  const distNorm = clamp(Math.hypot(x, y) / Math.max(1, ctx.height * 0.85), 0, 1);
  const dim = fadeAmt * distNorm;

  return {
    x,
    y,
    z,
    rx,
    ry,
    rz,
    scale: (sizePx * magBoost) / BASE,
    bend,
    alpha,
    dim,
    depth: z,
  };
}

const perspectiveBase: Template = {
  meta: {
    id: 'perspective-01',
    name: 'Perspective 01',
    group: 'Frames',
    engine: 'webgl',
    isNew: true,
    cardAspect: 1,
    repeatAssets: true,
    defaultEasing: SMOOTH,
  },

  controls: [
    // Cards
    { key: 'cardSize', label: 'Size', type: 'slider', min: 80, max: 1600, step: 1, default: 505, unit: 'px', section: 'Layout' },
    { key: 'count', label: 'Count', type: 'slider', min: 2, max: 36, step: 1, default: 18, section: 'Layout' },
    { key: 'cornerRadius', label: 'Corner', type: 'slider', min: 0, max: 100, step: 1, default: 0, unit: '%', section: 'Finish' },
    { key: 'shape', label: 'Shape', type: 'toggle', options: ['normal', 'squircle'], optionLabels: { normal: 'Normal', squircle: 'Squircle' }, default: 'squircle', section: 'Finish' },

    // Distribution
    { key: 'axis', label: 'Axis', type: 'toggle', options: ['vertical', 'horizontal'], optionLabels: { vertical: 'Vertical', horizontal: 'Horizontal' }, default: 'vertical', section: 'Layout' },
    { key: 'fill', label: 'Fill', type: 'toggle', options: ['yes', 'no'], optionLabels: { yes: 'Yes', no: 'No' }, default: 'yes', section: 'Layout' },
    { key: 'gap', label: 'Gap', type: 'slider', min: 0, max: 400, step: 1, default: 62, unit: 'px', section: 'Layout' },
    { key: 'lanes', label: 'Columns / Rows', type: 'slider', min: 1, max: 30, step: 1, default: 9, section: 'Layout' },
    { key: 'symmetry', label: 'Symmetry', type: 'slider', min: 0, max: 100, step: 1, default: 0, unit: '%', section: 'Layout' },
    { key: 'fade', label: 'Fade', type: 'slider', min: 0, max: 100, step: 1, default: 0, unit: '%', section: 'Depth' },
    { key: 'rotX', label: 'Rotate X', type: 'slider', min: -180, max: 180, step: 1, default: -38, unit: '°', section: 'Depth' },
    { key: 'rotY', label: 'Rotate Y', type: 'slider', min: -180, max: 180, step: 1, default: -19, unit: '°', section: 'Depth' },
    { key: 'rotZ', label: 'Rotate Z', type: 'slider', min: -180, max: 180, step: 1, default: 17, unit: '°', section: 'Depth' },

    // Displacement (MOVO Organic Mode)
    { key: 'dispMode', label: 'Displacement', type: 'toggle', options: ['normal', 'organic'], optionLabels: { normal: 'Normal', organic: 'Organic' }, default: 'normal', section: 'Depth' },
    { key: 'dispStyle', label: 'Style', type: 'toggle', options: ['wave', 'globe'], optionLabels: { wave: 'Wave', globe: 'Globe' }, default: 'wave', section: 'Depth', visibleWhen: { key: 'dispMode', equals: 'organic' } },
    { key: 'surface', label: 'Surface', type: 'toggle', options: ['flat', 'wrap'], optionLabels: { flat: 'Flat', wrap: 'Wrap' }, default: 'wrap', section: 'Depth', visibleWhen: { key: 'dispMode', equals: 'organic' } },
    { key: 'backface', label: 'Backface', type: 'toggle', options: ['show', 'hide'], optionLabels: { show: 'Show', hide: 'Hide' }, default: 'show', section: 'Depth', visibleWhen: { key: 'dispMode', equals: 'organic' } },
    { key: 'waveForm', label: 'Form', type: 'toggle', options: ['wave', 'ripple'], optionLabels: { wave: 'Wave', ripple: 'Ripple' }, default: 'ripple', section: 'Depth', visibleWhen: { key: 'dispStyle', equals: 'wave' } },
    { key: 'waveDir', label: 'Wave Direction', type: 'toggle', options: ['horizontal', 'vertical'], optionLabels: { horizontal: 'Horizontal', vertical: 'Vertical' }, default: 'horizontal', section: 'Depth', visibleWhen: { key: 'waveForm', equals: 'wave' } },
    { key: 'waveDepth', label: 'Depth', type: 'slider', min: 0, max: 0.3, step: 0.005, default: 0.05, precision: 3, section: 'Depth', visibleWhen: { key: 'dispStyle', equals: 'wave' } },
    { key: 'frequency', label: 'Frequency', type: 'slider', min: 0.2, max: 4, step: 0.1, default: 1, precision: 1, section: 'Depth', visibleWhen: { key: 'dispStyle', equals: 'wave' } },
    { key: 'waveSpeed', label: 'Wave Speed', type: 'slider', min: 0, max: 3, step: 0.05, default: 0.75, unit: '×', precision: 2, section: 'Depth', visibleWhen: { key: 'dispStyle', equals: 'wave' } },
    { key: 'orbit', label: 'Orbit', type: 'slider', min: 0, max: 100, step: 1, default: 100, section: 'Depth', visibleWhen: { key: 'dispStyle', equals: 'wave' } },
    { key: 'curvature', label: 'Curvature', type: 'slider', min: -100, max: 100, step: 1, default: 20, section: 'Depth', visibleWhen: { key: 'dispStyle', equals: 'globe' } },
    { key: 'radius', label: 'Radius', type: 'slider', min: 200, max: 1600, step: 10, default: 400, unit: 'px', section: 'Depth', visibleWhen: { key: 'dispStyle', equals: 'globe' } },

    // Camera
    { key: 'zoom', label: 'Zoom', type: 'slider', min: 50, max: 300, step: 0.5, default: 102.5, unit: '%', precision: 1, section: 'Depth' },
    { key: 'perspective', label: 'Perspective', type: 'slider', min: 0, max: 2000, step: 1, default: 164, section: 'Depth' },

    // Motion
    { key: 'movement', label: 'Movement', type: 'pills', options: ['continuous', 'steps', 'cycle', 'random'], default: 'continuous', section: 'Motion' },
    { key: 'alternate', label: 'Alternate', type: 'toggle', options: ['off', 'on'], default: 'on', section: 'Motion' },
    { key: 'direction', label: 'Direction', type: 'toggle', options: ['forward', 'reverse'], default: 'forward', section: 'Motion' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 3, step: 0.1, default: 2, precision: 1, section: 'Motion' },
    { key: 'steps', label: 'Steps', type: 'slider', min: 1, max: 24, step: 1, default: 6, section: 'Motion' },
    { key: 'pause', label: 'Pause', type: 'slider', min: 0, max: 3, step: 0.05, default: 0, unit: 's', precision: 2, section: 'Motion', advanced: true },
    { key: 'magnify', label: 'Magnify', type: 'slider', min: 100, max: 150, step: 1, default: 150, unit: '%', section: 'Motion', visibleWhen: { key: 'movement', equals: 'random' } },
    { key: 'randomMode', label: 'Mode', type: 'toggle', options: ['pull', 'push'], optionLabels: { pull: 'Pull', push: 'Push' }, default: 'pull', section: 'Motion', visibleWhen: { key: 'movement', equals: 'random' } },
    { key: 'tiltEnabled', label: 'Tilt', type: 'toggle', options: ['off', 'on'], default: 'off', section: 'Motion', advanced: true },
    { key: 'tiltX', label: 'Tilt X', type: 'slider', min: -360, max: 360, step: 1, default: 90, unit: '°', section: 'Motion', visibleWhen: { key: 'tiltEnabled', equals: 'on' } },
    { key: 'tiltY', label: 'Tilt Y', type: 'slider', min: -360, max: 360, step: 1, default: 90, unit: '°', section: 'Motion', visibleWhen: { key: 'tiltEnabled', equals: 'on' } },
    { key: 'tiltZ', label: 'Tilt Z', type: 'slider', min: -360, max: 360, step: 1, default: 0, unit: '°', section: 'Motion', visibleWhen: { key: 'tiltEnabled', equals: 'on' } },
    { key: 'tiltReach', label: 'Reach', type: 'toggle', options: ['step', 'cycle'], optionLabels: { step: 'Step', cycle: 'Cycle' }, default: 'step', section: 'Motion', visibleWhen: { key: 'tiltEnabled', equals: 'on' } },
    { key: 'stagger', label: 'Stagger', type: 'slider', min: 0, max: 0.5, step: 0.01, default: 0.1, unit: 's', precision: 2, section: 'Motion', advanced: true },
    { key: 'staggerOrder', label: 'Stagger Order', type: 'toggle', options: ['forward', 'reverse'], default: 'forward', section: 'Motion', advanced: true },
  ],

  camera: (v): CameraPose => {
    const persp = clamp(num(v.perspective, 164), 0, 2000);
    const fov = 16 + (persp / 2000) * 62;
    const zoom = clamp(num(v.zoom, 102.5), 50, 300);
    return { fov, distance: 100 / zoom };
  },

  transform3d: (frame, index, count, v, ctx): LayerTransform3D => {
    const p = framesPose(frame, index, count, v, ctx);
    const q = mulQuat(eulerQuat(0, 0, p.rz), mulQuat(eulerQuat(0, p.ry, 0), eulerQuat(p.rx, 0, 0)));
    return {
      x: p.x,
      y: p.y,
      z: p.z,
      quaternion: q,
      scale: p.scale,
      bend: p.bend,
      alpha: p.alpha,
      dim: p.dim,
      shadowStrength: v.shadow === 'on' ? 1 : 0,
    };
  },

  transform: (frame, index, count, v, ctx): LayerTransform => {
    const p = framesPose(frame, index, count, v, ctx);
    return { x: p.x, y: p.y, scale: p.scale, rotation: p.rz, alpha: p.alpha, dim: p.dim, depth: p.depth };
  },
};

const ORGANIC_GLOBE = {
  dispMode: 'organic', dispStyle: 'globe', surface: 'wrap', backface: 'show',
  curvature: 20, radius: 400, cardSize: 251, count: 36, cornerRadius: 25,
  axis: 'horizontal', gap: 26, lanes: 24, symmetry: 50,
  rotX: -5, rotY: 10, rotZ: 30, zoom: 175, perspective: 2000,
  movement: 'random', steps: 6, magnify: 150, randomMode: 'pull', stagger: 0.1,
};

const ORGANIC_WAVE = {
  dispMode: 'organic', dispStyle: 'wave', surface: 'wrap', backface: 'show',
  waveForm: 'ripple', waveDepth: 0.05, frequency: 1, waveSpeed: 0.75, orbit: 100,
  cardSize: 249, count: 36, cornerRadius: 25,
  axis: 'horizontal', gap: 23, lanes: 24, symmetry: 50,
  rotX: -30, rotY: 27, rotZ: 30, zoom: 189, perspective: 0,
  movement: 'random', steps: 6, magnify: 150, randomMode: 'pull', stagger: 0.1,
};

export const movoFramesVariants: Template[] = [
  // Frames — Perspective (01–05)
  perspectiveBase,
  variant(perspectiveBase, 'perspective-02', 'Perspective 02', {
    cardSize: 499, gap: 10, rotX: -60, rotY: 0, rotZ: 0, zoom: 100, perspective: 103,
  }, SMOOTH),
  variant(perspectiveBase, 'perspective-03', 'Perspective 03', {
    cardSize: 219, cornerRadius: 15, gap: 10, lanes: 10, rotX: 50, rotY: -35, rotZ: -24, zoom: 100, perspective: 97,
    movement: 'cycle', alternate: 'off', speed: 0, stagger: 0.1,
  }, SMOOTH),
  variant(perspectiveBase, 'perspective-04', 'Perspective 04', {
    cardSize: 216, cornerRadius: 15, gap: 10, lanes: 10, rotX: -52, rotY: 19, rotZ: 56, zoom: 184.5, perspective: 102,
    movement: 'random', steps: 6, magnify: 150, randomMode: 'pull', stagger: 0.1,
  }, SMOOTH),
  variant(perspectiveBase, 'perspective-05', 'Perspective 05', {
    cardSize: 155, count: 36, cornerRadius: 24, axis: 'horizontal', gap: 25, lanes: 30, rotX: 0, rotY: 0, rotZ: 0,
    zoom: 125, perspective: 1253, movement: 'random', steps: 6, magnify: 150, randomMode: 'push',
    tiltEnabled: 'on', tiltX: 90, tiltY: 90, tiltZ: 0, tiltReach: 'step', stagger: 0.1,
  }, SMOOTH),

  // Frames — Organic (01–13)
  variant(perspectiveBase, 'organic-01', 'Organic 01', ORGANIC_GLOBE, SMOOTH),
  variant(perspectiveBase, 'organic-02', 'Organic 02', {
    ...ORGANIC_GLOBE, cardSize: 252, gap: 24, rotX: -1, rotY: 8, rotZ: 30, curvature: 39, zoom: 69.5, perspective: 0,
  }, SMOOTH),
  variant(perspectiveBase, 'organic-03', 'Organic 03', {
    ...ORGANIC_GLOBE, cardSize: 253, gap: 27, rotX: 1, rotY: 5, rotZ: 30, curvature: 39, zoom: 50, perspective: 0,
    movement: 'steps', direction: 'forward', steps: 6,
  }, SMOOTH),
  variant(perspectiveBase, 'organic-04', 'Organic 04', ORGANIC_WAVE, SMOOTH),
  variant(perspectiveBase, 'organic-05', 'Organic 05', {
    ...ORGANIC_WAVE, cardSize: 248, gap: 28, rotX: 0, rotY: 0, rotZ: 0,
  }, SMOOTH),
  variant(perspectiveBase, 'organic-06', 'Organic 06', {
    ...ORGANIC_WAVE, cardSize: 254, gap: 22, rotX: 0, rotY: 0, rotZ: 0, waveDepth: 0.105,
    movement: 'steps', direction: 'forward', steps: 6,
  }, SMOOTH),
  variant(perspectiveBase, 'organic-07', 'Organic 07', {
    ...ORGANIC_WAVE, cardSize: 81, gap: 24, rotX: 0, rotY: 0, rotZ: 0, waveDepth: 0.105,
    movement: 'random', magnify: 100, randomMode: 'pull',
  }, SMOOTH),
  variant(perspectiveBase, 'organic-08', 'Organic 08', {
    ...ORGANIC_WAVE, cardSize: 83, gap: 27, rotX: -60, rotY: 15, rotZ: 60, waveDepth: 0.075, waveSpeed: 0.5,
    movement: 'random', magnify: 100,
  }, SMOOTH),
  variant(perspectiveBase, 'organic-09', 'Organic 09', {
    ...ORGANIC_WAVE, cardSize: 82, gap: 23, rotX: -60, rotY: 15, rotZ: 60, waveDepth: 0.075, waveSpeed: 0.5,
    surface: 'flat', waveForm: 'wave', waveDir: 'vertical', movement: 'random', magnify: 100,
  }, SMOOTH),
  variant(perspectiveBase, 'organic-10', 'Organic 10', {
    ...ORGANIC_GLOBE, cardSize: 80, gap: 26, rotX: 0, rotY: 30, rotZ: 0, curvature: -100, zoom: 96.5, perspective: 403,
    movement: 'random', magnify: 100,
  }, SMOOTH),
  variant(perspectiveBase, 'organic-11', 'Organic 11', {
    ...ORGANIC_WAVE, backface: 'hide', waveDepth: 0.105, orbit: 0, cardSize: 152, count: 18, cornerRadius: 0,
    axis: 'vertical', lanes: 9, gap: 11, symmetry: 0, rotX: 0, rotY: 0, rotZ: 0, zoom: 102.5, perspective: 168,
    movement: 'continuous', alternate: 'on', speed: 0,
  }, LINEAR),
  variant(perspectiveBase, 'organic-12', 'Organic 12', {
    ...ORGANIC_WAVE, backface: 'hide', waveForm: 'wave', waveDir: 'horizontal', waveDepth: 0.105, orbit: 0,
    cardSize: 149, count: 18, cornerRadius: 0, axis: 'vertical', lanes: 9, gap: 9, symmetry: 0,
    rotX: 0, rotY: 0, rotZ: 0, zoom: 102.5, perspective: 168, movement: 'continuous', alternate: 'on', speed: 0,
  }, LINEAR),
  variant(perspectiveBase, 'organic-13', 'Organic 13', {
    ...ORGANIC_WAVE, surface: 'flat', backface: 'hide', orbit: 0, cardSize: 154, count: 36, cornerRadius: 24,
    axis: 'horizontal', lanes: 30, gap: 25, symmetry: 0, rotX: 0, rotY: 0, rotZ: 0, zoom: 125, perspective: 1247,
    movement: 'random', steps: 6, magnify: 150, randomMode: 'push',
    tiltEnabled: 'on', tiltX: 90, tiltY: 90, tiltZ: 0, tiltReach: 'step', stagger: 0.1,
  }, SMOOTH),
];
