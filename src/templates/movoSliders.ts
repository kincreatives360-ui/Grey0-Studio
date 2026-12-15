import type { LayerTransform, Template, TransformCtx } from '@/lib/types';
import type { EasingSpec } from '@/lib/easing';
import { clamp, frac, smooth } from '@/lib/motion';
import { variant } from './variant';

const BASE = 340;
const SMOOTH: EasingSpec = { id: 'smooth' };
const LINEAR: EasingSpec = { id: 'linear' };
const GLIDE: EasingSpec = { id: 'glide' };

const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const pick = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback);

function movoSliderTransform(
  frame: number,
  index: number,
  count: number,
  v: Record<string, any>,
  ctx: TransformCtx,
): LayerTransform {
  const n = Math.max(2, Math.round(count));
  const zoom = clamp(num(v.zoom, 100), 25, 400) / 100;
  const sizePx = clamp(num(v.cardSize, 350), 100, 600) * (ctx.height / 1080) * zoom;
  const gapPct = clamp(num(v.gap, 11), -200, 200) / 100;
  const dir = pick(v.direction, 'left');
  const isVert = dir === 'up' || dir === 'down';
  const dirSign = (dir === 'left' || dir === 'up') ? -1 : 1;

  const continuous = v.continuous === 'on';
  const actionSec = Math.max(0.05, num(v.action, 2.15));
  const pauseSec = Math.max(0, num(v.pause, 0.25));
  const actFrac = clamp(actionSec / Math.max(0.05, actionSec + pauseSec), 0.1, 1);
  const staggerSec = !continuous && v.staggerEnabled === 'on' ? Math.max(0, num(v.stagger, 0.05)) : 0;
  const stagPush = pick(v.staggerMode, 'pull') === 'push';

  const loop = ((frame / Math.max(1, ctx.totalFrames)) % 1 + 1) % 1;
  const pointer = loop * n;
  let head: number;
  if (continuous) {
    head = pointer * dirSign;
  } else {
    const base = Math.floor(pointer);
    const rawStep = frac(pointer);
    const stagOrder = stagPush ? (n - 1 - index) : index;
    const stagDelay = clamp((stagOrder * staggerSec) / Math.max(0.1, actionSec + pauseSec), 0, 0.45);
    const local = ctx.ease(clamp((rawStep - stagDelay) / Math.max(0.1, actFrac - stagDelay), 0, 1));
    head = (base + local) * dirSign;
  }

  let d = index - head;
  while (d > n / 2) d -= n;
  while (d < -n / 2) d += n;

  // Focus & Scale contrast
  const focusOn = v.focusEnabled === 'on';
  const contrast = focusOn ? clamp(num(v.contrast, 10) / 100, 0, 2) : 0;
  const focusAnchor = pick(v.focusAnchor, 'center');
  const focusTarget = focusAnchor === 'start' ? -1 : focusAnchor === 'end' ? 1 : 0;
  const focusDist = Math.abs(d - focusTarget);
  const focusBell = smooth(clamp(1 - focusDist / 1.4, 0, 1));
  const scaleMul = focusOn ? (1 - contrast * 0.32) + contrast * 0.65 * focusBell : 1;

  const pitch = sizePx * (1 + gapPct);
  const along = d * pitch;

  // Cross-axis Align (Start / Center / End)
  const align = pick(v.align, 'center');
  const crossSpan = (isVert ? ctx.width : ctx.height) * 0.28;
  const alignOffset = align === 'start' ? -crossSpan : align === 'end' ? crossSpan : 0;

  const offX = (num(v.offsetX, 0) / 100) * ctx.width * 0.5;
  const offY = (num(v.offsetY, 0) / 100) * ctx.height * 0.5;

  const x = (isVert ? alignOffset : along) + offX;
  const y = (isVert ? along : alignOffset) + offY;

  const isolation = focusOn && v.isolation === 'on';
  const alpha = isolation ? clamp(0.18 + focusBell * 0.82, 0, 1) : 1;

  return {
    x,
    y,
    scale: (sizePx * scaleMul) / BASE,
    rotation: 0,
    alpha,
    depth: focusOn ? focusBell : 1 - Math.abs(d) / n,
  };
}

