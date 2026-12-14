import type { ControlDef } from '@/lib/types';

export const AREA_CODE: Record<string, number> = {
  'Full frame': 0,
  Edges: 1,
  Corners: 2,
};

export const AREA_OPTIONS = ['Corners', 'Edges', 'Full frame'];

export const AREA_CONTROLS: ControlDef[] = [
  { key: 'area', label: 'Applies at', type: 'pills', options: AREA_OPTIONS, default: 'Edges' },
  {
    key: 'reach', label: 'Reach', type: 'slider', min: 2, max: 100, step: 1, default: 35, unit: '%',
    visibleWhen: { key: 'area', not: 'Full frame' },
  },
];

export const areaUniforms = (v: Record<string, any>) => ({
  uArea: AREA_CODE[String(v.area ?? 'Edges')] ?? 1,
  uBand: Math.max(0, Math.min(1, Number(v.reach ?? 35) / 100)),
});

export const AREA_UNIFORM_TYPES = { uArea: 'float', uBand: 'float' } as const;
