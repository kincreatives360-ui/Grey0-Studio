import { AlignCanvasTemplateDef } from './alignCanvasAdapter';
import { AlignCanvasTemplate } from './AlignCanvasTemplate';
import { TAU, M, T, RX, RY, RZ, clamp01, lerp, sgn, ab, wrap, wrapFade, stepU, rel } from './alignCanvasMath';

/* ===================== INFINITE GALLERY ===================== */

// 1. Infinite Gallery
export const infiniteGalleryTemplate: AlignCanvasTemplateDef = {
  id: 'infinite-gallery',
  name: 'Infinite Gallery',
  cat: 'infinite',
  n: 24,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.5,
  dur: 24,
  desc: 'Endless scrolling gallery with depth.',
  params: [
    { group: 'Layout', key: 'cols', label: 'Columns', type: 'range', min: 3, max: 8, step: 1, def: 4 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.08 },
    { group: 'Layout', key: 'depth', label: 'Depth variation', type: 'range', min: 0, max: 2, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'scroll', label: 'Scroll speed', type: 'range', min: 0, max: 2, step: 0.01, def: 1 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Hover scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const cols = Math.max(3, Math.round(P.cols));
    const col = i % cols;
    const row = Math.floor(i / cols);
    const midX = (cols - 1) / 2;
    const x = (col - midX) * E.w * (1 + P.gap);
    const z = -row * E.h * (1 + P.gap) * 0.5 - P.depth * (E.rnd(i, 3) - 0.5);
    const scroll = E.p * P.scroll * cols * E.w * (1 + P.gap);
    return { x: x + scroll, y: 0, z, s: 1 + P.pop, o: 1, b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 2. Infinite Carousel
export const infiniteCarouselTemplate: AlignCanvasTemplateDef = {
  id: 'infinite-carousel',
  name: 'Infinite Carousel',
  cat: 'infinite',
  n: 20,
  set: 'photos',
  aspect: 0.8,
  cardH: 1,
  dur: 22,
  desc: 'An infinite looping carousel.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'speed', label: 'Rotation speed', type: 'range', min: 0, max: 2, step: 0.01, def: 1 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { const R = E.w / (2 * Math.sin(Math.PI / E.n)) * P.radius; return { eye: [0, P.camH, R * 0.1], target: [0, 0, -R] }; },
  layout: (i, P, E) => {
    const R = E.w / (2 * Math.sin(Math.PI / E.n)) * P.radius;
    const a = (i / E.n - E.p * P.speed) * TAU;
    const c = Math.cos(a);
    return { x: Math.sin(a) * R, y: 0, z: c * R, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 3. Infinite Grid
export const infiniteGridTemplate: AlignCanvasTemplateDef = {
  id: 'infinite-grid',
  name: 'Infinite Grid',
  cat: 'infinite',
  n: 36,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.5,
  dur: 24,
  desc: 'Infinite grid that scrolls in both directions.',
  params: [
    { group: 'Layout', key: 'cols', label: 'Columns', type: 'range', min: 4, max: 10, step: 1, def: 6 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'scrollX', label: 'Horizontal scroll', type: 'range', min: -1, max: 1, step: 0.01, def: 0.5 },
    { group: 'Motion', key: 'scrollY', label: 'Vertical scroll', type: 'range', min: -1, max: 1, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'pop', label: 'Hover scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Edge shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Edge blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const cols = Math.max(4, Math.round(P.cols));
    const col = i % cols;
    const row = Math.floor(i / cols);
    const midX = (cols - 1) / 2;
    const x = (col - midX) * E.w * (1 + P.gap) + P.scrollX * E.w * 0.5;
    const y = -row * E.h * (1 + P.gap) + P.scrollY * E.h * 0.5;
    return { x, y, z: 0, s: 1 + P.pop, o: 1, b: 1, blur: 0 };
  }
};

// 4. Infinite Spiral
export const infiniteSpiralTemplate: AlignCanvasTemplateDef = {
  id: 'infinite-spiral',
  name: 'Infinite Spiral',
  cat: 'infinite',
  n: 32,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.5,
  dur: 26,
  desc: 'An infinite spiral that keeps growing.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Base radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1, unit: '×' },
    { group: 'Layout', key: 'growth', label: 'Growth per turn', type: 'range', min: 0, max: 2, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'rise', label: 'Rise per turn', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'turns', label: 'Visible turns', type: 'range', min: 1, max: 6, step: 0.1, def: 3 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { const R = P.radius + P.growth * P.turns; return { eye: [0, P.camH, R * 1.5], target: [0, 0, 0] }; },
  layout: (i, P, E) => {
    const u = i / E.n;
    const a = (u * P.turns - E.p * P.spin) * TAU;
    const R = P.radius + u * P.growth * P.turns;
    const c = Math.cos(a);
    const y = u * E.h * P.rise * P.turns;
    return { x: Math.sin(a) * R, y, z: c * R, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 5. Infinite Deck
export const infiniteDeckTemplate: AlignCanvasTemplateDef = {
  id: 'infinite-deck',
  name: 'Infinite Deck',
  cat: 'infinite',
  n: 20,
  set: 'photos',
  frame: '5:4',
  aspect: 0.8,
  cardH: 1.3,
  perCard: 1.5,
  desc: 'An infinite deck of cards.',
  params: [
    { group: 'Layout', key: 'spread', label: 'Spread', type: 'range', min: 0.2, max: 2, step: 0.01, def: 1 },
    { group: 'Layout', key: 'deckDepth', label: 'Deck depth', type: 'range', min: 0.1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Layout', key: 'deckRise', label: 'Deck rise', type: 'range', min: -1, max: 1, step: 0.01, def: 0.1 },
    { group: 'Motion', key: 'flow', label: 'Flow speed', type: 'range', min: 0, max: 2, step: 0.01, def: 1 },
    { group: 'Look', key: 'deckShade', label: 'Deck shade', type: 'range', min: 0, max: 0.2, step: 0.005, def: 0.1 },
    { group: 'Look', key: 'deckBlur', label: 'Deck blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, 0, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = E.p * P.flow * E.n;
    const r = wrap(i - u, E.n);
    return { x: r * E.w * 0.3 * P.spread, y: r * E.h * 0.1 * P.deckRise, z: -r * P.deckDepth, ry: 0, o: wrapFade(r, E.n), b: 1 - r * P.deckShade, blur: r * P.deckBlur * 0.1 };
  }
};

// 6. Infinite Strip
export const infiniteStripTemplate: AlignCanvasTemplateDef = {
  id: 'infinite-strip',
  name: 'Infinite Strip',
  cat: 'infinite',
  n: 24,
  set: 'photos',
  aspect: 2,
  cardH: 0.4,
  dur: 20,
  desc: 'A horizontal strip that scrolls infinitely.',
  params: [
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'speed', label: 'Scroll speed', type: 'range', min: -2, max: 2, step: 0.01, def: 1 },
    { group: 'Look', key: 'pop', label: 'Hover scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'edgeShade', label: 'Edge shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'edgeBlur', label: 'Edge blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const r = rel(i, E.p * E.n * P.speed, E.m);
    const x = r * E.w * (1 + P.gap);
    return { x, y: 0, z: 0, s: 1 + P.pop, o: wrapFade(r, E.m), b: 1 - P.edgeShade, blur: P.edgeBlur };
  }
};

// 7. Infinite Cylinder
export const infiniteCylinderTemplate: AlignCanvasTemplateDef = {
  id: 'infinite-cylinder',
  name: 'Infinite Cylinder',
  cat: 'infinite',
  n: 24,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.7,
  dur: 22,
  desc: 'Infinite vertical cylinder.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.2, unit: '×' },
    { group: 'Layout', key: 'rows', label: 'Rows', type: 'range', min: 2, max: 8, step: 1, def: 4 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -2, max: 2, step: 0.01, def: 0.5 },
    { group: 'Motion', key: 'rise', label: 'Vertical rise', type: 'range', min: -2, max: 2, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { const R = E.w / (2 * Math.sin(Math.PI / (E.n / P.rows))) * P.radius; return { eye: [0, P.camH, R * 0.15], target: [0, 0, 0] }; },
  layout: (i, P, E) => {
    const rows = Math.max(2, Math.round(P.rows));
    const row = Math.floor(i / (E.n / rows));
    const col = i % (E.n / rows);
    const a = (col / (E.n / rows) - E.p * P.spin) * TAU;
    const c = Math.cos(a);
    const y = row * E.h * (1 + P.gap) + E.p * P.rise * rows * E.h;
    const R = E.w / (2 * Math.sin(Math.PI / (E.n / rows))) * P.radius;
    return { x: Math.sin(a) * R, y, z: c * R, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 8. Infinite Sphere
export const infiniteSphereTemplate: AlignCanvasTemplateDef = {
  id: 'infinite-sphere',
  name: 'Infinite Sphere',
  cat: 'infinite',
  n: 48,
  set: 'photos',
  aspect: 1,
  cardH: 0.4,
  dur: 28,
  desc: 'Infinite sphere with cards.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'density', label: 'Density', type: 'range', min: 0.5, max: 2, step: 0.1, def: 1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, P.radius * 1.5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const R = P.radius;
    const u = i / E.n;
    const v = Math.acos(1 - 2 * u) * P.density;
    const a = (u * 12 - E.p * P.spin) * TAU;
    const c = Math.cos(a);
    return { x: Math.sin(v) * Math.sin(a) * R, y: Math.cos(v) * R, z: Math.sin(v) * c * R, ry: -a, rx: -v + Math.PI / 2, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 9. Infinite Torus
export const infiniteTorusTemplate: AlignCanvasTemplateDef = {
  id: 'infinite-torus',
  name: 'Infinite Torus',
  cat: 'infinite',
  n: 40,
  set: 'photos',
  aspect: 1,
  cardH: 0.5,
  dur: 26,
  desc: 'Infinite torus.',
  params: [
    { group: 'Layout', key: 'majorR', label: 'Major radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'minorR', label: 'Minor radius', type: 'range', min: 0.2, max: 2, step: 0.01, def: 0.6, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { const R = P.majorR + P.minorR; return { eye: [0, P.camH, R * 1.5], target: [0, 0, 0] }; },
  layout: (i, P, E) => {
    const u = i / E.n;
    const v = (i % 10) / 10;
    const a = (u * 8 - E.p * P.spin) * TAU;
    const R = P.majorR + P.minorR * Math.cos(v * TAU);
    const c = Math.cos(a);
    return { x: Math.sin(a) * R, y: P.minorR * Math.sin(v * TAU), z: c * R, ry: -a, rx: -v * TAU, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 10. Infinite Wave
export const infiniteWaveTemplate: AlignCanvasTemplateDef = {
  id: 'infinite-wave',
  name: 'Infinite Wave',
  cat: 'infinite',
  n: 30,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.5,
  dur: 24,
  desc: 'Infinite wave of cards.',
  params: [
    { group: 'Layout', key: 'amplitude', label: 'Amplitude', type: 'range', min: 0, max: 2, step: 0.01, def: 1 },
    { group: 'Layout', key: 'frequency', label: 'Frequency', type: 'range', min: 1, max: 6, step: 1, def: 3 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'speed', label: 'Wave speed', type: 'range', min: -2, max: 2, step: 0.01, def: 1 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const cols = 6;
    const col = i % cols;
    const row = Math.floor(i / cols);
    const midX = (cols - 1) / 2;
    const x = (col - midX) * E.w * (1 + P.gap);
    const a = (col / cols - E.p * P.speed) * TAU * P.frequency;
    const y = Math.sin(a + row * 0.5) * P.amplitude * E.h * 0.5;
    return { x, y, z: -row * E.h * (1 + P.gap) * 0.5, s: 1 + P.pop, o: 1, b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 11. Infinite Field
export const infiniteFieldTemplate: AlignCanvasTemplateDef = {
  id: 'infinite-field',
  name: 'Infinite Field',
  cat: 'infinite',
  n: 50,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.4,
  dur: 28,
  desc: 'Infinite field of cards with depth.',
  params: [
    { group: 'Layout', key: 'cols', label: 'Columns', type: 'range', min: 5, max: 12, step: 1, def: 8 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'depth', label: 'Depth variation', type: 'range', min: 0, max: 3, step: 0.01, def: 1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'scroll', label: 'Scroll speed', type: 'range', min: -2, max: 2, step: 0.01, def: 1 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const cols = Math.max(5, Math.round(P.cols));
    const col = i % cols;
    const row = Math.floor(i / cols);
    const midX = (cols - 1) / 2;
    const x = (col - midX) * E.w * (1 + P.gap);
    const z = -row * E.h * (1 + P.gap) * 0.5 - P.depth * (E.rnd(i, 3) - 0.5);
    const scroll = E.p * P.scroll * cols * E.w * (1 + P.gap);
    return { x: x + scroll, y: 0, z, s: 1 + P.pop, o: 1, b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 12. Infinite Helix
export const infiniteHelixTemplate: AlignCanvasTemplateDef = {
  id: 'infinite-helix',
  name: 'Infinite Helix',
  cat: 'infinite',
  n: 40,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.5,
  dur: 28,
  desc: 'Infinite double helix.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.2, unit: '×' },
    { group: 'Layout', key: 'rise', label: 'Rise per turn', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'turns', label: 'Visible turns', type: 'range', min: 1, max: 6, step: 0.1, def: 3 },
    { group: 'Layout', key: 'strandGap', label: 'Strand gap', type: 'range', min: 0, max: 2, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { const R = E.w / (2 * Math.sin(Math.PI / (E.n / 2))) * P.radius; return { eye: [0, P.camH, R * 1.5], target: [0, 0, 0] }; },
  layout: (i, P, E) => {
    const u = i / E.n;
    const strand = i % 2;
    const idx = Math.floor(i / 2);
    const a = (idx / (E.n / 2) * P.turns - E.p * P.spin) * TAU;
    const t = idx / (E.n / 2);
    const c = Math.cos(a);
    const z = c * (P.radius + u * 0.5);
    const y = t * E.h * P.rise * P.turns + strand * P.strandGap;
    return { x: Math.sin(a) * (P.radius + u * 0.5) * (strand === 0 ? 1 : -1), y, z, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 13. Infinite Mobius
export const infiniteMobiusTemplate: AlignCanvasTemplateDef = {
  id: 'infinite-mobius',
  name: 'Infinite Möbius',
  cat: 'infinite',
  n: 32,
  set: 'photos',
  aspect: 1,
  cardH: 0.5,
  dur: 26,
  desc: 'Infinite Möbius strip.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'width', label: 'Strip width', type: 'range', min: 0.2, max: 1, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'twists', label: 'Twists per loop', type: 'range', min: 0.5, max: 3, step: 0.5, def: 1 },
    { group: 'Layout', key: 'loops', label: 'Loops', type: 'range', min: 1, max: 4, step: 1, def: 2 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, P.radius * 1.5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = i / E.n;
    const a = (u * P.loops - E.p * P.spin) * TAU;
    const v = (i % 10) / 10;
    const t = a * P.twists;
    const c = Math.cos(a);
    const R = P.radius;
    const w = P.width / 2;
    return { x: (R + w * Math.cos(t / 2)) * Math.cos(a), y: w * Math.sin(t / 2), z: (R + w * Math.cos(t / 2)) * Math.sin(a), ry: -a, rx: -t / 2, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// Export all infinite gallery templates
export const infiniteGallery = new AlignCanvasTemplate(infiniteGalleryTemplate);
export const infiniteCarousel = new AlignCanvasTemplate(infiniteCarouselTemplate);
export const infiniteGrid = new AlignCanvasTemplate(infiniteGridTemplate);
export const infiniteSpiral = new AlignCanvasTemplate(infiniteSpiralTemplate);
export const infiniteDeck = new AlignCanvasTemplate(infiniteDeckTemplate);
export const infiniteStrip = new AlignCanvasTemplate(infiniteStripTemplate);
export const infiniteCylinder = new AlignCanvasTemplate(infiniteCylinderTemplate);
export const infiniteSphere = new AlignCanvasTemplate(infiniteSphereTemplate);
export const infiniteTorus = new AlignCanvasTemplate(infiniteTorusTemplate);
export const infiniteWave = new AlignCanvasTemplate(infiniteWaveTemplate);
export const infiniteField = new AlignCanvasTemplate(infiniteFieldTemplate);
export const infiniteHelix = new AlignCanvasTemplate(infiniteHelixTemplate);
export const infiniteMobius = new AlignCanvasTemplate(infiniteMobiusTemplate);

export const infiniteGalleryTemplates = [
  infiniteGallery, infiniteCarousel, infiniteGrid, infiniteSpiral, infiniteDeck,
  infiniteStrip, infiniteCylinder, infiniteSphere, infiniteTorus, infiniteWave,
  infiniteField, infiniteHelix, infiniteMobius
];