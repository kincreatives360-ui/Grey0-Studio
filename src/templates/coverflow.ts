import type { Template } from '@/lib/types';
import { clamp, loopCycles, smooth } from '@/lib/motion';
import { cardPath } from '@/lib/cardPath';
import { variant } from './variant';

const BASE = 340;

// ============================================================
//  COVERFLOW — a face-on centre card with the rest turned away
//
//  The look is a row of covers where the middle one faces the viewer and the
//  neighbours are rotated away on the vertical axis, receding into two tight
//  packs. There is no real 3D here: the turn is faked with the two fields
//  LayerTransform already provides for it — `scaleX` compresses the card as it
//  rotates away (cos of the turn angle) and `skewY` shears it into the matching
//  parallelogram. The type's own comments call these out for "fake-3D tilt" and
//  "flips/page turns".
//
//  The other half of the effect is the SPACING: side cards must bunch up rather
//  than stay evenly spread, or the row reads as a plain carousel. Past the first
//  neighbour the step shrinks to `sideStep`, which is what creates the packs.
// ============================================================

const coverflow: Template = {
  meta: { id: 'coverflow-01', name: 'Coverflow 01', group: 'Coverflow', isNew: true, defaultEasing: { id: 'glide' } },

  controls: [
    { key: 'axis',         label: 'Axis',          type: 'pills',  options: ['horizontal','vertical'], default: 'horizontal', section: 'Motion' },
    { key: 'direction',    label: 'Direction',     type: 'toggle', options: ['forward','reverse'], default: 'forward', section: 'Motion' },
    { key: 'count',        label: 'Count',         type: 'slider', min: 3, max: 20, step: 1,     default: 8, section: 'Layout' },
    { key: 'cardSize',     label: 'Plane Size',    type: 'slider', min: 60, max: 600, step: 1,   default: 300, section: 'Layout' },
    { key: 'cornerRadius', label: 'Corner Radius', type: 'slider', min: 0, max: 100, step: 1,    default: 10, section: 'Finish' },
    { key: 'centreGap',    label: 'Centre Gap',    type: 'slider', min: 60, max: 600, step: 1,   default: 230, section: 'Layout' }, // centre card → first neighbour
    { key: 'spreadSpacing', label: 'Spread Spacing', type: 'slider', min: 40, max: 400, step: 2,  default: 180, section: 'Layout',
      description: 'Controls dynamic flocking pitch between adjacent flanking cards.' },
    { key: 'sideStep',     label: 'Side Step',     type: 'slider', min: 10, max: 220, step: 1,   default: 62, section: 'Layout' },  // step between packed side cards
    { key: 'frontPopElevation', label: 'Front Elevation', type: 'slider', min: 0, max: 300, step: 5, default: 60, unit: 'px', section: 'Depth',
      description: 'Pulls the focal center card forward towards the viewer with Z elevation and scale pop.' },
    { key: 'reflectionOpacity', label: 'Reflection Opacity', type: 'slider', min: 0, max: 100, step: 5, default: 35, unit: '%', section: 'Finish',
      description: 'Glossy ground-plane mirroring intensity with linear alpha falloff.' },
    { key: 'reflectionGap', label: 'Reflection Gap', type: 'slider', min: 0, max: 60, step: 1,  default: 12, unit: 'px', section: 'Finish',
      description: 'Vertical air gap between the card bottom and ground reflection.' },
    { key: 'turn',         label: 'Turn',          type: 'slider', min: 0, max: 85, step: 1,     default: 58, section: 'Depth' },
    { key: 'shear',        label: 'Shear',         type: 'slider', min: 0, max: 100, step: 1,    default: 55, section: 'Depth' },  // % of the turn expressed as skew
    { key: 'recede',       label: 'Recede',        type: 'slider', min: 0, max: 60, step: 1,     default: 22, section: 'Depth' },  // % size lost turning away
    { key: 'depthScale',   label: 'Depth Falloff', type: 'slider', min: 0, max: 60, step: 1,     default: 26, section: 'Depth' },  // % further size lost across the pack
    { key: 'vanish',       label: 'Vanish Drift',  type: 'slider', min: -120, max: 120, step: 1, default: 0, section: 'Depth' },   // px the pack drifts toward a vanishing point
    { key: 'curve',        label: 'Curve',         type: 'slider', min: -200, max: 200, step: 1, default: 0, section: 'Motion' },   // bows the row into an arc
    { key: 'fade',         label: 'Depth Fade',    type: 'slider', min: 0, max: 100, step: 1,    default: 45, section: 'Finish' },
    { key: 'offset',       label: 'Offset',        type: 'xypad',                                default: { x: 0, y: 0 }, section: 'Layout' },
    { key: 'speed',        label: 'Speed',         type: 'slider', min: 0, max: 3, step: 0.1,    default: 0.5, section: 'Motion' }, // covers/sec
  ],

  transform: (frame, index, count, v, ctx) => {
    const horiz = v.axis !== 'vertical';
    const dir = v.direction === 'reverse' ? -1 : 1;

    // period = count so every cover returns to its own slot at the loop point.
    const phase = ctx.easedPhase((frame / ctx.totalFrames) * loopCycles(v.speed, ctx.duration, count) * dir);
    const p = cardPath({ kind: 'line', index, count, phase, gap: 1, wrap: true });
    const offset = p.x;              // signed distance from centre, in card units
    const dist = Math.abs(offset);
    const side = Math.sign(offset);

    const sizeFactor = v.cardSize / BASE;

    // Turn: none at dead centre, full by the first neighbour and beyond. Smooth
    // so a cover eases into facing the viewer instead of snapping.
    const t = smooth(clamp(dist, 0, 1));
    const angle = (v.turn * Math.PI) / 180 * t;

    // Fake 3D: compress across the turn axis, shear along it.
    const compress = Math.cos(angle);
    const shear = -side * Math.sin(angle) * (v.shear / 100);

    // Packed spacing: the first neighbour sits at centreGap, everything past it
    // steps by sideStep / spreadSpacing — that bunching is the whole look.
    const effectiveSideStep = v.spreadSpacing !== undefined
      ? (v.sideStep * 0.5 + v.spreadSpacing * 0.25)
      : v.sideStep;
    const packed = dist <= 1
      ? dist * v.centreGap
      : v.centreGap + (dist - 1) * effectiveSideStep;
    const along = side * packed * sizeFactor;

    // How deep into the side pack this cover sits, 0..1. `turn` saturates at the
    // first neighbour, so without this every card in a pack would share one size
    // and the pack would read flat. This keeps size and opacity falling with
    // distance, which is what gives the pack depth.
    const far = smooth(clamp((dist - 1) / Math.max(1, count / 2 - 1), 0, 1));

    // Front pop elevation lifts the active card towards the viewer
    const centerFocus = 1 - smooth(clamp(dist, 0, 1));
    const popElevation = (v.frontPopElevation ?? 60) * centerFocus * sizeFactor * 0.3;
    const popScale = 1 + centerFocus * 0.12 * ((v.frontPopElevation ?? 60) / 100);

    // Curve bows the row, which is what turns a flat strip into a ring. The
    // vanishing drift pulls the pack off-axis as it recedes, so the two packs
    // converge instead of running parallel.
    const across = (v.curve * sizeFactor) * (1 - Math.cos(clamp(dist, 0, 3) * 0.5))
      + v.vanish * sizeFactor * far - (horiz ? popElevation : 0);

    const x = (horiz ? along : (across + popElevation)) + v.offset.x;
    const y = (horiz ? across : along) + v.offset.y;

    const scale = sizeFactor * (1 - (v.recede / 100) * t) * (1 - (v.depthScale / 100) * far) * popScale;
    const alpha = clamp(1 - (v.fade / 100) * far, 0, 1);

    return {
      x,
      y,
      scale,
      rotation: 0,
      alpha,
      // Compression and shear swap axes with the row, so a vertical coverflow
      // turns about the horizontal axis instead.
      scaleX: horiz ? compress : 1,
      scaleY: horiz ? 1 : compress,
      skewX: horiz ? 0 : shear,
      skewY: horiz ? shear : 0,
      // Centre cover always on top; the packs stack inward behind it.
      depth: -dist + centerFocus * 2,
    };
  },
};

