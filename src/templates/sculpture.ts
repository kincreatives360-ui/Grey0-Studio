import { AlignCanvasTemplateDef } from './alignCanvasAdapter';
import { AlignCanvasTemplate } from './AlignCanvasTemplate';
import { TAU, M, T, RX, RY, RZ, clamp01, lerp, sgn, ab, wrap, wrapFade, stepU, rel } from './alignCanvasMath';

/* ===================== SCULPTURE ===================== */

// 1. Sculpture Base
export const sculptureTemplate: AlignCanvasTemplateDef = {
  id: 'sculpture',
  name: 'Sculpture',
  cat: 'sculpture',
  n: 12,
  set: 'photos',
  aspect: 1,
  cardH: 1,
  dur: 24,
  desc: 'Geometric sculpture of cards.',
  params: [
    { group: 'Layout', key: 'shape', label: 'Shape', type: 'seg', options: { cube: 'Cube', sphere: 'Sphere', torus: 'Torus', pyramid: 'Pyramid' }, def: 'sphere' },
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, P.radius * 1.5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const shapes = ['cube', 'sphere', 'torus', 'pyramid'];
    const shapeIdx = P.shape;
    const a = (i / E.n - E.p) * TAU + E.p * TAU * P.spin;
    const c = Math.cos(a);
    const R = P.radius;
    if (shapeIdx === 0) { // cube
      const faces = 6;
      const fi = i % faces;
      const layer = Math.floor(i / faces);
      const faceNormals = [
        [0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]
      ];
      const n = faceNormals[fi];
      return { m: M(RX(a), RY(a * 0.7), T(n[0] * R, n[1] * R, n[2] * R)), s: 1 + P.pop, o: wrapFade(i - E.p * E.n, E.n), b: 1, blur: 0 };
    } else if (shapeIdx === 1) { // sphere
      const lat = 4, lon = Math.max(3, Math.round(E.n / lat));
      const li = Math.floor(i / lon);
      const lo = i % lon;
      const theta = (li / (lat - 1)) * Math.PI;
      const phi = (lo / lon) * TAU;
      return { x: Math.sin(theta) * Math.sin(phi) * R, y: Math.cos(theta) * R, z: Math.sin(theta) * Math.cos(phi) * R, ry: -phi, rx: -theta + Math.PI / 2, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
    } else if (shapeIdx === 2) { // torus
      const majorSegs = 8, minorSegs = Math.max(3, Math.round(E.n / majorSegs));
      const maj = i % majorSegs;
      const min = Math.floor(i / majorSegs);
      const a = (maj / majorSegs) * TAU;
      const b = (min / minorSegs) * TAU;
      const R2 = R + 0.5 * Math.cos(b);
      return { x: Math.sin(a) * R2, y: 0.5 * Math.sin(b), z: Math.cos(a) * R2, ry: -a, rx: -b, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
    } else { // pyramid
      const base = 4;
      const idx = i % (base * base);
      if (idx >= base * base) return { s: 0, o: 0 };
      const row = Math.floor(idx / base);
      const col = idx % base;
      const mid = (base - 1) / 2;
      return { x: (col - mid) * R * 0.8, y: -row * R * 0.6, z: (row - mid) * R * 0.8, s: 1 + P.pop, o: 1, b: 1, blur: 0 };
    }
  }
};

// 2. Architecture
export const architectureTemplate: AlignCanvasTemplateDef = {
  id: 'architecture',
  name: 'Architecture',
  cat: 'sculpture',
  n: 24,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.6,
  dur: 26,
  desc: 'Architectural structures from cards.',
  params: [
    { group: 'Layout', key: 'style', label: 'Style', type: 'seg', options: { brutalist: 'Brutalist', modernist: 'Modernist', organic: 'Organic' }, def: 'modernist' },
    { group: 'Layout', key: 'floors', label: 'Floors', type: 'range', min: 2, max: 8, step: 1, def: 4 },
    { group: 'Layout', key: 'width', label: 'Width', type: 'range', min: 0.5, max: 3, step: 0.01, def: 2, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.5 },
    { group: 'Motion', key: 'rise', label: 'Rise', type: 'range', min: 0, max: 1, step: 0.01, def: 0 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, P.width * 1.5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const floors = Math.max(2, Math.round(P.floors));
    const perFloor = Math.ceil(E.n / floors);
    const floor = Math.floor(i / perFloor);
    const idx = i % perFloor;
    const cols = 4;
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const midX = (cols - 1) / 2;
    const x = (col - midX) * E.w * 0.7 * P.width;
    const y = (floor - (floors - 1) / 2) * E.h * 0.8 + P.rise * E.h;
    const z = row * E.w * 0.7 * P.width;
    return { x, y, z, s: 1 + P.pop, o: 1, b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 3. Monument
export const monumentTemplate: AlignCanvasTemplateDef = {
  id: 'monument',
  name: 'Monument',
  cat: 'sculpture',
  n: 16,
  set: 'photos',
  aspect: 0.8,
  cardH: 1.5,
  dur: 28,
  desc: 'A towering monument made of cards.',
  params: [
    { group: 'Layout', key: 'height', label: 'Height', type: 'range', min: 2, max: 6, step: 0.1, def: 4, unit: '×' },
    { group: 'Layout', key: 'baseWidth', label: 'Base width', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1.2, unit: '×' },
    { group: 'Layout', key: 'taper', label: 'Taper', type: 'range', min: 0, max: 1, step: 0.01, def: 0.7 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 1 },
    { group: 'Motion', key: 'rotate', label: 'Rotate', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, P.height * 2], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const levels = Math.max(3, Math.round(P.height * 2));
    const perLevel = Math.ceil(E.n / levels);
    const level = Math.floor(i / perLevel);
    const idx = i % perLevel;
    const w = P.baseWidth * (1 - (level / (levels - 1)) * P.taper);
    const cols = Math.max(1, Math.round(4 * w));
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const midX = (cols - 1) / 2;
    const x = (col - midX) * E.w * 0.5 * w;
    const y = level * E.h * 0.6 * P.height / levels;
    const z = (row - (cols - 1) / 2) * E.w * 0.5 * w;
    return { m: M(RY(E.p * TAU * P.rotate), T(x, y, z)), s: 1 + P.pop, o: 1, b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 4. Totem
export const totemTemplate: AlignCanvasTemplateDef = {
  id: 'totem',
  name: 'Totem',
  cat: 'sculpture',
  n: 12,
  set: 'photos',
  aspect: 0.6,
  cardH: 2,
  dur: 24,
  desc: 'Vertical totem pole of cards.',
  params: [
    { group: 'Layout', key: 'segments', label: 'Segments', type: 'range', min: 4, max: 12, step: 1, def: 8 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'twist', label: 'Twist per segment', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.5 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, E.hold, E.ez);
    const r = rel(i, u, E.m);
    const segment = Math.floor(i / (E.n / P.segments));
    const twist = segment * P.twist;
    const y = (r + segment * P.gap) * E.h * 0.3;
    return { m: M(RZ(twist), T(0, y, 0)), s: 1 + P.pop, o: wrapFade(r, E.m), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 5. Mobius Sculpture
export const mobiusSculptureTemplate: AlignCanvasTemplateDef = {
  id: 'mobius-sculpture',
  name: 'Möbius Sculpture',
  cat: 'sculpture',
  n: 24,
  set: 'photos',
  aspect: 1,
  cardH: 0.6,
  dur: 26,
  desc: 'A Möbius strip sculpture.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'width', label: 'Strip width', type: 'range', min: 0.2, max: 1, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'twists', label: 'Twists', type: 'range', min: 0.5, max: 3, step: 0.5, def: 1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, P.radius * 1.5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const a = (i / E.n - E.p) * TAU + E.p * TAU * P.spin;
    const u = i / E.n;
    const t = a * P.twists;
    const c = Math.cos(a);
    const R = P.radius;
    const w = P.width / 2;
    return { x: (R + w * Math.cos(t / 2)) * Math.cos(a), y: w * Math.sin(t / 2), z: (R + w * Math.cos(t / 2)) * Math.sin(a), ry: -a, rx: -t / 2, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 6. Klein Bottle
export const kleinBottleSculptureTemplate: AlignCanvasTemplateDef = {
  id: 'klein-bottle-sculpture',
  name: 'Klein Bottle',
  cat: 'sculpture',
  n: 32,
  set: 'photos',
  aspect: 1,
  cardH: 0.5,
  dur: 28,
  desc: 'A Klein bottle - a non-orientable surface.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 2, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, P.radius * 1.5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = i / E.n;
    const v = (i % 8) / 8;
    const a = (u - E.p) * TAU + E.p * TAU * P.spin;
    const R = P.radius;
    const x = (R + 0.5 * Math.cos(v * TAU) * Math.cos(u * TAU)) * Math.sin(a);
    const y = 0.5 * Math.sin(v * TAU) * Math.sin(u * TAU);
    const z = (R + 0.5 * Math.cos(v * TAU) * Math.cos(u * TAU)) * Math.cos(a);
    return { x, y, z, ry: -a, s: 1 + P.pop, b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 7. Fractal
export const fractalTemplate: AlignCanvasTemplateDef = {
  id: 'fractal',
  name: 'Fractal',
  cat: 'sculpture',
  n: 27,
  set: 'photos',
  aspect: 1,
  cardH: 0.7,
  dur: 26,
  desc: 'Recursive fractal structure.',
  params: [
    { group: 'Layout', key: 'depth', label: 'Recursion depth', type: 'range', min: 1, max: 4, step: 1, def: 3 },
    { group: 'Layout', key: 'scale', label: 'Scale factor', type: 'range', min: 0.2, max: 0.8, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const depth = Math.max(1, Math.round(P.depth));
    const branchFactor = 3;
    const total = (Math.pow(branchFactor, depth + 1) - 1) / (branchFactor - 1);
    let idx = i % total;
    let level = 0;
    let count = 1;
    while (idx >= count) {
      idx -= count;
      level++;
      count *= branchFactor;
    }
    const angle = (idx / count) * TAU * 2 + level * 0.5 + E.p * TAU * P.spin;
    const r = Math.pow(P.scale, level) * 2;
    return { x: Math.cos(angle) * r, y: level * 1.5 - depth * 0.75, z: Math.sin(angle) * r, ry: -angle, s: Math.pow(P.scale, level) * (1 + P.pop), o: 1, b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 8. Crystal Formation
export const crystalFormationTemplate: AlignCanvasTemplateDef = {
  id: 'crystal-formation',
  name: 'Crystal Formation',
  cat: 'sculpture',
  n: 20,
  set: 'photos',
  aspect: 1,
  cardH: 0.8,
  dur: 26,
  desc: 'Growing crystal structure.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'facets', label: 'Facets', type: 'range', min: 4, max: 12, step: 1, def: 6 },
    { group: 'Layout', key: 'height', label: 'Height', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.5 },
    { group: 'Motion', key: 'grow', label: 'Grow', type: 'range', min: 0, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, P.radius * 1.5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const facets = Math.max(3, Math.round(P.facets));
    const layers = 3;
    const perLayer = Math.ceil(E.n / layers);
    const layer = Math.floor(i / perLayer);
    const idx = i % perLayer;
    const a = (idx / perLayer - E.p) * TAU + E.p * TAU * P.spin;
    const c = Math.cos(a);
    const r = P.radius * (1 - layer / layers * 0.5) * (1 + P.grow * 0.5);
    const h = layer * P.height * E.h / layers - P.height * E.h * 0.5;
    return { x: Math.sin(a) * r, y: h, z: c * r, ry: -a, s: (1 - layer / layers * 0.3) * (1 + P.pop * Math.max(0, c) ** 4), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 9. Geodesic
export const geodesicTemplate: AlignCanvasTemplateDef = {
  id: 'geodesic',
  name: 'Geodesic Dome',
  cat: 'sculpture',
  n: 32,
  set: 'photos',
  aspect: 1,
  cardH: 0.6,
  dur: 28,
  desc: 'Geodesic dome structure.',
  params: [
    { group: 'Layout', key: 'frequency', label: 'Frequency', type: 'range', min: 1, max: 4, step: 1, def: 2 },
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, P.radius * 1.5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    // Icosahedron-based geodesic
    const freq = Math.max(1, Math.round(P.frequency));
    const subdivisions = freq * 2;
    const t = (1 + Math.sqrt(5)) / 2;
    const verts = [
      [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
      [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
      [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]
    ].map(v => {
      const len = Math.sqrt(v[0]*v[0] + v[1]*v[1] + v[2]*v[2]);
      return [v[0]/len, v[1]/len, v[2]/len];
    });
    const idx = i % verts.length;
    const v = verts[idx];
    return { m: M(RY(E.p * TAU * P.spin), T(v[0] * P.radius, v[1] * P.radius, v[2] * P.radius)), s: 1 + P.pop, o: 1, b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 10. Impossible Object
export const impossibleObjectTemplate: AlignCanvasTemplateDef = {
  id: 'impossible-object',
  name: 'Impossible Object',
  cat: 'sculpture',
  n: 18,
  set: 'photos',
  aspect: 1,
  cardH: 0.8,
  dur: 26,
  desc: 'An impossible geometric object.',
  params: [
    { group: 'Layout', key: 'type', label: 'Type', type: 'seg', options: { penrose: 'Penrose Triangle', endless: 'Endless Staircase', blivet: 'Blivet' }, def: 'penrose' },
    { group: 'Layout', key: 'size', label: 'Size', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.5 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, P.size * 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const a = (i / E.n - E.p) * TAU + E.p * TAU * P.spin;
    const c = Math.cos(a);
    const s = P.size;
    if (P.type === 0) { // Penrose triangle
      const phase = Math.floor(i / (E.n / 3));
      const local = i % (E.n / 3);
      const la = local / (E.n / 3) * TAU;
      const x = Math.sin(la) * s + phase * s * 1.5;
      const y = Math.cos(la) * s * 0.5;
      const z = Math.sin(la + phase * 2) * s;
      return { x, y, z, ry: -la - phase * 2, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
    } else if (P.type === 1) { // Endless staircase
      const step = i;
      return { x: Math.sin(a) * s, y: step * 0.3, z: Math.cos(a) * s, ry: -a, s: 1 + P.pop, b: 1 - P.sideShade, blur: P.sideBlur };
    } else { // Blivet
      const prong = i % 3;
      const pa = prong * TAU / 3;
      return { x: Math.sin(a + pa) * s, y: prong * 1.5 - 1.5, z: Math.cos(a + pa) * s, ry: -a - pa, s: 1 + P.pop, b: 1 - P.sideShade, blur: P.sideBlur };
    }
  }
};

// 11. Organic Form
export const organicFormTemplate: AlignCanvasTemplateDef = {
  id: 'organic-form',
  name: 'Organic Form',
  cat: 'sculpture',
  n: 30,
  set: 'photos',
  aspect: 1,
  cardH: 0.5,
  dur: 28,
  desc: 'Organic, flowing sculpture.',
  params: [
    { group: 'Layout', key: 'amplitude', label: 'Amplitude', type: 'range', min: 0.2, max: 2, step: 0.01, def: 1 },
    { group: 'Layout', key: 'frequency', label: 'Frequency', type: 'range', min: 1, max: 6, step: 1, def: 3 },
    { group: 'Layout', key: 'organic', label: 'Organic factor', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Motion', key: 'flow', label: 'Flow', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = i / E.n;
    const v = (i % 10) / 10;
    const a = (u * 4 - E.p) * TAU + E.p * TAU * P.spin;
    const r = 1 + Math.sin(u * TAU * P.frequency) * P.amplitude * 0.5;
    const organicMod = P.organic * Math.sin(v * TAU * 3 + E.p * TAU * P.flow) * 0.3;
    const c = Math.cos(a);
    return { x: Math.sin(a) * r + organicMod, y: v * 2 - 1 + Math.cos(u * TAU * P.frequency) * P.amplitude * 0.3, z: c * r + organicMod, ry: -a, s: 1 + P.pop * (1 + P.organic * 0.5) * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// Export all sculpture templates
export const sculpture = new AlignCanvasTemplate(sculptureTemplate);
export const architecture = new AlignCanvasTemplate(architectureTemplate);
export const monument = new AlignCanvasTemplate(monumentTemplate);
export const totem = new AlignCanvasTemplate(totemTemplate);
export const mobiusSculpture = new AlignCanvasTemplate(mobiusSculptureTemplate);
export const kleinBottleSculpture = new AlignCanvasTemplate(kleinBottleSculptureTemplate);
export const fractal = new AlignCanvasTemplate(fractalTemplate);
export const crystalFormation = new AlignCanvasTemplate(crystalFormationTemplate);
export const geodesic = new AlignCanvasTemplate(geodesicTemplate);
export const impossibleObject = new AlignCanvasTemplate(impossibleObjectTemplate);
export const organicForm = new AlignCanvasTemplate(organicFormTemplate);

export const sculptureTemplates = [
  sculpture, architecture, monument, totem, mobiusSculpture,
  kleinBottleSculpture, fractal, crystalFormation, geodesic,
  impossibleObject, organicForm
];