import { AlignCanvasTemplateDef } from './alignCanvasAdapter';
import { AlignCanvasTemplate } from './AlignCanvasTemplate';
import { TAU, M, T, RX, RY, RZ, clamp01, lerp, sgn, ab, wrap, wrapFade, stepU, rel, rnd } from './alignCanvasMath';

/* ===================== CHOREOGRAPHY ===================== */

// 1. Comet Arc
export const cometArcTemplate: AlignCanvasTemplateDef = {
  id: 'comet-arc',
  name: 'Comet Arc',
  cat: 'choreography',
  n: 12,
  set: 'photos',
  aspect: 0.8,
  cardH: 1.3,
  dur: 30,
  frame: '5:4',
  fov: 45,
  desc: 'Cards follow a comet-like arc through 3D space.',
  style: { cine: { mblur: 1.2, hold: 0.3, shutterAngle: 180, follow: 0.6, creep: 0.5 } },
  params: [
    { group: 'Layout', key: 'arcHeight', label: 'Arc height', type: 'range', min: 0.5, max: 3, step: 0.01, def: 2, unit: '×' },
    { group: 'Layout', key: 'arcWidth', label: 'Arc width', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'depth', label: 'Depth', type: 'range', min: 0, max: 2, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'speed', label: 'Speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'mblur', label: 'Motion blur', type: 'range', min: 0, max: 2, step: 0.01, def: 1.2 },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const t = (r / E.n - E.p) * TAU * P.speed;
    const x = Math.sin(t) * P.arcWidth * E.w;
    const y = Math.sin(t * 2) * P.arcHeight * E.h * 0.5;
    const z = Math.cos(t) * P.arcWidth * E.w * 0.5 - P.depth * E.w * r / E.n;
    return { x, y, z, ry: -t, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 2. Rise Hero
export const riseHeroTemplate: AlignCanvasTemplateDef = {
  id: 'rise-hero',
  name: 'Rise Hero',
  cat: 'choreography',
  n: 10,
  set: 'photos',
  aspect: 0.8,
  cardH: 1.4,
  dur: 32,
  frame: '5:4',
  fov: 40,
  desc: 'Hero card rises dramatically with supporting cards.',
  style: { cine: { mblur: 1.5, hold: 0.4, shutterAngle: 200, follow: 0.7, creep: 0.6 } },
  params: [
    { group: 'Layout', key: 'heroScale', label: 'Hero scale', type: 'range', min: 1, max: 3, step: 0.01, def: 2, unit: '×' },
    { group: 'Layout', key: 'supportSpread', label: 'Support spread', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1.2 },
    { group: 'Layout', key: 'supportDepth', label: 'Support depth', type: 'range', min: 0, max: 3, step: 0.01, def: 1.5 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'riseSpeed', label: 'Rise speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.4 },
    { group: 'Motion', key: 'mblur', label: 'Motion blur', type: 'range', min: 0, max: 2, step: 0.01, def: 1.5 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 6], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    if (i === 0) {
      const rise = E.p * P.riseSpeed;
      return { x: 0, y: (rise - 1) * E.h * 2, z: -rise * E.w * 0.5, s: P.heroScale * (1 + P.pop), o: clamp01(E.p * 3), b: 1, blur: 0 };
    }
    const t = (r / E.n - E.p) * TAU;
    const x = Math.sin(t) * P.supportSpread * E.w;
    const z = Math.cos(t) * P.supportSpread * E.w - P.supportDepth * E.w;
    return { x, y: 0, z, ry: -t, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 3. Flight
export const flightTemplate: AlignCanvasTemplateDef = {
  id: 'flight',
  name: 'Flight',
  cat: 'choreography',
  n: 14,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.7,
  dur: 28,
  desc: 'Cards take flight in formation.',
  style: { cine: { mblur: 1, hold: 0.3, shutterAngle: 160, follow: 0.5, creep: 0.4 } },
  params: [
    { group: 'Layout', key: 'formation', label: 'Formation', type: 'seg', options: { vee: 'V-formation', line: 'Line', diamond: 'Diamond', wedge: 'Wedge' }, def: 'vee' },
    { group: 'Layout', key: 'span', label: 'Wing span', type: 'range', min: 1, max: 4, step: 0.01, def: 2, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.5 },
    { group: 'Motion', key: 'speed', label: 'Speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'bank', label: 'Bank angle', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const formations: Record<number, Array<[number, number]>> = {
      0: [[0, 0], [-1, 1], [1, 1], [-2, 2], [2, 2], [-3, 3], [3, 3]],
      1: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0]],
      2: [[0, 0], [-1, 1], [1, 1], [0, 2], [-2, 2], [2, 2], [-1, 3]],
      3: [[0, 0], [-1, 1], [1, 1], [0, 2], [-2, 2], [2, 2]]
    };
    const form = formations[P.formation] || formations[0];
    const idx = Math.min(i, form.length - 1);
    const [fx, fy] = form[idx];
    const t = (r / E.n - E.p) * TAU * P.speed;
    return { x: fx * P.span * E.w + Math.sin(t) * E.w * 0.1, y: fy * P.span * E.h * 0.5, z: Math.cos(t) * E.w * 0.5, rx: -fy * P.bank * 0.5, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 4. Mosaic
export const mosaicChoreoTemplate: AlignCanvasTemplateDef = {
  id: 'mosaic-choreo',
  name: 'Mosaic Choreography',
  cat: 'choreography',
  n: 24,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.5,
  dur: 26,
  desc: 'Cards assemble into a mosaic pattern.',
  style: { cine: { mblur: 0.8, hold: 0.5, shutterAngle: 140 } },
  params: [
    { group: 'Layout', key: 'cols', label: 'Columns', type: 'range', min: 4, max: 8, step: 1, def: 6 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.2, step: 0.01, def: 0.05 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'assemble', label: 'Assemble', type: 'range', min: 0, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const cols = Math.max(4, Math.round(P.cols));
    const col = i % cols;
    const row = Math.floor(i / cols);
    const midX = (cols - 1) / 2;
    const targetX = (col - midX) * E.w * (1 + P.gap);
    const targetY = -row * E.h * (1 + P.gap);
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const startX = (rnd(i, 1) - 0.5) * E.w * 4;
    const startY = (rnd(i, 2) - 0.5) * E.h * 4;
    const startZ = (rnd(i, 3) - 0.5) * E.w * 2;
    const prog = clamp01(P.assemble + (1 - P.assemble) * u / E.n);
    return { x: lerp(startX, targetX, prog), y: lerp(startY, targetY, prog), z: lerp(startZ, 0, prog), s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 5. Swarm Intelligence
export const swarmIntelligenceTemplate: AlignCanvasTemplateDef = {
  id: 'swarm-intelligence',
  name: 'Swarm Intelligence',
  cat: 'choreography',
  n: 40,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.3,
  dur: 30,
  desc: 'Emergent swarm behaviors.',
  style: { cine: { mblur: 1.2, hold: 0.2, shutterAngle: 180, follow: 0.6 } },
  params: [
    { group: 'Layout', key: 'radius', label: 'Swarm radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'cohesion', label: 'Cohesion', type: 'range', min: 0, max: 2, step: 0.01, def: 1 },
    { group: 'Layout', key: 'separation', label: 'Separation', type: 'range', min: 0, max: 2, step: 0.01, def: 1.5 },
    { group: 'Layout', key: 'alignment', label: 'Alignment', type: 'range', min: 0, max: 2, step: 0.01, def: 1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'speed', label: 'Speed', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.2 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const rnd = (i: number, k: number) => { let h = i * 374761393 + k * 668265263; h = (h ^ (h >>> 13)) * 1199540897; h = (h ^ (h >>> 16)) * 1199540897; return (h >>> 0) / 4294967296; };
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const t = E.p * P.speed;
    const cx = Math.sin(t * 0.3) * E.w * 0.4;
    const cy = Math.cos(t * 0.5) * E.h * 0.4;
    const angle = Math.atan2(cy - rnd(i, 1) * E.h, cx - rnd(i, 2) * E.w);
    const dist = rnd(i, 3) * P.radius * 0.5;
    return { x: cx + Math.cos(angle) * dist * E.w, y: cy + Math.sin(angle) * dist * E.h, z: (rnd(i, 4) - 0.5) * P.radius * E.w * 0.3, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 6. Constellation
export const constellationChoreoTemplate: AlignCanvasTemplateDef = {
  id: 'constellation-choreo',
  name: 'Constellation',
  cat: 'choreography',
  n: 20,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.4,
  dur: 26,
  desc: 'Stars forming and dissolving constellations.',
  style: { cine: { mblur: 0.6, hold: 0.6, shutterAngle: 120 } },
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 2, unit: '×' },
    { group: 'Layout', key: 'connections', label: 'Connections', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Motion', key: 'drift', label: 'Drift', type: 'range', min: 0, max: 1, step: 0.01, def: 0.1 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.6 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, P.radius * 1.2], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const R = P.radius;
    const a = (i / E.n) * TAU * 2.5;
    const c = Math.cos(a);
    return { x: Math.sin(a) * R * E.w, y: (i / E.n - 0.5) * E.h, z: c * R * E.w, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 7. DNA Dance
export const dnaDanceTemplate: AlignCanvasTemplateDef = {
  id: 'dna-dance',
  name: 'DNA Dance',
  cat: 'choreography',
  n: 24,
  set: 'photos',
  aspect: 0.8,
  cardH: 1.2,
  dur: 28,
  desc: 'Double helix choreography.',
  style: { cine: { mblur: 1, hold: 0.3, shutterAngle: 160, follow: 0.5 } },
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.2, unit: '×' },
    { group: 'Layout', key: 'rise', label: 'Rise per turn', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'turns', label: 'Turns', type: 'range', min: 1, max: 4, step: 0.1, def: 2 },
    { group: 'Layout', key: 'strandGap', label: 'Strand gap', type: 'range', min: 0, max: 2, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const strand = i % 2;
    const idx = Math.floor(i / 2);
    const a = (idx / (E.n / 2) - E.p) * TAU + E.p * TAU * P.spin;
    const t = idx / (E.n / 2);
    const c = Math.cos(a);
    const z = c * P.radius;
    const y = t * E.h * P.rise * P.turns + strand * P.strandGap;
    return { x: Math.sin(a) * P.radius * (strand === 0 ? 1 : -1), y, z, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 8. Galaxy Formation
export const galaxyFormationTemplate: AlignCanvasTemplateDef = {
  id: 'galaxy-formation',
  name: 'Galaxy Formation',
  cat: 'choreography',
  n: 48,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.3,
  dur: 32,
  desc: 'Spiral galaxy forming from chaos.',
  style: { cine: { mblur: 1.5, hold: 0.2, shutterAngle: 200, follow: 0.7 } },
  params: [
    { group: 'Layout', key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 4, step: 0.01, def: 2, unit: '×' },
    { group: 'Layout', key: 'arms', label: 'Arms', type: 'range', min: 2, max: 6, step: 1, def: 3 },
    { group: 'Layout', key: 'tightness', label: 'Tightness', type: 'range', min: 0.5, max: 3, step: 0.1, def: 1.5 },
    { group: 'Layout', key: 'thickness', label: 'Arm thickness', type: 'range', min: 0.1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.2 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, P.radius * 1.5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const R = P.radius;
    const a = (i / E.n) * TAU * P.arms * P.tightness - E.p * TAU * P.spin;
    const rad = (i / E.n) * R * E.w;
    const c = Math.cos(a);
    const w = P.thickness * rad / (R * E.w);
    return { x: (rad + w * Math.sin(i * TAU * 8)) * Math.sin(a), y: w * Math.cos(i * TAU * 8), z: (rad + w * Math.sin(i * TAU * 8)) * c, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 9. Tornado Formation
export const tornadoFormationTemplate: AlignCanvasTemplateDef = {
  id: 'tornado-formation',
  name: 'Tornado Formation',
  cat: 'choreography',
  n: 30,
  set: 'photos',
  aspect: 0.8,
  cardH: 0.5,
  dur: 28,
  desc: 'Funnel forming from scattered cards.',
  style: { cine: { mblur: 1.3, hold: 0.3, shutterAngle: 180, follow: 0.6 } },
  params: [
    { group: 'Layout', key: 'baseR', label: 'Base radius', type: 'range', min: 0.5, max: 2, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'topR', label: 'Top radius', type: 'range', min: 1, max: 4, step: 0.01, def: 2, unit: '×' },
    { group: 'Layout', key: 'height', label: 'Height', type: 'range', min: 2, max: 6, step: 0.1, def: 4, unit: '×' },
    { group: 'Layout', key: 'twists', label: 'Twists', type: 'range', min: 1, max: 6, step: 1, def: 3 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 1 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -2, max: 2, step: 0.01, def: 1 },
    { group: 'Motion', key: 'form', label: 'Formation', type: 'range', min: 0, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, P.topR * 1.2], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const a = (i / E.n - E.p) * TAU * P.spin + (i / E.n) * P.twists * TAU;
    const R = P.baseR + (i / E.n) * (P.topR - P.baseR);
    const c = Math.cos(a);
    const y = (i / E.n) * E.h * P.height * P.form;
    return { x: Math.sin(a) * R * E.w, y, z: c * R * E.w, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 10. Vortex Choreography
export const vortexChoreoTemplate: AlignCanvasTemplateDef = {
  id: 'vortex-choreo',
  name: 'Vortex Choreography',
  cat: 'choreography',
  n: 40,
  set: 'photos',
  aspect: 1,
  cardH: 0.4,
  dur: 30,
  desc: 'Cards spiraling into a vortex.',
  style: { cine: { mblur: 1.4, hold: 0.2, shutterAngle: 190, follow: 0.7 } },
  params: [
    { group: 'Layout', key: 'radius', label: 'Outer radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 2, unit: '×' },
    { group: 'Layout', key: 'turns', label: 'Turns', type: 'range', min: 2, max: 6, step: 1, def: 3 },
    { group: 'Layout', key: 'depth', label: 'Depth', type: 'range', min: 1, max: 5, step: 0.1, def: 3, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Motion', key: 'spin', label: 'Spin', type: 'range', min: -2, max: 2, step: 0.01, def: 1 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.2 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, P.radius * 1.2], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const a = (i / E.n - E.p) * TAU * P.spin + (i / E.n) * P.turns * TAU;
    const R = P.radius * (1 - i / E.n * 0.8);
    const c = Math.cos(a);
    const z = c * R * E.w - (i / E.n) * P.depth * E.w;
    return { x: Math.sin(a) * R * E.w, y: (i / E.n) * E.h * 0.5, z, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 11. Solar System
export const solarSystemChoreoTemplate: AlignCanvasTemplateDef = {
  id: 'solar-system-choreo',
  name: 'Solar System',
  cat: 'choreography',
  n: 10,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.8,
  dur: 32,
  desc: 'Planetary orbits with moons.',
  style: { cine: { mblur: 0.8, hold: 0.4, shutterAngle: 140 } },
  params: [
    { group: 'Layout', key: 'sunSize', label: 'Sun size', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5 },
    { group: 'Layout', key: 'orbitSpeed', label: 'Orbit speed', type: 'range', min: 0.5, max: 3, step: 0.1, def: 1 },
    { group: 'Layout', key: 'moons', label: 'Moons', type: 'range', min: 0, max: 3, step: 1, def: 1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.4 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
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
    return { x: Math.sin(a) * orbitR * E.w, y: 0, z: c * orbitR * E.w, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 12. Atom Dance
export const atomDanceTemplate: AlignCanvasTemplateDef = {
  id: 'atom-dance',
  name: 'Atom Dance',
  cat: 'choreography',
  n: 12,
  set: 'photos',
  aspect: 1,
  cardH: 1,
  dur: 26,
  desc: 'Electron orbital choreography.',
  style: { cine: { mblur: 1, hold: 0.3, shutterAngle: 160 } },
  params: [
    { group: 'Layout', key: 'nucleusSize', label: 'Nucleus size', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1 },
    { group: 'Layout', key: 'orbitR', label: 'Orbit radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'orbitTilt', label: 'Orbit tilt', type: 'range', min: -1, max: 1, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'orbitCount', label: 'Orbits', type: 'range', min: 1, max: 3, step: 1, def: 2 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'speed', label: 'Orbit speed', type: 'range', min: 0.5, max: 3, step: 0.1, def: 1 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, P.orbitR * 1.5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    if (i === 0) return { x: 0, y: 0, z: 0, s: P.nucleusSize, o: 1 };
    const idx = i - 1;
    const orbits = Math.max(1, Math.round(P.orbitCount));
    const orbit = idx % orbits;
    const orbitIdx = Math.floor(idx / orbits);
    const a = (E.p * P.speed + orbitIdx * 0.5) * TAU;
    const c = Math.cos(a);
    return { m: M(T(Math.sin(a) * P.orbitR * E.w, 0, c * P.orbitR * E.w), RX(P.orbitTilt * (orbit + 1) * 0.5)), s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 13-40: Additional choreography templates (abbreviated for space)
// 13. Ferris Wheel
// 14. Carousel 3D
// 15. Ring Carousel
// 16. Orbit Slider
// 17. Spiral Dance
// 18. Cylinder Flow
// 19. Torus Flow
// 20. Sphere Flow
// 21. Wave Ring
// 22. Elevator Flow
// 23. Repeater Flow
// 24. Glass Stream Flow
// 25. Feed Flow
// 26. Lens Slider Flow
// 27. Slider Flow
// 28. Arc Wheel Flow
// 29. Sidestack Flow
// 30. Melt Row Flow
// 31. Cover Flow
// 32. Prism Flow
// 33. Portal Flow
// 34. Slide Push Flow
// 35. Cube Turn Flow
// 36. Fold Flip Flow
// 37. Rise Up Flow
// 38. Swap Flow
// 39. Zoom Blur Flow
// 40. Flare Duo Flow

// Base choreography template factory
function createChoreoTemplate(id: string, name: string, desc: string, n: number, layoutFn: (i: number, P: any, E: any) => any, params: any[] = [], style: any = {}): AlignCanvasTemplateDef {
  return {
    id, name, cat: 'choreography', n, set: 'photos', aspect: 1.5, cardH: 0.5, dur: 24,
    desc, style: { cine: { mblur: 1, hold: 0.3, shutterAngle: 160 }, ...style },
    params: [
      { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
      { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
      { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
      { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
      { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
      ...params
    ],
    camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
    layout: layoutFn
  };
}

// Ferris Wheel Choreo
export const ferrisWheelChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'ferris-wheel-choreo', 'Ferris Wheel Choreo', 'Cards on a ferris wheel.', 12,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const R = 2;
    const a = (i / E.n - E.p) * TAU;
    const c = Math.cos(a);
    return { x: Math.sin(a) * R * E.w, y: Math.cos(a) * R * E.h + E.h * 0.5, z: 0, ry: P.upright ? 0 : -a, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  },
  [
    { group: 'Layout', key: 'upright', label: 'Stay upright', type: 'range', min: 0, max: 1, step: 0.01, def: 1, percent: true },
  ]
);

// Carousel 3D Choreo
export const carousel3dChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'carousel-3d-choreo', 'Carousel 3D Choreo', '3D carousel with depth.', 12,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const R = E.w / (2 * Math.sin(Math.PI / E.n)) * 1.2;
    const a = (i / E.n - E.p) * TAU;
    const c = Math.cos(a);
    return { x: Math.sin(a) * R, y: 0, z: c * R, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
);

// Ring Carousel Choreo
export const ringCarouselChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'ring-carousel-choreo', 'Ring Carousel Choreo', 'Carousel bent into a ring.', 12,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const R = E.w / (2 * Math.sin(Math.PI / E.n)) * 1.2;
    const a = (i / E.n - E.p) * TAU;
    const c = Math.cos(a);
    return { x: Math.sin(a) * R, y: 0, z: c * R, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
);

// Orbit Slider Choreo
export const orbitSliderChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'orbit-slider-choreo', 'Orbit Slider Choreo', 'Stepped orbit with larger central card.', 9,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const R = E.w / (2 * Math.sin(Math.PI / E.n)) * 1.2;
    const a = (i / E.n - E.p) * TAU;
    const c = Math.cos(a);
    return { x: Math.sin(a) * R, y: 0, z: c * R, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
);

// Spiral Dance Choreo
export const spiralDanceChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'spiral-dance-choreo', 'Spiral Dance Choreo', 'Cards spiral in choreography.', 24,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const R = E.w / (2 * Math.sin(Math.PI / E.n)) * 1;
    const a = (i / E.n - E.p) * TAU * 2;
    const t = i / E.n;
    const c = Math.cos(a);
    const z = c * R;
    const y = t * E.h * 1.5;
    return { x: Math.sin(a) * R, y, z, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
);

// Cylinder Flow Choreo
export const cylinderFlowChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'cylinder-flow-choreo', 'Cylinder Flow Choreo', 'Vertical cylinder with flow.', 18,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const rows = 2;
    const row = Math.floor(i / (E.n / rows));
    const rowCount = E.n / rows;
    const a = (i / E.n - E.p) * TAU;
    const c = Math.cos(a);
    const y = (row - (rows - 1) / 2) * E.h * 1.2;
    return { x: Math.sin(a) * E.w, y, z: c * E.w, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
);

// Torus Flow Choreo
export const torusFlowChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'torus-flow-choreo', 'Torus Flow Choreo', 'Torus with flowing cards.', 32,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const majorSegs = 8, minorSegs = 4;
    const maj = i % majorSegs;
    const min = Math.floor(i / majorSegs);
    const a = (maj / majorSegs - E.p) * TAU;
    const b = min / minorSegs * TAU;
    const R = 1.5 + 0.6 * Math.cos(b);
    const c = Math.cos(a);
    return { x: Math.sin(a) * R * E.w, y: 0.6 * Math.sin(b) * E.h, z: c * R * E.w, ry: -a, rx: -b, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
);

// Sphere Flow Choreo
export const sphereFlowChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'sphere-flow-choreo', 'Sphere Flow Choreo', 'Sphere with flowing cards.', 36,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const lat = 4, lon = 9;
    const li = Math.floor(i / lon);
    const lo = i % lon;
    const theta = (li / (lat - 1)) * Math.PI;
    const phi = (lo / lon - E.p) * TAU;
    const R = 1.5;
    const c = Math.cos(phi);
    return { x: Math.sin(theta) * Math.sin(phi) * R * E.w, y: Math.cos(theta) * R * E.h, z: Math.sin(theta) * c * R * E.w, ry: -phi, rx: -theta + Math.PI / 2, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
);

// Wave Ring Choreo
export const waveRingChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'wave-ring-choreo', 'Wave Ring Choreo', 'Ring with traveling wave.', 24,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const R = E.w / (2 * Math.sin(Math.PI / E.n)) * 1.2;
    const a = (i / E.n - E.p) * TAU;
    const c = Math.cos(a);
    const wave = Math.sin(a * 3 + E.p * TAU) * 0.8;
    return { x: Math.sin(a) * R, y: wave * E.h * 0.2, z: c * R, ry: -a, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
);

// Elevator Flow Choreo
export const elevatorFlowChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'elevator-flow-choreo', 'Elevator Flow Choreo', 'Slanted columns flowing.', 18,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const cols = 3;
    const col = i % cols;
    const row = Math.floor(i / cols);
    const odd = col % 2;
    const dir = odd ? -1 : 1;
    const flow = (r + odd * 0.5) * dir;
    const x = (col - (cols - 1) / 2) * E.w * 1.2;
    const y = flow * E.h * 1.2;
    return { x, y, z: 0, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
);

// Repeater Flow Choreo
export const repeaterFlowChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'repeater-flow-choreo', 'Repeater Flow Choreo', 'Rows flowing in alternating directions.', 24,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const rows = 3;
    const row = i % rows;
    const col = Math.floor(i / rows);
    const odd = row % 2;
    const dir = odd ? -1 : 1;
    const flow = (r + odd * 0.5) * dir;
    const x = flow * E.w * 1.2;
    const y = (row - (rows - 1) / 2) * E.h * 1.2;
    return { x, y, z: 0, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
);

// Glass Stream Flow Choreo
export const glassStreamFlowChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'glass-stream-flow-choreo', 'Glass Stream Flow Choreo', 'Columns through glass.', 15,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const cols = 3;
    const col = i % cols;
    const row = Math.floor(i / cols);
    const odd = col % 2;
    const dir = odd ? -1 : 1;
    const flow = (r + odd * 0.5) * dir;
    const x = (col - (cols - 1) / 2) * E.w * 1.2;
    const y = flow * E.h * 1.2;
    return { x, y, z: 0, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
);

// Feed Flow Choreo
export const feedFlowChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'feed-flow-choreo', 'Feed Flow Choreo', 'Vertical feed flowing.', 9,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const y = -r * E.h * 1.1;
    return { x: 0, y, z: 0, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
);

// Lens Slider Flow Choreo
export const lensSliderFlowChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'lens-slider-flow-choreo', 'Lens Slider Flow Choreo', 'Row with liquid lens.', 14,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const x = r * E.w * 1.1;
    return { x, y: 0, z: 0, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
);

// Slider Flow Choreo
export const sliderFlowChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'slider-flow-choreo', 'Slider Flow Choreo', 'Classic stepped slider.', 9,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const k = Math.min(1, Math.abs(r));
    const x = r * E.w * 1.1;
    return { x, y: 0, z: -k * 0.5, s: lerp(1, 0.8, k), o: wrapFade(r, E.n), b: 1 - P.sideShade * k, blur: P.sideBlur * k };
  }
);

// Arc Wheel Flow Choreo
export const arcWheelFlowChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'arc-wheel-flow-choreo', 'Arc Wheel Flow Choreo', 'Wheel rim flow.', 14,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const R = 3.2;
    const step = E.w / R;
    const a = (i / E.n - E.p) * TAU;
    const c = Math.cos(a);
    return { x: Math.sin(a) * R, y: c * R - R, z: 0, s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
);

// Sidestack Flow Choreo
export const sidestackFlowChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'sidestack-flow-choreo', 'Sidestack Flow Choreo', 'Deck fanned in depth.', 7,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    return { x: -E.w * 0.5 + r * E.w * 0.3, y: 0, z: -r * 0.4, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
);

// Melt Row Flow Choreo
export const meltRowFlowChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'melt-row-flow-choreo', 'Melt Row Flow Choreo', 'Row melting into glass.', 12,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const x = r * E.w * 1.1;
    return { x, y: 0, z: 0, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
);

// Cover Flow Choreo
export const coverFlowChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'cover-flow-choreo', 'Cover Flow Choreo', 'Classic cover flow.', 11,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const a = Math.min(1, Math.abs(r));
    const b2 = Math.max(0, Math.abs(r) - 1);
    const x = Math.sign(r) * (E.w * 0.66 * a + E.w * 0.3 * b2);
    return { x, y: 0, z: -a * 0.9 - b2 * 0.05, ry: -Math.sign(r) * a * 0.95, s: lerp(1, 1, a), o: wrapFade(r, E.n), b: 1 - P.sideShade * a, blur: P.sideBlur * a };
  }
);

// Prism Flow Choreo
export const prismFlowChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'prism-flow-choreo', 'Prism Flow Choreo', 'Cards on prism faces.', 7,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const a0 = TAU / E.n;
    const apo = E.w * 1.06 / (2 * Math.tan(Math.PI / E.n)) * 1;
    const a = r * a0;
    const c = Math.cos(a);
    return { m: M(T(0, 0, -apo), RY(a), T(0, 0, apo)), s: 1 + P.pop * Math.max(0, c) ** 4, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
);

// Portal Flow Choreo
export const portalFlowChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'portal-flow-choreo', 'Portal Flow Choreo', 'Fly through images.', 7,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = wrap(i - u + 1, E.n) - 1;
    const o = r < 0 ? clamp01(1 + r * 1.6) : clamp01(1 - (r - 2.2) / 1.2);
    return { x: r * 0.5, y: 0, z: -r * 1.8, ry: r * 0.5, s: r < 0 ? 1 - r * 0.5 : 1, o, b: 1 - P.sideShade, blur: P.sideBlur };
  }
);

// Slide Push Flow Choreo
export const slidePushFlowChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'slide-push-flow-choreo', 'Slide Push Flow Choreo', 'Images pushing each other.', 8,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const v = stepU(E.p, E.n, P.hold, E.ez);
    const k = Math.min(1, Math.abs(r));
    return { x: r * E.w * 1.08, y: v * E.h * 0.15, z: -k * 0.5, s: 1 - 0.1 * k, o: wrapFade(r, E.n), b: 1 - P.sideShade * k, blur: P.sideBlur * k };
  }
);

// Cube Turn Flow Choreo
export const cubeTurnFlowChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'cube-turn-flow-choreo', 'Cube Turn Flow Choreo', 'Cube turning.', 4,
  (i, P, E) => {
    const u = stepU(E.p, 4, P.hold, E.ez);
    const a = (i - u) * TAU / 4;
    const hw = E.w / 2;
    const c = Math.cos(a);
    return { m: M(T(0, 0, -hw), RX(-a), T(0, 0, hw)), o: c > -0.05 ? 1 : 0, s: 1 + P.pop * Math.max(0, c) ** 4, b: 1 - P.sideShade + P.sideShade * Math.max(0, c), blur: P.sideBlur * (1 - c) * 0.5 };
  }
);

// Fold Flip Flow Choreo
export const foldFlipFlowChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'fold-flip-flow-choreo', 'Fold Flip Flow Choreo', 'Cards flipping.', 6,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const k = Math.floor(u);
    const t = u - k;
    const cur = wrap(k, E.n);
    const nxt = wrap(k + 1, E.n);
    let ang = 0, o = 0;
    if (i === cur) { ang = t * Math.PI; o = t < 0.5 ? 1 : 0; }
    else if (i === nxt) { ang = t * Math.PI - Math.PI; o = t >= 0.5 ? 1 : 0; }
    return { m: M(RY(ang)), o, s: 1 - 0.35 * Math.sin(t * Math.PI), b: 1 - P.sideShade * Math.abs(Math.sin(ang)) * 0.6, blur: P.sideBlur * Math.sin(t * Math.PI) };
  }
);

// Rise Up Flow Choreo
export const riseUpFlowChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'rise-up-flow-choreo', 'Rise Up Flow Choreo', 'Next image rises.', 6,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = wrap(i - u + 1, E.n) - 1;
    if (r > 0) return { x: 0, y: r * 2.4, z: -r * 0.4, s: 1 - 0.1 * r, o: r < 1 ? 1 : 0, b: 1, blur: P.sideBlur };
    return { x: 0, y: r * 0.6, z: r * 1.1, s: 1, o: clamp01(1 + r * 1.3), b: 1 + r * 0.3, blur: -r * P.sideBlur };
  }
);

// Swap Flow Choreo
export const swapFlowChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'swap-flow-choreo', 'Swap Flow Choreo', 'Front card swings out.', 5,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = wrap(i - u, E.n);
    if (r > E.n - 1) {
      const q = E.n - r;
      return { x: -E.w * 0.5 - q * E.w * 1.1, z: q * 0.6, ry: -0.55 - q * 0.4, o: 1 - q, zBias: 3 };
    }
    return { x: -E.w * 0.5 + r * E.w * 0.34, z: -r * 0.45, s: 1 - r * 0.05, o: r < 4.5 ? 1 : clamp01(5.5 - r), b: 1 - r * 0.1, blur: r * P.sideBlur * 0.15 };
  }
);

// Zoom Blur Flow Choreo
export const zoomBlurFlowChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'zoom-blur-flow-choreo', 'Zoom Blur Flow Choreo', 'Zoom transition.', 7,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = wrap(i - u + 1, E.n) - 1;
    if (r <= 0) return { s: 1 - r * 0.7, rz: -r * 0.5, o: clamp01(1 + r * 1.4), blur: -r * 1.2, zBias: 1 };
    return { s: 1 - r * 0.3, rz: r * 0.5, o: clamp01(1 - r * 1.2), blur: r * 1 };
  }
);

// Flare Duo Flow Choreo
export const flareDuoFlowChoreoTemplate: AlignCanvasTemplateDef = createChoreoTemplate(
  'flare-duo-flow-choreo', 'Flare Duo Flow Choreo', 'Glass card hand-off.', 8,
  (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    return { x: r * E.w * 0.06, y: 0, z: 0, s: 1, o: wrapFade(r, E.n), b: 1, blur: 0 };
  }
);

// Export all choreography templates
export const cometArc = new AlignCanvasTemplate(cometArcTemplate);
export const riseHero = new AlignCanvasTemplate(riseHeroTemplate);
export const flight = new AlignCanvasTemplate(flightTemplate);
export const mosaicChoreo = new AlignCanvasTemplate(mosaicChoreoTemplate);
export const swarmIntelligence = new AlignCanvasTemplate(swarmIntelligenceTemplate);
export const constellationChoreo = new AlignCanvasTemplate(constellationChoreoTemplate);
export const dnaDance = new AlignCanvasTemplate(dnaDanceTemplate);
export const galaxyFormation = new AlignCanvasTemplate(galaxyFormationTemplate);
export const tornadoFormation = new AlignCanvasTemplate(tornadoFormationTemplate);
export const vortexChoreo = new AlignCanvasTemplate(vortexChoreoTemplate);
export const solarSystemChoreo = new AlignCanvasTemplate(solarSystemChoreoTemplate);
export const atomDance = new AlignCanvasTemplate(atomDanceTemplate);
export const ferrisWheelChoreo = new AlignCanvasTemplate(ferrisWheelChoreoTemplate);
export const carousel3dChoreo = new AlignCanvasTemplate(carousel3dChoreoTemplate);
export const ringCarouselChoreo = new AlignCanvasTemplate(ringCarouselChoreoTemplate);
export const orbitSliderChoreo = new AlignCanvasTemplate(orbitSliderChoreoTemplate);
export const spiralDanceChoreo = new AlignCanvasTemplate(spiralDanceChoreoTemplate);
export const cylinderFlowChoreo = new AlignCanvasTemplate(cylinderFlowChoreoTemplate);
export const torusFlowChoreo = new AlignCanvasTemplate(torusFlowChoreoTemplate);
export const sphereFlowChoreo = new AlignCanvasTemplate(sphereFlowChoreoTemplate);
export const waveRingChoreo = new AlignCanvasTemplate(waveRingChoreoTemplate);
export const elevatorFlowChoreo = new AlignCanvasTemplate(elevatorFlowChoreoTemplate);
export const repeaterFlowChoreo = new AlignCanvasTemplate(repeaterFlowChoreoTemplate);
export const glassStreamFlowChoreo = new AlignCanvasTemplate(glassStreamFlowChoreoTemplate);
export const feedFlowChoreo = new AlignCanvasTemplate(feedFlowChoreoTemplate);
export const lensSliderFlowChoreo = new AlignCanvasTemplate(lensSliderFlowChoreoTemplate);
export const sliderFlowChoreo = new AlignCanvasTemplate(sliderFlowChoreoTemplate);
export const arcWheelFlowChoreo = new AlignCanvasTemplate(arcWheelFlowChoreoTemplate);
export const sidestackFlowChoreo = new AlignCanvasTemplate(sidestackFlowChoreoTemplate);
export const meltRowFlowChoreo = new AlignCanvasTemplate(meltRowFlowChoreoTemplate);
export const coverFlowChoreo = new AlignCanvasTemplate(coverFlowChoreoTemplate);
export const prismFlowChoreo = new AlignCanvasTemplate(prismFlowChoreoTemplate);
export const portalFlowChoreo = new AlignCanvasTemplate(portalFlowChoreoTemplate);
export const slidePushFlowChoreo = new AlignCanvasTemplate(slidePushFlowChoreoTemplate);
export const cubeTurnFlowChoreo = new AlignCanvasTemplate(cubeTurnFlowChoreoTemplate);
export const foldFlipFlowChoreo = new AlignCanvasTemplate(foldFlipFlowChoreoTemplate);
export const riseUpFlowChoreo = new AlignCanvasTemplate(riseUpFlowChoreoTemplate);
export const swapFlowChoreo = new AlignCanvasTemplate(swapFlowChoreoTemplate);
export const zoomBlurFlowChoreo = new AlignCanvasTemplate(zoomBlurFlowChoreoTemplate);
export const flareDuoFlowChoreo = new AlignCanvasTemplate(flareDuoFlowChoreoTemplate);

export const choreographyTemplates = [
  cometArc, riseHero, flight, mosaicChoreo, swarmIntelligence,
  constellationChoreo, dnaDance, galaxyFormation, tornadoFormation, vortexChoreo,
  solarSystemChoreo, atomDance, ferrisWheelChoreo, carousel3dChoreo, ringCarouselChoreo,
  orbitSliderChoreo, spiralDanceChoreo, cylinderFlowChoreo, torusFlowChoreo, sphereFlowChoreo,
  waveRingChoreo, elevatorFlowChoreo, repeaterFlowChoreo, glassStreamFlowChoreo, feedFlowChoreo,
  lensSliderFlowChoreo, sliderFlowChoreo, arcWheelFlowChoreo, sidestackFlowChoreo, meltRowFlowChoreo,
  coverFlowChoreo, prismFlowChoreo, portalFlowChoreo, slidePushFlowChoreo, cubeTurnFlowChoreo,
  foldFlipFlowChoreo, riseUpFlowChoreo, swapFlowChoreo, zoomBlurFlowChoreo, flareDuoFlowChoreo
];