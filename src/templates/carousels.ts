import { AlignCanvasTemplateDef } from './alignCanvasAdapter';
import { AlignCanvasTemplate } from './AlignCanvasTemplate';
import { TAU, M, T, RX, RY, RZ, clamp01, lerp, sgn, ab, wrap, wrapFade, stepU, rel, sin2 } from './alignCanvasMath';

function carouselR(P: any, E: any): number {
  return E.w / (2 * Math.sin(Math.PI / E.n)) * P.radius * (1 + P.gap);
}

function ringR(P: any, E: any): number {
  return E.w / (2 * Math.sin(Math.PI / E.n)) * P.radius;
}

/* ===================== CAROUSEL & SLIDER ===================== */

// 1. Glass Carousel
export const glassCarouselTemplate: AlignCanvasTemplateDef = {
  id: 'glass-carousel',
  name: 'Glass Carousel',
  cat: 'carousel',
  n: 12,
  set: 'photos',
  aspect: 0.8,
  cardH: 1.3,
  dur: 30,
  frame: '5:4',
  resBoost: 2,
  fov: 58,
  desc: 'A ring of curved cards wrapped around the camera, melting into liquid-glass edges.',
  style: { glass: { on: true, mode: 'per', left: 1, right: 1, width: 0.3, refraction: 0.8, bulge: 0.8, dispersion: 0.95, highlight: 0.25 } },
  params: [
    // Layout
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.2 },
    { group: 'Layout', key: 'curve', label: 'Curve', type: 'range', min: 0, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Layout', key: 'ellipse', label: 'Ellipse', type: 'range', min: 0.6, max: 1.6, step: 0.01, def: 1, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    // Motion
    { group: 'Motion', key: 'rimWave', label: 'Rim wave', type: 'range', min: 0, max: 0.6, step: 0.01, def: 0, off: true },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.3, step: 0.01, def: 0, off: true },
    // Look
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    // Glass
    { group: 'Glass', key: 'glassMode', label: 'Mode', type: 'pills', options: { all: 'All', per: 'Per edge' }, def: 'per' },
    { group: 'Glass', key: 'glassTop', label: 'Top', type: 'range', min: 0, max: 1, step: 0.01, def: 1, off: true },
    { group: 'Glass', key: 'glassBottom', label: 'Bottom', type: 'range', min: 0, max: 1, step: 0.01, def: 1, off: true },
    { group: 'Glass', key: 'glassLeft', label: 'Left', type: 'range', min: 0, max: 1, step: 0.01, def: 1, off: true },
    { group: 'Glass', key: 'glassRight', label: 'Right', type: 'range', min: 0, max: 1, step: 0.01, def: 1, off: true },
    { group: 'Glass', key: 'glassWidth', label: 'Width', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.3 },
    { group: 'Glass', key: 'glassSmear', label: 'Smear', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Glass', key: 'glassStretch', label: 'Stretch', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Glass', key: 'glassBulge', label: 'Bulge', type: 'range', min: 0, max: 1, step: 0.01, def: 0.8 },
    { group: 'Glass', key: 'glassCurve', label: 'Curve', type: 'pills', options: { panel: 'Panel', lens: 'Lens', wave: 'Wave' }, def: 'lens' },
    { group: 'Glass', key: 'glassDispersion', label: 'Dispersion', type: 'range', min: 0, max: 1, step: 0.01, def: 0.95 },
    { group: 'Glass', key: 'glassSoften', label: 'Soften', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Glass', key: 'glassFeather', label: 'Feather', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    // Camera
    { group: 'Camera', key: 'perspective', label: 'Perspective', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Camera', key: 'zoom', label: 'Zoom', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Camera', key: 'orbit', label: 'Orbit', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Camera', key: 'tilt', label: 'Tilt', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5, off: true },
    { group: 'Camera', key: 'drift', label: 'Drift', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5, off: true },
    // Effects
    { group: 'Effects', key: 'grain', label: 'Grain', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Effects', key: 'vignette', label: 'Vignette', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Effects', key: 'bloom', label: 'Bloom', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Effects', key: 'chromatic', label: 'Chromatic', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Effects', key: 'contrast', label: 'Contrast', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5, off: true },
    { group: 'Effects', key: 'saturation', label: 'Saturation', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5, off: true },
    { group: 'Effects', key: 'exposure', label: 'Exposure', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5, off: true },
    // Card glass
    { group: 'Look', key: 'cardGlass', label: 'Card glass', type: 'toggle', options: ['On', 'Off'], def: false, off: true },
    // Liquid lens
    { group: 'Look', key: 'liquidLens', label: 'Liquid lens', type: 'toggle', options: ['On', 'Off'], def: false, off: true },
  ],
  camera: (P, E) => { const R = carouselR(P, E); return { eye: [0, P.camH, R * 0.12], target: [0, 0, -R] }; },
  layout: (i, P, E) => {
    const R = carouselR(P, E);
    const a = (i / E.n - E.p) * TAU;
    const c = Math.cos(a);
    const m = M(RY(-a), T(0, 0, -R));
    return {
      m: M(T(m[12] * (P.ellipse - 1), P.rimWave * Math.sin(2 * a) + P.bob * Math.sin(TAU * (2 * E.p + i * 0.37)), 0), m),
      bend: -P.curve / R,
      s: 1 + P.pop * Math.max(0, c) ** 4,
      b: 1 - P.sideShade * (1 - c) * 0.5,
      blur: P.sideBlur * (1 - c) * 0.5
    };
  }
};

// 2. Orb Marquee
export const orbMarqueeTemplate: AlignCanvasTemplateDef = {
  id: 'orb-marquee',
  name: 'Orb Marquee',
  cat: 'carousel',
  n: 12,
  set: 'photos',
  aspect: 1,
  cardH: 0.46,
  dur: 16,
  frame: '5:4',
  desc: 'A row of round images gliding through stretching glass.',
  style: { card: { radius: 0.5 }, glass: { on: true, mode: 'per', width: 0.1, refraction: 0.12, stretch: 2.6, bulge: 0.1, dispersion: 0.8, soften: 0.08, highlight: 0.12, curve: 'wave' } },
  params: [
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.3 },
    { group: 'Layout', key: 'arc', label: 'Arc', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Layout', key: 'dish', label: 'Depth curve', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Layout', key: 'sizeVar', label: 'Size rhythm', type: 'range', min: 0, max: 0.6, step: 0.01, def: 0, off: true },
    { group: 'Motion', key: 'wave', label: 'Wave', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Motion', key: 'roll', label: 'Roll', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Centre scale', type: 'range', min: 0, max: 0.6, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'edgeShade', label: 'Edge shade', type: 'range', min: 0, max: 0.8, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'edgeBlur', label: 'Edge blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, 0, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const r = rel(i, E.p * E.n, E.m);
    const x = r * E.w * (1 + P.gap);
    const e = clamp01(ab(x) / E.vx);
    const g = Math.max(0, 1 - ab(x) / (E.w * (1 + P.gap) * 1.5));
    return {
      x, y: -P.arc * 0.15 * x * x + P.wave * E.h * 0.5 * Math.sin(r * TAU / 4),
      z: -P.dish * 0.15 * x * x,
      ry: Math.atan(0.3 * P.dish * x),
      rz: Math.atan(-0.3 * P.arc * x) - P.roll * x / (E.h * 0.5),
      s: (1 - P.sizeVar * E.rnd(i % E.n, 5)) * (1 + P.pop * g * g),
      o: wrapFade(r, E.m),
      b: 1 - P.edgeShade * e,
      blur: P.edgeBlur * e * e
    };
  }
};

// 3. Coverflow
export const coverflowTemplate: AlignCanvasTemplateDef = {
  id: 'coverflow',
  name: 'Coverflow',
  cat: 'carousel',
  n: 11,
  set: 'photos',
  aspect: 0.8,
  step: true,
  cardH: 1.15,
  perCard: 1.5,
  desc: 'The classic album-wall flip, softened by glass at the sides.',
  style: { glass: { on: true, mode: 'per', left: 1, right: 1, width: 0.22, refraction: 0.55 } },
  params: [
    { group: 'Layout', key: 'angle', label: 'Side angle', type: 'range', min: 0, max: 1.4, step: 0.01, def: 0.95 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.3 },
    { group: 'Layout', key: 'sideOffset', label: 'Side offset', type: 'range', min: 0.3, max: 1.2, step: 0.01, def: 0.66 },
    { group: 'Layout', key: 'sideDepth', label: 'Side depth', type: 'range', min: 0, max: 2.5, step: 0.01, def: 0.9 },
    { group: 'Layout', key: 'stackDepth', label: 'Stack depth', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0.05 },
    { group: 'Layout', key: 'sideScale', label: 'Side scale', type: 'range', min: 0.6, max: 1.2, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'lean', label: 'Lean in move', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'hop', label: 'Hop', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 0.8, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, 0, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, E.hold, E.ez);
    const r = rel(i, u, E.m);
    const a = Math.min(1, ab(r));
    const b2 = Math.max(0, ab(r) - 1);
    const tw = Math.sin(Math.PI * (u - Math.floor(u)));
    return {
      x: sgn(r) * (E.w * P.sideOffset * a + E.w * P.gap * b2),
      y: P.hop * tw * (1 - a) * E.h * 0.2,
      z: -a * P.sideDepth - b2 * P.stackDepth,
      ry: -sgn(r) * a * P.angle + P.lean * tw * 0.4,
      s: lerp(1, P.sideScale, a),
      o: wrapFade(r, E.m),
      b: 1 - P.sideShade * a,
      blur: P.sideBlur * a
    };
  }
};

// 4. Feed (Glass Feed)
export const feedTemplate: AlignCanvasTemplateDef = {
  id: 'feed',
  name: 'Glass Feed',
  cat: 'carousel',
  n: 9,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.95,
  dur: 18,
  frame: '9:16',
  desc: 'A vertical feed that melts into the top and bottom of the frame.',
  style: { glass: { on: true, mode: 'per', top: 1, bottom: 1, width: 0.22, refraction: 0.7, bulge: 0.3 } },
  params: [
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.08 },
    { group: 'Layout', key: 'lieBack', label: 'Lay back', type: 'range', min: 0, max: 1.1, step: 0.01, def: 0, off: true },
    { group: 'Layout', key: 'drum', label: 'Drum curve', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Layout', key: 'scatterZ', label: 'Depth scatter', type: 'range', min: 0, max: 1.5, step: 0.01, def: 0, off: true },
    { group: 'Motion', key: 'snake', label: 'Snake', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Centre scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'edgeShade', label: 'Edge shade', type: 'range', min: 0, max: 0.8, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'edgeBlur', label: 'Edge blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, 0, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const r = rel(i, E.p * E.n, E.m);
    const y = -r * E.h * (1 + P.gap);
    const c = 0.15 * P.drum;
    const e = clamp01(ab(y) / E.vy);
    const g = Math.max(0, 1 - ab(y) / (E.h * (1 + P.gap) * 1.5));
    return {
      m: M(RX(-P.lieBack), T(P.snake * E.w * 0.4 * Math.sin(r * TAU / 4), y, -c * y * y - P.scatterZ * E.rnd(i % E.n, 6)), RX(Math.atan(-2 * c * y))),
      s: 1 + P.pop * g * g,
      o: wrapFade(r, E.m),
      b: 1 - P.edgeShade * e,
      blur: P.edgeBlur * e * e
    };
  }
};

// 5. Lens Slider (Liquid Lens)
export const lensSliderTemplate: AlignCanvasTemplateDef = {
  id: 'lens-slider',
  name: 'Liquid Lens',
  cat: 'glass',
  n: 14,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.9,
  dur: 20,
  desc: 'A drop of real glass gliding over a row of images.',
  style: { lens: { on: true, mode: 'glass', shape: 'pill', w: 1.05, h: 0.46, refraction: 0.55, dispersion: 0.6, bevel: 0.6, frost: 0, magnify: 0.02, highlight: 0.9, shadow: 0.45, motion: 'sweep', tintA: 0.03 } },
  params: [
    // Layout
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'arc', label: 'Arc', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Layout', key: 'edgeTurn', label: 'Edge turn', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Layout', key: 'sizeVar', label: 'Size rhythm', type: 'range', min: 0, max: 0.6, step: 0.01, def: 0, off: true },
    // Motion
    { group: 'Motion', key: 'wave', label: 'Wave', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Motion', key: 'breathe', label: 'Breathe', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    // Look
    { group: 'Look', key: 'pop', label: 'Centre scale', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'edgeShade', label: 'Edge shade', type: 'range', min: 0, max: 0.8, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'edgeBlur', label: 'Edge blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    // Lens (post-processing effect)
    { group: 'Lens', key: 'lensShape', label: 'Shape', type: 'pills', options: { pill: 'Pill', circle: 'Circle', rect: 'Rect' }, def: 'pill' },
    { group: 'Lens', key: 'lensW', label: 'Width', type: 'range', min: 0.2, max: 2, step: 0.01, def: 1.05, unit: '×' },
    { group: 'Lens', key: 'lensH', label: 'Height', type: 'range', min: 0.1, max: 1, step: 0.01, def: 0.46, unit: '×' },
    { group: 'Lens', key: 'lensRefraction', label: 'Refraction', type: 'range', min: 0, max: 1, step: 0.01, def: 0.55 },
    { group: 'Lens', key: 'lensDispersion', label: 'Dispersion', type: 'range', min: 0, max: 1, step: 0.01, def: 0.6 },
    { group: 'Lens', key: 'lensBevel', label: 'Bevel', type: 'range', min: 0, max: 1, step: 0.01, def: 0.6 },
    { group: 'Lens', key: 'lensFrost', label: 'Frost', type: 'range', min: 0, max: 1, step: 0.01, def: 0 },
    { group: 'Lens', key: 'lensMagnify', label: 'Magnify', type: 'range', min: 0, max: 0.1, step: 0.001, def: 0.02 },
    { group: 'Lens', key: 'lensHighlight', label: 'Highlight', type: 'range', min: 0, max: 1, step: 0.01, def: 0.9 },
    { group: 'Lens', key: 'lensShadow', label: 'Shadow', type: 'range', min: 0, max: 1, step: 0.01, def: 0.45 },
    { group: 'Lens', key: 'lensMotion', label: 'Motion', type: 'pills', options: { sweep: 'Sweep', follow: 'Follow', static: 'Static' }, def: 'sweep' },
    { group: 'Lens', key: 'lensTintA', label: 'Tint Alpha', type: 'range', min: 0, max: 1, step: 0.01, def: 0.03 },
    { group: 'Lens', key: 'lensSpeed', label: 'Speed', type: 'range', min: 0.2, max: 3, step: 0.02, def: 1, unit: '×' },
    { group: 'Lens', key: 'lensColor', label: 'Lens tint', type: 'color', def: '#ffffff' },
    { group: 'Lens', key: 'lensTintStrength', label: 'Tint mix', type: 'range', min: 0, max: 100, step: 1, def: 10, unit: '%' },
    // Camera
    { group: 'Camera', key: 'perspective', label: 'Perspective', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5, off: true },
    { group: 'Camera', key: 'zoom', label: 'Zoom', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5, off: true },
    { group: 'Camera', key: 'orbit', label: 'Orbit', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Camera', key: 'tilt', label: 'Tilt', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5, off: true },
    { group: 'Camera', key: 'drift', label: 'Drift', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5, off: true },
    // Effects
    { group: 'Effects', key: 'grain', label: 'Grain', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Effects', key: 'vignette', label: 'Vignette', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Effects', key: 'bloom', label: 'Bloom', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Effects', key: 'chromatic', label: 'Chromatic', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Effects', key: 'contrast', label: 'Contrast', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5, off: true },
    { group: 'Effects', key: 'saturation', label: 'Saturation', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5, off: true },
    { group: 'Effects', key: 'exposure', label: 'Exposure', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5, off: true },
  ],
  camera: (P, E) => ({ eye: [0, 0, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const r = rel(i, E.p * E.n, E.m);
    const x = r * E.w * (1 + P.gap);
    const k = i % E.n;
    const e = clamp01(ab(x) / E.vx);
    const g = Math.max(0, 1 - ab(x) / (E.w * (1 + P.gap) * 1.5));
    return {
      x,
      y: -P.arc * 0.15 * x * x + P.wave * E.h * 0.4 * Math.sin(r * TAU / 4),
      rz: Math.atan(-0.3 * P.arc * x),
      ry: -P.edgeTurn * 0.8 * Math.max(-1, Math.min(1, x / E.asp)),
      s: (1 - P.sizeVar * E.rnd(k, 5)) * (1 + P.pop * g * g) * (1 + P.breathe * 0.12 * Math.sin(TAU * (2 * E.p + k * 0.37))),
      o: wrapFade(r, E.m),
      b: 1 - P.edgeShade * e,
      blur: P.edgeBlur * e * e
    };
  }
};

// 6. Slider
export const sliderTemplate: AlignCanvasTemplateDef = {
  id: 'slider',
  name: 'Slider',
  cat: 'carousel',
  n: 9,
  set: 'photos',
  aspect: 0.8,
  step: true,
  cardH: 1.15,
  perCard: 1.3,
  desc: 'A classic stepped slider with smaller, softer neighbours.',
  style: { glass: { on: true, mode: 'per', left: 1, right: 1, width: 0.16, refraction: 0.5 } },
  params: [
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'sideScale', label: 'Side scale', type: 'range', min: 0.5, max: 1, step: 0.01, def: 0.82 },
    { group: 'Layout', key: 'sideZ', label: 'Side depth', type: 'range', min: 0, max: 1.5, step: 0.01, def: 0, off: true },
    { group: 'Layout', key: 'sideTurn', label: 'Side rotation', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Layout', key: 'lift', label: 'Active lift', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'slideArc', label: 'Slide arc', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'sideRoll', label: 'Side roll', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Look', key: 'pop', label: 'Active scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0.25 },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 0.8, step: 0.01, def: 0.15 },
  ],
  camera: (P, E) => ({ eye: [0, 0, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, E.hold, E.ez);
    const r = rel(i, u, E.m);
    const k = Math.min(1, ab(r));
    const ac = Math.min(ab(r), 3);
    return {
      x: r * E.w * (1 + P.gap) * (1 - (1 - P.sideScale) * 0.5),
      y: P.lift * E.h * 0.12 * (1 - k) - P.slideArc * E.h * 0.12 * ac * ac,
      z: -P.sideZ * k,
      ry: -sgn(r) * P.sideTurn * k,
      rz: -sgn(r) * P.sideRoll * 0.15 * k + Math.atan(-P.slideArc * 0.25 * Math.max(-3, Math.min(3, r))),
      s: lerp(1, P.sideScale, k) * (1 + P.pop * (1 - k)),
      o: wrapFade(r, E.m),
      blur: k * P.sideBlur,
      b: 1 - P.sideShade * k
    };
  }
};

// 7. Arc Wheel
export const arcWheelTemplate: AlignCanvasTemplateDef = {
  id: 'arc-wheel',
  name: 'Arc Wheel',
  cat: 'carousel',
  n: 14,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.78,
  dur: 22,
  desc: 'Images roll along the rim of a giant wheel.',
  style: {},
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.2, unit: '×' },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.14 },
    { group: 'Layout', key: 'visArc', label: 'Visible arc', type: 'range', min: 0.3, max: 1.9, step: 0.01, def: 1.9 },
    { group: 'Layout', key: 'rimY', label: 'Wheel height', type: 'range', min: -1, max: 1.5, step: 0.01, def: 0.35 },
    { group: 'Layout', key: 'upright', label: 'Stay upright', type: 'range', min: 0, max: 1, step: 0.01, def: 0, percent: true },
    { group: 'Layout', key: 'tiltBack', label: 'Tilt back', type: 'range', min: 0, max: 1.2, step: 0.01, def: 0, off: true },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Motion', key: 'crest', label: 'Crest scale', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 0.8, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, 0, 5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const R = 3.2 * P.radius;
    const step = E.w * (1 + P.gap) / R;
    const r = rel(i, E.p * E.n, E.n);
    const a = r * step;
    const f = Math.min(1, ab(a) / 1.2);
    const y = R * Math.cos(a) - R + P.rimY + P.bob * E.h * 0.12 * Math.sin(TAU * (2 * E.p + i * 0.37));
    return {
      m: M(RX(-P.tiltBack), T(R * Math.sin(a), y, 0), RZ(-a * (1 - P.upright))),
      s: 1 + P.crest * Math.max(0, 1 - ab(a) / step),
      o: clamp01((P.visArc - ab(a)) * 3) * wrapFade(r, E.n),
      b: 1 - P.sideShade * f,
      blur: P.sideBlur * f
    };
  }
};

// 8. Sidestack
export const sidestackTemplate: AlignCanvasTemplateDef = {
  id: 'sidestack',
  name: 'Sidestack',
  cat: 'carousel',
  n: 7,
  set: 'photos',
  frame: '5:4',
  aspect: 0.8,
  step: true,
  cardH: 1.2,
  perCard: 1.4,
  desc: 'A deck fanned in depth; the front card slides away to the left.',
  style: { bg: { color: '#f4f4f4' } },
  params: [
    { group: 'Layout', key: 'spread', label: 'Spread', type: 'range', min: 0.2, max: 2, step: 0.01, def: 1 },
    { group: 'Layout', key: 'deckAngle', label: 'Deck angle', type: 'range', min: -1, max: 1.4, step: 0.01, def: 0.55 },
    { group: 'Layout', key: 'deckDepth', label: 'Deck depth', type: 'range', min: 0.1, max: 1, step: 0.01, def: 0.45 },
    { group: 'Layout', key: 'deckX', label: 'Deck offset', type: 'range', min: -0.5, max: 1.2, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'deckRise', label: 'Deck rise', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'exitDist', label: 'Exit distance', type: 'range', min: 0.5, max: 2.5, step: 0.01, def: 1.1 },
    { group: 'Motion', key: 'exitTurn', label: 'Exit turn', type: 'range', min: -1, max: 1.5, step: 0.01, def: 0.4 },
    { group: 'Motion', key: 'exitNear', label: 'Exit toward camera', type: 'range', min: 0, max: 1.5, step: 0.01, def: 0.6 },
    { group: 'Look', key: 'deckShade', label: 'Deck shade', type: 'range', min: 0, max: 0.2, step: 0.005, def: 0.1 },
    { group: 'Look', key: 'deckBlur', label: 'Deck blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, 0, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const n = E.n;
    const u = stepU(E.p, n, E.hold, E.ez);
    const r = wrap(i - u, n);
    if (r > n - 1) {
      const q = n - r;
      return { x: -E.w * P.deckX - q * E.w * P.exitDist, z: q * P.exitNear, ry: -P.deckAngle - q * P.exitTurn, o: 1 - q, zBias: 3 };
    }
    const o = r > n - 2 ? clamp01((n - 1 - r) * 2) : 1;
    return {
      x: -E.w * P.deckX + r * E.w * 0.34 * P.spread,
      y: r * E.h * 0.1 * P.deckRise,
      z: -r * P.deckDepth,
      ry: -P.deckAngle,
      o: o * clamp01(5.5 - r),
      b: 1 - r * P.deckShade,
      blur: r * P.deckBlur * 0.15
    };
  }
};

// 9. Elevator
export const elevatorTemplate: AlignCanvasTemplateDef = {
  id: 'elevator',
  name: 'Elevator',
  cat: 'carousel',
  n: 18,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.82,
  dur: 24,
  desc: 'Slanted columns ride up and down past each other.',
  style: { bg: { color: '#111214', type: 'solid', stops: ['#101113', '#1d1f24', '#ffffff', '#ffffff'] } },
  params: [
    { group: 'Layout', key: 'cols', label: 'Columns', type: 'range', min: 1, max: 5, step: 1, def: 3 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'slant', label: 'Slant', type: 'range', min: -0.6, max: 0.6, step: 0.01, def: -0.14 },
    { group: 'Layout', key: 'colSpace', label: 'Column spacing', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Layout', key: 'colOffset', label: 'Column offset', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Layout', key: 'colDepth', label: 'Column depth', type: 'range', min: 0, max: 1.5, step: 0.01, def: 0, off: true },
    { group: 'Motion', key: 'flow', label: 'Flow', type: 'seg', options: { alt: 'Alternate', same: 'Same way' }, def: 'alt' },
    { group: 'Motion', key: 'oddSpeed', label: 'Fast columns', type: 'range', min: 1, max: 3, step: 1, def: 1, unit: '×', hint: 'whole cycles per loop, so it stays seamless' },
    { group: 'Look', key: 'edgeShade', label: 'Edge shade', type: 'range', min: 0, max: 0.8, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'edgeBlur', label: 'Edge blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, 0, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const cols = Math.max(1, Math.round(P.cols));
    const m = E.m;
    const col = i % cols;
    const row = Math.floor(i / cols);
    const odd = col % 2;
    const dir = (odd && P.flow !== 1 ? -1 : 1) * (odd ? Math.round(P.oddSpeed) : 1);
    const r = rel(row, E.p * E.mb * dir, m);
    const x = (col - (cols - 1) / 2) * E.w * (1 + P.gap + P.colSpace);
    const y = (r + odd * P.colOffset) * E.h * (1 + P.gap);
    const c = Math.cos(P.slant), s = Math.sin(P.slant);
    const e = clamp01(ab(y) / E.vy);
    return {
      x: x * c - y * s,
      y: x * s + y * c,
      z: odd ? -P.colDepth : 0,
      rz: P.slant,
      o: wrapFade(r, m),
      b: 1 - P.edgeShade * e,
      blur: P.edgeBlur * e * e,
      img: (row % E.mb) * cols + col
    };
  }
};

// 10. Repeater (Image Repeater)
export const repeaterTemplate: AlignCanvasTemplateDef = {
  id: 'repeater',
  name: 'Image Repeater',
  cat: 'carousel',
  n: 24,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.55,
  dur: 26,
  desc: 'Rows of images scroll in alternating directions.',
  style: {},
  params: [
    { group: 'Layout', key: 'rows', label: 'Rows', type: 'range', min: 1, max: 5, step: 1, def: 3 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.12 },
    { group: 'Layout', key: 'rowSpace', label: 'Row spacing', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Layout', key: 'rowOffset', label: 'Row offset', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Layout', key: 'rowDepth', label: 'Row depth', type: 'range', min: 0, max: 1.5, step: 0.01, def: 0, off: true },
    { group: 'Layout', key: 'slant', label: 'Slant', type: 'range', min: -0.5, max: 0.5, step: 0.01, def: 0 },
    { group: 'Motion', key: 'flow', label: 'Flow', type: 'seg', options: { alt: 'Alternate', same: 'Same way' }, def: 'alt' },
    { group: 'Motion', key: 'altSpeed', label: 'Fast rows', type: 'range', min: 1, max: 3, step: 1, def: 1, unit: '×', hint: 'whole cycles per loop, so it stays seamless' },
    { group: 'Look', key: 'edgeShade', label: 'Edge shade', type: 'range', min: 0, max: 0.8, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'edgeBlur', label: 'Edge blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, 0, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const rows = Math.max(1, Math.round(P.rows));
    const m = E.m;
    const row = i % rows;
    const col = Math.floor(i / rows);
    const odd = row % 2;
    const mid = (rows - 1) / 2;
    const r = rel(col, E.p * E.mb * (odd && P.flow !== 1 ? -1 : 1) * (odd ? Math.round(P.altSpeed) : 1), m);
    const x = (r + odd * P.rowOffset) * E.w * (1 + P.gap);
    const y = (row - mid) * E.h * (1 + P.gap * 1.2 + P.rowSpace);
    const c = Math.cos(P.slant), s = Math.sin(P.slant);
    const e = clamp01(ab(x) / E.vx);
    return {
      x: x * c - y * s,
      y: x * s + y * c,
      z: -P.rowDepth * ab(row - mid),
      rz: P.slant,
      o: wrapFade(r, m),
      b: 1 - P.edgeShade * e,
      blur: P.edgeBlur * e * e,
      img: (col % E.mb) * rows + row
    };
  }
};

// 11. Melt Row
export const meltRowTemplate: AlignCanvasTemplateDef = {
  id: 'melt-row',
  name: 'Melt Row',
  cat: 'carousel',
  n: 12,
  set: 'photos',
  aspect: 0.8,
  cardH: 1,
  dur: 22,
  desc: 'One row of images melting into deep glass at both sides.',
  style: { glass: { on: true, mode: 'per', left: 1, right: 1, width: 0.34, refraction: 1, bulge: 0.6, dispersion: 0.9 } },
  params: [
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'dish', label: 'Curve away', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Layout', key: 'arc', label: 'Arc', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Layout', key: 'sizeVar', label: 'Size rhythm', type: 'range', min: 0, max: 0.6, step: 0.01, def: 0, off: true },
    { group: 'Motion', key: 'wave', label: 'Wave', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Centre scale', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'edgeShade', label: 'Edge shade', type: 'range', min: 0, max: 0.8, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'edgeBlur', label: 'Edge blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, 0, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const r = rel(i, E.p * E.n, E.m);
    const x = r * E.w * (1 + P.gap);
    const k = i % E.n;
    const e = clamp01(ab(x) / E.vx);
    const g = Math.max(0, 1 - ab(x) / (E.w * (1 + P.gap) * 1.5));
    return {
      x,
      y: -P.arc * 0.15 * x * x + P.wave * E.h * 0.4 * Math.sin(r * TAU / 4) + P.bob * E.h * 0.1 * Math.sin(TAU * (2 * E.p + k * 0.37)),
      z: -P.dish * 0.15 * x * x,
      ry: Math.atan(0.3 * P.dish * x),
      rz: Math.atan(-0.3 * P.arc * x),
      s: (1 - P.sizeVar * E.rnd(k, 5)) * (1 + P.pop * g * g),
      o: wrapFade(r, E.m),
      b: 1 - P.edgeShade * e,
      blur: P.edgeBlur * e * e
    };
  }
};

// 12. Glass Stream
export const glassStreamTemplate: AlignCanvasTemplateDef = {
  id: 'glass-stream',
  name: 'Glass Stream',
  cat: 'carousel',
  n: 15,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.62,
  dur: 24,
  frame: '9:16',
  desc: 'Three columns stream in opposite directions through glass at the top and bottom.',
  style: { glass: { on: true, mode: 'per', top: 1, bottom: 1, width: 0.2, refraction: 0.75, bulge: 0.35 } },
  params: [
    { group: 'Layout', key: 'cols', label: 'Columns', type: 'range', min: 3, max: 4, step: 1, def: 3 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.08 },
    { group: 'Layout', key: 'colSpace', label: 'Column spacing', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Layout', key: 'colOffset', label: 'Column offset', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Layout', key: 'colTurn', label: 'Column turn', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'flow', label: 'Flow', type: 'seg', options: { alt: 'Alternate', same: 'Same way' }, def: 'alt' },
    { group: 'Motion', key: 'oddSpeed', label: 'Fast columns', type: 'range', min: 1, max: 3, step: 1, def: 1, unit: '×' },
    { group: 'Look', key: 'edgeShade', label: 'Edge shade', type: 'range', min: 0, max: 0.8, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'edgeBlur', label: 'Edge blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, 0, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const cols = Math.max(3, Math.round(P.cols));
    const m = E.m;
    const col = i % cols;
    const row = Math.floor(i / cols);
    const odd = col % 2;
    const dir = (odd && P.flow !== 1 ? -1 : 1) * (odd ? Math.round(P.oddSpeed) : 1);
    const r = rel(row, E.p * E.mb * dir, m);
    const x = (col - (cols - 1) / 2) * E.w * (1 + P.gap + P.colSpace);
    const y = (r + odd * P.colOffset) * E.h * (1 + P.gap);
    const c = Math.cos(P.colTurn), s = Math.sin(P.colTurn);
    const e = clamp01(ab(y) / E.vy);
    return {
      x: x * c - y * s,
      y: x * s + y * c,
      z: 0,
      rz: P.colTurn,
      o: wrapFade(r, m),
      b: 1 - P.edgeShade * e,
      blur: P.edgeBlur * e * e,
      img: (row % E.mb) * cols + col
    };
  }
};

// Export all carousel templates
export const glassCarousel = new AlignCanvasTemplate(glassCarouselTemplate);
export const orbMarquee = new AlignCanvasTemplate(orbMarqueeTemplate);
export const coverflow = new AlignCanvasTemplate(coverflowTemplate);
export const feed = new AlignCanvasTemplate(feedTemplate);
export const lensSlider = new AlignCanvasTemplate(lensSliderTemplate);
export const slider = new AlignCanvasTemplate(sliderTemplate);
export const arcWheel = new AlignCanvasTemplate(arcWheelTemplate);
export const sidestack = new AlignCanvasTemplate(sidestackTemplate);
export const elevator = new AlignCanvasTemplate(elevatorTemplate);
export const repeater = new AlignCanvasTemplate(repeaterTemplate);
export const meltRow = new AlignCanvasTemplate(meltRowTemplate);
export const glassStream = new AlignCanvasTemplate(glassStreamTemplate);

export const carouselTemplates = [
  glassCarousel, orbMarquee, coverflow, feed, lensSlider, slider,
  arcWheel, sidestack, elevator, repeater, meltRow, glassStream
];