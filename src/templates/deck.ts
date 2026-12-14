import type { Template } from '@/lib/types';
import { clamp, loopCycles, smooth } from '@/lib/motion';
import { cardPath } from '@/lib/cardPath';
import { variant } from './variant';

const BASE = 340;
const DEG = Math.PI / 180;

// A depth conveyor whose cards turn as they travel through the centre. This is
// the home for the WebGL tilt that was previously exposed as its own template:
// Tilt is a property of the deck, not a motion family.
const deck: Template = {
  meta: {
    id: 'deck-01', name: 'Deck 01', group: 'Deck', isNew: true,
    defaultEasing: { id: 'smooth' },
  },

  controls: [
    { key: 'direction',    label: 'Direction',     type: 'pills', options: ['up','down','left','right'], default: 'up', section: 'Motion' },
    { key: 'flipAxis',     label: 'Flip Axis',     type: 'pills', options: ['vertical','horizontal'], default: 'vertical', section: 'Motion' },
    { key: 'twoSided',     label: 'Two Sided',     type: 'toggle', options: ['off','on'], default: 'on', section: 'Layout' },
    { key: 'solo',         label: 'Solo',          type: 'toggle', options: ['off','on'], default: 'off', section: 'Layout' },
    { key: 'count',        label: 'Count',         type: 'slider', min: 2, max: 12, step: 1, default: 6, section: 'Layout' },
    { key: 'cardSize',     label: 'Plane Size',    type: 'slider', min: 80, max: 700, step: 1, default: 320, section: 'Layout' },
    { key: 'cornerRadius', label: 'Corner Radius', type: 'slider', min: 0, max: 100, step: 1, default: 16, section: 'Finish' },
    { key: 'distance',     label: 'Distance',      type: 'slider', min: 200, max: 5000, step: 10, default: 1000, section: 'Depth' },
    { key: 'perspective',  label: 'Perspective',   type: 'slider', min: 0, max: 200, step: 1, default: 100, section: 'Depth' },
    { key: 'gap',          label: 'Gap',           type: 'slider', min: 0.1, max: 1, step: 0.01, default: 0.29, section: 'Layout' },
    { key: 'maxScale',     label: 'Max Scale',     type: 'slider', min: 1, max: 2, step: 0.01, default: 1.15, section: 'Layout' },
    { key: 'shuffleSpread', label: 'Shuffle Jitter', type: 'slider', min: 0, max: 25, step: 0.5, default: 0, unit: '°', section: 'Layout',
      description: 'Introduces subtle rotation and translation micro-offsets for a physical hand-dealt card deck.' },
    { key: 'liftOverhang',  label: 'Peel Lift Arc',  type: 'slider', min: 0, max: 100, step: 5,   default: 50, unit: '%', section: 'Motion',
      description: 'Adds a parabolic arc lift as cards peel away from the deck stack.' },
    { key: 'stackShadow',   label: 'Stack Shadow',   type: 'slider', min: 0, max: 100, step: 5,   default: 40, unit: '%', section: 'Finish',
      description: 'Soft ambient drop shadows between cards based on depth layer.' },
    { key: 'tilt',         label: 'Tilt',          type: 'slider', min: -30, max: 30, step: 0.5, default: 4.5, section: 'Layout' },
    { key: 'fade',         label: 'Fade',          type: 'slider', min: 0, max: 100, step: 1, default: 0, section: 'Depth' },
    { key: 'thickness',    label: 'Thickness',     type: 'slider', min: 0, max: 24, step: 1, default: 9, section: 'Finish', unit: 'px', advanced: true },
    { key: 'shadow',       label: 'Shadow',        type: 'toggle', options: ['on','off'], default: 'on', section: 'Finish' },
    { key: 'speed',        label: 'Speed',         type: 'slider', min: 0, max: 2, step: 0.1, default: 0.25, section: 'Motion' },
  ],

  // Pixi fallback for thumbnails and multi-layer scenes. It keeps the timing,
  // tilt and front/back hand-off but does not pretend to provide 3D depth.
  transform: (frame, index, count, v, ctx) => {
    const verticalTravel = v.direction === 'up' || v.direction === 'down';
    const dir = v.direction === 'up' || v.direction === 'left' ? 1 : -1;
    const phase = ctx.easedPhase(
      (frame / ctx.totalFrames) * loopCycles(v.speed, ctx.duration, count) * dir
    );
    const path = cardPath({ kind: 'line', index, count, phase, gap: 1, wrap: true });
    const offset = path.x;
    const dist = Math.abs(offset);
    const centre = smooth(clamp(1 - dist, 0, 1));
    const turn = Math.cos(offset * Math.PI);
    const wrapFade = count > 1
      ? smooth(clamp((count / 2 - dist) / 0.8, 0, 1))
      : 1;
    const soloFade = v.solo === 'on' ? centre : 1;
    const backVisible = v.twoSided === 'on' ? 1 : smooth(clamp(turn / 0.18, 0, 1));
    const along = offset * v.distance * v.gap;

    const jitterIntensity = (v.shuffleSpread ?? 0);
    const jitterRot = ((Math.sin(index * 997.3) * 0.5 + Math.cos(index * 543.1) * 0.5)) * jitterIntensity * DEG;
    const jitterX = Math.sin(index * 321.7) * (jitterIntensity * 1.2);
    const jitterY = Math.cos(index * 654.3) * (jitterIntensity * 1.2);

    const arcLift = Math.sin(clamp(centre, 0, 1) * Math.PI) * ((v.liftOverhang ?? 50) / 100) * 45;
    const shadowDim = (1 - centre) * ((v.stackShadow ?? 40) / 100) * 0.35;

    return {
      x: (verticalTravel ? arcLift : along) + jitterX,
      y: (verticalTravel ? along : -arcLift) + jitterY,
      scale: (v.cardSize / BASE) * (1 + (v.maxScale - 1) * centre),
      scaleX: v.flipAxis === 'horizontal' ? turn : 1,
      scaleY: v.flipAxis === 'vertical' ? turn : 1,
      rotation: v.tilt * DEG + jitterRot,
      alpha: clamp(wrapFade * soloFade * backVisible * (1 - (v.fade / 100) * (1 - path.depthNorm)), 0, 1),
      dim: shadowDim,
      depth: centre,
    };
  },
};

export const deckVariants: Template[] = [
  deck,
  variant(deck, 'deck-02', 'Deck 02', {
    direction: 'down', flipAxis: 'horizontal', cardSize: 375,
    gap: 0.44, tilt: 0, perspective: 100,
  }),
  variant(deck, 'deck-03', 'Deck 03', {
    direction: 'left', cardSize: 445, distance: 1500,
    gap: 0.44, maxScale: 1, tilt: -8, fade: 30, perspective: 70,
  }),
];
