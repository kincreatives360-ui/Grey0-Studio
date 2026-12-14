import type { Template, LayerTransform, LayerTransform3D, TransformCtx, ControlDef } from '@/lib/types';
import { loopCycles } from '@/lib/motion';

/**
 * UNWOVEN — An endless horizontal loom of images.
 * 
 * Based on Clément Grellier's "Unwoven" (featured on Codrops / Tympanus):
 * Each card is not a static flat quad, but a stack of horizontal ribbons (threads).
 * In the centre of the canvas, the threads sit flush, reading as a solid, crisp
 * image card with rounded corners.
 * 
 * As a card approaches either edge of the viewport, the threads unravel:
 * - Each ribbon escapes horizontally at its own hashed velocity, turning the straight edge into a comb of threads.
 * - Loosened ribbons drift vertically out of their rows.
 * - Loose threads flutter in harmonic sine waves along their length.
 * - The visible core width of each ribbon shrinks to open physical, antialiased optical gaps.
 * - Threads receive rim shading, specular core glints, and bleach into the background page.
 * - Cards entering from the other side weave themselves back together into a solid card.
 */

const UNWOVEN_CONTROLS: ControlDef[] = [
  {
    key: 'direction',
    label: 'Direction',
    type: 'pills',
    options: ['left', 'right'],
    default: 'left',
    section: 'Motion',
  },
  {
    key: 'count',
    label: 'Card Count',
    type: 'slider',
    min: 4,
    max: 20,
    step: 1,
    default: 8,
    section: 'Layout',
  },
  {
    key: 'cardSize',
    label: 'Card Height',
    type: 'slider',
    min: 200,
    max: 750,
    step: 10,
    default: 440,
    unit: 'px',
    section: 'Layout',
  },
  {
    key: 'gap',
    label: 'Card Gap',
    type: 'slider',
    min: 10,
    max: 300,
    step: 2,
    default: 48,
    unit: 'px',
    section: 'Layout',
  },
  {
    key: 'threads',
    label: 'Ribbon Count',
    type: 'slider',
    min: 8,
    max: 48,
    step: 1,
    default: 26,
    section: 'Layout',
    description: 'Number of horizontal threads per card.',
  },
  {
    key: 'flutter',
    label: 'Flutter Wave',
    type: 'slider',
    min: 0,
    max: 250,
    step: 5,
    default: 100,
    unit: '%',
    section: 'Motion',
    description: 'Loose-thread wave motion and flutter amplitude.',
  },
  {
    key: 'tearZone',
    label: 'Tear Zone',
    type: 'slider',
    min: 10,
    max: 50,
    step: 1,
    default: 26,
    unit: '%',
    section: 'Motion',
    description: 'Distance from viewport edge where unravelling begins.',
  },
  {
    key: 'bleach',
    label: 'Bleach Dissolve',
    type: 'slider',
    min: 0,
    max: 100,
    step: 5,
    default: 80,
    unit: '%',
    section: 'Finish',
    description: 'Thread fade and bleach intensity into background.',
  },
  {
    key: 'cornerRadius',
    label: 'Corner Radius',
    type: 'slider',
    min: 0,
    max: 40,
    step: 1,
    default: 18,
    unit: 'px',
    section: 'Finish',
  },
  {
    key: 'speed',
    label: 'Scroll Speed',
    type: 'slider',
    min: 0.1,
    max: 3.0,
    step: 0.05,
    default: 0.7,
    section: 'Motion',
  },
  {
    key: 'offset',
    label: 'Offset',
    type: 'xypad',
    default: { x: 0, y: 0 },
    section: 'Layout',
  },
];

function calcUnwovenStrip(
  frame: number,
  index: number,
  count: number,
  v: Record<string, any>,
  ctx: TransformCtx
) {
  const aspect = ctx.cardAspect ?? 0.75;
  const cardH = Number(v.cardSize ?? 440);
  const cardW = cardH * aspect;
  const gap = Number(v.gap ?? 48);
  const pitch = cardW + gap;
  const stripSpan = Math.max(1, count * pitch);

  const speed = Number(v.speed ?? 0.7);
  const cycles = loopCycles(speed, ctx.duration, count);
  const progress = (frame / Math.max(1, ctx.totalFrames)) * cycles;
  const dirSign = v.direction === 'right' ? -1 : 1;
  const offset = dirSign * progress * pitch + (v.offset?.x ?? 0);

  // Modulo wrap so cards circle forever seamlessly
  let x = (index * pitch - offset) % stripSpan;
  const halfSpan = stripSpan * 0.5;
  if (x < -halfSpan) x += stripSpan;
  if (x > halfSpan) x -= stripSpan;

  const y = (v.offset?.y ?? 0);

  return { x, y, cardW, cardH, aspect };
}

