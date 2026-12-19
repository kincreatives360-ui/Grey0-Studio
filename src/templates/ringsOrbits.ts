import { AlignCanvasTemplateDef } from './alignCanvasAdapter';
import { AlignCanvasTemplate } from './AlignCanvasTemplate';
import { TAU, M, T, RX, RY, RZ, clamp01, lerp, sgn, ab, wrap, wrapFade, stepU, rel } from './alignCanvasMath';

function ringR(P: any, E: any): number {
  return E.w / (2 * Math.sin(Math.PI / E.n)) * P.radius;
}

/* ===================== RING & ORBIT ===================== */

// 1. Ring
export const ringTemplate: AlignCanvasTemplateDef = {
  id: 'ring',
  name: 'Ring',
  cat: 'ring',
  n: 16,
  set: 'photos',
  aspect: 0.8,
  dur: 20,
  desc: 'A flat ring of cards rotating around the camera.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.2, unit: '×' },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1.5, max: 1.5, step: 0.01, def: 0.2 },
    { group: 'Layout', key: 'tilt', label: 'Ring tilt', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Motion', key: 'wave', label: 'Wave', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { const R = ringR(P, E); return { eye: [0, P.camH, R * 0.1], target: [0, 0, -R] }; },
  layout: (i, P, E) => {
    const R = ringR(P, E);
    const a = (i / E.n - E.p) * TAU;
    const c = Math.cos(a);
    return { x: Math.sin(a) * R, y: P.bob * E.h * 0.1 * Math.sin(TAU * (2 * E.p + i * 0.37)) + P.wave * E.h * 0.2 * Math.sin(a * 3), z: c * R, ry: -a + P.tilt * 0.3, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 2. Orbit
export const orbitTemplate: AlignCanvasTemplateDef = {
  id: 'orbit',
  name: 'Orbit',
  cat: 'ring',
  n: 12,
  set: 'photos',
  aspect: 0.8,
  cardH: 1.2,
  dur: 20,
  frame: '5:4',
  fov: 42,
  desc: 'Cards orbit in 3D with depth and perspective.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.2, unit: '×' },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.15 },
    { group: 'Layout', key: 'depth', label: 'Orbit depth', type: 'range', min: 0, max: 2, step: 0.01, def: 0.6 },
    { group: 'Layout', key: 'tilt', label: 'Orbit tilt', type: 'range', min: -1, max: 1, step: 0.01, def: 0.25 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Motion', key: 'wave', label: 'Wave', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { const R = ringR(P, E); return { eye: [0, P.camH, R * 0.15], target: [0, 0, 0] }; },
  layout: (i, P, E) => {
    const R = ringR(P, E);
    const a = (i / E.n - E.p) * TAU;
    const c = Math.cos(a);
    const d = P.depth * Math.sin(a);
    return { x: Math.sin(a) * R, y: P.bob * E.h * 0.1 * Math.sin(TAU * (2 * E.p + i * 0.37)) + P.wave * E.h * 0.15 * Math.sin(a * 4), z: c * R + d, rx: -P.tilt * 0.5, ry: -a + Math.asin(d / R) * 0.5, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 3. Orbit 3D
export const orbit3dTemplate: AlignCanvasTemplateDef = {
  id: 'orbit-3d',
  name: 'Orbit 3D',
  cat: 'ring',
  n: 12,
  set: 'photos',
  aspect: 0.8,
  cardH: 1.2,
  dur: 22,
  frame: '5:4',
  fov: 42,
  desc: 'Full 3D orbit with cards rotating to face camera.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.2, unit: '×' },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.15 },
    { group: 'Layout', key: 'depth', label: 'Orbit depth', type: 'range', min: 0, max: 2, step: 0.01, def: 0.6 },
    { group: 'Layout', key: 'tilt', label: 'Orbit tilt', type: 'range', min: -1, max: 1, step: 0.01, def: 0.25 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Motion', key: 'wave', label: 'Wave', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -1, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { const R = ringR(P, E); return { eye: [0, P.camH, R * 0.15], target: [0, 0, 0] }; },
  layout: (i, P, E) => {
    const R = ringR(P, E);
    const a = (i / E.n - E.p) * TAU;
    const c = Math.cos(a);
    const d = P.depth * Math.sin(a);
    return { m: M(T(Math.sin(a) * R, P.bob * E.h * 0.1 * Math.sin(TAU * (2 * E.p + i * 0.37)) + P.wave * E.h * 0.15 * Math.sin(a * 4), c * R + d), RX(-P.tilt * 0.5), RY(-a + Math.asin(d / R) * 0.5), RZ(P.spin * a)), s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 4. Spiral
export const spiralTemplate: AlignCanvasTemplateDef = {
  id: 'spiral',
  name: 'Spiral',
  cat: 'ring',
  n: 24,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.6,
  dur: 24,
  desc: 'Images spiral up around a central axis.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1, unit: '×' },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'turns', label: 'Turns', type: 'range', min: 1, max: 4, step: 0.1, def: 2 },
    { group: 'Layout', key: 'rise', label: 'Rise per turn', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Layout', key: 'upright', label: 'Stay upright', type: 'range', min: 0, max: 1, step: 0.01, def: 1, percent: true },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { const R = ringR(P, E); return { eye: [0, P.camH, R * 0.1], target: [0, 0, 0] }; },
  layout: (i, P, E) => {
    const R = ringR(P, E);
    const a = (i / E.n - E.p) * TAU;
    const t = i / E.n;
    const c = Math.cos(a);
    const z = c * R;
    const y = t * E.h * P.rise * P.turns;
    return { x: Math.sin(a) * R, y, z, rx: P.upright ? 0 : -P.tilt * 0.5, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 5. Cylinder
export const cylinderTemplate: AlignCanvasTemplateDef = {
  id: 'cylinder',
  name: 'Cylinder',
  cat: 'ring',
  n: 18,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.7,
  dur: 22,
  desc: 'Cards wrap around a vertical cylinder.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1, unit: '×' },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'rows', label: 'Rows', type: 'range', min: 1, max: 5, step: 1, def: 2 },
    { group: 'Layout', key: 'rowGap', label: 'Row gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { const R = ringR(P, E); return { eye: [0, P.camH, R * 0.1], target: [0, 0, 0] }; },
  layout: (i, P, E) => {
    const R = ringR(P, E);
    const a = (i / E.n - E.p) * TAU;
    const rows = Math.max(1, Math.round(P.rows));
    const row = Math.floor(i / (E.n / rows));
    const rowCount = E.n / rows;
    const rowGap = P.rowGap;
    const c = Math.cos(a);
    return { x: Math.sin(a) * R, y: (row - (rows - 1) / 2) * E.h * (1 + rowGap), z: c * R, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 6. Helix
export const helixTemplate: AlignCanvasTemplateDef = {
  id: 'helix',
  name: 'Helix',
  cat: 'ring',
  n: 24,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.6,
  dur: 24,
  desc: 'A double helix of images winding upward.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1, unit: '×' },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'turns', label: 'Turns', type: 'range', min: 1, max: 4, step: 0.1, def: 2 },
    { group: 'Layout', key: 'rise', label: 'Rise per turn', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'strandGap', label: 'Strand gap', type: 'range', min: 0, max: 2, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { const R = ringR(P, E); return { eye: [0, P.camH, R * 0.1], target: [0, 0, 0] }; },
  layout: (i, P, E) => {
    const R = ringR(P, E);
    const strand = i % 2;
    const idx = Math.floor(i / 2);
    const a = (idx / (E.n / 2) - E.p) * TAU;
    const t = idx / (E.n / 2);
    const c = Math.cos(a);
    const z = c * R;
    const y = t * E.h * P.rise * P.turns + strand * P.strandGap;
    return { x: Math.sin(a) * R * (strand === 0 ? 1 : -1), y, z, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 7. Torus
export const torusTemplate: AlignCanvasTemplateDef = {
  id: 'torus',
  name: 'Torus',
  cat: 'ring',
  n: 32,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.5,
  dur: 26,
  desc: 'Cards form a torus (donut) shape.',
  params: [
    { group: 'Layout', key: 'majorR', label: 'Major radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'minorR', label: 'Minor radius', type: 'range', min: 0.2, max: 2, step: 0.01, def: 0.6, unit: '×' },
    { group: 'Layout', key: 'majorSegs', label: 'Major segments', type: 'range', min: 4, max: 12, step: 1, def: 8 },
    { group: 'Layout', key: 'minorSegs', label: 'Minor segments', type: 'range', min: 3, max: 8, step: 1, def: 4 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { const R = P.majorR + P.minorR; return { eye: [0, P.camH, R * 0.15], target: [0, 0, 0] }; },
  layout: (i, P, E) => {
    const majorSegs = Math.max(3, Math.round(P.majorSegs));
    const minorSegs = Math.max(3, Math.round(P.minorSegs));
    const maj = i % majorSegs;
    const min = Math.floor(i / majorSegs);
    const a = (maj / majorSegs - E.p) * TAU;
    const b = min / minorSegs * TAU;
    const R = P.majorR + P.minorR * Math.cos(b);
    const c = Math.cos(a);
    return { x: Math.sin(a) * R, y: P.minorR * Math.sin(b) + P.bob * E.h * 0.1 * Math.sin(TAU * (2 * E.p + i * 0.37)), z: c * R, ry: -a, rx: -b, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 8. Sphere
export const sphereTemplate: AlignCanvasTemplateDef = {
  id: 'sphere',
  name: 'Sphere',
  cat: 'ring',
  n: 36,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.5,
  dur: 28,
  desc: 'Images distributed on a sphere.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.2, unit: '×' },
    { group: 'Layout', key: 'lat', label: 'Latitude bands', type: 'range', min: 2, max: 8, step: 1, def: 4 },
    { group: 'Layout', key: 'lon', label: 'Longitude bands', type: 'range', min: 4, max: 16, step: 1, def: 9 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { return { eye: [0, P.camH, P.radius * 1.5], target: [0, 0, 0] }; },
  layout: (i, P, E) => {
    const lat = Math.max(2, Math.round(P.lat));
    const lon = Math.max(4, Math.round(P.lon));
    const li = Math.floor(i / lon);
    const lo = i % lon;
    const theta = (li / (lat - 1)) * Math.PI;
    const phi = (lo / lon - E.p) * TAU;
    const R = P.radius;
    const c = Math.cos(phi);
    return { x: Math.sin(theta) * Math.sin(phi) * R, y: Math.cos(theta) * R, z: Math.sin(theta) * c * R, ry: -phi, rx: -theta + Math.PI / 2, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 9. Wave Ring
export const waveRingTemplate: AlignCanvasTemplateDef = {
  id: 'wave-ring',
  name: 'Wave Ring',
  cat: 'ring',
  n: 24,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.6,
  dur: 22,
  desc: 'A ring with a traveling wave deformation.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.2, unit: '×' },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'amplitude', label: 'Wave amplitude', type: 'range', min: 0, max: 2, step: 0.01, def: 0.8 },
    { group: 'Layout', key: 'frequency', label: 'Wave frequency', type: 'range', min: 1, max: 8, step: 1, def: 3 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Motion', key: 'speed', label: 'Wave speed', type: 'range', min: -2, max: 2, step: 0.01, def: 1 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { const R = ringR(P, E); return { eye: [0, P.camH, R * 0.1], target: [0, 0, -R] }; },
  layout: (i, P, E) => {
    const R = ringR(P, E);
    const a = (i / E.n - E.p) * TAU;
    const c = Math.cos(a);
    const wave = Math.sin(a * P.frequency + E.p * TAU * P.speed) * P.amplitude;
    return { x: Math.sin(a) * R, y: wave, z: c * R, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 10. Ferris Wheel
export const ferrisWheelTemplate: AlignCanvasTemplateDef = {
  id: 'ferris-wheel',
  name: 'Ferris Wheel',
  cat: 'ring',
  n: 12,
  set: 'photos',
  aspect: 0.8,
  cardH: 1.3,
  dur: 24,
  desc: 'Cards on a ferris wheel, staying upright.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.15 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Layout', key: 'upright', label: 'Stay upright', type: 'range', min: 0, max: 1, step: 0.01, def: 1, percent: true },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { const R = ringR(P, E); return { eye: [0, P.camH, R * 0.1], target: [0, 0, -R] }; },
  layout: (i, P, E) => {
    const R = ringR(P, E);
    const a = (i / E.n - E.p) * TAU;
    const c = Math.cos(a);
    return { x: Math.sin(a) * R, y: Math.cos(a) * R + P.bob * E.h * 0.1 * Math.sin(TAU * (2 * E.p + i * 0.37)), z: 0, ry: P.upright ? 0 : -a, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 11. DNA
export const dnaTemplate: AlignCanvasTemplateDef = {
  id: 'dna',
  name: 'DNA',
  cat: 'ring',
  n: 24,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.6,
  dur: 24,
  desc: 'Double helix with paired cards.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1, unit: '×' },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'turns', label: 'Turns', type: 'range', min: 1, max: 4, step: 0.1, def: 2 },
    { group: 'Layout', key: 'rise', label: 'Rise per turn', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'pairGap', label: 'Pair gap', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { const R = ringR(P, E); return { eye: [0, P.camH, R * 0.1], target: [0, 0, 0] }; },
  layout: (i, P, E) => {
    const R = ringR(P, E);
    const pair = i % 2;
    const idx = Math.floor(i / 2);
    const a = (idx / (E.n / 2) - E.p) * TAU;
    const t = idx / (E.n / 2);
    const c = Math.cos(a);
    const z = c * R;
    const y = t * E.h * P.rise * P.turns + (pair - 0.5) * P.pairGap;
    return { x: Math.sin(a) * R, y, z, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 12. Ring 3D
export const ring3dTemplate: AlignCanvasTemplateDef = {
  id: 'ring-3d',
  name: 'Ring 3D',
  cat: 'ring',
  n: 16,
  set: 'photos',
  aspect: 0.8,
  cardH: 1.2,
  dur: 20,
  frame: '5:4',
  fov: 42,
  desc: 'A 3D ring with cards facing the center.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.2, unit: '×' },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.15 },
    { group: 'Layout', key: 'depth', label: 'Depth variation', type: 'range', min: 0, max: 2, step: 0.01, def: 0.4 },
    { group: 'Layout', key: 'tilt', label: 'Ring tilt', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Motion', key: 'wave', label: 'Wave', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { const R = ringR(P, E); return { eye: [0, P.camH, R * 0.15], target: [0, 0, 0] }; },
  layout: (i, P, E) => {
    const R = ringR(P, E);
    const a = (i / E.n - E.p) * TAU;
    const c = Math.cos(a);
    const d = P.depth * Math.sin(a);
    return { m: M(T(Math.sin(a) * R, P.bob * E.h * 0.1 * Math.sin(TAU * (2 * E.p + i * 0.37)) + P.wave * E.h * 0.15 * Math.sin(a * 4), c * R + d), RX(-P.tilt * 0.5), RY(-a + Math.asin(d / R) * 0.5)), s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 13. Mobius
export const mobiusTemplate: AlignCanvasTemplateDef = {
  id: 'mobius',
  name: 'Möbius Strip',
  cat: 'ring',
  n: 24,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.6,
  dur: 24,
  desc: 'Cards on a Möbius strip - single-sided surface.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'width', label: 'Strip width', type: 'range', min: 0.2, max: 1, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'twists', label: 'Twists', type: 'range', min: 0.5, max: 3, step: 0.5, def: 1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { return { eye: [0, P.camH, P.radius * 1.5], target: [0, 0, 0] }; },
  layout: (i, P, E) => {
    const a = (i / E.n - E.p) * TAU;
    const u = i / E.n;
    const t = a * P.twists;
    const c = Math.cos(a);
    const R = P.radius;
    const w = P.width / 2;
    return { x: (R + w * Math.cos(t / 2)) * Math.cos(a), y: w * Math.sin(t / 2) + P.bob * E.h * 0.1 * Math.sin(TAU * (2 * E.p + i * 0.37)), z: (R + w * Math.cos(t / 2)) * Math.sin(a), ry: -a, rx: -t / 2, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 14. Galaxy
export const galaxyTemplate: AlignCanvasTemplateDef = {
  id: 'galaxy',
  name: 'Galaxy',
  cat: 'ring',
  n: 48,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.4,
  dur: 28,
  desc: 'Spiral galaxy with arms.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 4, step: 0.01, def: 2, unit: '×' },
    { group: 'Layout', key: 'arms', label: 'Arms', type: 'range', min: 2, max: 6, step: 1, def: 3 },
    { group: 'Layout', key: 'tightness', label: 'Tightness', type: 'range', min: 0.5, max: 3, step: 0.1, def: 1.5 },
    { group: 'Layout', key: 'thickness', label: 'Arm thickness', type: 'range', min: 0.1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { return { eye: [0, P.camH, P.radius * 1.5], target: [0, 0, 0] }; },
  layout: (i, P, E) => {
    const R = P.radius;
    const u = i / E.n;
    const a = u * TAU * P.arms * P.tightness - E.p * TAU;
    const r = u * R;
    const c = Math.cos(a);
    const w = P.thickness * r / R;
    return { x: (r + w * Math.sin(u * TAU * 8)) * Math.sin(a), y: w * Math.cos(u * TAU * 8) + P.bob * E.h * 0.1 * Math.sin(TAU * (2 * E.p + i * 0.37)), z: (r + w * Math.sin(u * TAU * 8)) * c, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 15. Solar System
export const solarSystemTemplate: AlignCanvasTemplateDef = {
  id: 'solar-system',
  name: 'Solar System',
  cat: 'ring',
  n: 10,
  set: 'photos',
  aspect: 0.8,
  cardH: 1,
  dur: 30,
  desc: 'Planets orbiting at different speeds.',
  params: [
    { group: 'Layout', key: 'sunSize', label: 'Sun size', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5 },
    { group: 'Layout', key: 'orbitSpeed', label: 'Orbit speed', type: 'range', min: 0.5, max: 3, step: 0.1, def: 1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { return { eye: [0, P.camH, 5], target: [0, 0, 0] }; },
  layout: (i, P, E) => {
    if (i === 0) return { x: 0, y: 0, z: 0, s: P.sunSize, o: 1, b: 1 };
    const idx = i - 1;
    const orbitR = 1 + idx * 0.4;
    const a = (E.p * P.orbitSpeed + idx * 0.6) * TAU;
    const c = Math.cos(a);
    return { x: Math.sin(a) * orbitR, y: 0, z: c * orbitR, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 16. Atom
export const atomTemplate: AlignCanvasTemplateDef = {
  id: 'atom',
  name: 'Atom',
  cat: 'ring',
  n: 12,
  set: 'photos',
  aspect: 0.8,
  cardH: 1,
  dur: 24,
  desc: 'Electrons orbiting a nucleus.',
  params: [
    { group: 'Layout', key: 'nucleusSize', label: 'Nucleus size', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1 },
    { group: 'Layout', key: 'orbitR', label: 'Orbit radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'orbitTilt', label: 'Orbit tilt', type: 'range', min: -1, max: 1, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'orbitCount', label: 'Orbits', type: 'range', min: 1, max: 3, step: 1, def: 2 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'speed', label: 'Orbit speed', type: 'range', min: 0.5, max: 3, step: 0.1, def: 1 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { return { eye: [0, P.camH, P.orbitR * 1.5], target: [0, 0, 0] }; },
  layout: (i, P, E) => {
    if (i === 0) return { x: 0, y: 0, z: 0, s: P.nucleusSize, o: 1 };
    const idx = i - 1;
    const orbits = Math.max(1, Math.round(P.orbitCount));
    const orbit = idx % orbits;
    const orbitIdx = Math.floor(idx / orbits);
    const a = (E.p * P.speed + orbitIdx * 0.5) * TAU;
    const c = Math.cos(a);
    return { m: M(T(Math.sin(a) * P.orbitR, 0, c * P.orbitR), RX(P.orbitTilt * (orbit + 1) * 0.5)), s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 17. Ring Carousel
export const ringCarouselTemplate: AlignCanvasTemplateDef = {
  id: 'ring-carousel',
  name: 'Ring Carousel',
  cat: 'ring',
  n: 12,
  set: 'photos',
  aspect: 0.8,
  cardH: 1.2,
  dur: 20,
  frame: '5:4',
  fov: 45,
  desc: 'A carousel bent into a ring.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.2, unit: '×' },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.2 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { const R = ringR(P, E); return { eye: [0, P.camH, R * 0.1], target: [0, 0, -R] }; },
  layout: (i, P, E) => {
    const R = ringR(P, E);
    const a = (i / E.n - E.p) * TAU;
    const c = Math.cos(a);
    return { x: Math.sin(a) * R, y: P.bob * E.h * 0.1 * Math.sin(TAU * (2 * E.p + i * 0.37)), z: c * R, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 18. Tornado
export const tornadoTemplate: AlignCanvasTemplateDef = {
  id: 'tornado',
  name: 'Tornado',
  cat: 'ring',
  n: 30,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.5,
  dur: 26,
  desc: 'Images swirling in a tornado funnel.',
  params: [
    { group: 'Layout', key: 'baseR', label: 'Base radius', type: 'range', min: 0.5, max: 2, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'topR', label: 'Top radius', type: 'range', min: 1, max: 4, step: 0.01, def: 2, unit: '×' },
    { group: 'Layout', key: 'height', label: 'Height', type: 'range', min: 2, max: 6, step: 0.1, def: 4, unit: '×' },
    { group: 'Layout', key: 'twists', label: 'Twists', type: 'range', min: 1, max: 6, step: 1, def: 3 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 1 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -2, max: 2, step: 0.01, def: 1 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { return { eye: [0, P.camH, P.topR * 1.2], target: [0, 0, 0] }; },
  layout: (i, P, E) => {
    const u = i / E.n;
    const a = (E.p * P.spin + u * P.twists) * TAU;
    const R = P.baseR + u * (P.topR - P.baseR);
    const c = Math.cos(a);
    const y = u * E.h * P.height + P.bob * E.h * 0.1 * Math.sin(TAU * (2 * E.p + i * 0.37));
    return { x: Math.sin(a) * R, y, z: c * R, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 19. Vortex
export const vortexTemplate: AlignCanvasTemplateDef = {
  id: 'vortex',
  name: 'Vortex',
  cat: 'ring',
  n: 40,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.4,
  dur: 28,
  desc: 'Images swirling into a central vortex.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Outer radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 2, unit: '×' },
    { group: 'Layout', key: 'turns', label: 'Turns', type: 'range', min: 2, max: 6, step: 1, def: 3 },
    { group: 'Layout', key: 'depth', label: 'Depth', type: 'range', min: 1, max: 5, step: 0.1, def: 3, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -2, max: 2, step: 0.01, def: 1 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { return { eye: [0, P.camH, P.radius * 1.2], target: [0, 0, 0] }; },
  layout: (i, P, E) => {
    const u = i / E.n;
    const a = (E.p * P.spin + u * P.turns) * TAU;
    const R = P.radius * (1 - u * 0.8);
    const c = Math.cos(a);
    const z = c * R - u * P.depth;
    return { x: Math.sin(a) * R, y: u * E.h * 0.5, z, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 20. Constellation
export const constellationTemplate: AlignCanvasTemplateDef = {
  id: 'constellation',
  name: 'Constellation',
  cat: 'ring',
  n: 20,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.6,
  dur: 24,
  desc: 'Stars forming constellations in 3D.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 2, unit: '×' },
    { group: 'Layout', key: 'connections', label: 'Connections', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Motion', key: 'drift', label: 'Drift', type: 'range', min: 0, max: 1, step: 0.01, def: 0.1 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { return { eye: [0, P.camH, P.radius * 1.2], target: [0, 0, 0] }; },
  layout: (i, P, E) => {
    const R = P.radius;
    const u = i / E.n;
    const a = u * TAU * 2.5;
    const c = Math.cos(a);
    return { x: Math.sin(a) * R, y: u * E.h - E.h / 2, z: c * R, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 21. Orbit Slider
export const orbitSliderTemplate: AlignCanvasTemplateDef = {
  id: 'orbit-slider',
  name: 'Orbit Slider',
  cat: 'ring',
  n: 9,
  set: 'photos',
  aspect: 0.8,
  cardH: 1.1,
  dur: 20,
  frame: '5:4',
  fov: 42,
  desc: 'Stepped orbit with larger central card.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.2, unit: '×' },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.3 },
    { group: 'Layout', key: 'depth', label: 'Orbit depth', type: 'range', min: 0, max: 2, step: 0.01, def: 0.6 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { const R = ringR(P, E); return { eye: [0, P.camH, R * 0.15], target: [0, 0, 0] }; },
  layout: (i, P, E) => {
    const R = ringR(P, E);
    const u = stepU(E.p, E.n, E.hold, E.ez);
    const r = rel(i, u, E.m);
    const a = (r / E.n - E.p) * TAU;
    const c = Math.cos(a);
    const d = P.depth * Math.sin(a);
    return { x: Math.sin(a) * R, y: P.bob * E.h * 0.1 * Math.sin(TAU * (2 * E.p + i * 0.37)), z: c * R + d, ry: -a + Math.asin(d / R) * 0.5, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.m), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 22. Carousel 3D
export const carousel3dTemplate: AlignCanvasTemplateDef = {
  id: 'carousel-3d',
  name: 'Carousel 3D',
  cat: 'ring',
  n: 12,
  set: 'photos',
  aspect: 0.8,
  cardH: 1.3,
  dur: 22,
  frame: '5:4',
  fov: 50,
  desc: '3D carousel with depth and glass edges.',
  style: { glass: { on: true, mode: 'per', left: 1, right: 1, width: 0.2, refraction: 0.6 } },
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.2, unit: '×' },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.2 },
    { group: 'Layout', key: 'depth', label: 'Depth', type: 'range', min: 0, max: 2, step: 0.01, def: 0.4 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { const R = ringR(P, E); return { eye: [0, P.camH, R * 0.12], target: [0, 0, -R] }; },
  layout: (i, P, E) => {
    const R = ringR(P, E);
    const a = (i / E.n - E.p) * TAU;
    const c = Math.cos(a);
    return { m: M(T(Math.sin(a) * R, P.bob * E.h * 0.1 * Math.sin(TAU * (2 * E.p + i * 0.37)), c * R + P.depth * Math.sin(a)), RY(-a)), bend: -0.5 / R, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// Export all ring & orbit templates
export const ring = new AlignCanvasTemplate(ringTemplate);
export const orbit = new AlignCanvasTemplate(orbitTemplate);
export const orbit3d = new AlignCanvasTemplate(orbit3dTemplate);
export const spiral = new AlignCanvasTemplate(spiralTemplate);
export const cylinder = new AlignCanvasTemplate(cylinderTemplate);
export const helix = new AlignCanvasTemplate(helixTemplate);
export const torus = new AlignCanvasTemplate(torusTemplate);
export const sphere = new AlignCanvasTemplate(sphereTemplate);
export const waveRing = new AlignCanvasTemplate(waveRingTemplate);
export const ferrisWheel = new AlignCanvasTemplate(ferrisWheelTemplate);
export const dna = new AlignCanvasTemplate(dnaTemplate);
export const ring3d = new AlignCanvasTemplate(ring3dTemplate);
export const mobius = new AlignCanvasTemplate(mobiusTemplate);
export const galaxy = new AlignCanvasTemplate(galaxyTemplate);
export const solarSystem = new AlignCanvasTemplate(solarSystemTemplate);
export const atom = new AlignCanvasTemplate(atomTemplate);
export const ringCarousel = new AlignCanvasTemplate(ringCarouselTemplate);
export const tornado = new AlignCanvasTemplate(tornadoTemplate);
export const vortex = new AlignCanvasTemplate(vortexTemplate);
export const constellation = new AlignCanvasTemplate(constellationTemplate);
export const orbitSlider = new AlignCanvasTemplate(orbitSliderTemplate);
export const carousel3d = new AlignCanvasTemplate(carousel3dTemplate);

export const ringOrbitTemplates = [
  ring, orbit, orbit3d, spiral, cylinder, helix, torus, sphere,
  waveRing, ferrisWheel, dna, ring3d, mobius, galaxy, solarSystem,
  atom, ringCarousel, tornado, vortex, constellation, orbitSlider, carousel3d
];