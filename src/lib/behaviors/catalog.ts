import type { BehaviorCategory, BehaviorDef, BehaviorInstance } from './types';
import { EXTRA_BEHAVIOR_DEFS } from './extraBehaviors';

let behaviorInstanceSeq = 0;

export const BEHAVIOR_CATALOG: BehaviorDef[] = [
  // ---- MOTION ----
  {
    id: 'rotate',
    label: 'Rotate / Spin',
    category: 'motion',
    description: 'Continuous 3D rotation around X, Y, and Z axes.',
    appliesTo: 'all',
    params: [
      { key: 'speedX', label: 'Speed X', type: 'slider', min: -360, max: 360, step: 1, default: 0, unit: '°' },
      { key: 'speedY', label: 'Speed Y', type: 'slider', min: -360, max: 360, step: 1, default: 45, unit: '°' },
      { key: 'speedZ', label: 'Speed Z', type: 'slider', min: -360, max: 360, step: 1, default: 0, unit: '°' },
      { key: 'stagger', label: 'Stagger', type: 'slider', min: 0, max: 2, step: 0.05, default: 0, unit: 's' },
    ],
  },
  {
    id: 'pendulum',
    label: 'Pendulum / Oscillate',
    category: 'motion',
    description: 'Smooth back-and-forth rhythmic tilt or swing.',
    appliesTo: 'all',
    params: [
      { key: 'axis', label: 'Axis', type: 'pills', options: ['x', 'y', 'z'], optionLabels: { x: 'X', y: 'Y', z: 'Z' }, default: 'y' },
      { key: 'angle', label: 'Angle', type: 'slider', min: 0, max: 180, step: 1, default: 24, unit: '°' },
      { key: 'frequency', label: 'Frequency', type: 'slider', min: 0.1, max: 4, step: 0.05, default: 0.8 },
      { key: 'stagger', label: 'Stagger', type: 'slider', min: 0, max: 2, step: 0.05, default: 0.35 },
    ],
  },
  {
    id: 'lookAt',
    label: 'Look At Camera',
    category: 'motion',
    description: 'Counter-rotates the object so it always faces the camera.',
    appliesTo: 'all',
    params: [
      { key: 'strength', label: 'Strength', type: 'slider', min: 0, max: 100, step: 1, default: 100, unit: '%' },
    ],
  },
  {
    id: 'drift',
    label: 'Drift / Infinite Scroll',
    category: 'motion',
    description: 'Seamless directional flow with automatic wrap.',
    appliesTo: 'all',
    params: [
      { key: 'direction', label: 'Direction', type: 'select', options: ['left', 'right', 'up', 'down', 'z-forward'], optionLabels: { left: 'Left', right: 'Right', up: 'Up', down: 'Down', 'z-forward': 'Zoom Forward (Z)' }, default: 'left' },
      { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 600, step: 5, default: 120, unit: 'px' },
    ],
  },
  {
    id: 'wave',
    label: 'Wave / Ripple',
    category: 'motion',
    description: 'Propagates a sine wave across X, Y, Z, or Scale.',
    appliesTo: 'all',
    params: [
      { key: 'axis', label: 'Axis', type: 'pills', options: ['x', 'y', 'z', 'scale'], optionLabels: { x: 'X', y: 'Y', z: 'Z', scale: 'Scale' }, default: 'y' },
      { key: 'amplitude', label: 'Amplitude', type: 'slider', min: 0, max: 200, step: 1, default: 40 },
      { key: 'frequency', label: 'Frequency', type: 'slider', min: 0.1, max: 5, step: 0.05, default: 1.2 },
      { key: 'stagger', label: 'Stagger', type: 'slider', min: 0, max: 3, step: 0.05, default: 0.55 },
    ],
  },
  {
    id: 'float',
    label: 'Float / Weightless',
    category: 'motion',
    description: 'Organic ambient 3D bobbing and gentle micro-tilt.',
    appliesTo: 'all',
    params: [
      { key: 'amplitude', label: 'Amplitude', type: 'slider', min: 0, max: 120, step: 1, default: 18, unit: 'px' },
      { key: 'speed', label: 'Speed', type: 'slider', min: 0.1, max: 4, step: 0.05, default: 0.9 },
      { key: 'tilt', label: 'Micro-Tilt', type: 'slider', min: 0, max: 30, step: 1, default: 6, unit: '°' },
    ],
  },
  {
    id: 'orbit',
    label: 'Orbit 3D',
    category: 'motion',
    description: 'Revolves objects in a 3D ring around the stage or centerpiece.',
    appliesTo: 'all',
    params: [
      { key: 'radius', label: 'Radius', type: 'slider', min: 40, max: 800, step: 5, default: 220, unit: 'px' },
      { key: 'speed', label: 'Speed', type: 'slider', min: -2, max: 2, step: 0.05, default: 0.45 },
      { key: 'tilt', label: 'Plane Tilt', type: 'slider', min: -75, max: 75, step: 1, default: 18, unit: '°' },
    ],
  },
  {
    id: 'spring',
    label: 'Spring / Elastic Settle',
    category: 'motion',
    description: 'Physics overshoot and staggered follow-through bounce.',
    appliesTo: 'all',
    params: [
      { key: 'bounce', label: 'Bounce', type: 'slider', min: 0, max: 0.95, step: 0.05, default: 0.45 },
      { key: 'amount', label: 'Amount', type: 'slider', min: 0, max: 0.6, step: 0.02, default: 0.18 },
      { key: 'stagger', label: 'Stagger', type: 'slider', min: 0, max: 0.5, step: 0.02, default: 0.08, unit: 's' },
    ],
  },

  // ---- DEPTH ----
  {
    id: 'parallaxDepth',
    label: 'Parallax Depth Sway',
    category: 'depth',
    description: 'Shifts objects proportionally to their Z-depth for multi-plane parallax.',
    appliesTo: 'all',
    params: [
      { key: 'strength', label: 'Strength', type: 'slider', min: 0, max: 3, step: 0.05, default: 1 },
      { key: 'swayAmount', label: 'Sway', type: 'slider', min: 0, max: 200, step: 2, default: 45, unit: 'px' },
      { key: 'swaySpeed', label: 'Speed', type: 'slider', min: 0.05, max: 2, step: 0.05, default: 0.4 },
    ],
  },
  {
    id: 'depthFade',
    label: 'Atmospheric Depth Fade',
    category: 'depth',
    description: 'Subtly dims distant objects into the background as Z recedes.',
    appliesTo: 'all',
    params: [
      { key: 'startZ', label: 'Start Z', type: 'slider', min: -800, max: 200, step: 10, default: -120, unit: 'px' },
      { key: 'endZ', label: 'End Z', type: 'slider', min: -2000, max: -100, step: 20, default: -900, unit: 'px' },
      { key: 'amount', label: 'Max Dim', type: 'slider', min: 0, max: 100, step: 1, default: 75, unit: '%' },
    ],
  },

  // ---- DEFORM ----
  {
    id: 'deformBend',
    label: 'Bend & Page Curl',
    category: 'deform',
    description: 'Cylindrical sag or curled edge deformation.',
    appliesTo: ['card-array', 'media'],
    params: [
      { key: 'bend', label: 'Bend', type: 'slider', min: -0.45, max: 0.45, step: 0.01, default: 0.15 },
      { key: 'curl', label: 'Curl', type: 'slider', min: -180, max: 180, step: 2, default: 0, unit: '°' },
    ],
  },
  ...EXTRA_BEHAVIOR_DEFS,
];

