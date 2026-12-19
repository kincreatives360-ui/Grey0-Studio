import { AlignCanvasTemplateDef } from './alignCanvasAdapter';
import { AlignCanvasTemplate } from './AlignCanvasTemplate';
import { TAU, M, T, RX, RY, RZ, clamp01, lerp, sgn, ab, wrap, wrapFade, stepU, rel } from './alignCanvasMath';

/* ===================== TRANSITIONS ===================== */

// 1. Flare Duo (with real REF_PX Catmull-Rom motion curve & hand-off)
const FLARE_REF_PX = [
  50, 53, 60, 71, 88, 114, 145, 183, 227, 277, 332, 390, 451, 512, 572, 630, 685, 738,
  792, 848, 904, 960, 1020, 1082, 1144, 1205, 1264, 1320, 1370, 1414, 1452, 1484, 1508,
  1520, 1526, 1527, 1525, 1522, 1520
];

const FLARE_REF: number[] = (() => {
  const n = FLARE_REF_PX.length;
  let v = new Array(n - 1);
  for (let i = 0; i < n - 1; i++) v[i] = FLARE_REF_PX[i + 1] - FLARE_REF_PX[i];
  const k = [1, 4, 6, 4, 1];
  for (let pass = 0; pass < 3; pass++) {
    const next = new Array(v.length);
    for (let i = 0; i < v.length; i++) {
      let s = 0, w = 0;
      for (let j = -2; j <= 2; j++) {
        const idx = Math.max(0, Math.min(v.length - 1, i + j));
        const kw = k[j + 2];
        s += v[idx] * kw;
        w += kw;
      }
      next[i] = s / w;
    }
    v = next;
  }
  const pos = [FLARE_REF_PX[0]];
  for (let i = 0; i < v.length; i++) pos.push(pos[i] + v[i]);
  const span = pos[pos.length - 1] - pos[0] || 1;
  const targetSpan = FLARE_REF_PX[n - 1] - FLARE_REF_PX[0];
  return pos.map((x) => ((FLARE_REF_PX[0] + ((x - pos[0]) / span) * targetSpan) - 80) / 1440);
})();

