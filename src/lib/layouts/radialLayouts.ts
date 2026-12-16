import { neutralPose, type LayoutDef } from './types';

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const num = (v: unknown, fb = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);

export const ringLayout: LayoutDef = {
  id: 'ring',
  label: 'Ring / Carousel 3D',
  group: 'Radial & 3D',
  description: '3D circular or elliptical ring around the center (great around a centerpiece PNG).',
  controls: [
    { key: 'radius', label: 'Radius', type: 'slider', min: 100, max: 900, step: 10, default: 360, unit: 'px' },
    { key: 'speed', label: 'Orbit Speed', type: 'slider', min: -1.5, max: 1.5, step: 0.05, default: 0.2 },
    { key: 'tilt', label: 'Plane Tilt', type: 'slider', min: -75, max: 75, step: 1, default: 12, unit: '°' },
    { key: 'ellipticity', label: 'Ellipticity', type: 'slider', min: 0.3, max: 1.6, step: 0.05, default: 1 },
    { key: 'facing', label: 'Card Facing', type: 'pills', options: ['outward', 'camera', 'tangent'], optionLabels: { outward: 'Out', camera: 'Cam', tangent: 'Tan' }, default: 'outward' },
    { key: 'cardScale', label: 'Card Size', type: 'slider', min: 0.2, max: 1.6, step: 0.05, default: 0.62 },
  ],
  evaluate: (i, count, v, ctx) => {
    const r = num(v.radius, 360);
    const ell = num(v.ellipticity, 1);
    const tilt = num(v.tilt, 12) * DEG;
    const theta = (i / Math.max(1, count)) * TAU + ctx.timeSec * num(v.speed, 0.2) * TAU;
    const x = Math.sin(theta) * r;
    const zRaw = Math.cos(theta) * r * ell;
    const y = zRaw * Math.sin(tilt);
    const z = zRaw * Math.cos(tilt);
    const facing = String(v.facing ?? 'outward');
    const ry = facing === 'camera' ? 0 : facing === 'tangent' ? theta + Math.PI / 2 : theta;

    return neutralPose({ x, y, z, ry, scale: num(v.cardScale, 0.62) });
  },
};

export const arcLayout: LayoutDef = {
  id: 'arc',
  label: 'Arc / Curved Fan',
  group: 'Radial & 3D',
  description: 'Sweeping curved arc or editorial fan.',
  controls: [
    { key: 'radius', label: 'Radius', type: 'slider', min: 150, max: 1200, step: 10, default: 520, unit: 'px' },
    { key: 'span', label: 'Arc Span', type: 'slider', min: 20, max: 240, step: 2, default: 110, unit: '°' },
    { key: 'cardScale', label: 'Card Size', type: 'slider', min: 0.2, max: 1.6, step: 0.05, default: 0.68 },
  ],
  evaluate: (i, count, v) => {
    const r = num(v.radius, 520);
    const span = num(v.span, 110) * DEG;
    const u = count > 1 ? i / (count - 1) - 0.5 : 0;
    const theta = u * span;
    return neutralPose({
      x: Math.sin(theta) * r,
      y: (1 - Math.cos(theta)) * r * 0.35,
      z: (Math.cos(theta) - 1) * r * 0.6,
      ry: -theta * 0.65,
      rz: -theta * 0.25,
      scale: num(v.cardScale, 0.68),
    });
  },
};

export const sphereLayout: LayoutDef = {
  id: 'sphere',
  label: 'Sphere / 3D Globe',
  group: 'Radial & 3D',
  description: 'Evenly distributed Fibonacci sphere of cards in 3D space.',
  controls: [
    { key: 'radius', label: 'Radius', type: 'slider', min: 120, max: 900, step: 10, default: 360, unit: 'px' },
    { key: 'spinY', label: 'Spin Y', type: 'slider', min: -1.5, max: 1.5, step: 0.05, default: 0.16 },
    { key: 'spinX', label: 'Tilt X', type: 'slider', min: -60, max: 60, step: 1, default: 10, unit: '°' },
    { key: 'cardScale', label: 'Card Size', type: 'slider', min: 0.2, max: 1.4, step: 0.05, default: 0.48 },
  ],
  evaluate: (i, count, v, ctx) => {
    const r = num(v.radius, 360);
    const golden = Math.PI * (3 - Math.sqrt(5));
    const yNorm = count > 1 ? 1 - (i / (count - 1)) * 2 : 0;
    const ringR = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
    const theta = golden * i + ctx.timeSec * num(v.spinY, 0.16) * TAU;
    const x = Math.cos(theta) * ringR * r;
    const z0 = Math.sin(theta) * ringR * r;
    const y0 = yNorm * r;
    const tilt = num(v.spinX, 10) * DEG;
    const y = y0 * Math.cos(tilt) - z0 * Math.sin(tilt);
    const z = y0 * Math.sin(tilt) + z0 * Math.cos(tilt);
    const ry = Math.atan2(x, z);
    const rx = -Math.asin(Math.max(-1, Math.min(1, y / Math.max(1, r))));

    return neutralPose({ x, y, z, rx, ry, scale: num(v.cardScale, 0.48) });
  },
};

export const helixLayout: LayoutDef = {
  id: 'helix',
  label: 'Helix / 3D Spiral',
  group: 'Radial & 3D',
  description: 'Vertical 3D DNA-style spiral staircase of cards.',
  controls: [
    { key: 'radius', label: 'Radius', type: 'slider', min: 80, max: 700, step: 10, default: 280, unit: 'px' },
    { key: 'pitch', label: 'Height Span', type: 'slider', min: 200, max: 1800, step: 20, default: 840, unit: 'px' },
    { key: 'turns', label: 'Turns', type: 'slider', min: 0.5, max: 5, step: 0.25, default: 2 },
    { key: 'speed', label: 'Spin Speed', type: 'slider', min: -1.5, max: 1.5, step: 0.05, default: 0.22 },
    { key: 'cardScale', label: 'Card Size', type: 'slider', min: 0.2, max: 1.5, step: 0.05, default: 0.56 },
  ],
  evaluate: (i, count, v, ctx) => {
    const r = num(v.radius, 280);
    const pitch = num(v.pitch, 840);
    const turns = num(v.turns, 2);
    const u = count > 1 ? i / (count - 1) - 0.5 : 0;
    const theta = u * turns * TAU + ctx.timeSec * num(v.speed, 0.22) * TAU;
    return neutralPose({
      x: Math.sin(theta) * r,
      y: u * pitch,
      z: Math.cos(theta) * r,
      ry: theta,
      scale: num(v.cardScale, 0.56),
    });
  },
};
