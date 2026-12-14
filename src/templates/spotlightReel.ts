import type { Template } from '@/lib/types';
import { smooth, lerp, loopCycles } from '@/lib/motion';
import { variant } from './variant';

const BASE = 340;

// Spotlight Reel — A scrolling photo reel inspired by dynamic story reels.
// As cards pass through the center, they smoothly expand in scale, width,
// and height, popping into full vibrant color while off-center cards compress into
// narrow desaturated strips. Supports both vertical and horizontal layouts.
const spotlightReel: Template = {
  meta: {
    id: 'spotlight-reel-01',
    name: 'Spotlight 05',
    group: 'Spotlight',
    defaultEasing: { id: 'snap' },
    repeatAssets: true,
  },

  controls: [
    { key: 'orientation',  label: 'Orientation',    type: 'pills', options: ['vertical', 'horizontal'], default: 'vertical', section: 'Layout' },
    { key: 'count',        label: 'Count',          type: 'slider', min: 4, max: 14, step: 1,   default: 7, section: 'Layout' },
    { key: 'focusScale',   label: 'Focus Scale',    type: 'slider', min: 120, max: 260, step: 5, default: 210, unit: '%', section: 'Layout' },
    { key: 'stripHeight',  label: 'Strip Scale',    type: 'slider', min: 30, max: 90, step: 2,   default: 52, unit: '%', section: 'Layout' },
    { key: 'gap',          label: 'Gap',            type: 'slider', min: 10, max: 100, step: 2, default: 28, unit: 'px', section: 'Layout' },
    { key: 'focusRadius',  label: 'Focus Window',   type: 'slider', min: 0.5, max: 2, step: 0.1, default: 1.0, section: 'Motion' },
    { key: 'dimAmount',    label: 'Dim',            type: 'slider', min: 0, max: 100, step: 5,  default: 55, unit: '%', section: 'Finish' },
    { key: 'cornerRadius', label: 'Corner Radius',  type: 'slider', min: 0, max: 100, step: 2,  default: 24, unit: '%', section: 'Finish' },
    { key: 'motion',       label: 'Motion',         type: 'pills', options: ['waypoints', 'continuous'], default: 'waypoints', section: 'Motion' },
    { key: 'direction',    label: 'Direction',      type: 'pills', options: ['forward', 'reverse'], default: 'forward', section: 'Motion' },
    { key: 'speed',        label: 'Speed',          type: 'slider', min: 0.1, max: 3, step: 0.1, default: 0.4, unit: '×', section: 'Motion' },
    { key: 'offset',       label: 'Offset',         type: 'xypad',                              default: { x: 0, y: 0 }, section: 'Layout' },
  ],

  transform: (frame, index, count, v, ctx) => {
    const isHoriz = v.orientation === 'horizontal';
    const reverse = v.direction === 'reverse' || v.direction === 'down' || v.direction === 'right';
    const dir = reverse ? -1 : 1;
    const phaseRaw = (frame / ctx.totalFrames) * loopCycles(v.speed, ctx.duration, count) * dir;
    const phase = v.motion === 'continuous' ? phaseRaw : ctx.easedPhase(phaseRaw);

    // Unwrapped signed offset from current focal center slot
    let off = (((index - phase) % count) + count) % count;
    if (off > count / 2) off -= count;

    // Smooth focal bell curve (1 = exact center, 0 = outside focus window)
    const absOff = Math.abs(off);
    const win = Math.max(0.1, v.focusRadius);
    const focus = smooth(Math.max(0, 1 - absOff / win));

    // Dynamic scale factors
    const focusFactor = (v.focusScale / 100) * 0.7;
    const stripFactor = (v.stripHeight / 100) * 0.7;

    // Non-uniform scaling: focused card expands; off-center cards collapse into thin strips
    let scaleX: number, scaleY: number;
    if (isHoriz) {
      scaleX = lerp(stripFactor, focusFactor, focus);
      scaleY = lerp(0.68, focusFactor, focus);
    } else {
      scaleX = lerp(0.68, focusFactor, focus);
      scaleY = lerp(stripFactor, focusFactor, focus);
    }

    // Displacement step along main axis with expansion push around center
    const baseStep = BASE * stripFactor + v.gap;
    const extraExpand = BASE * (focusFactor - stripFactor);
    const sgn = Math.sign(off) || 1;
    const centerPush = Math.min(1, absOff) * extraExpand * 0.5 * sgn;
    const mainPos = off * baseStep + centerPush;

    const x = (isHoriz ? mainPos : 0) + v.offset.x;
    const y = (isHoriz ? 0 : mainPos) + v.offset.y;
    const alpha = 1;
    const dim = (v.dimAmount / 100) * (1 - focus);
    const depth = focus; // Active center item renders on top

    return {
      x,
      y,
      scale: 1,
      scaleX,
      scaleY,
      rotation: 0,
      alpha,
      dim,
      depth,
    };
  },
};

export const spotlightReelVariants: Template[] = [
  spotlightReel, // Spotlight 05 — Vertical Waypoints
  variant(spotlightReel, 'spotlight-reel-02', 'Spotlight 06', { // Vertical Continuous
    motion: 'continuous',
    focusScale: 230,
    stripHeight: 45,
    gap: 20,
    speed: 0.3,
    dimAmount: 65,
  }),
  variant(spotlightReel, 'spotlight-reel-03', 'Spotlight 07', { // Horizontal Waypoints
    orientation: 'horizontal',
    focusScale: 210,
    stripHeight: 52,
    gap: 28,
    speed: 0.4,
    dimAmount: 55,
  }),
  variant(spotlightReel, 'spotlight-reel-04', 'Spotlight 08', { // Horizontal Continuous
    orientation: 'horizontal',
    motion: 'continuous',
    focusScale: 230,
    stripHeight: 45,
    gap: 20,
    speed: 0.3,
    dimAmount: 65,
  }),
];

