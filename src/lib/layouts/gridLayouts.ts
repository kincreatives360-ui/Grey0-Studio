import { clamp } from '@/lib/motion';
import { neutralPose, type LayoutDef } from './types';

const num = (v: unknown, fb = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);

export const stripLayout: LayoutDef = {
  id: 'strip',
  label: 'Linear / Strip',
  group: 'Linear & Grid',
  description: 'Clean horizontal, vertical, or diagonal row of cards.',
  controls: [
    { key: 'axis', label: 'Axis', type: 'pills', options: ['horizontal', 'vertical', 'diagonal'], optionLabels: { horizontal: 'Row', vertical: 'Column', diagonal: 'Diag' }, default: 'horizontal' },
    { key: 'gap', label: 'Spacing', type: 'slider', min: 40, max: 520, step: 5, default: 250, unit: 'px' },
    { key: 'cardScale', label: 'Card Size', type: 'slider', min: 0.2, max: 2, step: 0.05, default: 0.72 },
    { key: 'zStep', label: 'Depth Step', type: 'slider', min: -120, max: 120, step: 2, default: 0, unit: 'px' },
  ],
  evaluate: (i, count, v) => {
    const gap = num(v.gap, 250);
    const offset = i - (count - 1) / 2;
    const axis = String(v.axis ?? 'horizontal');
    return neutralPose({
      x: axis === 'vertical' ? 0 : offset * gap,
      y: axis === 'horizontal' ? 0 : offset * gap * (axis === 'diagonal' ? 0.6 : 1),
      z: offset * num(v.zStep, 0),
      scale: num(v.cardScale, 0.72),
    });
  },
};

export const gridLayout: LayoutDef = {
  id: 'grid',
  label: 'Grid / Masonry',
  group: 'Linear & Grid',
  description: '2D wall or offset brick/masonry lattice.',
  controls: [
    { key: 'columns', label: 'Columns', type: 'slider', min: 1, max: 10, step: 1, default: 4 },
    { key: 'gapX', label: 'Gap X', type: 'slider', min: 80, max: 480, step: 5, default: 240, unit: 'px' },
    { key: 'gapY', label: 'Gap Y', type: 'slider', min: 80, max: 520, step: 5, default: 290, unit: 'px' },
    { key: 'brick', label: 'Brick Offset', type: 'slider', min: 0, max: 100, step: 5, default: 0, unit: '%' },
    { key: 'cardScale', label: 'Card Size', type: 'slider', min: 0.2, max: 1.8, step: 0.05, default: 0.62 },
  ],
  evaluate: (i, count, v) => {
    const cols = Math.max(1, Math.round(num(v.columns, 4)));
    const rows = Math.max(1, Math.ceil(count / cols));
    const col = i % cols;
    const row = Math.floor(i / cols);
    const gapX = num(v.gapX, 240);
    const gapY = num(v.gapY, 290);
    const brickShift = (row % 2 === 1 ? 1 : 0) * (num(v.brick, 0) / 100) * gapX * 0.5;
    return neutralPose({
      x: (col - (cols - 1) / 2) * gapX + brickShift,
      y: (row - (rows - 1) / 2) * gapY,
      z: 0,
      scale: num(v.cardScale, 0.62),
    });
  },
};

export const parallaxLayout: LayoutDef = {
  id: 'parallax',
  label: 'Parallax Planes',
  group: 'Linear & Grid',
  description: 'Distributes cards across Near / Mid / Far Z-depth planes with differential drift.',
  controls: [
    { key: 'layers', label: 'Depth Tiers', type: 'slider', min: 2, max: 6, step: 1, default: 3 },
    { key: 'depthSpan', label: 'Depth Span', type: 'slider', min: 100, max: 1400, step: 20, default: 620, unit: 'px' },
    { key: 'spreadX', label: 'Spread X', type: 'slider', min: 150, max: 1100, step: 10, default: 640, unit: 'px' },
    { key: 'spreadY', label: 'Spread Y', type: 'slider', min: 100, max: 900, step: 10, default: 460, unit: 'px' },
    { key: 'driftSpeed', label: 'Parallax Speed', type: 'slider', min: -300, max: 300, step: 5, default: 75, unit: 'px' },
    { key: 'cardScale', label: 'Card Size', type: 'slider', min: 0.25, max: 1.6, step: 0.05, default: 0.68 },
  ],
  evaluate: (i, count, v, ctx) => {
    const tiers = Math.max(2, Math.round(num(v.layers, 3)));
    const tier = i % tiers;
    const tierNorm = tiers > 1 ? tier / (tiers - 1) : 0.5; // 0 = near, 1 = far
    const depthSpan = num(v.depthSpan, 620);
    const z = (0.5 - tierNorm) * depthSpan;
    const spreadX = num(v.spreadX, 640);
    const spreadY = num(v.spreadY, 460);
    const seedA = Math.sin((i + 1) * 12.9898) * 43758.5453;
    const seedB = Math.sin((i + 1) * 78.233) * 19341.123;
    const rx01 = seedA - Math.floor(seedA);
    const ry01 = seedB - Math.floor(seedB);

    const speedMult = 1.35 - tierNorm * 0.85;
    const wrapW = Math.max(1, Math.abs(spreadX) * 1.5);
    const baseX = (rx01 - 0.5) * spreadX + ctx.timeSec * num(v.driftSpeed, 75) * speedMult;
    const x = ((((baseX + wrapW / 2) % wrapW) + wrapW) % wrapW) - wrapW / 2;
    const y = (ry01 - 0.5) * spreadY;
    const dim = clamp(tierNorm * 0.42, 0, 0.7);

    return neutralPose({
      x,
      y,
      z,
      scale: num(v.cardScale, 0.68) * (1.05 - tierNorm * 0.22),
      dim,
    });
  },
};
