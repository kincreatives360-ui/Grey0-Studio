import { AlignCanvasTemplateDef } from './alignCanvasAdapter';
import { AlignCanvasTemplate } from './AlignCanvasTemplate';
import { TAU, M, T, RX, RY, RZ, clamp01, lerp, sgn, ab, wrap, wrapFade, stepU, rel } from './alignCanvasMath';

/* ===================== CINEMATIC ===================== */

// 1. Cinematic Hero
export const cinematicHeroTemplate: AlignCanvasTemplateDef = {
  id: 'cinematic-hero',
  name: 'Cinematic Hero',
  cat: 'cinematic',
  n: 8,
  set: 'photos',
  aspect: 1.78,
  cardH: 1.5,
  dur: 30,
  frame: '16:9',
  fov: 35,
  desc: 'Hero shot with dramatic camera push.',
  style: { cine: { mblur: 1.5, hold: 0.5, shutterAngle: 200, follow: 0.8, creep: 0.7 } },
  params: [
    { group: 'Layout', key: 'heroScale', label: 'Hero scale', type: 'range', min: 1, max: 3, step: 0.01, def: 2, unit: '×' },
    { group: 'Layout', key: 'pushDist', label: 'Push distance', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Motion', key: 'pushSpeed', label: 'Push speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Motion', key: 'mblur', label: 'Motion blur', type: 'range', min: 0, max: 2, step: 0.01, def: 1.5 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => {
    const push = E.p * P.pushSpeed * P.pushDist;
    return { eye: [0, P.camH, 6 - push], target: [0, 0, 0] };
  },
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    if (i === 0) return { x: 0, y: 0, z: -E.p * P.pushSpeed * P.pushDist * E.w, s: P.heroScale * (1 + P.pop), o: 1, b: 1, blur: 0 };
    const a = (r / E.n - E.p) * TAU;
    const c = Math.cos(a);
    return { x: Math.sin(a) * E.w * 1.2, y: 0, z: Math.cos(a) * E.w * 1.2, ry: -a, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade * (1 - c) * 0.5, blur: P.sideBlur * (1 - c) * 0.5 };
  }
};