function unwovenTransform(
  frame: number,
  index: number,
  count: number,
  v: Record<string, any>,
  ctx: TransformCtx
): LayerTransform {
  const { x, y } = calcUnwovenStrip(frame, index, count, v, ctx);
  return {
    x,
    y,
    scale: 1,
    rotation: 0,
    alpha: 1,
    depth: count - index,
  };
}

function unwovenTransform3D(
  frame: number,
  index: number,
  count: number,
  v: Record<string, any>,
  ctx: TransformCtx
): LayerTransform3D {
  const { x, y } = calcUnwovenStrip(frame, index, count, v, ctx);
  const tearPercent = Math.max(10, Math.min(50, Number(v.tearZone ?? 26)));
  const zonePx = (tearPercent / 100) * ctx.width * 0.5;

  return {
    x,
    y,
    z: 0,
    scale: 1,
    alpha: 1,
    unwoven: true,
    unwovenThreads: Math.round(Number(v.threads ?? 26)),
    unwovenSegments: 20,
    unwovenZone: Math.max(40, zonePx),
    unwovenWobble: Number(v.flutter ?? 100) / 100,
    unwovenTearStrength: 1.0,
    unwovenSeed: (index + 1) * 0.731,
    unwovenRadius: Number(v.cornerRadius ?? 18),
    unwovenBleach: Number(v.bleach ?? 80),
  };
}

export const unwoven: Template = {
  meta: {
    id: 'runway-unwoven',
    name: 'Runway Unwoven',
    group: 'Runway',
    isNew: true,
    engine: 'webgl',
    catalog3d: true,
    repeatAssets: true,
    cardAspect: 0.75,
    defaultEasing: { id: 'linear' },
  },
  controls: UNWOVEN_CONTROLS,
  transform: unwovenTransform,
  transform3d: unwovenTransform3D,
  camera: () => ({ fov: 50, distance: 1 }),
};

export const unwovenSilk: Template = {
  meta: {
    id: 'unwoven-silk',
    name: 'Unwoven Silk',
    group: 'Runway',
    isNew: true,
    engine: 'webgl',
    catalog3d: true,
    repeatAssets: true,
    cardAspect: 0.75,
    defaultEasing: { id: 'linear' },
  },
  controls: UNWOVEN_CONTROLS.map((c) => {
    if (c.key === 'threads') return { ...c, default: 36 };
    if (c.key === 'flutter') return { ...c, default: 140 };
    if (c.key === 'speed') return { ...c, default: 0.9 };
    if (c.key === 'tearZone') return { ...c, default: 30 };
    return c;
  }),
  transform: unwovenTransform,
  transform3d: unwovenTransform3D,
  camera: () => ({ fov: 50, distance: 1 }),
};

export const unwovenRibbons: Template = {
  meta: {
    id: 'unwoven-ribbons',
    name: 'Unwoven Ribbons',
    group: 'Runway',
    isNew: true,
    engine: 'webgl',
    catalog3d: true,
    repeatAssets: true,
    cardAspect: 0.75,
    defaultEasing: { id: 'linear' },
  },
  controls: UNWOVEN_CONTROLS.map((c) => {
    if (c.key === 'threads') return { ...c, default: 14 };
    if (c.key === 'flutter') return { ...c, default: 75 };
    if (c.key === 'gap') return { ...c, default: 64 };
    if (c.key === 'tearZone') return { ...c, default: 35 };
    return c;
  }),
  transform: unwovenTransform,
  transform3d: unwovenTransform3D,
  camera: () => ({ fov: 50, distance: 1 }),
};

export const unwovenAmbient: Template = {
  meta: {
    id: 'unwoven-ambient',
    name: 'Unwoven Ambient',
    group: 'Runway',
    isNew: true,
    engine: 'webgl',
    catalog3d: true,
    repeatAssets: true,
    cardAspect: 0.75,
    defaultEasing: { id: 'linear' },
  },
  controls: UNWOVEN_CONTROLS.map((c) => {
    if (c.key === 'speed') return { ...c, default: 0.35 };
    if (c.key === 'bleach') return { ...c, default: 95 };
    if (c.key === 'tearZone') return { ...c, default: 22 };
    return c;
  }),
  transform: unwovenTransform,
  transform3d: unwovenTransform3D,
  camera: () => ({ fov: 50, distance: 1 }),
};

export const unwovenVariants: Record<string, Template> = {
  [unwoven.meta.id]: unwoven,
  [unwovenSilk.meta.id]: unwovenSilk,
  [unwovenRibbons.meta.id]: unwovenRibbons,
  [unwovenAmbient.meta.id]: unwovenAmbient,
};
