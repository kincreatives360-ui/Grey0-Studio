import { AlignCanvasTemplateDef } from './alignCanvasAdapter';
import { AlignCanvasTemplate } from './AlignCanvasTemplate';
import { TAU, M, T, RX, RY, RZ, clamp01, lerp, sgn, ab, wrap, wrapFade, stepU, rel } from './alignCanvasMath';

/* ===================== LIQUID GLASS ===================== */

// 1. Glass Carousel (already in carousels.ts, but this is the liquid glass version)
export const glassCarousel2Template: AlignCanvasTemplateDef = {
  id: 'glass-carousel-2',
  name: 'Glass Carousel II',
  cat: 'glass',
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
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.2 },
    { group: 'Layout', key: 'curve', label: 'Curve', type: 'range', min: 0, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Layout', key: 'ellipse', label: 'Ellipse', type: 'range', min: 0.6, max: 1.6, step: 0.01, def: 1, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'rimWave', label: 'Rim wave', type: 'range', min: 0, max: 0.6, step: 0.01, def: 0, off: true },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.3, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { const R = E.w / (2 * Math.sin(Math.PI / E.n)) * P.radius * (1 + P.gap); return { eye: [0, P.camH, R * 0.12], target: [0, 0, -R] }; },
  layout: (i, P, E) => {
    const R = E.w / (2 * Math.sin(Math.PI / E.n)) * P.radius * (1 + P.gap);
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

// 2. Liquid Lens (already in carousels.ts as lens-slider)
export const liquidLensTemplate: AlignCanvasTemplateDef = {
  id: 'liquid-lens',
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
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'arc', label: 'Arc', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Layout', key: 'edgeTurn', label: 'Edge turn', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Layout', key: 'sizeVar', label: 'Size rhythm', type: 'range', min: 0, max: 0.6, step: 0.01, def: 0, off: true },
    { group: 'Motion', key: 'wave', label: 'Wave', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Motion', key: 'breathe', label: 'Breathe', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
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

// 3. Glass Feed (already in carousels.ts as feed)
export const glassFeedTemplate: AlignCanvasTemplateDef = {
  id: 'glass-feed',
  name: 'Glass Feed',
  cat: 'glass',
  n: 9,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.95,
  dur: 18,
  frame: '9:16',
  desc: 'A vertical feed that melts into the top and bottom of the frame.',
  style: { glass: { on: true, mode: 'per', top: 1, bottom: 1, width: 0.22, refraction: 0.7, bulge: 0.3 } },
  params: [
    // Layout
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.08 },
    { group: 'Layout', key: 'lieBack', label: 'Lay back', type: 'range', min: 0, max: 1.1, step: 0.01, def: 0, off: true },
    { group: 'Layout', key: 'drum', label: 'Drum curve', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Layout', key: 'scatterZ', label: 'Depth scatter', type: 'range', min: 0, max: 1.5, step: 0.01, def: 0, off: true },
    // Motion
    { group: 'Motion', key: 'snake', label: 'Snake', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    // Look
    { group: 'Look', key: 'pop', label: 'Centre scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'edgeShade', label: 'Edge shade', type: 'range', min: 0, max: 0.8, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'edgeBlur', label: 'Edge blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    // Glass
    { group: 'Glass', key: 'glassMode', label: 'Mode', type: 'pills', options: { all: 'All', per: 'Per edge' }, def: 'per' },
    { group: 'Glass', key: 'glassTop', label: 'Top', type: 'range', min: 0, max: 1, step: 0.01, def: 1, off: true },
    { group: 'Glass', key: 'glassBottom', label: 'Bottom', type: 'range', min: 0, max: 1, step: 0.01, def: 1, off: true },
    { group: 'Glass', key: 'glassLeft', label: 'Left', type: 'range', min: 0, max: 1, step: 0.01, def: 1, off: true },
    { group: 'Glass', key: 'glassRight', label: 'Right', type: 'range', min: 0, max: 1, step: 0.01, def: 1, off: true },
    { group: 'Glass', key: 'glassWidth', label: 'Width', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.22 },
    { group: 'Glass', key: 'glassSmear', label: 'Smear', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Glass', key: 'glassStretch', label: 'Stretch', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Glass', key: 'glassBulge', label: 'Bulge', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Glass', key: 'glassCurve', label: 'Curve', type: 'pills', options: { panel: 'Panel', lens: 'Lens', wave: 'Wave' }, def: 'lens' },
    { group: 'Glass', key: 'glassDispersion', label: 'Dispersion', type: 'range', min: 0, max: 1, step: 0.01, def: 0.7 },
    { group: 'Glass', key: 'glassSoften', label: 'Soften', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Glass', key: 'glassFeather', label: 'Feather', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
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
    // Card glass
    { group: 'Look', key: 'cardGlass', label: 'Card glass', type: 'toggle', options: ['On', 'Off'], def: false, off: true },
    // Liquid lens
    { group: 'Look', key: 'liquidLens', label: 'Liquid lens', type: 'toggle', options: ['On', 'Off'], def: false, off: true },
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

// 4. Glass Stream (already in carousels.ts as glass-stream)
export const glassStreamTemplate: AlignCanvasTemplateDef = {
  id: 'glass-stream',
  name: 'Glass Stream',
  cat: 'glass',
  n: 15,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.62,
  dur: 24,
  frame: '9:16',
  desc: 'Three columns stream in opposite directions through glass at the top and bottom.',
  style: { glass: { on: true, mode: 'per', top: 1, bottom: 1, width: 0.2, refraction: 0.75, bulge: 0.35 } },
  params: [
    // Layout
    { group: 'Layout', key: 'cols', label: 'Columns', type: 'range', min: 3, max: 4, step: 1, def: 3 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.08 },
    { group: 'Layout', key: 'colSpace', label: 'Column spacing', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Layout', key: 'colOffset', label: 'Column offset', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Layout', key: 'colTurn', label: 'Column turn', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    // Motion
    { group: 'Motion', key: 'flow', label: 'Flow', type: 'seg', options: { alt: 'Alternate', same: 'Same way' }, def: 'alt' },
    { group: 'Motion', key: 'oddSpeed', label: 'Fast columns', type: 'range', min: 1, max: 3, step: 1, def: 1, unit: '×' },
    // Look
    { group: 'Look', key: 'edgeShade', label: 'Edge shade', type: 'range', min: 0, max: 0.8, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'edgeBlur', label: 'Edge blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    // Glass
    { group: 'Glass', key: 'glassMode', label: 'Mode', type: 'pills', options: { all: 'All', per: 'Per edge' }, def: 'per' },
    { group: 'Glass', key: 'glassTop', label: 'Top', type: 'range', min: 0, max: 1, step: 0.01, def: 1, off: true },
    { group: 'Glass', key: 'glassBottom', label: 'Bottom', type: 'range', min: 0, max: 1, step: 0.01, def: 1, off: true },
    { group: 'Glass', key: 'glassLeft', label: 'Left', type: 'range', min: 0, max: 1, step: 0.01, def: 1, off: true },
    { group: 'Glass', key: 'glassRight', label: 'Right', type: 'range', min: 0, max: 1, step: 0.01, def: 1, off: true },
    { group: 'Glass', key: 'glassWidth', label: 'Width', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.2 },
    { group: 'Glass', key: 'glassSmear', label: 'Smear', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Glass', key: 'glassStretch', label: 'Stretch', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Glass', key: 'glassBulge', label: 'Bulge', type: 'range', min: 0, max: 1, step: 0.01, def: 0.35 },
    { group: 'Glass', key: 'glassCurve', label: 'Curve', type: 'pills', options: { panel: 'Panel', lens: 'Lens', wave: 'Wave' }, def: 'lens' },
    { group: 'Glass', key: 'glassDispersion', label: 'Dispersion', type: 'range', min: 0, max: 1, step: 0.01, def: 0.75 },
    { group: 'Glass', key: 'glassSoften', label: 'Soften', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Glass', key: 'glassFeather', label: 'Feather', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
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
    // Card glass
    { group: 'Look', key: 'cardGlass', label: 'Card glass', type: 'toggle', options: ['On', 'Off'], def: false, off: true },
    // Liquid lens
    { group: 'Look', key: 'liquidLens', label: 'Liquid lens', type: 'toggle', options: ['On', 'Off'], def: false, off: true },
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

// Export all liquid glass templates
export const glassCarousel2 = new AlignCanvasTemplate(glassCarousel2Template);
export const liquidLens = new AlignCanvasTemplate(liquidLensTemplate);
export const glassFeed = new AlignCanvasTemplate(glassFeedTemplate);
export const glassStream = new AlignCanvasTemplate(glassStreamTemplate);

export const liquidGlassTemplates = [
  glassCarousel2, liquidLens, glassFeed, glassStream
];