// 2. Epic Reveal
export const epicRevealTemplate: AlignCanvasTemplateDef = {
  id: 'epic-reveal',
  name: 'Epic Reveal',
  cat: 'cinematic',
  n: 10,
  set: 'photos',
  aspect: 1.78,
  cardH: 1.3,
  dur: 32,
  frame: '16:9',
  fov: 40,
  desc: 'Cards revealed one by one with cinematic timing.',
  style: { cine: { mblur: 1.2, hold: 0.4, shutterAngle: 180, follow: 0.6 } },
  params: [
    { group: 'Layout', key: 'spacing', label: 'Spacing', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'revealSpeed', label: 'Reveal speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.4 },
    { group: 'Motion', key: 'mblur', label: 'Motion blur', type: 'range', min: 0, max: 2, step: 0.01, def: 1.2 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const revealOrder = [0, 2, 4, 1, 3, 5, 6, 7, 8, 9];
    const revealIdx = revealOrder.indexOf(i);
    const delay = revealIdx * 0.1;
    const prog = clamp01(E.p * P.revealSpeed - delay);
    return { x: i * E.w * P.spacing * 0.5, y: 0, z: 0, s: prog * (1 + P.pop), o: prog, b: 1 - P.sideShade * (1 - prog), blur: P.sideBlur * (1 - prog) };
  }
};

// 3. Showreel
export const showreelTemplate: AlignCanvasTemplateDef = {
  id: 'showreel',
  name: 'Showreel',
  cat: 'cinematic',
  n: 12,
  set: 'photos',
  aspect: 1.78,
  cardH: 1.2,
  dur: 36,
  frame: '16:9',
  fov: 45,
  desc: 'Fast-paced showreel with beat-synced cuts.',
  style: { cine: { mblur: 1.8, hold: 0.2, shutterAngle: 220, follow: 0.5 } },
  params: [
    { group: 'Layout', key: 'beatSync', label: 'Beat sync', type: 'range', min: 0, max: 1, step: 0.01, def: 1, percent: true },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'cutSpeed', label: 'Cut speed', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1.5, unit: '×' },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.2 },
    { group: 'Motion', key: 'mblur', label: 'Motion blur', type: 'range', min: 0, max: 2, step: 0.01, def: 1.8 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const beat = Math.floor(E.p * P.cutSpeed * 8);
    const onBeat = beat % E.n === i;
    return { x: r * E.w * 1.5, y: onBeat ? E.h * 0.3 : 0, z: 0, s: onBeat ? 1.3 : 1, o: onBeat ? 1 : wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 4. Montage
export const montageTemplate: AlignCanvasTemplateDef = {
  id: 'montage',
  name: 'Montage',
  cat: 'cinematic',
  n: 16,
  set: 'photos',
  aspect: 1.78,
  cardH: 1,
  dur: 28,
  frame: '16:9',
  fov: 45,
  desc: 'Cinematic montage with cross-dissolves.',
  style: { cine: { mblur: 0.8, hold: 0.5, shutterAngle: 140 } },
  params: [
    { group: 'Layout', key: 'dissolve', label: 'Dissolve', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'pace', label: 'Pace', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const next = wrap(i + 1, E.n);
    const currProg = clamp01((E.n - r) / E.n);
    const nextProg = clamp01(r / E.n);
    return { x: r * E.w * 0.8, y: 0, z: 0, s: 1 + P.pop, o: currProg * (1 - P.dissolve) + nextProg * P.dissolve, b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 5. Trailer
export const trailerTemplate: AlignCanvasTemplateDef = {
  id: 'trailer',
  name: 'Trailer',
  cat: 'cinematic',
  n: 14,
  set: 'photos',
  aspect: 1.78,
  cardH: 1.2,
  dur: 34,
  frame: '16:9',
  fov: 35,
  desc: 'Movie trailer style with title cards.',
  style: { cine: { mblur: 1.5, hold: 0.3, shutterAngle: 200, follow: 0.7 } },
  params: [
    { group: 'Layout', key: 'titlePos', label: 'Title position', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'intro', label: 'Intro length', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.2 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'mblur', label: 'Motion blur', type: 'range', min: 0, max: 2, step: 0.01, def: 1.5 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    if (E.p < P.intro) return { x: 0, y: 0, z: 0, s: 0, o: 0, b: 1, blur: 0 };
    return { x: r * E.w * 1.2, y: 0, z: 0, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 6. Commercial
export const commercialTemplate: AlignCanvasTemplateDef = {
  id: 'commercial',
  name: 'Commercial',
  cat: 'cinematic',
  n: 12,
  set: 'photos',
  aspect: 1.78,
  cardH: 1.3,
  dur: 30,
  frame: '16:9',
  fov: 40,
  desc: 'Product commercial with hero shot.',
  style: { cine: { mblur: 1, hold: 0.4, shutterAngle: 160 } },
  params: [
    { group: 'Layout', key: 'heroScale', label: 'Hero scale', type: 'range', min: 1, max: 3, step: 0.01, def: 2, unit: '×' },
    { group: 'Layout', key: 'supportSpread', label: 'Support spread', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1.2 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'rotate', label: 'Hero rotate', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.4 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    if (i === 0) return { x: 0, y: 0, z: 0, s: P.heroScale * (1 + P.pop), ry: E.p * TAU * P.rotate, o: 1, b: 1, blur: 0 };
    const a = (r / (E.n - 1) - E.p) * TAU;
    return { x: Math.sin(a) * P.supportSpread * E.w, y: 0, z: Math.cos(a) * P.supportSpread * E.w, ry: -a, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 7. Music Video
export const musicVideoTemplate: AlignCanvasTemplateDef = {
  id: 'music-video',
  name: 'Music Video',
  cat: 'cinematic',
  n: 16,
  set: 'photos',
  aspect: 1.78,
  cardH: 1,
  dur: 32,
  frame: '16:9',
  fov: 45,
  desc: 'Beat-synced music video style.',
  style: { cine: { mblur: 1.3, hold: 0.3, shutterAngle: 180, follow: 0.5 } },
  params: [
    { group: 'Layout', key: 'beatSync', label: 'Beat sync', type: 'range', min: 0, max: 1, step: 0.01, def: 1, percent: true },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'bpm', label: 'BPM', type: 'range', min: 60, max: 180, step: 1, def: 120 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'mblur', label: 'Motion blur', type: 'range', min: 0, max: 2, step: 0.01, def: 1.3 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const beatPhase = (E.p * P.bpm / 60) % 1;
    const onBeat = Math.abs(beatPhase - i / E.n) < 0.1;
    return { x: r * E.w * 1.5, y: onBeat ? E.h * 0.2 : 0, z: 0, s: onBeat ? 1.2 : 1, o: onBeat ? 1 : wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 8. Documentary
export const documentaryTemplate: AlignCanvasTemplateDef = {
  id: 'documentary',
  name: 'Documentary',
  cat: 'cinematic',
  n: 10,
  set: 'photos',
  aspect: 1.78,
  cardH: 1.4,
  dur: 28,
  frame: '16:9',
  fov: 40,
  desc: 'Slow-paced documentary style.',
  style: { cine: { mblur: 0.5, hold: 0.6, shutterAngle: 120, follow: 0.4 } },
  params: [
    { group: 'Layout', key: 'panSpeed', label: 'Pan speed', type: 'range', min: 0, max: 1, step: 0.01, def: 0.2 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.6 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 5], target: [E.p * TAU * P.panSpeed, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    return { x: r * E.w * 1.5, y: 0, z: 0, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 9. Action Sequence
export const actionSequenceTemplate: AlignCanvasTemplateDef = {
  id: 'action-sequence',
  name: 'Action Sequence',
  cat: 'cinematic',
  n: 12,
  set: 'photos',
  aspect: 1.78,
  cardH: 1.2,
  dur: 26,
  frame: '16:9',
  fov: 50,
  desc: 'High-energy action cuts.',
  style: { cine: { mblur: 2, hold: 0.1, shutterAngle: 240, follow: 0.8 } },
  params: [
    { group: 'Layout', key: 'shake', label: 'Camera shake', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'cutSpeed', label: 'Cut speed', type: 'range', min: 1, max: 4, step: 0.1, def: 2 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.1 },
    { group: 'Motion', key: 'mblur', label: 'Motion blur', type: 'range', min: 0, max: 2, step: 0.01, def: 2 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH + (Math.random() - 0.5) * P.shake * 0.1, 4], target: [(Math.random() - 0.5) * P.shake * 0.1, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const cut = Math.floor(E.p * P.cutSpeed * 4);
    const onCut = cut % E.n === i;
    return { x: r * E.w * 2, y: onCut ? (Math.random() - 0.5) * E.h * 0.3 : 0, z: 0, s: onCut ? 1.5 : 1, o: onCut ? 1 : wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 10. Dream Sequence
export const dreamSequenceTemplate: AlignCanvasTemplateDef = {
  id: 'dream-sequence',
  name: 'Dream Sequence',
  cat: 'cinematic',
  n: 14,
  set: 'photos',
  aspect: 1.78,
  cardH: 1.1,
  dur: 34,
  frame: '16:9',
  fov: 45,
  desc: 'Ethereal dream-like transitions.',
  style: { cine: { mblur: 1.2, hold: 0.5, shutterAngle: 160, follow: 0.3 } },
  params: [
    { group: 'Layout', key: 'float', label: 'Float amount', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0.2 },
    { group: 'Motion', key: 'drift', label: 'Drift', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const t = E.p * TAU * P.drift;
    return { x: r * E.w * 1.2 + Math.sin(t + i) * E.w * 0.2 * P.float, y: Math.cos(t * 1.3 + i) * E.h * 0.2 * P.float, z: 0, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// 11. Flashback
export const flashbackTemplate: AlignCanvasTemplateDef = {
  id: 'flashback',
  name: 'Flashback',
  cat: 'cinematic',
  n: 8,
  set: 'photos',
  aspect: 1.78,
  cardH: 1.3,
  dur: 26,
  frame: '16:9',
  fov: 40,
  desc: 'Flashback transition effect.',
  style: { cine: { mblur: 1, hold: 0.4, shutterAngle: 150 } },
  params: [
    { group: 'Layout', key: 'tint', label: 'Sepia tint', type: 'range', min: 0, max: 1, step: 0.01, def: 0.8 },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'blurIn', label: 'Blur in', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.4 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const blur = P.blurIn * (1 - clamp01(E.p * 2));
    return { x: r * E.w * 1.2, y: 0, z: 0, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur + blur };
  }
};

// 12. Time Lapse
export const timeLapseTemplate: AlignCanvasTemplateDef = {
  id: 'time-lapse',
  name: 'Time Lapse',
  cat: 'cinematic',
  n: 20,
  set: 'photos',
  aspect: 1.78,
  cardH: 1,
  dur: 30,
  frame: '16:9',
  fov: 45,
  desc: 'Time-lapse style fast motion.',
  style: { cine: { mblur: 1.5, hold: 0.2, shutterAngle: 200, follow: 0.6 } },
  params: [
    { group: 'Layout', key: 'speed', label: 'Speed', type: 'range', min: 1, max: 5, step: 0.1, def: 2, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.2 },
    { group: 'Motion', key: 'mblur', label: 'Motion blur', type: 'range', min: 0, max: 2, step: 0.01, def: 1.5 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 4], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const fastPhase = (E.p * P.speed) % 1;
    return { x: r * E.w * 1.5, y: 0, z: 0, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur * fastPhase };
  }
};

// 13. Credits
export const creditsTemplate: AlignCanvasTemplateDef = {
  id: 'credits',
  name: 'Credits',
  cat: 'cinematic',
  n: 15,
  set: 'text',
  aspect: 1.78,
  cardH: 0.3,
  dur: 36,
  frame: '16:9',
  fov: 40,
  desc: 'End credits scroll.',
  style: { cine: { mblur: 0.3, hold: 0.7, shutterAngle: 100 } },
  params: [
    { group: 'Layout', key: 'scrollSpeed', label: 'Scroll speed', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.7 },
    { group: 'Look', key: 'pop', label: 'Scale', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, P.camH, 3], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, P.hold, E.ez);
    const r = rel(i, u, E.n);
    const y = -r * E.h * 2 - E.p * P.scrollSpeed * E.h * 2;
    return { x: 0, y, z: 0, s: 1 + P.pop, o: wrapFade(r, E.n), b: 1 - P.sideShade, blur: P.sideBlur };
  }
};

// Export all cinematic templates
export const cinematicHero = new AlignCanvasTemplate(cinematicHeroTemplate);
export const epicReveal = new AlignCanvasTemplate(epicRevealTemplate);
export const showreel = new AlignCanvasTemplate(showreelTemplate);
export const montage = new AlignCanvasTemplate(montageTemplate);
export const trailer = new AlignCanvasTemplate(trailerTemplate);
export const commercial = new AlignCanvasTemplate(commercialTemplate);
export const musicVideo = new AlignCanvasTemplate(musicVideoTemplate);
export const documentary = new AlignCanvasTemplate(documentaryTemplate);
export const actionSequence = new AlignCanvasTemplate(actionSequenceTemplate);
export const dreamSequence = new AlignCanvasTemplate(dreamSequenceTemplate);
export const flashback = new AlignCanvasTemplate(flashbackTemplate);
export const timeLapse = new AlignCanvasTemplate(timeLapseTemplate);
export const credits = new AlignCanvasTemplate(creditsTemplate);

export const cinematicTemplates = [
  cinematicHero, epicReveal, showreel, montage, trailer, commercial,
  musicVideo, documentary, actionSequence, dreamSequence, flashback,
  timeLapse, credits
];