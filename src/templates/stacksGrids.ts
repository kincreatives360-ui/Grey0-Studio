import { AlignCanvasTemplateDef } from './alignCanvasAdapter';
import { AlignCanvasTemplate } from './AlignCanvasTemplate';
import { TAU, M, T, RX, RY, RZ, clamp01, lerp, sgn, ab, wrap, wrapFade, stepU, rel } from './alignCanvasMath';

/* ===================== STACK & GRID ===================== */

// 1. Stack
export const stackTemplate: AlignCanvasTemplateDef = {
  id: 'stack',
  name: 'Stack',
  cat: 'stack',
  n: 8,
  set: 'photos',
  frame: '5:4',
  aspect: 0.8,
  step: true,
  cardH: 1.3,
  perCard: 1.4,
  desc: 'A deck of cards that fans out.',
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

// 2. Fan
export const fanTemplate: AlignCanvasTemplateDef = {
  id: 'fan',
  name: 'Fan',
  cat: 'stack',
  n: 10,
  set: 'photos',
  frame: '5:4',
  aspect: 0.8,
  step: true,
  cardH: 1.2,
  perCard: 1.3,
  desc: 'Cards fan out from a pivot point.',
  params: [
    { group: 'Layout', key: 'angle', label: 'Fan angle', type: 'range', min: 0, max: 2, step: 0.01, def: 1 },
    { group: 'Layout', key: 'pivot', label: 'Pivot', type: 'seg', options: { center: 'Center', left: 'Left', right: 'Right' }, def: 'center' },
    { group: 'Layout', key: 'overlap', label: 'Overlap', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, E.hold, E.ez);
    const r = rel(i, u, E.m);
    const pivots = [-0.5, 0, -(E.n - 1)]; // center=0, left=1, right=2
    const base = (E.n - 1) * 0.5 + (pivots[P.pivot] ?? -0.5);
    const a = (r - base) * P.angle * 0.2;
    const c = Math.cos(a);
    return { x: Math.sin(a) * E.w * 0.5 * P.overlap, y: P.bob * E.h * 0.1 * Math.sin(TAU * (2 * E.p + i * 0.37)), z: -Math.abs(r) * 0.2, ry: a, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.m), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 3. Grid
export const gridTemplate: AlignCanvasTemplateDef = {
  id: 'grid',
  name: 'Grid',
  cat: 'stack',
  n: 16,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.6,
  dur: 20,
  desc: 'A grid of images that can scroll.',
  params: [
    { group: 'Layout', key: 'cols', label: 'Columns', type: 'range', min: 2, max: 6, step: 1, def: 4 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.08 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'scroll', label: 'Scroll', type: 'range', min: 0, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Hover scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Edge shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Edge blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const cols = Math.max(2, Math.round(P.cols));
    const col = i % cols;
    const row = Math.floor(i / cols);
    const midX = (cols - 1) / 2;
    const x = (col - midX) * E.w * (1 + P.gap);
    const y = -row * E.h * (1 + P.gap);
    const e = clamp01(ab(x) / E.vx);
    return { x, y, z: 0, s: 1 + P.pop * Math.max(0, 1 - e), o: wrapFade(x / E.w, cols), b: 1 - P.sideShade * e, blur: P.sideBlur * e * e };
  }
};

// 4. Masonry
export const masonryTemplate: AlignCanvasTemplateDef = {
  id: 'masonry',
  name: 'Masonry',
  cat: 'stack',
  n: 20,
  set: 'photos',
  aspect: 1.2,
  cardH: 0.7,
  dur: 22,
  desc: 'A masonry-style grid with varying heights.',
  params: [
    { group: 'Layout', key: 'cols', label: 'Columns', type: 'range', min: 2, max: 5, step: 1, def: 3 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.08 },
    { group: 'Layout', key: 'heightVar', label: 'Height variation', type: 'range', min: 0, max: 1, step: 0.01, def: 0.4 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'scroll', label: 'Scroll', type: 'range', min: 0, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Hover scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'edgeShade', label: 'Edge shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'edgeBlur', label: 'Edge blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const cols = Math.max(2, Math.round(P.cols));
    const col = i % cols;
    const row = Math.floor(i / cols);
    const midX = (cols - 1) / 2;
    const x = (col - midX) * E.w * (1 + P.gap);
    const h = 1 + P.heightVar * (E.rnd(i, 3) - 0.5) * 0.5;
    const y = -row * E.h * (1 + P.gap) * h;
    const e = clamp01(ab(x) / E.vx);
    return { x, y, z: 0, s: h * (1 + P.pop * Math.max(0, 1 - e)), o: wrapFade(x / E.w, cols), b: 1 - P.edgeShade * e, blur: P.edgeBlur * e * e };
  }
};

// 5. Tilt Grid
export const tiltGridTemplate: AlignCanvasTemplateDef = {
  id: 'tilt-grid',
  name: 'Tilt Grid',
  cat: 'stack',
  n: 12,
  set: 'photos',
  aspect: 1.2,
  cardH: 0.7,
  dur: 20,
  desc: 'A tilted grid wall with glass edges.',
  style: { glass: { on: true, mode: 'per', left: 1, right: 1, top: 1, bottom: 1, width: 0.15, refraction: 0.5 } },
  params: [
    { group: 'Layout', key: 'cols', label: 'Columns', type: 'range', min: 2, max: 5, step: 1, def: 3 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'tilt', label: 'Wall tilt', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const cols = Math.max(2, Math.round(P.cols));
    const col = i % cols;
    const row = Math.floor(i / cols);
    const midX = (cols - 1) / 2;
    const midY = (Math.ceil(E.n / cols) - 1) / 2;
    const x = (col - midX) * E.w * (1 + P.gap);
    const y = -(row - midY) * E.h * (1 + P.gap);
    const m = M(RX(-P.tilt * 0.5), T(x, y, 0));
    return { m, s: 1 + P.pop * 0.2, o: 1, b: 1 - P.sideShade * 0.3, blur: P.sideBlur * 0.2 };
  }
};

// 6. Scatter
export const scatterTemplate: AlignCanvasTemplateDef = {
  id: 'scatter',
  name: 'Scatter',
  cat: 'stack',
  n: 24,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.5,
  dur: 22,
  desc: 'Randomly scattered cards that organize into a grid.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Scatter radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 2, unit: '×' },
    { group: 'Layout', key: 'organization', label: 'Organization', type: 'range', min: 0, max: 1, step: 0.01, def: 0 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Hover scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'edgeShade', label: 'Edge shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'edgeBlur', label: 'Edge blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const rnd = (i: number, k: number) => { let h = i * 374761393 + k * 668265263; h = (h ^ (h >>> 13)) * 1199540897; h = (h ^ (h >>> 16)) * 1199540897; return (h >>> 0) / 4294967296; };
    const cols = Math.sqrt(E.n);
    const col = i % cols;
    const row = Math.floor(i / cols);
    const midX = (cols - 1) / 2;
    const midY = (cols - 1) / 2;
    const gx = (col - midX) * E.w * 0.6;
    const gy = -(row - midY) * E.h * 0.6;
    const rx = (rnd(i, 1) - 0.5) * 2;
    const ry = (rnd(i, 2) - 0.5) * 2;
    const x = lerp(rx * E.w * P.radius, gx, P.organization);
    const y = lerp(ry * E.h * P.radius, gy, P.organization);
    return { x, y, z: 0, s: 1 + P.pop, o: 1, b: 1, blur: 0 };
  }
};

// 7. Field
export const fieldTemplate: AlignCanvasTemplateDef = {
  id: 'field',
  name: 'Field',
  cat: 'stack',
  n: 36,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.4,
  dur: 24,
  desc: 'A field of cards with depth.',
  params: [
    { group: 'Layout', key: 'cols', label: 'Columns', type: 'range', min: 4, max: 10, step: 1, def: 6 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'depth', label: 'Depth variation', type: 'range', min: 0, max: 2, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const cols = Math.max(4, Math.round(P.cols));
    const col = i % cols;
    const row = Math.floor(i / cols);
    const midX = (cols - 1) / 2;
    const x = (col - midX) * E.w * (1 + P.gap);
    const z = -row * E.h * (1 + P.gap) * 0.5 - P.depth * (E.rnd(i, 3) - 0.5);
    return { x, y: 0, z, s: 1 + P.pop, o: 1, b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 8. Deck
export const deckTemplate: AlignCanvasTemplateDef = {
  id: 'deck',
  name: 'Deck',
  cat: 'stack',
  n: 10,
  set: 'photos',
  frame: '5:4',
  aspect: 0.8,
  step: true,
  cardH: 1.3,
  perCard: 1.5,
  desc: 'A deck of cards with realistic physics.',
  params: [
    { group: 'Layout', key: 'spread', label: 'Spread', type: 'range', min: 0.2, max: 2, step: 0.01, def: 1 },
    { group: 'Layout', key: 'fan', label: 'Fan angle', type: 'range', min: 0, max: 2, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'deckDepth', label: 'Deck depth', type: 'range', min: 0.1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Layout', key: 'deckRise', label: 'Deck rise', type: 'range', min: -1, max: 1, step: 0.01, def: 0.1 },
    { group: 'Motion', key: 'exitDist', label: 'Exit distance', type: 'range', min: 0.5, max: 2.5, step: 0.01, def: 1 },
    { group: 'Motion', key: 'exitTurn', label: 'Exit turn', type: 'range', min: -1, max: 1.5, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'deckShade', label: 'Deck shade', type: 'range', min: 0, max: 0.2, step: 0.005, def: 0.08 },
    { group: 'Look', key: 'deckBlur', label: 'Deck blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, 0, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, E.hold, E.ez);
    const r = wrap(i - u, E.n);
    if (r > E.n - 1) {
      const q = E.n - r;
      return { x: -q * E.w * P.exitDist, z: q * 0.5, ry: -q * P.exitTurn, o: 1 - q, zBias: 3 };
    }
    const a = r * P.fan * 0.2;
    return { x: r * E.w * 0.3 * P.spread, y: r * E.h * 0.1 * P.deckRise, z: -r * P.deckDepth, ry: a, o: wrapFade(r, E.n), b: 1 - r * P.deckShade, blur: r * P.deckBlur * 0.1 };
  }
};

// 9. Magazine
export const magazineTemplate: AlignCanvasTemplateDef = {
  id: 'magazine',
  name: 'Magazine',
  cat: 'stack',
  n: 6,
  set: 'photos',
  frame: '5:4',
  aspect: 0.7,
  step: true,
  cardH: 1.4,
  perCard: 1.6,
  desc: 'Magazine spreads that flip like pages.',
  params: [
    { group: 'Layout', key: 'spread', label: 'Spread', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1 },
    { group: 'Layout', key: 'depth', label: 'Page depth', type: 'range', min: 0, max: 1, step: 0.01, def: 0.2 },
    { group: 'Layout', key: 'curl', label: 'Page curl', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'flipSpeed', label: 'Flip speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1 },
    { group: 'Look', key: 'shade', label: 'Page shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.2 },
    { group: 'Look', key: 'blur', label: 'Page blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, 0, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, E.hold, E.ez);
    const spreadIdx = Math.floor(u);
    const t = u - spreadIdx;
    const left = spreadIdx * 2;
    const right = left + 1;
    if (i === left) {
      const a = t * Math.PI * P.flipSpeed;
      return { m: M(RY(a), T(-E.w * 0.2 * P.spread, 0, -P.depth * Math.sin(a))), s: 1, o: t < 0.5 ? 1 : 0, b: 1 - P.shade * Math.sin(a) };
    }
    if (i === right) {
      const a = t * Math.PI * P.flipSpeed - Math.PI;
      return { m: M(RY(a), T(E.w * 0.2 * P.spread, 0, -P.depth * Math.sin(a))), s: 1, o: t >= 0.5 ? 1 : 0, b: 1 - P.shade * Math.sin(a) };
    }
    const idx = i - Math.floor(u / 2) * 2;
    return { x: idx * E.w * 0.5 * P.spread, z: -idx * P.depth, o: 0 };
  }
};

// 10. Isometric
export const isometricTemplate: AlignCanvasTemplateDef = {
  id: 'isometric',
  name: 'Isometric',
  cat: 'stack',
  n: 12,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.6,
  dur: 20,
  desc: 'Isometric grid projection.',
  params: [
    { group: 'Layout', key: 'cols', label: 'Columns', type: 'range', min: 3, max: 6, step: 1, def: 4 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'angle', label: 'Isometric angle', type: 'range', min: 0, max: 1, step: 0.01, def: 0.35 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.5 },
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
    const y = -row * E.h * (1 + P.gap);
    const iso = Math.sin(P.angle * Math.PI * 0.5);
    return { m: M(T(x * iso, y * iso, 0), RX(iso * 0.5)), s: 1 + P.pop, o: 1, b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 11. Carousel Grid
export const carouselGridTemplate: AlignCanvasTemplateDef = {
  id: 'carousel-grid',
  name: 'Carousel Grid',
  cat: 'stack',
  n: 16,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.6,
  dur: 22,
  desc: 'A grid that carousels horizontally.',
  params: [
    { group: 'Layout', key: 'cols', label: 'Columns', type: 'range', min: 2, max: 6, step: 1, def: 4 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'scroll', label: 'Scroll', type: 'range', min: 0, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Hover scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Edge shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Edge blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const cols = Math.max(2, Math.round(P.cols));
    const col = i % cols;
    const row = Math.floor(i / cols);
    const midX = (cols - 1) / 2;
    const offset = P.scroll * cols;
    const x = (col - midX + offset) * E.w * (1 + P.gap);
    const y = -row * E.h * (1 + P.gap);
    return { x, y, z: 0, s: 1 + P.pop, o: wrapFade(x / E.w, cols), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 12. Waterfall
export const waterfallTemplate: AlignCanvasTemplateDef = {
  id: 'waterfall',
  name: 'Waterfall',
  cat: 'stack',
  n: 24,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.6,
  dur: 24,
  desc: 'Cards cascade down like a waterfall.',
  params: [
    { group: 'Layout', key: 'cols', label: 'Columns', type: 'range', min: 2, max: 5, step: 1, def: 3 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.08 },
    { group: 'Layout', key: 'flow', label: 'Flow speed', type: 'range', min: 0, max: 2, step: 0.01, def: 1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Hover scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'edgeShade', label: 'Edge shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'edgeBlur', label: 'Edge blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const cols = Math.max(2, Math.round(P.cols));
    const col = i % cols;
    const row = Math.floor(i / cols);
    const midX = (cols - 1) / 2;
    const x = (col - midX) * E.w * (1 + P.gap);
    const y = -(row + E.p * P.flow) * E.h * (1 + P.gap);
    return { x, y, z: 0, s: 1 + P.pop, o: wrapFade(y / E.h, E.n / cols), b: 1, blur: 0 };
  }
};

// 13. Cover Flow
export const coverFlowTemplate: AlignCanvasTemplateDef = {
  id: 'cover-flow',
  name: 'Cover Flow',
  cat: 'stack',
  n: 11,
  set: 'photos',
  frame: '5:4',
  aspect: 0.8,
  step: true,
  cardH: 1.15,
  perCard: 1.5,
  desc: 'Classic Cover Flow with reflections.',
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

// 14. Flip Grid
export const flipGridTemplate: AlignCanvasTemplateDef = {
  id: 'flip-grid',
  name: 'Flip Grid',
  cat: 'stack',
  n: 16,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.6,
  dur: 20,
  desc: 'Grid cards that flip to reveal next image.',
  params: [
    { group: 'Layout', key: 'cols', label: 'Columns', type: 'range', min: 2, max: 6, step: 1, def: 4 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'flipAxis', label: 'Flip axis', type: 'seg', options: { x: 'Horizontal', y: 'Vertical' }, def: 'y' },
    { group: 'Motion', key: 'flipSpeed', label: 'Flip speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Hover scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Edge shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Edge blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, 0, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const cols = Math.max(2, Math.round(P.cols));
    const col = i % cols;
    const row = Math.floor(i / cols);
    const midX = (cols - 1) / 2;
    const x = (col - midX) * E.w * (1 + P.gap);
    const y = -row * E.h * (1 + P.gap);
    const u = stepU(E.p, E.n, E.hold, E.ez);
    const t = u - Math.floor(u);
    const flip = P.flipAxis === 1 ? RX(t * Math.PI * P.flipSpeed) : RY(t * Math.PI * P.flipSpeed);
    return { m: M(flip, T(x, y, 0)), s: 1 + P.pop, o: wrapFade(t, 1), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 15. Stagger Grid
export const staggerGridTemplate: AlignCanvasTemplateDef = {
  id: 'stagger-grid',
  name: 'Stagger Grid',
  cat: 'stack',
  n: 20,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.5,
  dur: 22,
  desc: 'Grid with staggered entrance animation.',
  params: [
    { group: 'Layout', key: 'cols', label: 'Columns', type: 'range', min: 3, max: 6, step: 1, def: 4 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'delay', label: 'Stagger delay', type: 'range', min: 0, max: 1, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Hover scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Edge shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Edge blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const cols = Math.max(3, Math.round(P.cols));
    const col = i % cols;
    const row = Math.floor(i / cols);
    const midX = (cols - 1) / 2;
    const x = (col - midX) * E.w * (1 + P.gap);
    const y = -row * E.h * (1 + P.gap);
    const delay = i * P.delay;
    const u = clamp01(E.p * 1.5 - delay);
    return { x, y, z: 0, s: u * (1 + P.pop), o: u, b: 1 - P.sideShade, blur: P.sideBlur * (1 - u) };
  }
};

// 16. Mosaic
export const mosaicTemplate: AlignCanvasTemplateDef = {
  id: 'mosaic',
  name: 'Mosaic',
  cat: 'stack',
  n: 24,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.5,
  dur: 24,
  desc: 'Mosaic of cards forming a larger image.',
  params: [
    { group: 'Layout', key: 'cols', label: 'Columns', type: 'range', min: 3, max: 8, step: 1, def: 5 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.2, step: 0.01, def: 0.02 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'reveal', label: 'Reveal', type: 'range', min: 0, max: 1, step: 0.01, def: 0 },
    { group: 'Look', key: 'pop', label: 'Hover scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Edge shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Edge blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const cols = Math.max(3, Math.round(P.cols));
    const col = i % cols;
    const row = Math.floor(i / cols);
    const midX = (cols - 1) / 2;
    const x = (col - midX) * E.w * (1 + P.gap);
    const y = -row * E.h * (1 + P.gap);
    return { x, y, z: 0, s: clamp01(E.p * 2 - i * 0.05) * (1 + P.pop), o: clamp01(E.p * 2 - i * 0.05), b: 1, blur: 0 };
  }
};

// 17. Bento Grid
export const bentoGridTemplate: AlignCanvasTemplateDef = {
  id: 'bento-grid',
  name: 'Bento Grid',
  cat: 'stack',
  n: 9,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.7,
  dur: 20,
  desc: 'Bento-style grid with varying sizes.',
  params: [
    { group: 'Layout', key: 'cols', label: 'Columns', type: 'range', min: 2, max: 4, step: 1, def: 3 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.2, step: 0.01, def: 0.05 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Hover scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Edge shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Edge blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    // Simple 3x3 bento with center larger
    const cols = 3;
    const col = i % cols;
    const row = Math.floor(i / cols);
    const midX = (cols - 1) / 2;
    const x = (col - midX) * E.w * (1 + P.gap) * (i === 4 ? 1.5 : 1);
    const y = -(row - 1) * E.h * (1 + P.gap) * (i === 4 ? 1.5 : 1);
    return { x, y, z: 0, s: (i === 4 ? 1.5 : 1) * (1 + P.pop), o: 1, b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 18. Poster Wall
export const posterWallTemplate: AlignCanvasTemplateDef = {
  id: 'poster-wall',
  name: 'Poster Wall',
  cat: 'stack',
  n: 12,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.7,
  dur: 20,
  desc: 'Poster-style grid with shadows.',
  params: [
    { group: 'Layout', key: 'cols', label: 'Columns', type: 'range', min: 2, max: 5, step: 1, def: 3 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.15 },
    { group: 'Layout', key: 'shadow', label: 'Shadow depth', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Hover scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Edge shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Edge blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const cols = Math.max(2, Math.round(P.cols));
    const col = i % cols;
    const row = Math.floor(i / cols);
    const midX = (cols - 1) / 2;
    const x = (col - midX) * E.w * (1 + P.gap);
    const y = -row * E.h * (1 + P.gap);
    return { x, y, z: -P.shadow * row, s: 1 + P.pop, o: 1, b: 1, blur: 0 };
  }
};

// 19. Polaroid Stack
export const polaroidStackTemplate: AlignCanvasTemplateDef = {
  id: 'polaroid-stack',
  name: 'Polaroid Stack',
  cat: 'stack',
  n: 8,
  set: 'photos',
  frame: '5:4',
  aspect: 0.75,
  step: true,
  cardH: 1.3,
  perCard: 1.4,
  desc: 'Polaroid photos in a messy stack.',
  params: [
    { group: 'Layout', key: 'spread', label: 'Spread', type: 'range', min: 0.2, max: 2, step: 0.01, def: 1 },
    { group: 'Layout', key: 'rotation', label: 'Rotation', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Layout', key: 'deckRise', label: 'Deck rise', type: 'range', min: -1, max: 1, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, E.hold, E.ez);
    const r = rel(i, u, E.m);
    const rnd = (i: number, k: number) => { let h = i * 374761393 + k * 668265263; h = (h ^ (h >>> 13)) * 1199540897; h = (h ^ (h >>> 16)) * 1199540897; return (h >>> 0) / 4294967296; };
    return { x: r * E.w * 0.3 * P.spread + (rnd(i, 1) - 0.5) * 0.2, y: r * E.h * 0.1 * P.deckRise + (rnd(i, 2) - 0.5) * 0.1, z: -r * 0.3, rz: (rnd(i, 3) - 0.5) * P.rotation * TAU * 0.2, s: 1 + P.pop, o: wrapFade(r, E.m), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 20. Card House
export const cardHouseTemplate: AlignCanvasTemplateDef = {
  id: 'card-house',
  name: 'Card House',
  cat: 'stack',
  n: 10,
  set: 'photos',
  frame: '5:4',
  aspect: 0.8,
  step: true,
  cardH: 1.2,
  perCard: 1.5,
  desc: 'Cards leaning against each other like a house of cards.',
  params: [
    { group: 'Layout', key: 'angle', label: 'Lean angle', type: 'range', min: 0, max: 1.5, step: 0.01, def: 0.8 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.5 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, E.hold, E.ez);
    const r = rel(i, u, E.m);
    const a = (r % 2 === 0 ? P.angle : -P.angle) * 0.5;
    const x = r * E.w * 0.4 * P.gap;
    return { x, y: 0, z: 0, ry: a, s: 1 + P.pop, o: wrapFade(r, E.m), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// Export all stack & grid templates
export const stack = new AlignCanvasTemplate(stackTemplate);
export const fan = new AlignCanvasTemplate(fanTemplate);
export const grid = new AlignCanvasTemplate(gridTemplate);
export const masonry = new AlignCanvasTemplate(masonryTemplate);
export const tiltGrid = new AlignCanvasTemplate(tiltGridTemplate);
export const scatter = new AlignCanvasTemplate(scatterTemplate);
export const field = new AlignCanvasTemplate(fieldTemplate);
export const deck = new AlignCanvasTemplate(deckTemplate);
export const magazine = new AlignCanvasTemplate(magazineTemplate);
export const isometric = new AlignCanvasTemplate(isometricTemplate);
export const carouselGrid = new AlignCanvasTemplate(carouselGridTemplate);
export const waterfall = new AlignCanvasTemplate(waterfallTemplate);
export const coverFlow = new AlignCanvasTemplate(coverFlowTemplate);
export const flipGrid = new AlignCanvasTemplate(flipGridTemplate);
export const staggerGrid = new AlignCanvasTemplate(staggerGridTemplate);
export const mosaic = new AlignCanvasTemplate(mosaicTemplate);
export const bentoGrid = new AlignCanvasTemplate(bentoGridTemplate);
export const posterWall = new AlignCanvasTemplate(posterWallTemplate);
export const polaroidStack = new AlignCanvasTemplate(polaroidStackTemplate);
export const cardHouse = new AlignCanvasTemplate(cardHouseTemplate);

export const stackGridTemplates = [
  stack, fan, grid, masonry, tiltGrid, scatter, field, deck,
  magazine, isometric, carouselGrid, waterfall, coverFlow, flipGrid,
  staggerGrid, mosaic, bentoGrid, posterWall, polaroidStack, cardHouse
];