function flareRefCurve(u: number): number {
  const t = clamp01(u) * (FLARE_REF.length - 1);
  const i = Math.floor(t);
  const f = t - i;
  const p0 = FLARE_REF[Math.max(0, i - 1)];
  const p1 = FLARE_REF[i];
  const p2 = FLARE_REF[Math.min(FLARE_REF.length - 1, i + 1)];
  const p3 = FLARE_REF[Math.min(FLARE_REF.length - 1, i + 2)];
  return 0.5 * (
    2 * p1 +
    (-p0 + p2) * f +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f +
    (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f
  );
}

export const flareDuoTemplate: AlignCanvasTemplateDef = {
  id: 'flare-duo',
  name: 'Flare Duo',
  cat: 'transitions',
  kind: 'flare',
  n: 8,
  set: 'photos',
  aspect: 1.8,
  cardH: 1.15,
  frame: '4:3',
  desc: 'The glass card hand-off: the old card is pushed off by a flaring edge.',
  style: { shadow: { on: false, alpha: 0.3 }, labels: { on: true } },
  params: [
    { group: 'Layout', key: 'width', label: 'Width', type: 'range', min: 0.4, max: 1, step: 0.005, def: 0.9 },
    { group: 'Motion', key: 'hold', label: 'Hold', type: 'range', min: 0, max: 1, step: 0.01, def: 0.27 },
    { group: 'Motion', key: 'antic', label: 'Anticipation', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'sweep', label: 'Sweep', type: 'range', min: 0.2, max: 2, step: 0.01, def: 0.633 },
    { group: 'Motion', key: 'settle', label: 'Settle', type: 'range', min: 0, max: 1.2, step: 0.01, def: 0.3 },
    { group: 'Look', key: 'peak', label: 'Flare peak', type: 'range', min: 0, max: 1.2, step: 0.01, def: 0.55 },
    { group: 'Look', key: 'edge', label: 'Edge flare', type: 'range', min: 0, max: 1, step: 0.01, def: 0.28 },
    { group: 'Look', key: 'handoff', label: 'Handoff', type: 'range', min: 0.02, max: 0.3, step: 0.01, def: 0.16 },
    { group: 'Look', key: 'pinch', label: 'Pinch', type: 'range', min: 0, max: 0.95, step: 0.01, def: 0.35 },
  ],
  layout: (i, P, E) => {
    const n = E.n;
    const Th = P.hold ?? 0.27;
    const Ta = P.antic ?? 0.3;
    const Ts = P.sweep ?? 0.633;
    const Tr = P.settle ?? 0.3;
    const seg = Math.max(0.01, Th + Ta + Ts + Tr);
    const total = E.p * n;
    const active = Math.floor(total) % n;
    const next = (active + 1) % n;
    const localT = (total - Math.floor(total)) * seg;

    if (localT < Th) {
      return i === active ? { x: 0, y: 0, z: 0, s: 1, o: 1, zBias: 2 } : null;
    }

    const tt = localT - Th;
    const pc = tt < Ta
      ? flareRefCurve(0) * (3 * Math.pow(tt / Math.max(1e-4, Ta), 2) - 2 * Math.pow(tt / Math.max(1e-4, Ta), 3))
      : clamp01(flareRefCurve(clamp01((tt - Ta) / Math.max(1e-4, Ts))));

    const handoff = P.handoff ?? 0.16;
    const xMix = clamp01((pc - (0.5 - handoff)) / Math.max(1e-4, 2 * handoff));
    const X = xMix * xMix * (3 - 2 * xMix);
    const flareAmp = ((P.edge ?? 0.28) + ((P.peak ?? 0.55) - (P.edge ?? 0.28)) * Math.sin(Math.PI * pc));

    if (i === active) {
      const slideOut = -pc * E.w * 1.15;
      return {
        x: slideOut,
        y: 0,
        z: -X * 0.25,
        ry: -pc * 0.18,
        s: 1 + flareAmp * (1 - X) * 0.18,
        o: clamp01(1 - X * 1.15),
        blur: X * 0.45,
        zBias: X < 0.5 ? 3 : 1,
      };
    }

    if (i === next) {
      const slideIn = (1 - pc) * E.w * 1.15;
      return {
        x: slideIn,
        y: 0,
        z: (1 - X) * -0.25,
        ry: (1 - pc) * 0.18,
        s: 1 + flareAmp * X * 0.18,
        o: clamp01(X * 1.25),
        blur: (1 - X) * 0.45,
        zBias: X >= 0.5 ? 3 : 1,
      };
    }

    return null;
  }
};

// 2. Prism Slider
export const prismSliderTemplate: AlignCanvasTemplateDef = {
  id: 'prism-slider',
  name: 'Prism Slider',
  cat: 'transitions',
  n: 7,
  set: 'photos',
  aspect: 0.8,
  step: true,
  cardH: 1.1,
  perCard: 1.8,
  frame: '5:4',
  fov: 32,
  desc: 'Cards sit on the faces of a turning prism; the neighbours fold away into glass edges.',
  style: { glass: { on: true, mode: 'per', width: 0.2, refraction: 0.7, bulge: 0.25 } },
  params: [
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.06 },
    { group: 'Layout', key: 'prismDepth', label: 'Prism depth', type: 'range', min: 0.3, max: 2.5, step: 0.01, def: 1, unit: '×' },
    { group: 'Layout', key: 'axisTilt', label: 'Axis tilt', type: 'range', min: -0.6, max: 0.6, step: 0.01, def: 0 },
    { group: 'Layout', key: 'sideSpread', label: 'Side spread', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Motion', key: 'lean', label: 'Lean in turn', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'turnLift', label: 'Lift in turn', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'reach', label: 'Visible faces', type: 'range', min: -0.5, max: 1, step: 0.01, def: 0.05 },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'pop', label: 'Front scale', type: 'range', min: 0, max: 0.3, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => {
    const a0 = TAU / E.n;
    const apo = E.w * (1 + P.gap) / (2 * Math.tan(Math.PI / E.n)) * P.prismDepth;
    return { eye: [0, 0, apo + 2], target: [0, 0, 0] };
  },
  layout: (i, P, E) => {
    const n = E.n;
    const a0 = TAU / n;
    const apo = E.w * (1 + P.gap) / (2 * Math.tan(Math.PI / n)) * P.prismDepth;
    const u = stepU(E.p, n, E.hold, E.ez);
    const r = rel(i, u, n);
    const a = r * a0;
    const k = Math.min(1, ab(r));
    const tw = Math.sin(Math.PI * (u - Math.floor(u)));
    return {
      m: M(T(r * E.w * P.sideSpread, tw * P.turnLift * E.h * 0.25, 0), RX(P.axisTilt + tw * P.lean * 0.35), T(0, 0, -apo), RY(a), T(0, 0, apo)),
      o: clamp01((Math.cos(a) + P.reach) * 6),
      s: 1 + P.pop * (1 - k),
      b: 1 - P.sideShade * k * 0.6,
      blur: P.sideBlur * k
    };
  }
};

// 3. Portal
export const portalTemplate: AlignCanvasTemplateDef = {
  id: 'portal',
  name: 'Portal',
  cat: 'transitions',
  n: 7,
  set: 'photos',
  frame: '5:4',
  aspect: 0.8,
  step: true,
  cardH: 1.25,
  perCard: 1.6,
  desc: 'Fly through the images one after another.',
  style: { bg: { color: '#0c0c0e', type: 'radial', stops: ['#0b0b0d', '#1d1f26', '#000000', '#000000'] }, blur: { on: true, depth: 0.4 } },
  params: [
    { group: 'Layout', key: 'depth', label: 'Depth', type: 'range', min: 0.6, max: 4, step: 0.01, def: 1.8 },
    { group: 'Layout', key: 'drift', label: 'Lateral drift', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Layout', key: 'curl', label: 'Spiral', type: 'range', min: 0, max: 2, step: 0.01, def: 0, off: true },
    { group: 'Layout', key: 'twist', label: 'Twist', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'exitTurn', label: 'Exit turn', type: 'range', min: -1.5, max: 1.5, step: 0.01, def: 0 },
    { group: 'Motion', key: 'exitGrow', label: 'Exit scale', type: 'range', min: 0, max: 2, step: 0.01, def: 0, off: true },
    { group: 'Motion', key: 'exitFade', label: 'Exit fade', type: 'range', min: 0.6, max: 4, step: 0.01, def: 1.6 },
    { group: 'Look', key: 'queue', label: 'Queue length', type: 'range', min: 0.5, max: 5, step: 0.01, def: 2.2 },
    { group: 'Look', key: 'depthBlur', label: 'Depth blur', type: 'range', min: 0, max: 2.5, step: 0.01, def: 1, unit: '×' },
    { group: 'Look', key: 'depthDim', label: 'Depth shade', type: 'range', min: 0, max: 1.8, step: 0.01, def: 1, unit: '×' },
  ],
  camera: (P, E) => ({ eye: [0, 0, 5], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, E.hold, E.ez);
    const r = wrap(i - u + 1, E.n) - 1;
    const c = r * P.curl;
    const o = r < 0 ? clamp01(1 + r * P.exitFade) : clamp01(1 - (r - P.queue) / 1.2);
    return {
      x: r * P.drift * E.w * 0.5 + Math.sin(c) * r * 0.35,
      y: (1 - Math.cos(c)) * r * 0.35,
      z: -r * P.depth,
      rz: r * P.twist,
      ry: r < 0 ? -r * P.exitTurn : 0,
      s: r < 0 ? 1 - r * P.exitGrow : 1,
      o,
      blur: clamp01(ab(r) * 0.45 * P.depthBlur),
      b: r < 0 ? 1 : 1 - Math.min(0.5, r * 0.15) * P.depthDim
    };
  }
};

// 4. Slide Push
export const slidePushTemplate: AlignCanvasTemplateDef = {
  id: 'slide-push',
  name: 'Slide Push',
  cat: 'transitions',
  n: 8,
  set: 'photos',
  aspect: 0.8,
  step: true,
  cardH: 1.3,
  perCard: 1.6,
  desc: 'Each image pushes the last one off the frame, with a motion blur.',
  style: { glass: { on: true, mode: 'per', width: 0.18, refraction: 0.6 } },
  params: [
    { group: 'Layout', key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.08 },
    { group: 'Layout', key: 'shrink', label: 'Side shrink', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0.1 },
    { group: 'Layout', key: 'sideZ', label: 'Side depth', type: 'range', min: 0, max: 1.5, step: 0.01, def: 0, off: true },
    { group: 'Layout', key: 'sideTurn', label: 'Side turn', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'pushTilt', label: 'Push tilt', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'stretch', label: 'Stretch', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Motion', key: 'hop', label: 'Hop', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Look', key: 'sideBlur', label: 'Motion blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0.6 },
    { group: 'Look', key: 'restBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 0.8, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, 0, 2], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, E.hold, E.ez);
    const r = rel(i, u, E.m);
    const v = stepU(E.p, E.n, E.hold, E.ez); // speed
    const k = Math.min(1, ab(r));
    const tw = Math.sin(Math.PI * (u - Math.floor(u)));
    const L = {
      x: r * E.w * (1 + P.gap),
      y: P.hop * tw * E.h * 0.15,
      z: -P.sideZ * k,
      ry: -sgn(r) * P.sideTurn * k,
      rz: P.pushTilt * tw * 0.15,
      s: 1 - P.shrink * k,
      o: wrapFade(r, E.m),
      blur: Math.min(1, v * 0.08) * P.sideBlur + P.restBlur * k,
      b: 1 - P.sideShade * k,
      w: E.w,
      h: E.h
    };
    if (P.stretch) {
      L.w = E.w * (1 + P.stretch * tw * 0.3);
      L.h = E.h * (1 - P.stretch * tw * 0.08);
    }
    return L;
  }
};

// 5. Cube Turn
export const cubeTurnTemplate: AlignCanvasTemplateDef = {
  id: 'cube-turn',
  name: 'Cube Turn',
  cat: 'transitions',
  n: 4,
  fixedN: true,
  set: 'photos',
  frame: '5:4',
  aspect: 1,
  step: true,
  cardH: 1.15,
  perCard: 1.8,
  desc: 'Images on the faces of a cube that turns a quarter at a time.',
  style: { bg: { color: '#101012', type: 'radial', stops: ['#0b0b0d', '#24262d', '#000000', '#000000'] } },
  params: [
    { group: 'Layout', key: 'axis', label: 'Turn axis', type: 'seg', options: { y: 'Sideways', x: 'Vertical' }, def: 'y' },
    { group: 'Layout', key: 'pivot', label: 'Pivot depth', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1, unit: '×' },
    { group: 'Layout', key: 'camH', label: 'Camera height', type: 'range', min: -1.5, max: 1.5, step: 0.01, def: 0.55 },
    { group: 'Layout', key: 'camDist', label: 'Camera distance', type: 'range', min: 0.7, max: 2, step: 0.01, def: 1.05, unit: '×' },
    { group: 'Motion', key: 'push', label: 'Push back', type: 'range', min: 0, max: 1.5, step: 0.01, def: 0, off: true },
    { group: 'Motion', key: 'tumble', label: 'Tumble', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Look', key: 'sideShade', label: 'Side shade', type: 'range', min: 0, max: 0.9, step: 0.01, def: 0.45 },
    { group: 'Look', key: 'sideBlur', label: 'Side blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => {
    const D = E.D || 1;
    return { eye: [0, P.camH, D * P.camDist], target: [0, 0, 0] };
  },
  layout: (i, P, E) => {
    const u = stepU(E.p, 4, E.hold, E.ez);
    const a = (i - u) * TAU / 4;
    const vx = P.axis === 1; // 0=y, 1=x
    const hw = (vx ? E.h : E.w) / 2 * P.pivot;
    const c = Math.cos(a);
    const tw = Math.sin(Math.PI * (u - Math.floor(u)));
    return {
      m: M(T(0, 0, -hw - P.push * tw * 0.6), vx ? RY(P.tumble * tw * 0.4) : RX(P.tumble * tw * 0.4), vx ? RX(-a) : RY(a), T(0, 0, hw)),
      o: c > -0.05 ? 1 : 0,
      b: 1 - P.sideShade + P.sideShade * Math.max(0, c),
      blur: P.sideBlur * (1 - c) * 0.5
    };
  }
};

// 6. Fold Flip (Card Flip)
export const foldFlipTemplate: AlignCanvasTemplateDef = {
  id: 'fold-flip',
  name: 'Card Flip',
  cat: 'transitions',
  n: 6,
  set: 'photos',
  frame: '5:4',
  aspect: 0.8,
  step: true,
  cardH: 1.35,
  perCard: 1.5,
  desc: 'Each card flips over to reveal the next image.',
  style: { bg: { color: '#f4f4f4' } },
  params: [
    { group: 'Layout', key: 'axis', label: 'Axis', type: 'seg', options: { y: 'Vertical', x: 'Horizontal' }, def: 'y' },
    { group: 'Layout', key: 'axisAngle', label: 'Axis angle', type: 'range', min: -0.8, max: 0.8, step: 0.01, def: 0 },
    { group: 'Layout', key: 'lift', label: 'Lift', type: 'range', min: 0, max: 1.5, step: 0.01, def: 0.45 },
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
    return {
      m: M(T(P.sway * w * E.w * 0.4, P.toss * w * E.h * 0.3, w * P.lift), RZ(P.axisAngle), P.axis === 1 ? RX(-ang) : RY(ang), RZ(-P.axisAngle)),
      o,
      s: 1 - P.shrink * w * 0.35,
      b: 1 - P.turnShade * ab(Math.sin(ang)) * 0.6,
      blur: P.turnBlur * w
    };
  }
};

// 7. Rise Up
export const riseUpTemplate: AlignCanvasTemplateDef = {
  id: 'rise-up',
  name: 'Rise Up',
  cat: 'transitions',
  n: 6,
  set: 'photos',
  frame: '5:4',
  aspect: 0.8,
  step: true,
  cardH: 1.3,
  perCard: 1.5,
  desc: 'The next image rises from below as the current one drifts back.',
  style: { bg: { color: '#f4f4f4' }, blur: { on: true, depth: 0.2 } },
  params: [
    { group: 'Layout', key: 'from', label: 'Enter from', type: 'seg', options: { below: 'Below', above: 'Above', left: 'Left', right: 'Right' }, def: 'below' },
    { group: 'Layout', key: 'entryDist', label: 'Entry distance', type: 'range', min: 1, max: 4, step: 0.01, def: 2.4 },
    { group: 'Layout', key: 'entryTilt', label: 'Entry tilt', type: 'range', min: -1, max: 1.6, step: 0.01, def: 0.9 },
    { group: 'Layout', key: 'exitDepth', label: 'Exit depth', type: 'range', min: 0, max: 3, step: 0.01, def: 1.1 },
    { group: 'Motion', key: 'exitDrift', label: 'Exit drift', type: 'range', min: -1, max: 1.5, step: 0.01, def: 0.6 },
    { group: 'Motion', key: 'exitTilt', label: 'Exit tilt', type: 'range', min: -1, max: 1, step: 0.01, def: 0.25 },
    { group: 'Motion', key: 'entryShrink', label: 'Entry shrink', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0.1 },
    { group: 'Look', key: 'entryBlur', label: 'Entry blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { group: 'Look', key: 'exitBlur', label: 'Exit blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0.6 },
    { group: 'Look', key: 'exitDim', label: 'Exit shade', type: 'range', min: 0, max: 0.9, step: 0.01, def: 0.3 },
  ],
  camera: (P, E) => ({ eye: [0, 0, 2], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, E.hold, E.ez);
    const r = wrap(i - u + 1, E.n) - 1;
    // from: 0=below, 1=above, 2=left, 3=right
    const dirs = [ [0, -1], [0, 1], [-1, 0], [1, 0] ];
    const d = dirs[P.from] || [0, -1];
    const dx = d[0], dy = d[1];
    if (r > 0) return {
      x: dx * r * P.entryDist, y: dy * r * P.entryDist,
      rx: -dy * r * P.entryTilt, ry: dx * r * P.entryTilt,
      z: -r * 0.4, s: 1 - P.entryShrink * r, o: r < 1 ? 1 : 0,
      blur: r * P.entryBlur
    };
    return {
      x: dx * r * P.exitDrift, y: dy * r * P.exitDrift,
      z: r * P.exitDepth,
      rx: -dy * r * P.exitTilt, ry: dx * r * P.exitTilt,
      o: clamp01(1 + r * 1.3), blur: -r * P.exitBlur, b: 1 + r * P.exitDim
    };
  }
};

// 8. Swap
export const swapTemplate: AlignCanvasTemplateDef = {
  id: 'swap',
  name: 'Swap',
  cat: 'transitions',
  n: 5,
  set: 'photos',
  frame: '5:4',
  aspect: 0.8,
  step: true,
  cardH: 1.25,
  perCard: 1.4,
  desc: 'The front card swings out to the side and slides to the back.',
  style: { bg: { color: '#f4f4f4' } },
  params: [
    { group: 'Layout', key: 'spread', label: 'Spread', type: 'range', min: 0.2, max: 2, step: 0.01, def: 1 },
    { group: 'Layout', key: 'deckDepth', label: 'Deck depth', type: 'range', min: 0.05, max: 0.6, step: 0.01, def: 0.22 },
    { group: 'Layout', key: 'shrink', label: 'Shrink', type: 'range', min: 0, max: 0.12, step: 0.005, def: 0.05 },
    { group: 'Layout', key: 'fanAngle', label: 'Fan', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Motion', key: 'swingX', label: 'Swing distance', type: 'range', min: 0.4, max: 2, step: 0.01, def: 0.95 },
    { group: 'Motion', key: 'swingTurn', label: 'Swing roll', type: 'range', min: -0.6, max: 0.6, step: 0.01, def: 0.18 },
    { group: 'Motion', key: 'swingYaw', label: 'Swing turn', type: 'range', min: -1.2, max: 1.2, step: 0.01, def: 0 },
    { group: 'Motion', key: 'swingLift', label: 'Swing lift', type: 'range', min: -1, max: 1, step: 0.01, def: 0 },
    { group: 'Look', key: 'deckShade', label: 'Deck shade', type: 'range', min: 0, max: 0.2, step: 0.005, def: 0.1 },
    { group: 'Look', key: 'deckBlur', label: 'Deck blur', type: 'range', min: 0, max: 1, step: 0.01, def: 0, off: true },
  ],
  camera: (P, E) => ({ eye: [0, 0, 2], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const n = E.n;
    const u = stepU(E.p, n, E.hold, E.ez);
    const r = wrap(i - u, n);
    const slot = (rr: number) => ({
      x: rr * E.w * 0.09 * P.spread,
      y: rr * E.h * 0.035 * P.spread,
      z: -rr * P.deckDepth,
      s: 1 - rr * P.shrink,
      b: 1 - rr * P.deckShade,
      rz: rr * P.fanAngle * 0.06,
      blur: rr * P.deckBlur * 0.15
    });
    if (r > n - 1) {
      const q = n - r;
      const s0 = slot(0);
      const s1 = slot(n - 1);
      const w = Math.sin(q * Math.PI);
      return {
        x: lerp(s0.x, s1.x, q) - w * E.w * P.swingX,
        y: lerp(s0.y, s1.y, q) + w * E.h * 0.5 * P.swingLift,
        z: lerp(s0.z, s1.z, q),
        s: lerp(s0.s, s1.s, q),
        rz: lerp(s0.rz, s1.rz, q) - w * P.swingTurn,
        ry: w * P.swingYaw,
        b: lerp(1, s1.b, q),
        blur: lerp(s0.blur, s1.blur, q),
        zBias: q < 0.5 ? 2 : 0
      };
    }
    return { ...slot(r), o: r < 4.5 ? 1 : clamp01(5.5 - r) };
  }
};

// 9. Zoom Blur
export const zoomBlurTemplate: AlignCanvasTemplateDef = {
  id: 'zoom-blur',
  name: 'Zoom Blur',
  cat: 'transitions',
  n: 7,
  set: 'photos',
  frame: '5:4',
  aspect: 0.8,
  step: true,
  cardH: 1.2,
  perCard: 1.5,
  desc: 'The current image rushes toward you and dissolves into the next.',
  style: { bg: { color: '#0d0d0f', type: 'radial', stops: ['#0c0c0e', '#22242b', '#000000', '#000000'] } },
  params: [
    { group: 'Layout', key: 'exitZoom', label: 'Exit zoom', type: 'range', min: 0, max: 3, step: 0.01, def: 0.7 },
    { group: 'Layout', key: 'entryZoom', label: 'Entry zoom', type: 'range', min: -0.5, max: 0.6, step: 0.01, def: 0.3 },
    { group: 'Motion', key: 'exitTwist', label: 'Exit twist', type: 'range', min: -1.5, max: 1.5, step: 0.01, def: 0 },
    { group: 'Motion', key: 'entryTwist', label: 'Entry twist', type: 'range', min: -1.5, max: 1.5, step: 0.01, def: 0 },
    { group: 'Motion', key: 'exitPush', label: 'Exit push', type: 'range', min: 0, max: 2, step: 0.01, def: 0, off: true },
    { group: 'Motion', key: 'exitFade', label: 'Exit fade', type: 'range', min: 0.6, max: 3, step: 0.01, def: 1.4 },
    { group: 'Motion', key: 'entryFade', label: 'Entry fade', type: 'range', min: 0.6, max: 3, step: 0.01, def: 1.2 },
    { group: 'Look', key: 'exitBlur', label: 'Exit blur', type: 'range', min: 0, max: 3, step: 0.01, def: 1.2 },
    { group: 'Look', key: 'entryBlur', label: 'Entry blur', type: 'range', min: 0, max: 2, step: 0.01, def: 1 },
  ],
  camera: (P, E) => ({ eye: [0, 0, 2], target: [0, 0, 0] }),
  layout: (i, P, E) => {
    const u = stepU(E.p, E.n, E.hold, E.ez);
    const r = wrap(i - u + 1, E.n) - 1;
    if (r <= 0) return {
      s: 1 - r * P.exitZoom, z: -r * P.exitPush,
      rz: -r * P.exitTwist,
      o: clamp01(1 + r * P.exitFade),
      blur: clamp01(-r * P.exitBlur),
      zBias: 1
    };
    return {
      s: 1 - r * P.entryZoom,
      rz: r * P.entryTwist,
      o: clamp01(1 - r * P.entryFade),
      blur: clamp01(r * P.entryBlur)
    };
  }
};

// Export all transition templates as AlignCanvasTemplate instances
export const flareDuo = new AlignCanvasTemplate(flareDuoTemplate);
export const prismSlider = new AlignCanvasTemplate(prismSliderTemplate);
export const portal = new AlignCanvasTemplate(portalTemplate);
export const slidePush = new AlignCanvasTemplate(slidePushTemplate);
export const cubeTurn = new AlignCanvasTemplate(cubeTurnTemplate);
export const foldFlip = new AlignCanvasTemplate(foldFlipTemplate);
export const riseUp = new AlignCanvasTemplate(riseUpTemplate);
export const swap = new AlignCanvasTemplate(swapTemplate);
export const zoomBlur = new AlignCanvasTemplate(zoomBlurTemplate);

export const transitionTemplates = [
  flareDuo, prismSlider, portal, slidePush, cubeTurn, foldFlip, riseUp, swap, zoomBlur
];