const sliderPureBase: Template = {
  meta: {
    id: 'slider-pure-01',
    name: 'Slider 01',
    group: 'Runway',
    isNew: true,
    cardAspect: 1,
    repeatAssets: true,
    defaultEasing: SMOOTH,
  },
  controls: [
    { key: 'count', label: 'Count', type: 'slider', min: 2, max: 40, step: 1, default: 5, section: 'Layout' },
    { key: 'cardSize', label: 'Size', type: 'slider', min: 100, max: 600, step: 1, default: 350, section: 'Layout' },
    { key: 'cornerRadius', label: 'Corner', type: 'slider', min: 0, max: 100, step: 1, default: 10, unit: '%', section: 'Finish' },
    { key: 'shape', label: 'Shape', type: 'toggle', options: ['normal', 'squircle'], optionLabels: { normal: 'Normal', squircle: 'Squircle' }, default: 'squircle', section: 'Finish' },
    { key: 'gap', label: 'Gap', type: 'slider', min: -200, max: 200, step: 1, default: 11, unit: '%', section: 'Layout' },
    { key: 'align', label: 'Align', type: 'pills', options: ['start', 'center', 'end'], default: 'center', section: 'Layout' },
    { key: 'focusEnabled', label: 'Focus', type: 'toggle', options: ['off', 'on'], default: 'off', section: 'Depth' },
    { key: 'contrast', label: 'Contrast', type: 'slider', min: 0, max: 200, step: 1, default: 10, unit: '%', section: 'Depth', visibleWhen: { key: 'focusEnabled', equals: 'on' } },
    { key: 'focusAnchor', label: 'Focus Anchor', type: 'pills', options: ['start', 'center', 'end'], default: 'center', section: 'Depth', visibleWhen: { key: 'focusEnabled', equals: 'on' } },
    { key: 'isolation', label: 'Isolation', type: 'toggle', options: ['off', 'on'], default: 'off', section: 'Depth', visibleWhen: { key: 'focusEnabled', equals: 'on' } },
    { key: 'zoom', label: 'Zoom', type: 'slider', min: 25, max: 400, step: 1, default: 100, unit: '%', section: 'Depth' },
    { key: 'offsetX', label: 'Offset X', type: 'slider', min: -100, max: 100, step: 1, default: 0, unit: '%', section: 'Layout', advanced: true },
    { key: 'offsetY', label: 'Offset Y', type: 'slider', min: -100, max: 100, step: 1, default: 0, unit: '%', section: 'Layout', advanced: true },
    { key: 'continuous', label: 'Continuous', type: 'toggle', options: ['off', 'on'], default: 'off', section: 'Motion' },
    { key: 'direction', label: 'Direction', type: 'pills', options: ['right', 'left', 'up', 'down'], default: 'left', section: 'Motion' },
    { key: 'action', label: 'Action', type: 'slider', min: 0.1, max: 3, step: 0.05, default: 2.15, unit: 's', precision: 2, section: 'Motion', visibleWhen: { key: 'continuous', equals: 'off' } },
    { key: 'pause', label: 'Pause', type: 'slider', min: 0, max: 3, step: 0.05, default: 0.25, unit: 's', precision: 2, section: 'Motion', visibleWhen: { key: 'continuous', equals: 'off' } },
    { key: 'staggerEnabled', label: 'Stagger', type: 'toggle', options: ['off', 'on'], default: 'on', section: 'Motion', visibleWhen: { key: 'continuous', equals: 'off' } },
    { key: 'stagger', label: 'Stagger Time', type: 'slider', min: 0, max: 0.15, step: 0.01, default: 0.05, unit: 's', precision: 2, section: 'Motion', visibleWhen: { key: 'staggerEnabled', equals: 'on' } },
    { key: 'staggerMode', label: 'Stagger Mode', type: 'toggle', options: ['pull', 'push'], optionLabels: { pull: 'Pull', push: 'Push' }, default: 'pull', section: 'Motion', visibleWhen: { key: 'staggerEnabled', equals: 'on' } },
  ],
  transform: movoSliderTransform,
};