const BEHAVIOR_MAP = new Map<string, BehaviorDef>(BEHAVIOR_CATALOG.map((b) => [b.id, b]));

export function getBehaviorDef(id: string): BehaviorDef | undefined {
  return BEHAVIOR_MAP.get(id);
}

export function searchBehaviors(query: string, category?: BehaviorCategory): BehaviorDef[] {
  const q = query.trim().toLowerCase();
  return BEHAVIOR_CATALOG.filter((b) => {
    if (category && b.category !== category) return false;
    if (!q) return true;
    return (
      b.label.toLowerCase().includes(q) ||
      b.description.toLowerCase().includes(q) ||
      b.category.toLowerCase().includes(q)
    );
  });
}

export function createBehaviorInstance(
  behaviorId: string,
  initialValues?: Record<string, any>,
): BehaviorInstance {
  const def = BEHAVIOR_MAP.get(behaviorId);
  const defaults: Record<string, any> = {};
  if (def) {
    for (const p of def.params) defaults[p.key] = p.default;
  }
  behaviorInstanceSeq += 1;
  const uid = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID().slice(0, 8)
    : `${Date.now().toString(36)}_${behaviorInstanceSeq.toString(36)}`;
  return {
    instanceId: `beh_${uid}`,
    behaviorId,
    enabled: true,
    values: { ...defaults, ...(initialValues ?? {}) },
  };
}
