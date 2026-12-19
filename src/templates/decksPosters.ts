import { AlignCanvasTemplateDef } from './alignCanvasAdapter';
import { AlignCanvasTemplate } from './AlignCanvasTemplate';
import { TAU, M, T, RX, RY, RZ, clamp01, lerp, sgn, ab, wrap, wrapFade, stepU, rel } from './alignCanvasMath';

/* ===================== DECKS & POSTERS ===================== */

// 1. Deck
export const deckTemplate: AlignCanvasTemplateDef = {
  id: 'deck',
  name: 'Deck',
  cat: 'deck',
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

// 2. Poster
export const posterTemplate: AlignCanvasTemplateDef = {
  id: 'poster',
  name: 'Poster',
  cat: 'deck',
  n: 6,
  set: 'photos',
  frame: '3:4',
  aspect: 0.75,
  step: true,
  cardH: 1.5,
  perCard: 1.6,
  desc: 'Movie poster style cards.',
  params: [
    { group: 'Layout', key: 'spacing', label: 'Spacing', type: 'range', min: 0.2, max: 1, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'overlap', label: 'Overlap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.2 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'slide', label: 'Slide', type: 'range', min: 0, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, E.hold, E.ez);
    const r = rel(i, u, E.n);
    const slide = P.slide * (r / E.n - 0.5) * 2;
    return { x: (r + slide) * E.w * P.spacing, y: 0, z: -r * P.overlap, ry: 0, s: 1 + P.pop * (1 - Math.abs(r) / E.n), o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 3. Bento
export const bentoTemplate: AlignCanvasTemplateDef = {
  id: 'bento',
  name: 'Bento',
  cat: 'deck',
  n: 9,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.7,
  dur: 20,
  desc: 'Bento box grid layout.',
  params: [
    { group: 'Layout', key: 'cols', label: 'Columns', type: 'range', min: 2, max: 4, step: 1, def: 3 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.2, step: 0.01, def: 0.05 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'pop', label: 'Hover scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Edge shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Edge blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const cols = 3;
    const col = i % cols;
    const row = Math.floor(i / cols);
    const midX = (cols - 1) / 2;
    const x = (col - midX) * E.w * (1 + P.gap) * (i === 4 ? 1.5 : 1);
    const y = -(row - 1) * E.h * (1 + P.gap) * (i === 4 ? 1.5 : 1);
    return { x, y, z: 0, s: (i === 4 ? 1.5 : 1) * (1 + P.pop), o: 1, b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 4. Mosaic
export const mosaicTemplate: AlignCanvasTemplateDef = {
  id: 'mosaic',
  name: 'Mosaic',
  cat: 'deck',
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

// 5. Magazine
export const magazineTemplate: AlignCanvasTemplateDef = {
  id: 'magazine',
  name: 'Magazine',
  cat: 'deck',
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

// 6. Magazine Solid
export const magazineSolidTemplate: AlignCanvasTemplateDef = {
  id: 'magazine-solid',
  name: 'Magazine Solid',
  cat: 'deck',
  n: 8,
  set: 'photos',
  frame: '5:4',
  aspect: 0.7,
  step: true,
  cardH: 1.4,
  perCard: 1.6,
  desc: 'Solid magazine with covers.',
  params: [
    { group: 'Layout', key: 'spread', label: 'Spread', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1 },
    { group: 'Layout', key: 'cover', label: 'Cover size', type: 'range', min: 1, max: 2, step: 0.01, def: 1.2, unit: '×' },
    { group: 'Layout', key: 'depth', label: 'Page depth', type: 'range', min: 0, max: 1, step: 0.01, def: 0.2 },
    { group: 'Motion', key: 'flipSpeed', label: 'Flip speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1 },
    { group: 'Look', key: 'shade', label: 'Page shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.2 },
    { group: 'Look', key: 'blur', label: 'Page blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, 0, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, E.hold, E.ez);
    const k = Math.floor(u);
    const t = u - k;
    if (i === 0) return { x: 0, y: 0, z: 0, s: P.cover, o: 1, b: 1 };
    if (i === 1) return { x: 0, y: 0, z: -P.depth, s: P.cover, o: 1, b: 1 };
    const spread = Math.floor((i - 2) / 2);
    const side = (i - 2) % 2;
    const a = (spread - u + t) * Math.PI * P.flipSpeed;
    return { m: M(RY(side === 0 ? a : -a), T((side === 0 ? -1 : 1) * E.w * 0.2 * P.spread, 0, -P.depth * Math.sin(Math.abs(a)))), s: 1, o: side === 0 ? (a > 0 ? 1 : 0) : (a < 0 ? 1 : 0), b: 1 - P.shade * Math.sin(Math.abs(a)) };
  }
};

// 7. Flip
export const flipTemplate: AlignCanvasTemplateDef = {
  id: 'flip',
  name: 'Flip',
  cat: 'deck',
  n: 8,
  set: 'photos',
  frame: '5:4',
  aspect: 0.8,
  step: true,
  cardH: 1.3,
  perCard: 1.4,
  desc: 'Cards flip over to reveal back.',
  params: [
    { group: 'Layout', key: 'axis', label: 'Flip axis', type: 'seg', options: { x: 'Horizontal', y: 'Vertical' }, def: 'y' },
    { group: 'Layout', key: 'lift', label: 'Lift', type: 'range', min: 0, max: 1.5, step: 0.01, def: 0.45 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'extraSpins', label: 'Extra spins', type: 'range', min: 0, max: 2, step: 1, def: 0, unit: ' turns' },
    { group: 'Motion', key: 'sway', label: 'Sway', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'toss', label: 'Toss', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'shrink', label: 'Shrink in flip', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'turnShade', label: 'Turn shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'turnBlur', label: 'Turn blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, 0, 2], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, E.hold, E.ez);
    const k = Math.floor(u);
    const t = u - k;
    const cur = wrap(k, E.n);
    const nxt = wrap(k + 1, E.n);
    const sp = 1 + 2 * Math.round(P.extraSpins);
    let ang = 0, o = 0;
    if (i === cur) { ang = t * Math.PI * sp; o = t < 0.5 ? 1 : 0; }
    else if (i === nxt) { ang = t * Math.PI * sp - Math.PI; o = t >= 0.5 ? 1 : 0; }
    const w = Math.sin(t * Math.PI);
    return { m: M(T(P.sway * w * E.w * 0.4, P.toss * w * E.h * 0.3, w * P.lift), P.axis === 1 ? RX(-ang) : RY(ang)), o, s: 1 - P.shrink * w * 0.35, b: 1 - P.turnShade * ab(Math.sin(ang)) * 0.6, blur: P.turnBlur * w };
  }
};

// 8. Box
export const boxTemplate: AlignCanvasTemplateDef = {
  id: 'box',
  name: 'Box',
  cat: 'deck',
  n: 8,
  set: 'photos',
  frame: '5:4',
  aspect: 1,
  step: true,
  cardH: 1,
  perCard: 1.5,
  desc: 'Cards on the faces of a box.',
  params: [
    { group: 'Layout', key: 'size', label: 'Box size', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.5 },
    { group: 'Motion', key: 'spinX', label: 'Spin X', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'spinY', label: 'Spin Y', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const faces = [
      { n: [0, 0, 1], r: [0, 0, 0] },
      { n: [0, 0, -1], r: [0, Math.PI, 0] },
      { n: [1, 0, 0], r: [0, Math.PI / 2, 0] },
      { n: [-1, 0, 0], r: [0, -Math.PI / 2, 0] },
      { n: [0, 1, 0], r: [-Math.PI / 2, 0, 0] },
      { n: [0, -1, 0], r: [Math.PI / 2, 0, 0] },
    ];
    if (i >= faces.length) return { s: 0, o: 0 };
    const f = faces[i];
    const a = E.p * TAU * (P.spinY - P.spinX);
    return { m: M(RZ(a), RX(f.r[0]), RY(f.r[1]), RZ(f.r[2]), T(f.n[0] * P.size, f.n[1] * P.size, f.n[2] * P.size)), s: 1 + P.pop, o: 1, b: 1, blur: 0 };
  }
};

// 9. Cover Flow
export const coverFlowTemplate: AlignCanvasTemplateDef = {
  id: 'cover-flow',
  name: 'Cover Flow',
  cat: 'deck',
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

// 10. Polaroid Stack
export const polaroidStackTemplate: AlignCanvasTemplateDef = {
  id: 'polaroid-stack',
  name: 'Polaroid Stack',
  cat: 'deck',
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

// 11. Card House
export const cardHouseTemplate: AlignCanvasTemplateDef = {
  id: 'card-house',
  name: 'Card House',
  cat: 'deck',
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

// 12. Poster Wall
export const posterWallTemplate: AlignCanvasTemplateDef = {
  id: 'poster-wall',
  name: 'Poster Wall',
  cat: 'deck',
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

// Export all decks & posters templates
export const deck = new AlignCanvasTemplate(deckTemplate);
export const poster = new AlignCanvasTemplate(posterTemplate);
export const bento = new AlignCanvasTemplate(bentoTemplate);
export const mosaic = new AlignCanvasTemplate(mosaicTemplate);
export const magazine = new AlignCanvasTemplate(magazineTemplate);
export const magazineSolid = new AlignCanvasTemplate(magazineSolidTemplate);
export const flip = new AlignCanvasTemplate(flipTemplate);
export const box = new AlignCanvasTemplate(boxTemplate);
export const coverFlow = new AlignCanvasTemplate(coverFlowTemplate);
export const polaroidStack = new AlignCanvasTemplate(polaroidStackTemplate);
export const cardHouse = new AlignCanvasTemplate(cardHouseTemplate);
export const posterWall = new AlignCanvasTemplate(posterWallTemplate);

export const decksPostersTemplates = [
  deck, poster, bento, mosaic, magazine, magazineSolid,
  flip, box, coverFlow, polaroidStack, cardHouse, posterWall
];