const SLIDER_11_BASE = {
  count: 9, cardSize: 500, cornerRadius: 10, gap: -85, align: 'center',
  focusEnabled: 'on', contrast: 35, focusAnchor: 'center', isolation: 'off',
  zoom: 50, action: 1.25, pause: 0, staggerEnabled: 'on', stagger: 0.03, staggerMode: 'pull',
};

const SCALE_BASE = {
  count: 9, cardSize: 175, cornerRadius: 0, gap: 0,
  focusEnabled: 'on', contrast: 50, isolation: 'off', zoom: 100,
  action: 2.35, pause: 0.25, staggerEnabled: 'off',
};

export const movoSliderVariants: Template[] = [
  // Slider — Pure (01–12)
  sliderPureBase,
  variant(sliderPureBase, 'slider-pure-02', 'Slider 02', { gap: 18, direction: 'up' }, SMOOTH),
  variant(sliderPureBase, 'slider-pure-03', 'Slider 03', { gap: 82, direction: 'left' }, SMOOTH),
  variant(sliderPureBase, 'slider-pure-04', 'Slider 04', { gap: 89, direction: 'up' }, SMOOTH),
  variant(sliderPureBase, 'slider-pure-05', 'Slider 05', { gap: 30, direction: 'left', focusEnabled: 'on', contrast: 10 }, SMOOTH),
  variant(sliderPureBase, 'slider-pure-06', 'Slider 06', { gap: 35, direction: 'up', focusEnabled: 'on', contrast: 10 }, SMOOTH),
  variant(sliderPureBase, 'slider-pure-07', 'Slider 07', { gap: 11, direction: 'left', continuous: 'on', staggerEnabled: 'off' }, LINEAR),
  variant(sliderPureBase, 'slider-pure-08', 'Slider 08', { gap: 18, direction: 'up', continuous: 'on', staggerEnabled: 'off' }, LINEAR),
  variant(sliderPureBase, 'slider-pure-09', 'Slider 09', { gap: 11, direction: 'left' }, SMOOTH),
  variant(sliderPureBase, 'slider-pure-10', 'Slider 10', { gap: 18, direction: 'up' }, SMOOTH),
  variant(sliderPureBase, 'slider-pure-11', 'Slider 11', { ...SLIDER_11_BASE, direction: 'up' }, GLIDE, { cardAspect: 4 / 5 }),
  variant(sliderPureBase, 'slider-pure-12', 'Slider 12', { ...SLIDER_11_BASE, direction: 'right' }, GLIDE, { cardAspect: 4 / 5 }),

  // Slider — Scale (01–07)
  variant(sliderPureBase, 'slider-scale-01', 'Scale 01', { ...SCALE_BASE, align: 'center', focusAnchor: 'center', direction: 'left' }, SMOOTH),
  variant(sliderPureBase, 'slider-scale-02', 'Scale 02', { ...SCALE_BASE, align: 'center', focusAnchor: 'center', direction: 'up' }, SMOOTH),
  variant(sliderPureBase, 'slider-scale-03', 'Scale 03', { ...SCALE_BASE, align: 'center', focusAnchor: 'start', direction: 'up' }, SMOOTH),
  variant(sliderPureBase, 'slider-scale-04', 'Scale 04', { ...SCALE_BASE, align: 'end', focusAnchor: 'start', direction: 'up' }, SMOOTH),
  variant(sliderPureBase, 'slider-scale-05', 'Scale 05', { ...SCALE_BASE, align: 'start', focusAnchor: 'start', direction: 'up' }, SMOOTH),
  variant(sliderPureBase, 'slider-scale-06', 'Scale 06', { ...SCALE_BASE, align: 'start', focusAnchor: 'end', direction: 'right' }, SMOOTH),
  variant(sliderPureBase, 'slider-scale-07', 'Scale 07', { ...SCALE_BASE, align: 'end', focusAnchor: 'end', direction: 'right' }, SMOOTH),
];
