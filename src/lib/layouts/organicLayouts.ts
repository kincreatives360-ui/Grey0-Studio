import { neutralPose, type LayoutDef } from './types';

const DEG = Math.PI / 180;
const num = (v: unknown, fb = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);

export const stackLayout: LayoutDef = {
  id: 'stack',
  label: 'Stack / Depth Deck',
  group: 'Organic & Path',
  description: 'Layered 3D card deck with Z-spacing, cascade offset, and fan angle.',
  controls: [
    { key: 'zGap', label: 'Z Spacing', type: 'slider', min: 5, max: 180, step: 5, default: 45, unit: 'px' },
    { key: 'offsetX', label: 'Cascade X', type: 'slider', min: -120, max: 120, step: 2, default: 18, unit: 'px' },
    { key: 'offsetY', label: 'Cascade Y', type: 'slider', min: -120, max: 120, step: 2, default: -10, unit: 'px' },
    { key: 'fanAngle', label: 'Fan Twist', type: 'slider', min: -30, max: 30, step: 1, default: 4, unit: '°' },
    { key: 'cardScale', label: 'Card Size', type: 'slider', min: 0.25, max: 1.8, step: 0.05, default: 0.78 },
  ],
  evaluate: (i, count, v) => {
    const u = i - (count - 1) / 2;
    return neutralPose({
      x: u * num(v.offsetX, 18),
      y: u * num(v.offsetY, -10),
      z: -i * num(v.zGap, 45),
      rz: u * num(v.fanAngle, 4) * DEG,
      scale: num(v.cardScale, 0.78),
    });
  },
};

export const scatterLayout: LayoutDef = {
  id: 'scatter',
  label: 'Organic Cloud / Scatter',
  group: 'Organic & Path',
  description: 'Deterministic seeded 3D cloud with natural tilt.',
  controls: [
    { key: 'spreadX', label: 'Spread X', type: 'slider', min: 100, max: 1200, step: 10, default: 660, unit: 'px' },
    { key: 'spreadY', label: 'Spread Y', type: 'slider', min: 100, max: 1000, step: 10, default: 560, unit: 'px' },
    { key: 'spreadZ', label: 'Spread Z', type: 'slider', min: 0, max: 1200, step: 20, default: 480, unit: 'px' },
    { key: 'tilt', label: 'Random Tilt', type: 'slider', min: 0, max: 45, step: 1, default: 14, unit: '°' },
    { key: 'seed', label: 'Seed', type: 'slider', min: 1, max: 50, step: 1, default: 7 },
    { key: 'cardScale', label: 'Card Size', type: 'slider', min: 0.2, max: 1.5, step: 0.05, default: 0.56 },
  ],
  evaluate: (i, _count, v) => {
    const s = num(v.seed, 7) * 17.13;
    const h = (k: number) => {
      const n = Math.sin((i + 1) * k + s) * 43758.5453;
      return n - Math.floor(n) - 0.5;
    };
    const tilt = num(v.tilt, 14) * DEG;
    return neutralPose({
      x: h(12.9898) * num(v.spreadX, 660),
      y: h(78.233) * num(v.spreadY, 560),
      z: h(39.425) * num(v.spreadZ, 480),
      rx: h(51.17) * tilt,
      ry: h(93.71) * tilt,
      rz: h(27.83) * tilt,
      scale: num(v.cardScale, 0.56),
    });
  },
};

export const splineLayout: LayoutDef = {
  id: 'spline',
  label: 'Spline / Curve Path',
  group: 'Organic & Path',
  description: 'Arrange and slide cards along a Wave, S-Curve, or Figure-8 path.',
  controls: [
    { key: 'curve', label: 'Curve', type: 'select', options: ['wave', 'scurve', 'figure8'], optionLabels: { wave: 'Sine Wave', scurve: 'S-Curve', figure8: 'Figure-8 (Lissajous)' }, default: 'wave' },
    { key: 'width', label: 'Width', type: 'slider', min: 200, max: 1400, step: 20, default: 760, unit: 'px' },
    { key: 'height', label: 'Amplitude', type: 'slider', min: 60, max: 700, step: 10, default: 240, unit: 'px' },
    { key: 'flowSpeed', label: 'Flow Speed', type: 'slider', min: -1, max: 1, step: 0.05, default: 0.15 },
    { key: 'cardScale', label: 'Card Size', type: 'slider', min: 0.2, max: 1.5, step: 0.05, default: 0.58 },
  ],
  evaluate: (i, count, v, ctx) => {
    const curve = String(v.curve ?? 'wave');
    const w = num(v.width, 760);
    const h = num(v.height, 240);
    const rawU = (i / Math.max(1, count) + ctx.timeSec * num(v.flowSpeed, 0.15)) % 1;
    const u = (rawU + 1) % 1;
    const t = u * Math.PI * 2;

    if (curve === 'figure8') {
      return neutralPose({
        x: Math.sin(t) * (w * 0.45),
        y: Math.sin(t * 2) * (h * 0.55),
        z: Math.cos(t) * 180,
        ry: Math.cos(t) * 0.45,
        scale: num(v.cardScale, 0.58),
      });
    }
    if (curve === 'scurve') {
      const s = u - 0.5;
      return neutralPose({
        x: s * w,
        y: Math.sin(s * Math.PI * 2) * h,
        z: Math.cos(s * Math.PI * 2) * 140,
        rz: Math.cos(s * Math.PI * 2) * 0.22,
        scale: num(v.cardScale, 0.58),
      });
    }
    const s = u - 0.5;
    return neutralPose({
      x: s * w,
      y: Math.sin(t) * h,
      z: Math.cos(t) * 120,
      scale: num(v.cardScale, 0.58),
    });
  },
};
