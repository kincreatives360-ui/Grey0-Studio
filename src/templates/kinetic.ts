import { AlignCanvasTemplateDef } from './alignCanvasAdapter';
import { AlignCanvasTemplate } from './AlignCanvasTemplate';
import { TAU, M, T, RX, RY, RZ, clamp01, lerp, sgn, ab, wrap, wrapFade, stepU, rel } from './alignCanvasMath';

/* ===================== KINETIC ===================== */

// 1. Kinetic Text
export const kineticTextTemplate: AlignCanvasTemplateDef = {
  id: 'kinetic-text',
  name: 'Kinetic Text',
  cat: 'kinetic',
  n: 20,
  set: 'text',
  aspect: 1.5,
  cardH: 0.3,
  dur: 20,
  desc: 'Individual letters that dance and reassemble.',
  params: [
    { group: 'Layout', key: 'fontSize', label: 'Font size', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Layout', key: 'spacing', label: 'Letter spacing', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'chaos', label: 'Chaos', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Motion', key: 'reassemble', label: 'Reassemble', type: 'range', min: 0, max: 1, step: 0.01, def: 0.8 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const rnd = (i: number, k: number) => { let h = i * 374761393 + k * 668265263; h = (h ^ (h >>> 13)) * 1199540897; h = (h ^ (h >>> 16)) * 1199540897; return (h >>> 0) / 4294967296; };
    const u = stepU(E.p, E.n, E.hold, E.ez);
    const r = rel(i, u, E.m);
    const progress = clamp01(u / E.n);
    const chaos = P.chaos * (1 - P.reassemble * progress);
    const x = (i - E.n / 2) * E.w * P.spacing + (rnd(i, 1) - 0.5) * E.w * chaos * 2;
    const y = (rnd(i, 2) - 0.5) * E.h * chaos * 2;
    const z = (rnd(i, 3) - 0.5) * 2 * chaos;
    const ry = (rnd(i, 4) - 0.5) * TAU * chaos * 0.5;
    const rx = (rnd(i, 5) - 0.5) * TAU * chaos * 0.5;
    return { x, y, z, rx, ry, s: P.fontSize * (1 + P.pop), o: wrapFade(r, E.m), b: 1 - P.sideShade, blur: P.sideBlur * chaos };
  }
};

// 2. Gravity
export const gravityTemplate: AlignCanvasTemplateDef = {
  id: 'gravity',
  name: 'Gravity',
  cat: 'kinetic',
  n: 15,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.6,
  dur: 24,
  desc: 'Cards fall and stack under gravity.',
  params: [
    { group: 'Layout', key: 'cols', label: 'Columns', type: 'range', min: 3, max: 8, step: 1, def: 5 },
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.08 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.5 },
    { group: 'Motion', key: 'gravity', label: 'Gravity', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'bounce', label: 'Bounce', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const cols = Math.max(3, Math.round(P.cols));
    const col = i % cols;
    const row = Math.floor(i / cols);
    const midX = (cols - 1) / 2;
    const x = (col - midX) * E.w * (1 + P.gap);
    const fallProgress = clamp01(E.p * P.gravity - row * 0.1);
    const y = -E.h * 0.5 * (1 - fallProgress) + P.bounce * Math.sin(fallProgress * Math.PI) * E.h * 0.3;
    const z = -row * E.h * (1 + P.gap) * 0.5;
    return { x, y, z, s: 1 + P.pop, o: wrapFade(fallProgress, 1), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 3. Proximity
export const proximityTemplate: AlignCanvasTemplateDef = {
  id: 'proximity',
  name: 'Proximity',
  cat: 'kinetic',
  n: 24,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.5,
  dur: 22,
  desc: 'Cards react to an invisible attractor.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Influence radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'strength', label: 'Pull strength', type: 'range', min: 0, max: 2, step: 0.01, def: 1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'attractorX', label: 'Attractor X', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'attractorY', label: 'Attractor Y', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const cols = 6;
    const col = i % cols;
    const row = Math.floor(i / cols);
    const midX = (cols - 1) / 2;
    const midY = (Math.ceil(E.n / cols) - 1) / 2;
    const x = (col - midX) * E.w * 0.6;
    const y = -(row - midY) * E.h * 0.6;
    const ax = P.attractorX * E.w;
    const ay = P.attractorY * E.h;
    const dx = ax - x;
    const dy = ay - y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const influence = Math.max(0, 1 - dist / (E.w * P.radius));
    const pull = influence * P.strength;
    return { x: x + dx * pull * 0.3, y: y + dy * pull * 0.3, z: -influence * E.h * 0.5, s: 1 + P.pop * influence, o: 1, b: 1 - P.sideShade * (1 - influence), blur: P.sideBlur * (1 - influence) };
  }
};

// 4. Magnetic
export const magneticTemplate: AlignCanvasTemplateDef = {
  id: 'magnetic',
  name: 'Magnetic',
  cat: 'kinetic',
  n: 20,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.5,
  dur: 22,
  desc: 'Cards with magnetic attraction/repulsion.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Field radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'polarity', label: 'Polarity', type: 'seg', options: { attract: 'Attract', repel: 'Repel', alternate: 'Alternate' }, def: 'alternate' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'strength', label: 'Field strength', type: 'range', min: 0, max: 2, step: 0.01, def: 1 },
    { group: 'Motion', key: 'turbulence', label: 'Turbulence', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const cols = 5;
    const col = i % cols;
    const row = Math.floor(i / cols);
    const midX = (cols - 1) / 2;
    const midY = (Math.ceil(E.n / cols) - 1) / 2;
    const x = (col - midX) * E.w * 0.7;
    const y = -(row - midY) * E.h * 0.7;
    const rnd = (i: number, k: number) => { let h = i * 374761393 + k * 668265263; h = (h ^ (h >>> 13)) * 1199540897; h = (h ^ (h >>> 16)) * 1199540897; return (h >>> 0) / 4294967296; };
    let fx = 0, fy = 0;
    for (let j = 0; j < E.n; j++) {
      if (j === i) continue;
      const jcol = j % cols;
      const jrow = Math.floor(j / cols);
      const jx = (jcol - midX) * E.w * 0.7;
      const jy = -(jrow - midY) * E.h * 0.7;
      const dx = jx - x;
      const dy = jy - y;
      const dist = Math.max(0.1, Math.sqrt(dx * dx + dy * dy));
      const influence = Math.max(0, 1 - dist / (E.w * P.radius));
      const polarity = P.polarity === 0 ? 1 : (P.polarity === 1 ? -1 : (j % 2 === 0 ? 1 : -1));
      fx += (dx / dist) * influence * P.strength * polarity * 0.1;
      fy += (dy / dist) * influence * P.strength * polarity * 0.1;
    }
    return { x: x + fx + (rnd(i, 1) - 0.5) * P.turbulence * E.w * 0.1, y: y + fy + (rnd(i, 2) - 0.5) * P.turbulence * E.h * 0.1, z: 0, s: 1 + P.pop, o: 1, b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 5. Elastic
export const elasticTemplate: AlignCanvasTemplateDef = {
  id: 'elastic',
  name: 'Elastic',
  cat: 'kinetic',
  n: 16,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.6,
  dur: 22,
  desc: 'Cards connected by elastic bands.',
  params: [
    { group: 'Layout', key: 'cols', label: 'Columns', type: 'range', min: 3, max: 6, step: 1, def: 4 },
    { group: 'Layout', key: 'stiffness', label: 'Stiffness', type: 'range', min: 0.1, max: 3, step: 0.01, def: 1 },
    { group: 'Layout', key: 'damping', label: 'Damping', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'pull', label: 'Pull', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const cols = Math.max(3, Math.round(P.cols));
    const col = i % cols;
    const row = Math.floor(i / cols);
    const midX = (cols - 1) / 2;
    const x = (col - midX) * E.w * 0.8;
    const y = -row * E.h * 0.8;
    const u = E.p * 2;
    const t = u - Math.floor(u);
    const stretch = Math.sin(t * Math.PI) * P.pull * 0.5;
    return { x, y: y + stretch * E.h * 0.2, z: 0, s: 1 + P.pop, o: 1, b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 6. Fluid
export const fluidTemplate: AlignCanvasTemplateDef = {
  id: 'fluid',
  name: 'Fluid',
  cat: 'kinetic',
  n: 30,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.4,
  dur: 26,
  desc: 'Cards flowing like a fluid.',
  params: [
    { group: 'Layout', key: 'viscosity', label: 'Viscosity', type: 'range', min: 0.1, max: 3, step: 0.01, def: 1 },
    { group: 'Layout', key: 'turbulence', label: 'Turbulence', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'flowSpeed', label: 'Flow speed', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const cols = 6;
    const col = i % cols;
    const row = Math.floor(i / cols);
    const midX = (cols - 1) / 2;
    const x = (col - midX) * E.w * 0.6;
    const y = -row * E.h * 0.6;
    const rnd = (i: number, k: number) => { let h = i * 374761393 + k * 668265263; h = (h ^ (h >>> 13)) * 1199540897; h = (h ^ (h >>> 16)) * 1199540897; return (h >>> 0) / 4294967296; };
    const t = E.p * P.flowSpeed * TAU;
    const wave = Math.sin(t + x * 0.01 + y * 0.01) * P.turbulence * E.h * 0.2;
    const drift = Math.cos(t * 0.5 + x * 0.005) * P.turbulence * E.w * 0.15;
    return { x: x + drift, y: y + wave, z: 0, s: 1 + P.pop, o: 1, b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 7. Particles
export const particlesTemplate: AlignCanvasTemplateDef = {
  id: 'particles',
  name: 'Particles',
  cat: 'kinetic',
  n: 50,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.2,
  dur: 28,
  desc: 'Particle system with physics.',
  params: [
    { group: 'Layout', key: 'spread', label: 'Spread', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'velocity', label: 'Velocity', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'lifetime', label: 'Lifetime', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const rnd = (i: number, k: number) => { let h = i * 374761393 + k * 668265263; h = (h ^ (h >>> 13)) * 1199540897; h = (h ^ (h >>> 16)) * 1199540897; return (h >>> 0) / 4294967296; };
    const t = (E.p * P.velocity + i * 0.05) % 1;
    const angle = rnd(i, 1) * TAU;
    const radius = rnd(i, 2) * P.spread;
    const x = Math.cos(angle) * radius * E.w * t;
    const y = Math.sin(angle) * radius * E.h * t + (rnd(i, 3) - 0.5) * E.h * 0.2;
    const z = (rnd(i, 4) - 0.5) * 2 * t;
    const life = 1 - t / P.lifetime;
    return { x, y, z, s: P.pop * life, o: life * wrapFade(t, 1), b: 1, blur: 0 };
  }
};

// 8. Swarm
export const swarmTemplate: AlignCanvasTemplateDef = {
  id: 'swarm',
  name: 'Swarm',
  cat: 'kinetic',
  n: 40,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.3,
  dur: 26,
  desc: 'Boids-style swarm behavior.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Swarm radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'cohesion', label: 'Cohesion', type: 'range', min: 0, max: 2, step: 0.01, def: 1 },
    { group: 'Layout', key: 'separation', label: 'Separation', type: 'range', min: 0, max: 2, step: 0.01, def: 1 },
    { group: 'Layout', key: 'alignment', label: 'Alignment', type: 'range', min: 0, max: 2, step: 0.01, def: 1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'speed', label: 'Speed', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const rnd = (i: number, k: number) => { let h = i * 374761393 + k * 668265263; h = (h ^ (h >>> 13)) * 1199540897; h = (h ^ (h >>> 16)) * 1199540897; return (h >>> 0) / 4294967296; };
    const t = E.p * P.speed;
    const angle = rnd(i, 1) * TAU + t * 0.5;
    const radius = rnd(i, 2) * P.radius * (0.5 + 0.5 * Math.sin(t * 2));
    const x = Math.cos(angle) * radius * E.w;
    const y = Math.sin(angle) * radius * E.h;
    const z = (rnd(i, 3) - 0.5) * P.radius * E.w * 0.5;
    return { x, y, z, s: 1 + P.pop, o: 1, b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 9. Pendulum
export const pendulumTemplate: AlignCanvasTemplateDef = {
  id: 'pendulum',
  name: 'Pendulum',
  cat: 'kinetic',
  n: 12,
  set: 'photos',
  aspect: 0.8,
  cardH: 1.2,
  dur: 24,
  desc: 'Cards swinging like pendulums.',
  params: [
    { group: 'Layout', key: 'length', label: 'Length', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'amplitude', label: 'Amplitude', type: 'range', min: 0, max: 1.5, step: 0.01, def: 1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.5 },
    { group: 'Motion', key: 'frequency', label: 'Frequency', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'damping', label: 'Damping', type: 'range', min: 0, max: 1, step: 0.01, def: 0.1 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const a = (i / E.n - E.p) * TAU;
    const angle = P.amplitude * Math.sin(E.p * TAU * P.frequency) * Math.exp(-E.p * P.damping * 3);
    const L = P.length;
    const x = Math.sin(angle) * L * E.w * 0.3;
    const y = -Math.cos(angle) * L * E.h * 0.5 + E.h * 0.5;
    const z = a * P.length * 0.1;
    return { x, y, z, rx: angle * 0.5, s: 1 + P.pop, o: wrapFade(i - E.p * E.n, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 10. Spring
export const springTemplate: AlignCanvasTemplateDef = {
  id: 'spring',
  name: 'Spring',
  cat: 'kinetic',
  n: 10,
  set: 'photos',
  aspect: 0.8,
  cardH: 1.3,
  dur: 22,
  desc: 'Cards on springs.',
  params: [
    { group: 'Layout', key: 'stiffness', label: 'Stiffness', type: 'range', min: 0.5, max: 5, step: 0.01, def: 2 },
    { group: 'Layout', key: 'mass', label: 'Mass', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.5 },
    { group: 'Motion', key: 'bounce', label: 'Bounce', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const rnd = (i: number, k: number) => { let h = i * 374761393 + k * 668265263; h = (h ^ (h >>> 13)) * 1199540897; h = (h ^ (h >>> 16)) * 1199540897; return (h >>> 0) / 4294967296; };
    const freq = Math.sqrt(P.stiffness / P.mass);
    const phase = rnd(i, 1) * TAU;
    const y = Math.sin(E.p * TAU * freq + phase) * P.bounce * E.h * 0.3;
    const x = (i - E.n / 2) * E.w * 0.4;
    return { x, y, z: 0, s: 1 + P.pop, o: wrapFade(i - E.p * E.n, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 11. Wave Interference
export const waveInterferenceTemplate: AlignCanvasTemplateDef = {
  id: 'wave-interference',
  name: 'Wave Interference',
  cat: 'kinetic',
  n: 36,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.4,
  dur: 26,
  desc: 'Interfering waves create patterns.',
  params: [
    { group: 'Layout', key: 'wave1', label: 'Wave 1 freq', type: 'range', min: 1, max: 6, step: 1, def: 3 },
    { group: 'Layout', key: 'wave2', label: 'Wave 2 freq', type: 'range', min: 1, max: 6, step: 1, def: 5 },
    { group: 'Layout', key: 'amplitude', label: 'Amplitude', type: 'range', min: 0, max: 2, step: 0.01, def: 1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'speed', label: 'Speed', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const cols = 6;
    const col = i % cols;
    const row = Math.floor(i / cols);
    const midX = (cols - 1) / 2;
    const x = (col - midX) * E.w * 0.6;
    const y = -row * E.h * 0.6;
    const w1 = Math.sin(x * 0.01 * P.wave1 + E.p * TAU * P.speed) * P.amplitude * E.h * 0.2;
    const w2 = Math.sin(y * 0.01 * P.wave2 + E.p * TAU * P.speed * 1.3) * P.amplitude * E.h * 0.2;
    const z = (w1 + w2) * 0.5;
    return { x, y: y + w1, z, s: 1 + P.pop * (1 + Math.abs(z) * 0.5), o: 1, b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 12. Orbital Decay
export const orbitalDecayTemplate: AlignCanvasTemplateDef = {
  id: 'orbital-decay',
  name: 'Orbital Decay',
  cat: 'kinetic',
  n: 16,
  set: 'photos',
  aspect: 1,
  cardH: 0.8,
  dur: 28,
  desc: 'Orbiting cards that spiral inward.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Initial radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 2, unit: '×' },
    { group: 'Layout', key: 'decay', label: 'Decay rate', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Motion', key: 'speed', label: 'Orbit speed', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const a = (i / E.n - E.p) * TAU * P.speed;
    const r = P.radius * (1 - E.p * P.decay);
    const c = Math.cos(a);
    return { x: Math.sin(a) * r * E.w, y: 0, z: c * r * E.w, ry: -a, s: 1 + P.pop * (1 - E.p) * Math.max(0, c) ** 4, o: wrapFade(i - E.p * E.n, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 13. Brownian
export const brownianTemplate: AlignCanvasTemplateDef = {
  id: 'brownian',
  name: 'Brownian Motion',
  cat: 'kinetic',
  n: 40,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.3,
  dur: 24,
  desc: 'Random walk motion.',
  params: [
    { group: 'Layout', key: 'stepSize', label: 'Step size', type: 'range', min: 0.1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'speed', label: 'Speed', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const rnd = (i: number, k: number) => { let h = i * 374761393 + k * 668265263; h = (h ^ (h >>> 13)) * 1199540897; h = (h ^ (h >>> 16)) * 1199540897; return (h >>> 0) / 4294967296; };
    const t = E.p * P.speed * 10;
    const steps = Math.floor(t);
    let x = (i % 8 - 3.5) * E.w * 0.2;
    let y = (Math.floor(i / 8) - 2) * E.h * 0.2;
    for (let s = 0; s < steps; s++) {
      x += (rnd(i * 100 + s, 1) - 0.5) * P.stepSize * E.w * 0.1;
      y += (rnd(i * 100 + s, 2) - 0.5) * P.stepSize * E.h * 0.1;
    }
    return { x, y, z: 0, s: 1 + P.pop, o: 1, b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 14. Flocking
export const flockingTemplate: AlignCanvasTemplateDef = {
  id: 'flocking',
  name: 'Flocking',
  cat: 'kinetic',
  n: 30,
  set: 'photos',
  aspect: 1.5,
  cardH: 0.4,
  dur: 26,
  desc: 'Boids with separation, alignment, cohesion.',
  params: [
    { group: 'Layout', key: 'radius', label: 'Perception radius', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'separation', label: 'Separation', type: 'range', min: 0, max: 2, step: 0.01, def: 1.5 },
    { group: 'Layout', key: 'alignment', label: 'Alignment', type: 'range', min: 0, max: 2, step: 0.01, def: 1 },
    { group: 'Layout', key: 'cohesion', label: 'Cohesion', type: 'range', min: 0, max: 2, step: 0.01, def: 1 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'speed', label: 'Speed', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const rnd = (i: number, k: number) => { let h = i * 374761393 + k * 668265263; h = (h ^ (h >>> 13)) * 1199540897; h = (h ^ (h >>> 16)) * 1199540897; return (h >>> 0) / 4294967296; };
    const t = E.p * P.speed;
    const cx = Math.sin(t * 0.3) * E.w * 0.3;
    const cy = Math.cos(t * 0.5) * E.h * 0.3;
    const angle = Math.atan2(cy - rnd(i, 1) * E.h, cx - rnd(i, 2) * E.w);
    const dist = rnd(i, 3) * P.radius * 0.5;
    const x = cx + Math.cos(angle) * dist * E.w;
    const y = cy + Math.sin(angle) * dist * E.h;
    const z = (rnd(i, 4) - 0.5) * P.radius * E.w * 0.3;
    return { x, y, z, s: 1 + P.pop, o: 1, b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// Export all kinetic templates
export const kineticText = new AlignCanvasTemplate(kineticTextTemplate);
export const gravity = new AlignCanvasTemplate(gravityTemplate);
export const proximity = new AlignCanvasTemplate(proximityTemplate);
export const magnetic = new AlignCanvasTemplate(magneticTemplate);
export const elastic = new AlignCanvasTemplate(elasticTemplate);
export const fluid = new AlignCanvasTemplate(fluidTemplate);
export const particles = new AlignCanvasTemplate(particlesTemplate);
export const swarm = new AlignCanvasTemplate(swarmTemplate);
export const pendulum = new AlignCanvasTemplate(pendulumTemplate);
export const spring = new AlignCanvasTemplate(springTemplate);
export const waveInterference = new AlignCanvasTemplate(waveInterferenceTemplate);
export const orbitalDecay = new AlignCanvasTemplate(orbitalDecayTemplate);
export const brownian = new AlignCanvasTemplate(brownianTemplate);
export const flocking = new AlignCanvasTemplate(flockingTemplate);

export const kineticTemplates = [
  kineticText, gravity, proximity, magnetic, elastic, fluid,
  particles, swarm, pendulum, spring, waveInterference,
  orbitalDecay, brownian, flocking
];