import { AlignCanvasTemplateDef } from './alignCanvasAdapter';
import { AlignCanvasTemplate } from './AlignCanvasTemplate';
import { TAU, M, T, RX, RY, RZ, clamp01, lerp, sgn, ab, wrap, wrapFade, stepU, rel } from './alignCanvasMath';

/* ===================== TWIST & SPIN ===================== */

// 1. Twist
export const twistTemplate: AlignCanvasTemplateDef = {
  id: 'twist',
  name: 'Twist',
  cat: 'twist',
  n: 12,
  set: 'photos',
  frame: '5:4',
  aspect: 0.8,
  step: true,
  cardH: 1.3,
  perCard: 1.5,
  desc: 'Cards twist around a central axis.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.2, unit: '×' },
    { group: 'Layout', key: 'twist', label: 'Twist amount', type: 'range', min: 0, max: 4, step: 0.01, def: 2, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'speed', label: 'Twist speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const R = E.w / (2 * Math.sin(Math.PI / E.n)) * P.radius;
    const a = (i / E.n - E.p) * TAU * P.speed;
    const t = i / E.n;
    const twist = t * P.twist * TAU;
    const c = Math.cos(a);
    return { x: Math.sin(a) * R, y: t * E.h * 0.5, z: Math.cos(a) * R, ry: -a, rz: twist, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 2. Arc
export const arcTemplate: AlignCanvasTemplateDef = {
  id: 'arc',
  name: 'Arc',
  cat: 'twist',
  n: 14,
  set: 'photos',
  frame: '5:4',
  aspect: 0.8,
  step: true,
  cardH: 1.2,
  perCard: 1.4,
  desc: 'Cards arc through 3D space.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'height', label: 'Arc height', type: 'range', min: 0.5, max: 3, step: 0.01, def: 2, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Motion', key: 'speed', label: 'Arc speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const a = (i / E.n - E.p) * TAU * P.speed;
    const t = i / E.n;
    const c = Math.cos(a);
    const x = Math.sin(a) * P.radius * E.w;
    const y = Math.sin(t * Math.PI) * P.height * E.h * 0.5;
    const z = Math.cos(a) * P.radius * E.w;
    return { x, y, z, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 3. Focus
export const focusTemplate: AlignCanvasTemplateDef = {
  id: 'focus',
  name: 'Focus',
  cat: 'twist',
  n: 10,
  set: 'photos',
  frame: '5:4',
  aspect: 0.8,
  step: true,
  cardH: 1.3,
  perCard: 1.5,
  desc: 'Cards rotate to focus on center.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'focus', label: 'Focus amount', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'speed', label: 'Rotate speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const a = (i / E.n - E.p) * TAU * P.speed;
    const c = Math.cos(a);
    const focus = P.focus * Math.max(0, c);
    return { x: Math.sin(a) * 1.5 * E.w, y: 0, z: Math.cos(a) * 1.5 * E.w, ry: -a + focus * Math.PI * 0.5, s: 1 + P.pop * (1 + focus), o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 4. Spin
export const spinTemplate: AlignCanvasTemplateDef = {
  id: 'spin',
  name: 'Spin',
  cat: 'twist',
  n: 16,
  set: 'photos',
  aspect: 0.8,
  cardH: 1,
  dur: 22,
  desc: 'Continuous spin animation.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'tilt', label: 'Tilt', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'speed', label: 'Spin speed', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const a = (i / E.n - E.p) * TAU * P.speed;
    const c = Math.cos(a);
    return { x: Math.sin(a) * P.radius * E.w, y: Math.sin(a + P.tilt) * E.h * 0.3, z: Math.cos(a) * P.radius * E.w, rx: P.tilt * 0.5, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 5. Spiral Twist
export const spiralTwistTemplate: AlignCanvasTemplateDef = {
  id: 'spiral-twist',
  name: 'Spiral Twist',
  cat: 'twist',
  n: 24,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.6,
  dur: 24,
  desc: 'Spiral with twist.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.2, unit: '×' },
    { group: 'Layout', key: 'rise', label: 'Rise per turn', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'turns', label: 'Turns', type: 'range', min: 1, max: 4, step: 0.1, def: 2 },
    { group: 'Layout', key: 'twist', label: 'Twist per turn', type: 'range', min: 0, max: 4, step: 0.1, def: 1, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'speed', label: 'Spin speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const R = E.w / (2 * Math.sin(Math.PI / E.n)) * P.radius;
    const a = (i / E.n - E.p) * TAU * P.speed;
    const t = i / E.n;
    const c = Math.cos(a);
    const twist = t * P.twist * TAU;
    return { x: Math.sin(a) * R, y: t * E.h * P.rise * P.turns, z: Math.cos(a) * R, ry: -a, rz: twist, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 6. Helix Twist
export const helixTwistTemplate: AlignCanvasTemplateDef = {
  id: 'helix-twist',
  name: 'Helix Twist',
  cat: 'twist',
  n: 24,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.6,
  dur: 24,
  desc: 'Double helix with twist.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.2, unit: '×' },
    { group: 'Layout', key: 'rise', label: 'Rise per turn', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'turns', label: 'Turns', type: 'range', min: 1, max: 4, step: 0.1, def: 2 },
    { group: 'Layout', key: 'strandGap', label: 'Strand gap', type: 'range', min: 0, max: 2, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'twist', label: 'Twist per turn', type: 'range', min: 0, max: 4, step: 0.1, def: 1, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'speed', label: 'Spin speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const strand = i % 2;
    const idx = Math.floor(i / 2);
    const R = E.w / (2 * Math.sin(Math.PI / (E.n / 2))) * P.radius;
    const a = (idx / (E.n / 2) - E.p) * TAU * P.speed;
    const t = idx / (E.n / 2);
    const c = Math.cos(a);
    const twist = t * P.twist * TAU;
    return { x: Math.sin(a) * R * (strand === 0 ? 1 : -1), y: t * E.h * P.rise * P.turns + strand * P.strandGap, z: Math.cos(a) * R, ry: -a, rz: twist, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 7. DNA Twist
export const dnaTwistTemplate: AlignCanvasTemplateDef = {
  id: 'dna-twist',
  name: 'DNA Twist',
  cat: 'twist',
  n: 24,
  set: 'photos',
  aspect: 0.8,
  cardH: 1.2,
  dur: 24,
  desc: 'DNA double helix with twist.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.2, unit: '×' },
    { group: 'Layout', key: 'rise', label: 'Rise per turn', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'turns', label: 'Turns', type: 'range', min: 1, max: 4, step: 0.1, def: 2 },
    { group: 'Layout', key: 'pairGap', label: 'Pair gap', type: 'range', min: 0, max: 2, step: 0.01, def: 0.3 },
    { group: 'Layout', key: 'twist', label: 'Twist', type: 'range', min: 0, max: 4, step: 0.1, def: 2, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'speed', label: 'Spin speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const pair = i % 2;
    const idx = Math.floor(i / 2);
    const R = E.w / (2 * Math.sin(Math.PI / (E.n / 2))) * P.radius;
    const a = (idx / (E.n / 2) - E.p) * TAU * P.speed;
    const t = idx / (E.n / 2);
    const c = Math.cos(a);
    const twist = t * P.twist * TAU;
    return { x: Math.sin(a) * R, y: t * E.h * P.rise * P.turns + (pair - 0.5) * P.pairGap, z: Math.cos(a) * R, ry: -a, rz: twist, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 8. Vortex Twist
export const vortexTwistTemplate: AlignCanvasTemplateDef = {
  id: 'vortex-twist',
  name: 'Vortex Twist',
  cat: 'twist',
  n: 32,
  set: 'photos',
  aspect: 1,
  cardH: 0.5,
  dur: 26,
  desc: 'Vortex with increasing twist.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Outer radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 2, unit: '×' },
    { group: 'Layout', key: 'turns', label: 'Turns', type: 'range', min: 2, max: 6, step: 1, def: 3 },
    { group: 'Layout', key: 'twist', label: 'Twist', type: 'range', min: 0, max: 6, step: 0.1, def: 3, unit: '×' },
    { group: 'Layout', key: 'depth', label: 'Depth', type: 'range', min: 1, max: 5, step: 0.1, def: 3, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Motion', key: 'speed', label: 'Spin speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, P.radius * 1.2], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const a = (i / E.n - E.p) * TAU * P.speed + (i / E.n) * P.turns * TAU;
    const R = P.radius * (1 - i / E.n * 0.8);
    const c = Math.cos(a);
    const twist = (i / E.n) * P.twist * TAU;
    return { x: Math.sin(a) * R * E.w, y: (i / E.n) * E.h * 0.5, z: Math.cos(a) * R * E.w - (i / E.n) * P.depth * E.w, ry: -a, rz: twist, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 9. Tornado Twist
export const tornadoTwistTemplate: AlignCanvasTemplateDef = {
  id: 'tornado-twist',
  name: 'Tornado Twist',
  cat: 'twist',
  n: 30,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.5,
  dur: 26,
  desc: 'Tornado funnel with twist.',
  params: [
    { group: 'Layout', key: 'baseR', label: 'Base radius', type: 'range', min: 0.5, max: 2, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'topR', label: 'Top radius', type: 'range', min: 1, max: 4, step: 0.01, def: 2, unit: '×' },
    { group: 'Layout', key: 'height', label: 'Height', type: 'range', min: 2, max: 6, step: 0.1, def: 4, unit: '×' },
    { group: 'Layout', key: 'twist', label: 'Twist', type: 'range', min: 1, max: 6, step: 1, def: 3 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 1 },
    { group: 'Motion', key: 'speed', label: 'Spin speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, P.topR * 1.2], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const a = (i / E.n - E.p) * TAU * P.speed + (i / E.n) * P.twist * TAU;
    const R = P.baseR + (i / E.n) * (P.topR - P.baseR);
    const c = Math.cos(a);
    const twist = (i / E.n) * P.twist * TAU;
    return { x: Math.sin(a) * R * E.w, y: (i / E.n) * E.h * P.height, z: Math.cos(a) * R * E.w, ry: -a, rz: twist, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 10. Mobius Twist
export const mobiusTwistTemplate: AlignCanvasTemplateDef = {
  id: 'mobius-twist',
  name: 'Möbius Twist',
  cat: 'twist',
  n: 24,
  set: 'photos',
  aspect: 1,
  cardH: 0.6,
  dur: 24,
  desc: 'Möbius strip with twist.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'width', label: 'Strip width', type: 'range', min: 0.2, max: 1, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'twists', label: 'Twists', type: 'range', min: 0.5, max: 3, step: 0.5, def: 1 },
    { group: 'Layout', key: 'twist', label: 'Extra twist', type: 'range', min: 0, max: 4, step: 0.1, def: 1, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'speed', label: 'Spin speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, P.radius * 1.5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const a = (i / E.n - E.p) * TAU * P.speed;
    const u2 = i / E.n;
    const t = a * P.twists;
    const c = Math.cos(a);
    const twist = u2 * P.twist * TAU;
    const R = P.radius;
    const w = P.width / 2;
    return { x: (R + w * Math.cos(t / 2)) * Math.cos(a), y: w * Math.sin(t / 2), z: (R + w * Math.cos(t / 2)) * Math.sin(a), ry: -a, rz: twist, rx: -t / 2, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 11. Klein Twist
export const kleinTwistTemplate: AlignCanvasTemplateDef = {
  id: 'klein-twist',
  name: 'Klein Twist',
  cat: 'twist',
  n: 32,
  set: 'photos',
  aspect: 1,
  cardH: 0.5,
  dur: 28,
  desc: 'Klein bottle with twist.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 2, unit: '×' },
    { group: 'Layout', key: 'twist', label: 'Twist', type: 'range', min: 0, max: 4, step: 0.1, def: 2, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'speed', label: 'Spin speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, P.radius * 1.5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const u2 = i / E.n;
    const v = (i % 8) / 8;
    const a = (u2 - E.p) * TAU * P.speed;
    const R = P.radius;
    const twist = u2 * P.twist * TAU;
    const x = (R + 0.5 * Math.cos(v * TAU) * Math.cos(u2 * TAU)) * Math.sin(a);
    const y = 0.5 * Math.sin(v * TAU) * Math.sin(u2 * TAU);
    const z = (R + 0.5 * Math.cos(v * TAU) * Math.cos(u2 * TAU)) * Math.cos(a);
    return { x, y, z, ry: -a, rz: twist, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 12. Galaxy Twist
export const galaxyTwistTemplate: AlignCanvasTemplateDef = {
  id: 'galaxy-twist',
  name: 'Galaxy Twist',
  cat: 'twist',
  n: 48,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.3,
  dur: 28,
  desc: 'Spiral galaxy with twist.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 4, step: 0.01, def: 2, unit: '×' },
    { group: 'Layout', key: 'arms', label: 'Arms', type: 'range', min: 2, max: 6, step: 1, def: 3 },
    { group: 'Layout', key: 'tightness', label: 'Tightness', type: 'range', min: 0.5, max: 3, step: 0.1, def: 1.5 },
    { group: 'Layout', key: 'twist', label: 'Twist', type: 'range', min: 0, max: 4, step: 0.1, def: 2, unit: '×' },
    { group: 'Layout', key: 'thickness', label: 'Arm thickness', type: 'range', min: 0.1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Motion', key: 'speed', label: 'Spin speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, P.radius * 1.5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const R = P.radius;
    const a = (i / E.n) * TAU * P.arms * P.tightness - E.p * TAU * P.speed;
    const rad = (i / E.n) * R * E.w;
    const c = Math.cos(a);
    const twist = (i / E.n) * P.twist * TAU;
    const w = P.thickness * rad / (R * E.w);
    return { x: (rad + w * Math.sin(i * TAU * 8)) * Math.sin(a), y: w * Math.cos(i * TAU * 8), z: (rad + w * Math.sin(i * TAU * 8)) * c, ry: -a, rz: twist, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 13. Solar System Twist
export const solarSystemTwistTemplate: AlignCanvasTemplateDef = {
  id: 'solar-system-twist',
  name: 'Solar System Twist',
  cat: 'twist',
  n: 10,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.8,
  dur: 30,
  desc: 'Planetary orbits with twist.',
  params: [
    { group: 'Layout', key: 'sunSize', label: 'Sun size', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5 },
    { group: 'Layout', key: 'orbitSpeed', label: 'Orbit speed', type: 'range', min: 0.5, max: 3, step: 0.1, def: 1 },
    { group: 'Layout', key: 'twist', label: 'Axial tilt', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.4 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 6], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    if (i === 0) return { x: 0, y: 0, z: 0, s: P.sunSize, o: 1, b: 1, blur: 0 };
    const idx = i - 1;
    const orbitR = 1 + idx * 0.4;
    const a = (E.p * P.orbitSpeed + idx * 0.6) * TAU;
    const c = Math.cos(a);
    return { m: M(T(Math.sin(a) * orbitR * E.w, 0, c * orbitR * E.w), RX(P.twist * Math.PI * 0.5)), s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// Export all twist & spin templates
export const twist = new AlignCanvasTemplate(twistTemplate);
export const arc = new AlignCanvasTemplate(arcTemplate);
export const focus = new AlignCanvasTemplate(focusTemplate);
export const spin = new AlignCanvasTemplate(spinTemplate);
export const spiralTwist = new AlignCanvasTemplate(spiralTwistTemplate);
export const helixTwist = new AlignCanvasTemplate(helixTwistTemplate);
export const dnaTwist = new AlignCanvasTemplate(dnaTwistTemplate);
export const vortexTwist = new AlignCanvasTemplate(vortexTwistTemplate);
export const tornadoTwist = new AlignCanvasTemplate(tornadoTwistTemplate);
export const mobiusTwist = new AlignCanvasTemplate(mobiusTwistTemplate);
export const kleinTwist = new AlignCanvasTemplate(kleinTwistTemplate);
export const galaxyTwist = new AlignCanvasTemplate(galaxyTwistTemplate);
export const solarSystemTwist = new AlignCanvasTemplate(solarSystemTwistTemplate);

export const twistSpinTemplates = [
  twist, arc, focus, spin, spiralTwist, helixTwist,
  dnaTwist, vortexTwist, tornadoTwist, mobiusTwist,
  kleinTwist, galaxyTwist, solarSystemTwist
];