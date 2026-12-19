import { AlignCanvasTemplateDef } from './alignCanvasAdapter';
import { AlignCanvasTemplate } from './AlignCanvasTemplate';
import { TAU, M, T, RX, RY, RZ, clamp01, lerp, sgn, ab, wrap, wrapFade, stepU, rel } from './alignCanvasMath';

/* ===================== FOLD & UNFOLD ===================== */

// 1. Unfold
export const unfoldTemplate: AlignCanvasTemplateDef = {
  id: 'unfold',
  name: 'Unfold',
  cat: 'unfold',
  n: 6,
  set: 'photos',
  frame: '5:4',
  aspect: 0.8,
  step: true,
  cardH: 1.35,
  perCard: 1.5,
  desc: 'Cards unfold from a stack like a book.',
  style: { bg: { color: '#f4f4f4' } },
  params: [
    { group: 'Layout', key: 'axis', label: 'Unfold axis', type: 'seg', options: { x: 'Horizontal', y: 'Vertical', z: 'Depth' }, def: 'y' },
    { group: 'Layout', key: 'lift', label: 'Lift height', type: 'range', min: 0, max: 2, step: 0.01, def: 0.8 },
    { group: 'Layout', key: 'spread', label: 'Spread', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'speed', label: 'Unfold speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, 0, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const k = Math.floor(u);
    const t = u - k;
    const cur = wrap(k, E.n);
    const nxt = wrap(k + 1, E.n);
    let ang = 0, o = 0;
    if (i === cur) { ang = t * Math.PI * P.speed; o = t < 0.5 ? 1 : 0; }
    else if (i === nxt) { ang = t * Math.PI * P.speed - Math.PI; o = t >= 0.5 ? 1 : 0; }
    const w = Math.sin(t * Math.PI);
    const axis = P.axis === 1 ? RX : (P.axis === 2 ? RZ : RY);
    return { m: M(T(P.spread * w * E.w * 0.3, P.lift * w * E.h * 0.4, 0), axis(ang)), o, s: 1 + P.pop, b: 1 - P.sideShade, blur: P.sideBlur * w };
  }
};

// 2. Paper
export const paperTemplate: AlignCanvasTemplateDef = {
  id: 'paper',
  name: 'Paper',
  cat: 'unfold',
  n: 8,
  set: 'photos',
  frame: '5:4',
  aspect: 0.8,
  step: true,
  cardH: 1.3,
  perCard: 1.4,
  desc: 'Paper-like cards with curl and fold.',
  style: { bg: { color: '#f4f4f4' }, paper: { on: true, style: 'paper', curl: 0.3 } },
  params: [
    { group: 'Layout', key: 'curl', label: 'Curl amount', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'fold', label: 'Fold depth', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'flutter', label: 'Flutter', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const curl = P.curl * (1 - Math.abs(r) / E.n);
    const fold = P.fold * Math.abs(r) / E.n;
    return { x: r * E.w * 0.3, y: 0, z: -fold * E.w * 0.5, curl: curl * 0.5, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 3. Hinge
export const hingeTemplate: AlignCanvasTemplateDef = {
  id: 'hinge',
  name: 'Hinge',
  cat: 'unfold',
  n: 6,
  set: 'photos',
  frame: '5:4',
  aspect: 0.8,
  step: true,
  cardH: 1.25,
  perCard: 1.5,
  desc: 'Cards hinged together like a folding screen.',
  params: [
    { group: 'Layout', key: 'angle', label: 'Max angle', type: 'range', min: 0, max: Math.PI, step: 0.01, def: Math.PI / 2 },
    { group: 'Layout', key: 'gap', label: 'Hinge gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'speed', label: 'Fold speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const k = Math.floor(u);
    const t = u - k;
    const cur = wrap(k, E.n);
    const nxt = wrap(k + 1, E.n);
    let ang = 0, o = 0;
    if (i === cur) { ang = t * P.angle * P.speed; o = t < 0.5 ? 1 : 0; }
    else if (i === nxt) { ang = t * P.angle * P.speed - P.angle; o = t >= 0.5 ? 1 : 0; }
    const w = Math.sin(t * Math.PI);
    return { x: r * E.w * (1 + P.gap), y: 0, z: 0, ry: ang, s: 1 + P.pop, o: wrapFade(r, E.n) * o, b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 4. Persp (Perspective Fold)
export const perspTemplate: AlignCanvasTemplateDef = {
  id: 'persp',
  name: 'Perspective Fold',
  cat: 'unfold',
  n: 8,
  set: 'photos',
  frame: '5:4',
  aspect: 0.8,
  step: true,
  cardH: 1.2,
  perCard: 1.4,
  desc: 'Cards fold with perspective distortion.',
  params: [
    { group: 'Layout', key: 'perspective', label: 'Perspective', type: 'range', min: 0, max: 2, step: 0.01, def: 1 },
    { group: 'Layout', key: 'fold', label: 'Fold amount', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.5 },
    { group: 'Motion', key: 'speed', label: 'Fold speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const k = Math.floor(u);
    const t = u - k;
    const cur = wrap(k, E.n);
    const nxt = wrap(k + 1, E.n);
    let ang = 0, o = 0;
    if (i === cur) { ang = t * Math.PI * P.speed; o = t < 0.5 ? 1 : 0; }
    else if (i === nxt) { ang = t * Math.PI * P.speed - Math.PI; o = t >= 0.5 ? 1 : 0; }
    const persp = P.perspective * Math.sin(ang);
    return { x: r * E.w * (1 + persp * 0.3), y: 0, z: -Math.abs(r) * P.fold * 0.5, ry: ang, s: 1 + P.pop, o: wrapFade(r, E.n) * o, b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 5. Accordion
export const accordionTemplate: AlignCanvasTemplateDef = {
  id: 'accordion',
  name: 'Accordion',
  cat: 'unfold',
  n: 10,
  set: 'photos',
  frame: '5:4',
  aspect: 0.8,
  step: true,
  cardH: 1.3,
  perCard: 1.4,
  desc: 'Accordion-fold cards expanding and contracting.',
  params: [
    { group: 'Layout', key: 'compressed', label: 'Compressed width', type: 'range', min: 0.1, max: 0.8, step: 0.01, def: 0.3 },
    { group: 'Layout', key: 'expanded', label: 'Expanded width', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'speed', label: 'Expand speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const prog = clamp01(u / E.n);
    const w = lerp(P.compressed, P.expanded, prog);
    return { x: r * E.w * w, y: 0, z: 0, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 6. Flip Book
export const flipBookTemplate: AlignCanvasTemplateDef = {
  id: 'flip-book',
  name: 'Flip Book',
  cat: 'unfold',
  n: 12,
  set: 'photos',
  frame: '5:4',
  aspect: 0.8,
  step: true,
  cardH: 1.35,
  perCard: 1.5,
  desc: 'Pages flip like a flip book.',
  params: [
    { group: 'Layout', key: 'thickness', label: 'Page thickness', type: 'range', min: 0, max: 0.2, step: 0.001, def: 0.02 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'flipSpeed', label: 'Flip speed', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.4 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const k = Math.floor(u);
    const t = u - k;
    const cur = wrap(k, E.n);
    const nxt = wrap(k + 1, E.n);
    let ang = 0, o = 0;
    if (i === cur) { ang = t * Math.PI * P.flipSpeed; o = t < 0.5 ? 1 : 0; }
    else if (i === nxt) { ang = t * Math.PI * P.flipSpeed - Math.PI; o = t >= 0.5 ? 1 : 0; }
    const z = i * P.thickness;
    return { x: 0, y: 0, z, ry: ang, s: 1 + P.pop, o: wrapFade(i - E.p * E.n, E.n) * o, b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 7. Map Fold
export const mapFoldTemplate: AlignCanvasTemplateDef = {
  id: 'map-fold',
  name: 'Map Fold',
  cat: 'unfold',
  n: 8,
  set: 'photos',
  frame: '5:4',
  aspect: 1.5,
  step: true,
  cardH: 0.7,
  perCard: 1.3,
  desc: 'Map-style fold with creases.',
  params: [
    { group: 'Layout', key: 'folds', label: 'Folds', type: 'range', min: 2, max: 6, step: 1, def: 3 },
    { group: 'Layout', key: 'crease', label: 'Crease depth', type: 'range', min: 0, max: 1, step: 0.01, def: 0.4 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'speed', label: 'Fold speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const foldIdx = Math.floor(i / (E.n / P.folds));
    const angle = P.crease * Math.PI * Math.sin(foldIdx * Math.PI / P.folds);
    return { x: r * E.w * 1.5, y: 0, z: -Math.abs(r) * P.crease * 0.5, ry: angle, curl: P.crease * 0.3, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 8. Origami
export const origamiTemplate: AlignCanvasTemplateDef = {
  id: 'origami',
  name: 'Origami',
  cat: 'unfold',
  n: 10,
  set: 'photos',
  frame: '5:4',
  aspect: 1,
  step: true,
  cardH: 1.2,
  perCard: 1.4,
  desc: 'Origami-style folding.',
  params: [
    { group: 'Layout', key: 'complexity', label: 'Complexity', type: 'range', min: 1, max: 5, step: 1, def: 3 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'fold', label: 'Fold', type: 'range', min: 0, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const folds = Math.max(1, Math.round(P.complexity));
    const fold = Math.floor(i / (E.n / folds));
    const angle = P.fold * Math.PI * (fold / folds);
    return { x: r * E.w * 0.8, y: 0, z: -Math.abs(r) * 0.3, ry: angle, curl: P.fold * 0.5, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 9. Unwoven
export const unwovenTemplate: AlignCanvasTemplateDef = {
  id: 'unwoven',
  name: 'Unwoven',
  cat: 'unfold',
  n: 12,
  set: 'photos',
  frame: '5:4',
  aspect: 0.8,
  step: true,
  cardH: 1.3,
  perCard: 1.4,
  desc: 'Threads unwoven from a fabric.',
  style: { unwoven: { on: true, style: 'fabric', threads: 8, weft: 0.5 } },
  params: [
    { group: 'Layout', key: 'threads', label: 'Threads', type: 'range', min: 4, max: 16, step: 1, def: 8 },
    { group: 'Layout', key: 'weft', label: 'Weft density', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'unravel', label: 'Unravel', type: 'range', min: 0, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const thread = i % P.threads;
    const weft = P.weft * (thread / P.threads);
    return { x: r * E.w * 0.5, y: (thread - P.threads / 2) * E.h * 0.1, z: weft * E.w * 0.3, curl: weft * 0.5, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 10. Cloth
export const clothTemplate: AlignCanvasTemplateDef = {
  id: 'cloth',
  name: 'Cloth',
  cat: 'unfold',
  n: 16,
  set: 'photos',
  frame: '5:4',
  aspect: 1.2,
  step: true,
  cardH: 0.7,
  perCard: 1.3,
  desc: 'Cloth simulation with folds.',
  style: { cloth: { on: true, style: 'silk', gravity: 0.5, wind: 0.2 } },
  params: [
    { group: 'Layout', key: 'rows', label: 'Rows', type: 'range', min: 2, max: 6, step: 1, def: 4 },
    { group: 'Layout', key: 'cols', label: 'Cols', type: 'range', min: 2, max: 6, step: 1, def: 4 },
    { group: 'Layout', key: 'gravity', label: 'Gravity', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'wind', label: 'Wind', type: 'range', min: 0, max: 1, step: 0.01, def: 0.2 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'flutter', label: 'Flutter', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const rows = Math.max(2, Math.round(P.rows));
    const cols = Math.max(2, Math.round(P.cols));
    const row = Math.floor(i / cols);
    const col = i % cols;
    const midX = (cols - 1) / 2;
    const midY = (rows - 1) / 2;
    const x = (col - midX) * E.w * 0.8;
    const y = -(row - midY) * E.h * 0.8 - P.gravity * E.h * 0.3;
    const z = P.wind * E.w * 0.2 * Math.sin(E.p * TAU + row + col);
    return { x, y, z, curl: P.gravity * 0.5, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 11. Fan Fold
export const fanFoldTemplate: AlignCanvasTemplateDef = {
  id: 'fan-fold',
  name: 'Fan Fold',
  cat: 'unfold',
  n: 8,
  set: 'photos',
  frame: '5:4',
  aspect: 0.8,
  step: true,
  cardH: 1.3,
  perCard: 1.4,
  desc: 'Fan-style fold from center.',
  params: [
    { group: 'Layout', key: 'angle', label: 'Fan angle', type: 'range', min: 0, max: Math.PI, step: 0.01, def: Math.PI / 3 },
    { group: 'Layout', key: 'center', label: 'Center', type: 'seg', options: { left: 'Left', center: 'Center', right: 'Right' }, def: 'center' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'speed', label: 'Open speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const pivots = [0, -0.5, -(E.n - 1)]; // left=0, center=1, right=2
    const base = (E.n - 1) * 0.5 + (pivots[P.center] ?? -0.5);
    const ang = (r - base) * P.angle * P.speed / (E.n - 1);
    return { x: Math.sin(ang) * E.w * 0.5, y: 0, z: -Math.abs(r) * 0.2, ry: ang, s: 1 + P.pop * Math.cos(ang), o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 12. Z-Fold
export const zFoldTemplate: AlignCanvasTemplateDef = {
  id: 'z-fold',
  name: 'Z-Fold',
  cat: 'unfold',
  n: 6,
  set: 'photos',
  frame: '5:4',
  aspect: 1.5,
  step: true,
  cardH: 0.8,
  perCard: 1.3,
  desc: 'Z-pattern fold.',
  params: [
    { group: 'Layout', key: 'zigzag', label: 'Zigzag amount', type: 'range', min: 0, max: 1, step: 0.01, def: 0.8 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'speed', label: 'Fold speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const k = Math.floor(u);
    const t = u - k;
    const cur = wrap(k, E.n);
    const nxt = wrap(k + 1, E.n);
    let ang = 0, o = 0;
    if (i === cur) { ang = t * Math.PI * P.speed; o = t < 0.5 ? 1 : 0; }
    else if (i === nxt) { ang = t * Math.PI * P.speed - Math.PI; o = t >= 0.5 ? 1 : 0; }
    const z = P.zigzag * (i % 2 === 0 ? 0.5 : -0.5) * Math.abs(ang) / Math.PI;
    return { x: r * E.w * 1.5, y: 0, z, ry: ang, s: 1 + P.pop, o: wrapFade(r, E.n) * o, b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 13. Roll Fold
export const rollFoldTemplate: AlignCanvasTemplateDef = {
  id: 'roll-fold',
  name: 'Roll Fold',
  cat: 'unfold',
  n: 8,
  set: 'photos',
  frame: '5:4',
  aspect: 0.8,
  step: true,
  cardH: 1.3,
  perCard: 1.4,
  desc: 'Rolling fold like a scroll.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Roll radius', type: 'range', min: 0.2, max: 1, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'unroll', label: 'Unroll', type: 'range', min: 0, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const unrolled = P.unroll * (1 - i / E.n);
    const angle = unrolled * TAU * 2;
    const x = r * E.w * 0.3;
    const z = -Math.cos(angle) * P.radius * E.w * 0.5;
    const y = Math.sin(angle) * P.radius * E.h * 0.3;
    return { x, y, z, ry: angle * 0.2, curl: unrolled * 0.5, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 14. Gate Fold
export const gateFoldTemplate: AlignCanvasTemplateDef = {
  id: 'gate-fold',
  name: 'Gate Fold',
  cat: 'unfold',
  n: 6,
  set: 'photos',
  frame: '5:4',
  aspect: 1.5,
  step: true,
  cardH: 0.8,
  perCard: 1.3,
  desc: 'Gate fold opening from center.',
  params: [
    { group: 'Layout', key: 'width', label: 'Gate width', type: 'range', min: 0.2, max: 1, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'open', label: 'Open', type: 'range', min: 0, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const open = P.open;
    if (i < E.n / 2) {
      return { x: -E.w * 0.25 - i * E.w * 0.2 - open * E.w * P.width, y: 0, z: 0, ry: open * Math.PI / 4, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
    } else {
      return { x: E.w * 0.25 + (i - E.n / 2) * E.w * 0.2 + open * E.w * P.width, y: 0, z: 0, ry: -open * Math.PI / 4, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
    }
  }
};

// 15. Double Gate Fold
export const doubleGateFoldTemplate: AlignCanvasTemplateDef = {
  id: 'double-gate-fold',
  name: 'Double Gate Fold',
  cat: 'unfold',
  n: 8,
  set: 'photos',
  frame: '5:4',
  aspect: 1.5,
  step: true,
  cardH: 0.8,
  perCard: 1.3,
  desc: 'Double gate fold with center panel.',
  params: [
    { group: 'Layout', key: 'width', label: 'Gate width', type: 'range', min: 0.2, max: 1, step: 0.01, def: 0.4 },
    { group: 'Layout', key: 'center', label: 'Center panel', type: 'range', min: 0.2, max: 1, step: 0.01, def: 0.6 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'open', label: 'Open', type: 'range', min: 0, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const open = P.open;
    const center = E.n / 2;
    if (i < center) {
      return { x: -E.w * 0.3 - (center - i) * E.w * 0.2 - open * E.w * P.width, y: 0, z: 0, ry: open * Math.PI / 4, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
    } else if (i === center) {
      return { x: 0, y: 0, z: 0, s: P.center * (1 + P.pop), o: 1, b: 1 - P.sideShade, blur: P.sideBlur };
    } else {
      return { x: E.w * 0.3 + (i - center) * E.w * 0.2 + open * E.w * P.width, y: 0, z: 0, ry: -open * Math.PI / 4, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
    }
  }
};

// Export all fold & unfold templates
export const unfold = new AlignCanvasTemplate(unfoldTemplate);
export const paper = new AlignCanvasTemplate(paperTemplate);
export const hinge = new AlignCanvasTemplate(hingeTemplate);
export const persp = new AlignCanvasTemplate(perspTemplate);
export const accordion = new AlignCanvasTemplate(accordionTemplate);
export const flipBook = new AlignCanvasTemplate(flipBookTemplate);
export const mapFold = new AlignCanvasTemplate(mapFoldTemplate);
export const origami = new AlignCanvasTemplate(origamiTemplate);
export const unwoven = new AlignCanvasTemplate(unwovenTemplate);
export const cloth = new AlignCanvasTemplate(clothTemplate);
export const fanFold = new AlignCanvasTemplate(fanFoldTemplate);
export const zFold = new AlignCanvasTemplate(zFoldTemplate);
export const rollFold = new AlignCanvasTemplate(rollFoldTemplate);
export const gateFold = new AlignCanvasTemplate(gateFoldTemplate);
export const doubleGateFold = new AlignCanvasTemplate(doubleGateFoldTemplate);

export const foldUnfoldTemplates = [
  unfold, paper, hinge, persp, accordion, flipBook,
  mapFold, origami, unwoven, cloth, fanFold, zFold,
  rollFold, gateFold, doubleGateFold
];