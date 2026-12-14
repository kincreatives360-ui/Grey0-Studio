import type { Template } from '@/lib/types';
import { clamp, loopCycles } from '@/lib/motion';
import {
  quaternionFromEuler, tiltNormalCanvas, tiltPointCanvas, wrapEnvelope, depthDim,
  type Quaternion,
} from '@/lib/tilt3d';
import { variant } from './variant';

const BASE = 340;
// The helix crosses its complete vertical span in one phase unit. Keep that
// traversal cinematic instead of interpreting Speed as full spans per second.
const HELIX_RATE = 0.2;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// Spiral — the camera corkscrews through a helix of cards (DNA / spiral
// staircase): continuous rotation around the axis plus looping vertical travel.
const spiral: Template = {
  meta: {
    id: 'spiral-01',
    name: 'Helix 01',
    group: 'Helix & Spiral',
    engine: 'webgl',
    cardAspect: 3 / 4,
    repeatAssets: true,
    defaultEasing: { id: 'linear' },
  },

  controls: [
    { key: 'direction',    label: 'Direction',     type: 'pills',  options: ['forward','reverse'], default: 'forward', section: 'Motion' },
    { key: 'count',        label: 'Count',         type: 'slider', min: 8, max: 120, step: 1,   default: 40, section: 'Layout' },
    { key: 'radius',       label: 'Radius',        type: 'slider', min: 80, max: 1000, step: 5, default: 300, section: 'Layout' },
    { key: 'turns',        label: 'Turns',         type: 'slider', min: 0.5, max: 10, step: 0.5, default: 3, section: 'Layout' },
    { key: 'pitch',        label: 'Pitch',         type: 'slider', min: 5, max: 200, step: 1,  default: 40, section: 'Layout',
      description: 'Vertical rise per card slot.' },
    { key: 'cardSize',     label: 'Plane Size',    type: 'slider', min: 20, max: 400, step: 5,  default: 110, section: 'Layout' },
    { key: 'surface',      label: 'Surface',       type: 'pills',  options: ['flat', 'cylinder'], default: 'cylinder', section: 'Depth',
      description: 'Cylindrical wrapping curves each card mesh to conform to the helix cylinder path.' },
    { key: 'meshBend',     label: 'Mesh Bend',     type: 'slider', min: -100, max: 100, step: 5, default: 100, unit: '%', section: 'Depth',
      description: 'Curvature along the cylinder helix contour (-100% to +100%).' },
    { key: 'facing',       label: 'Facing',        type: 'pills',  options: ['surface', 'camera', 'tangent'], default: 'surface', section: 'Depth',
      description: 'surface turns cards outward; camera billboards; tangent conforms cards along the motion curve.' },
    { key: 'taper',        label: 'Taper',         type: 'slider', min: -90, max: 90, step: 5,  default: 0, unit: '%', section: 'Depth',
      description: 'Conical spiral taper from bottom to top.' },
    { key: 'pitchCompression', label: 'Pitch Shape', type: 'slider', min: 0.2, max: 3.0, step: 0.1, default: 1.0, precision: 1, section: 'Layout',
      description: 'Compresses or expands card density along the vertical travel.' },
    { key: 'tilt',         label: 'Axis Tilt',     type: 'slider', min: -45, max: 45, step: 1,  default: 0, unit: '°', section: 'Depth',
      description: 'Tips the central cylinder axis in 3D space.' },
    { key: 'focusMagnify', label: 'Focus Zoom',    type: 'slider', min: 1.0, max: 2.5, step: 0.05, default: 1.0, unit: '×', precision: 2, section: 'Depth',
      description: 'Magnifies front-most cards closest to viewer.' },
    { key: 'fade',         label: 'Back Fade',     type: 'slider', min: 0, max: 100, step: 5,   default: 45, unit: '%', section: 'Depth' },
    { key: 'perspective',  label: 'Perspective', type: 'slider', min: 10, max: 120, step: 2,   default: 30, unit: '%', section: 'Depth' },
    { key: 'cornerRadius', label: 'Corner Radius', type: 'slider', min: 0, max: 100, step: 1,  default: 12, section: 'Finish' },
    { key: 'thickness',    label: 'Thickness',     type: 'slider', min: 0, max: 24, step: 1,   default: 4, unit: 'px', section: 'Finish', advanced: true },
    { key: 'shadow',       label: 'Shadow',        type: 'toggle', options: ['off', 'on'],      default: 'off', section: 'Finish' },
    { key: 'speed',        label: 'Speed',         type: 'slider', min: 0, max: 3, step: 0.05, default: 0.2, unit: '×', precision: 2, section: 'Motion',
      description: 'Helix motion multiplier. Low values select the slowest seamless traversal supported by the clip.' },
    { key: 'offset',       label: 'Offset',        type: 'xypad',                              default: { x: 0, y: 0 }, section: 'Layout' },
  ],

  camera: (v) => ({
    fov: 25 + clamp(v.perspective ?? 30, 10, 100) * 0.5,
  }),

  transform3d: (frame, index, count, v, ctx) => {
    const dir = v.direction === 'reverse' ? -1 : 1;
    const t = (frame / ctx.totalFrames) * loopCycles(v.speed * HELIX_RATE, ctx.duration) * dir;
    const span = count * v.pitch;
    const raw = index * v.pitch - t * span;
    const wrappedY = (((raw % span) + span) % span) - span / 2;
    const u = (wrappedY + span / 2) / span; // 0 to 1 along vertical travel

    const pitchFactor = v.pitchCompression ?? 1.0;
    const centeredU = u - 0.5;
    const shapedU = pitchFactor === 1.0
      ? centeredU
      : Math.sign(centeredU) * Math.pow(Math.abs(centeredU) * 2, pitchFactor) * 0.5;
    const y = -shapedU * span;

    const tFactor = 1 + (clamp(v.taper ?? 0, -90, 90) / 200) * (2 * u - 1);
    const radius = Math.max(1, v.radius * tFactor);

    // Angle around the helix axis
    const a = index * (Math.PI * 2 * v.turns / count) + t * Math.PI * 2;
    const localX = Math.sin(a) * radius;
    const localZ = Math.cos(a) * radius;

    const rig = { pitch: v.tilt ?? 0 };
    const p = tiltPointCanvas({ x: localX, y, z: localZ }, rig);
    const n = tiltNormalCanvas({ x: Math.sin(a), y: 0, z: Math.cos(a) }, rig);

    let quat: Quaternion;
    const facing = v.facing ?? 'surface';
    if (facing === 'surface') {
      quat = quaternionFromEuler(-Math.asin(clamp(n.y, -1, 1)), Math.atan2(n.x, n.z), 0);
    } else if (facing === 'tangent') {
      const tangent = { x: -n.z, y: 0, z: n.x };
      quat = quaternionFromEuler(0, Math.atan2(tangent.x, tangent.z), 0);
    } else {
      quat = quaternionFromEuler(0, 0, 0); // billboard
    }

    const depthN = clamp((p.z / Math.max(1, radius) + 1) / 2, 0, 1);
    const focusBoost = 1 + ((v.focusMagnify ?? 1.0) - 1.0) * Math.pow(depthN, 2);
    const scale = (v.cardSize / BASE) * focusBoost;

    // Mesh bend calculation along cylinder path
    const cardAngle = Math.min(Math.PI * 0.9, v.cardSize / Math.max(1, radius));
    const cardSag = clamp((radius * (1 - Math.cos(cardAngle / 2))) / Math.max(1, v.cardSize), 0, 0.45);
    const isCylinder = (v.surface ?? 'cylinder') === 'cylinder';
    const bendPct = (v.meshBend ?? 100) / 100;
    const bend = (isCylinder || (v.meshBend !== undefined && v.meshBend !== 0 && v.surface !== 'flat'))
      ? -cardSag * bendPct
      : 0;

    const fadeAmt = v.fade ?? 45;
    const alpha = lerp(1 - fadeAmt / 100, 1, depthN) * wrapEnvelope(u, 0.08);

    return {
      x: p.x + v.offset.x,
      y: p.y + v.offset.y,
      z: p.z,
      quaternion: quat,
      scale,
      alpha,
      dim: depthDim(p.z / Math.max(1, radius), fadeAmt),
      bend,
      thickness: v.thickness ?? 4,
      shadowStrength: v.shadow === 'on' ? 1 : 0,
    };
  },

  transform: (frame, index, count, v, ctx) => {
    const dir = v.direction === 'reverse' ? -1 : 1;
    // Keep complete cycles so the vertical wrap and rotation return to the same
    // pose at the seam. HELIX_RATE makes the old 0.50 setting resolve to one
    // traversal per default clip instead of four.
    const t = (frame / ctx.totalFrames) * loopCycles(v.speed * HELIX_RATE, ctx.duration) * dir;
    const sizeFactor = v.cardSize / BASE;

    const span = count * v.pitch;
    const raw = index * v.pitch - t * span;
    const wrappedY = (((raw % span) + span) % span) - span / 2;
    const u = (wrappedY + span / 2) / span;

    const pitchFactor = v.pitchCompression ?? 1.0;
    const centeredU = u - 0.5;
    const shapedU = pitchFactor === 1.0
      ? centeredU
      : Math.sign(centeredU) * Math.pow(Math.abs(centeredU) * 2, pitchFactor) * 0.5;
    const y = -shapedU * span + v.offset.y;

    const tFactor = 1 + (clamp(v.taper ?? 0, -90, 90) / 200) * (2 * u - 1);
    const radius = Math.max(1, v.radius * tFactor);

    // Angle around the helix axis.
    const a = index * (Math.PI * 2 * v.turns / count) + t * Math.PI * 2;
    const x = Math.sin(a) * radius + v.offset.x;
    const depthN = (Math.cos(a) + 1) / 2; // 1 = front, 0 = back

    const focusBoost = 1 + ((v.focusMagnify ?? 1.0) - 1.0) * Math.pow(depthN, 2);
    const scale = sizeFactor * lerp(0.4, 1.15, depthN) * focusBoost;
    // Fade with depth, and taper at the top/bottom ends of the travel.
    const fadeAmt = v.fade ?? 45;
    const alpha = lerp(1 - fadeAmt / 100, 1, depthN) * wrapEnvelope(u, 0.08);

    return {
      x,
      y,
      scale,
      rotation: 0,
      alpha,
      depth: depthN,
    };
  },
};

export const spiralVariants: Template[] = [
  spiral, // Spiral 01 — classic staircase
  variant(spiral, 'spiral-02', 'Helix 02', {
    turns: 5, radius: 200, pitch: 30, speed: 0.18,
  }),
  variant(spiral, 'spiral-03', 'Helix 03', {
    turns: 2, radius: 480, pitch: 70, count: 30, speed: 0.14,
  }),
  variant(spiral, 'spiral-04', 'Helix 04', {
    turns: 6, radius: 140, pitch: 20, count: 60, cardSize: 80, speed: 0.16,
  }),
];
