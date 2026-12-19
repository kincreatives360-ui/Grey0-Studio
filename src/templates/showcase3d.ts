import { AlignCanvasTemplateDef } from './alignCanvasAdapter';
import { AlignCanvasTemplate } from './AlignCanvasTemplate';
import { TAU, M, T, RX, RY, RZ, clamp01, lerp, sgn, ab, wrap, wrapFade, stepU, rel } from './alignCanvasMath';

/* ===================== 3D SHOWCASE ===================== */

// 1. Premium 3D
export const premium3dTemplate: AlignCanvasTemplateDef = {
  id: 'premium-3d',
  name: 'Premium 3D',
  cat: '3d',
  n: 8,
  set: 'photos',
  aspect: 0.8,
  cardH: 1.3,
  dur: 24,
  frame: '5:4',
  fov: 40,
  desc: 'Premium 3D showcase with dramatic lighting and glass.',
  style: { glass: { on: true, mode: 'per', left: 1, right: 1, top: 1, bottom: 1, width: 0.2, refraction: 0.6, dispersion: 0.7 } },
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'depth', label: 'Depth', type: 'range', min: 0, max: 2, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'orbit', label: 'Auto orbit', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'bob', label: 'Bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { const R = E.w / (2 * Math.sin(Math.PI / E.n)) * P.radius; return { eye: [0, P.camH, R * 0.15], target: [0, 0, 0] }; },
  layout: (i, P, E) => {
    const R = E.w / (2 * Math.sin(Math.PI / E.n)) * P.radius;
    const a = (i / E.n - E.p) * TAU + E.p * TAU * P.orbit;
    const c = Math.cos(a);
    return { m: M(T(Math.sin(a) * R, P.bob * E.h * 0.1 * Math.sin(TAU * (2 * E.p + i * 0.37)), c * R + P.depth * Math.sin(a)), RY(-a + Math.asin(P.depth * Math.sin(a) / R) * 0.5)), bend: -0.5 / R, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 2. Showcase
export const showcaseTemplate: AlignCanvasTemplateDef = {
  id: 'showcase',
  name: 'Showcase',
  cat: '3d',
  n: 6,
  set: 'photos',
  aspect: 0.8,
  cardH: 1.4,
  dur: 22,
  frame: '5:4',
  fov: 35,
  desc: 'Hero showcase with hero card and supporting cards.',
  style: { glass: { on: true, mode: 'per', left: 1, right: 1, width: 0.25, refraction: 0.7 } },
  params: [
    { group: 'Layout', key: 'heroScale', label: 'Hero scale', type: 'range', min: 1, max: 2.5, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'heroDepth', label: 'Hero depth', type: 'range', min: 0, max: 2, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'supportSpread', label: 'Support spread', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1.2 },
    { group: 'Layout', key: 'supportDepth', label: 'Support depth', type: 'range', min: 0, max: 3, step: 0.01, def: 1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'heroBob', label: 'Hero bob', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    if (i === 0) return { x: 0, y: P.heroBob * E.h * 0.1 * Math.sin(TAU * 2 * E.p), z: -P.heroDepth, s: P.heroScale * (1 + P.pop), b: 1, blur: 0 };
    const idx = i - 1;
    const a = (idx / (E.n - 1) - E.p) * TAU;
    const c = Math.cos(a);
    return { x: Math.sin(a) * E.w * P.supportSpread, y: 0, z: c * E.w * P.supportDepth, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 3. Helix 3D
export const helix3dTemplate: AlignCanvasTemplateDef = {
  id: 'helix-3d',
  name: 'Helix 3D',
  cat: '3d',
  n: 24,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.6,
  dur: 24,
  desc: 'Double helix showcase with glass cards.',
  style: { glass: { on: true, mode: 'per', width: 0.15, refraction: 0.6 } },
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.2, unit: '×' },
    { group: 'Layout', key: 'rise', label: 'Rise per turn', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'turns', label: 'Turns', type: 'range', min: 1, max: 4, step: 0.1, def: 2 },
    { group: 'Layout', key: 'strandGap', label: 'Strand gap', type: 'range', min: 0, max: 2, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { const R = E.w / (2 * Math.sin(Math.PI / (E.n / 2))) * P.radius; return { eye: [0, P.camH, R * 0.15], target: [0, 0, 0] }; },
  layout: (i, P, E) => {
    const R = E.w / (2 * Math.sin(Math.PI / (E.n / 2))) * P.radius;
    const strand = i % 2;
    const idx = Math.floor(i / 2);
    const a = (idx / (E.n / 2) - E.p) * TAU + E.p * TAU * P.spin;
    const t = idx / (E.n / 2);
    const c = Math.cos(a);
    const z = c * R;
    const y = t * E.h * P.rise * P.turns + strand * P.strandGap;
    return { x: Math.sin(a) * R * (strand === 0 ? 1 : -1), y, z, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 4. Surface
export const surfaceTemplate: AlignCanvasTemplateDef = {
  id: 'surface',
  name: 'Surface',
  cat: '3d',
  n: 16,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.6,
  dur: 20,
  desc: 'A wavy surface of cards.',
  style: { glass: { on: true, mode: 'per', top: 1, bottom: 1, width: 0.15, refraction: 0.5 } },
  params: [
    { group: 'Layout', key: 'cols', label: 'Columns', type: 'range', min: 3, max: 8, step: 1, def: 4 },
    { group: 'Layout', key: 'amplitude', label: 'Wave amplitude', type: 'range', min: 0, max: 2, step: 0.01, def: 0.8 },
    { group: 'Layout', key: 'frequency', label: 'Wave frequency', type: 'range', min: 1, max: 6, step: 1, def: 2 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.5 },
    { group: 'Motion', key: 'speed', label: 'Wave speed', type: 'range', min: -2, max: 2, step: 0.01, def: 1 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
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
    const a = (col / cols - E.p) * TAU * P.frequency + E.p * TAU * P.speed;
    const y = Math.sin(a + row * 0.5) * P.amplitude * E.h * 0.5;
    return { x, y, z: -row * E.h * (1 + P.gap) * 0.5, ry: 0, s: 1 + P.pop, o: 1, b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 5. Crystal
export const crystalTemplate: AlignCanvasTemplateDef = {
  id: 'crystal',
  name: 'Crystal',
  cat: '3d',
  n: 12,
  set: 'photos',
  aspect: 0.8,
  cardH: 1.2,
  dur: 24,
  frame: '5:4',
  fov: 40,
  desc: 'Crystal-like 3D geometry with refraction.',
  style: { glass: { on: true, mode: 'per', width: 0.25, refraction: 1, dispersion: 0.9, bulge: 0.5 } },
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'facets', label: 'Facets', type: 'range', min: 4, max: 12, step: 1, def: 6 },
    { group: 'Layout', key: 'height', label: 'Height', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.5 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, P.radius * 1.5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const facets = Math.max(3, Math.round(P.facets));
    const a = (i / facets - E.p) * TAU + E.p * TAU * P.spin;
    const c = Math.cos(a);
    const R = P.radius;
    return { x: Math.sin(a) * R, y: (i % 2) * P.height * E.h * 0.5 - P.height * E.h * 0.25, z: c * R, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 6. Pyramid
export const pyramidTemplate: AlignCanvasTemplateDef = {
  id: 'pyramid',
  name: 'Pyramid',
  cat: '3d',
  n: 10,
  set: 'photos',
  aspect: 1,
  cardH: 1,
  dur: 22,
  desc: 'Pyramid of cards.',
  params: [
    { group: 'Layout', key: 'base', label: 'Base size', type: 'range', min: 2, max: 6, step: 1, def: 4 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.5 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const base = Math.max(2, Math.round(P.base));
    // Place cards in pyramid layers
    let idx = 0;
    for (let layer = 0; layer < base; layer++) {
      const count = (base - layer) ** 2;
      if (i < idx + count) {
        const local = i - idx;
        const row = Math.floor(local / (base - layer));
        const col = local % (base - layer);
        const mid = (base - layer - 1) / 2;
        const x = (col - mid) * E.w * (1 + P.gap);
        const y = -layer * E.h * 0.8;
        const z = (row - mid) * E.w * (1 + P.gap);
        return { x, y, z, s: 1 + P.pop * (1 - layer / base), o: 1, b: 1, blur: 0 };
      }
      idx += count;
    }
    return { x: 0, y: 0, z: 0, s: 0, o: 0 };
  }
};

// 7. Cube
export const cubeTemplate: AlignCanvasTemplateDef = {
  id: 'cube',
  name: 'Cube',
  cat: '3d',
  n: 8,
  set: 'photos',
  aspect: 1,
  cardH: 1,
  dur: 20,
  frame: '5:4',
  fov: 45,
  desc: 'Cards on the faces of a cube.',
  params: [
    { group: 'Layout', key: 'size', label: 'Cube size', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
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

// 8. Sphere 3D
export const sphere3dTemplate: AlignCanvasTemplateDef = {
  id: 'sphere-3d',
  name: 'Sphere 3D',
  cat: '3d',
  n: 32,
  set: 'photos',
  aspect: 1,
  cardH: 0.5,
  dur: 26,
  desc: 'Cards on a sphere with glass material.',
  style: { glass: { on: true, mode: 'per', width: 0.15, refraction: 0.7 } },
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'lat', label: 'Latitude bands', type: 'range', min: 3, max: 8, step: 1, def: 4 },
    { group: 'Layout', key: 'lon', label: 'Longitude bands', type: 'range', min: 4, max: 12, step: 1, def: 8 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, P.radius * 1.5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const lat = Math.max(3, Math.round(P.lat));
    const lon = Math.max(4, Math.round(P.lon));
    const li = Math.floor(i / lon);
    const lo = i % lon;
    const theta = (li / (lat - 1)) * Math.PI;
    const phi = (lo / lon - E.p) * TAU + E.p * TAU * P.spin;
    const R = P.radius;
    const c = Math.cos(phi);
    return { x: Math.sin(theta) * Math.sin(phi) * R, y: Math.cos(theta) * R, z: Math.sin(theta) * c * R, ry: -phi, rx: -theta + Math.PI / 2, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 9. Torus 3D
export const torus3dTemplate: AlignCanvasTemplateDef = {
  id: 'torus-3d',
  name: 'Torus 3D',
  cat: '3d',
  n: 32,
  set: 'photos',
  aspect: 1,
  cardH: 0.5,
  dur: 26,
  desc: 'Torus with cards on the surface.',
  style: { glass: { on: true, mode: 'per', width: 0.15, refraction: 0.6 } },
  params: [
    { group: 'Layout', key: 'majorR', label: 'Major radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'minorR', label: 'Minor radius', type: 'range', min: 0.2, max: 2, step: 0.01, def: 0.6, unit: '×' },
    { group: 'Layout', key: 'majorSegs', label: 'Major segments', type: 'range', min: 4, max: 12, step: 1, def: 8 },
    { group: 'Layout', key: 'minorSegs', label: 'Minor segments', type: 'range', min: 3, max: 8, step: 1, def: 4 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => { const R = P.majorR + P.minorR; return { eye: [0, P.camH, R * 1.5], target: [0, 0, 0] }; },
  layout: (i, P, E) => {
    const majorSegs = Math.max(3, Math.round(P.majorSegs));
    const minorSegs = Math.max(3, Math.round(P.minorSegs));
    const maj = i % majorSegs;
    const min = Math.floor(i / majorSegs);
    const a = (maj / majorSegs - E.p) * TAU + E.p * TAU * P.spin;
    const b = min / minorSegs * TAU;
    const R = P.majorR + P.minorR * Math.cos(b);
    const c = Math.cos(a);
    return { x: Math.sin(a) * R, y: P.minorR * Math.sin(b), z: c * R, ry: -a, rx: -b, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 10. Mobius 3D
export const mobius3dTemplate: AlignCanvasTemplateDef = {
  id: 'mobius-3d',
  name: 'Möbius 3D',
  cat: '3d',
  n: 24,
  set: 'photos',
  aspect: 1,
  cardH: 0.6,
  dur: 24,
  desc: 'Möbius strip in 3D with glass cards.',
  style: { glass: { on: true, mode: 'per', width: 0.15, refraction: 0.6 } },
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'width', label: 'Strip width', type: 'range', min: 0.2, max: 1, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'twists', label: 'Twists', type: 'range', min: 0.5, max: 3, step: 0.5, def: 1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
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

// 11. Klein Bottle
export const kleinBottleTemplate: AlignCanvasTemplateDef = {
  id: 'klein-bottle',
  name: 'Klein Bottle',
  cat: '3d',
  n: 32,
  set: 'photos',
  aspect: 1,
  cardH: 0.5,
  dur: 28,
  desc: 'Klein bottle - a non-orientable surface.',
  style: { glass: { on: true, mode: 'per', width: 0.15, refraction: 0.6 } },
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 2, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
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

// Export all 3D showcase templates
export const premium3d = new AlignCanvasTemplate(premium3dTemplate);
export const showcase = new AlignCanvasTemplate(showcaseTemplate);
export const helix3d = new AlignCanvasTemplate(helix3dTemplate);
export const surface = new AlignCanvasTemplate(surfaceTemplate);
export const crystal = new AlignCanvasTemplate(crystalTemplate);
export const pyramid = new AlignCanvasTemplate(pyramidTemplate);
export const cube = new AlignCanvasTemplate(cubeTemplate);
export const sphere3d = new AlignCanvasTemplate(sphere3dTemplate);
export const torus3d = new AlignCanvasTemplate(torus3dTemplate);
export const mobius3d = new AlignCanvasTemplate(mobius3dTemplate);
export const kleinBottle = new AlignCanvasTemplate(kleinBottleTemplate);

export const showcase3dTemplates = [
  premium3d, showcase, helix3d, surface, crystal, pyramid, cube,
  sphere3d, torus3d, mobius3d, kleinBottle
];