export const coverflowVariants: Template[] = [
  coverflow, // Coverflow 01 — classic media browser
  variant(coverflow, 'coverflow-02', 'Coverflow Vertical', {
    axis: 'vertical', centreGap: 200, sideStep: 48, turn: 52, cardSize: 260, count: 9, spreadSpacing: 160,
  }),
  variant(coverflow, 'coverflow-03', 'Coverflow Ring', {
    curve: 150, turn: 70, sideStep: 78, centreGap: 250, recede: 34, fade: 60, count: 12, spreadSpacing: 220,
  }),
  variant(coverflow, 'coverflow-04', 'Coverflow Compact Pack', {
    centreGap: 180, sideStep: 38, turn: 64, recede: 28, cardSize: 280, count: 14, spreadSpacing: 120,
  }),
  variant(coverflow, 'coverflow-05', 'Coverflow Deep Perspective', {
    centreGap: 280, sideStep: 70, turn: 75, shear: 70, recede: 35, vanish: 40, count: 10, frontPopElevation: 120, spreadSpacing: 240,
  }),
  variant(coverflow, 'coverflow-06', 'Coverflow Hero Pop', {
    centreGap: 260, sideStep: 55, turn: 55, frontPopElevation: 180, reflectionOpacity: 55, cardSize: 320, count: 8, spreadSpacing: 190,
  }),
];
