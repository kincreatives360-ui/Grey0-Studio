import { TAU, clamp01, sstep, smoother, wrap, mat4 } from '../../engine/math';
import type { Grey0Vector3 } from '../../engine/math';
import { ab, rel, lerp, M, T, RX, RY, RZ, frame3 } from '../kit';
import { cine, speedRamp, expoOut, wobble } from '../c3fx';
import type { Grey0Template } from '../types';
import { E, G, LIT, nP, params, range, seg, whole } from './proHelpers';

const PI = Math.PI;
const MBLUR = range('mblur', 'Motion blur', 0, 2, 1);
const MBLUR6 = range('mblur', 'Motion blur', 0, 2, 0.35);
const GLARE = range('glareS', 'Landing glare', 0, 1, 0.6);
const CREEP = range('creep', 'Camera push-in', 0, 1, 0.5);
const HOLD = range('restP', 'Hero hold', 0, 1, 0.5);

const FR = (e: any): [number, number] => {
  const fit = e.asp < 1.25 ? Math.pow(1.25 / e.asp, 0.8) : 1;
  return [fit * e.asp, fit];
};
const bump = (t: number) => Math.sin(PI * clamp01(t));
const bump2 = (t: number) => Math.pow(Math.sin(PI * clamp01(t)), 2);
const glideCos = (t: number) => {
  const c = clamp01(t);
  return 0.5 * (0.5 - 0.5 * Math.cos(PI * c)) + 0.5 * smoother(0, 1, c);
};
const softFlip = (t: number, ov: number) => {
  const c = clamp01(t);
  return smoother(0, 1, c) + ov * Math.sin(PI * smoother(0.4, 1, c)) * (1 - c) * 1.8;
};

// Spin Flick helpers
const win = (t: number, a: number, b: number) => clamp01((t - a) / Math.max(1e-4, b - a));
const bell = (q: number) => Math.sin(PI * clamp01(q));
function sett(t: number, wob = 1.5, damp = 5) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const b = TAU * wob * 0.5 + PI * 0.25;
  const x = (q: number) => 1 - Math.exp(-damp * q) * (Math.cos(b * q) + (damp / b) * Math.sin(b * q));
  return x(t) + (1 - x(1)) * smoother(0, 1, t);
}
const fitOf = (e: any) => (e.asp < 1.25 ? Math.pow(1.25 / e.asp, 0.8) : 1);
const heroH = (e: any, size: number, a = 0.8) => 2 * fitOf(e) * Math.min(size, (e.asp * 0.88) / a);
const camPush = (e: any, k: number, x = 0, y = 0) => ({
  eye: [x, y, e.D * k] as Grey0Vector3,
  target: [x * 0.6, y * 0.6, 0] as Grey0Vector3,
});
const heroAsp = (e: any) => (e.asp < 0.9 ? 0.7 : 0.8);

// Arc helpers (Crescent Column, Turntable, Swing Ride)
const beat = (e: any) => {
  const c = e.p * e.n;
  const k = Math.floor(c);
  return { k, f: c - k };
};
const fitK = (e: any) => (e.asp < 1.25 ? Math.pow(1.25 / e.asp, 0.8) : 1);
const camD = (e: any, vis: number) => (e.D * vis) / fitK(e);
const heroVis = (e: any, h: number, fh = 0.78) =>
  Math.max(h / 2 / fh, ((h * e.w) / e.h / 2 / 0.9) / e.asp);
const roll = (t: number, k = 1) => ({ glare: k * bump(t), glareP: lerp(-0.6, 1.8, clamp01(t)) });
const cross = (a: Grey0Vector3, b: Grey0Vector3): Grey0Vector3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const ovk = (t: number) => {
  const c = clamp01(t);
  return (Math.pow(c, 4) * Math.pow(1 - c, 2)) / 0.0219479;
};
const glide = (t: number, ov = 0) => smoother(0, 1, t) + ov * ovk(t);
const creepOf = (f: number, hP: number) => (f < hP ? smoother(0, hP, f) : 1 - smoother(hP, 1, f));

function arcAt(s: number, k: number) {
  if (Math.abs(k) < 1e-4) return { x: (k * s * s) / 2, y: s, a: -k * s };
  return { x: (1 - Math.cos(k * s)) / k, y: Math.sin(k * s) / k, a: -k * s };
}
function ttPhases(Grey0TemplateParameters: any) {
  const h = 0.24 + 0.18 * Grey0TemplateParameters.restP;
  return { h, down: h + 0.2, turn0: h + 0.08, turn1: 0.84, up0: 0.7, up1: 0.98 };
}
function srPhases(Grey0TemplateParameters: any) {
  const h1 = 0.16 + 0.14 * Grey0TemplateParameters.restP;
  return { h1, c1: 0.95 };
}
const SW = 0.57;
function ccBow(Grey0TemplateParameters: any, e: any, k: number, f: number, hP: number) {
  const n = e.n;
  const k0 = 0.22 + 0.55 * Grey0TemplateParameters.bowK;
  const sg = (j: number) => (Grey0TemplateParameters.bowMode === 'keep' ? 1 : wrap(j, n) % 2 ? -1 : 1);
  const lagT = 0.06 + 0.14 * Grey0TemplateParameters.lag;
  const t = clamp01((f - hP - lagT * (1 - hP)) / ((1 - hP) * (1 - lagT)));
  return k0 * lerp(sg(k), sg(k + 1), glide(t, 0.06 * Grey0TemplateParameters.whip));
}
function srEnv(f: number, ph: { h1: number; c1: number }, a = 0, b = 0) {
  return smoother(ph.h1, ph.h1 + 0.24, f - a) * (1 - smoother(0.6, 0.88, f - b));
}
const srTop = (Grey0TemplateParameters: any) => Grey0TemplateParameters.chainL;

// c5-twist helpers
const ss = (t: number) => smoother(0, 1, t);
const sine = (t: number) => (1 - Math.cos(PI * clamp01(t))) / 2;
const linger = (t: number, k: number) => speedRamp(sine(t), 0.45 * k);
const creepIn = (f: number, h1: number, o1: number) => smoother(0, h1, f) * (1 - smoother(h1, o1, f));
const face = (a: number) => a - PI * Math.round(a / PI);
const folded = (a: number) => Math.abs(Math.round(a / PI)) % 2 === 1;
const flipBack = (a: number) => (Math.cos(a) < 0 ? RY(PI) : RY(0));
const settle = (t: number) => (t > 0 && t < 1 ? 1 - 0.012 * bump2(t) : 1);
const shine = (g: number, amt: number) => ({ glare: amt * bump(g), glareP: lerp(-0.6, 1.8, clamp01(g)) });
const letGo = (t: number, bounce: number) => {
  const u = ss(t);
  return 1 - u - 0.75 * bounce * u * u * Math.sin(PI * u);
};
const fitF = (e: any) => (e.asp < 1.25 ? Math.pow(1.25 / e.asp, 0.8) : 1);
const lapImg = (s: number, c: number, n: number) => (Math.floor(s / c) + (s % c) * Math.ceil(n / 2)) % n;

function wrPh(Grey0TemplateParameters: any) {
  const h1 = 0.12 + 0.08 * Grey0TemplateParameters.restP;
  return { h1, o1: h1 + 0.17, w0: h1 + 0.15, w1: h1 + 0.39, r1: h1 + 0.6, c1: h1 + 0.76 };
}
function toPh(Grey0TemplateParameters: any) {
  const h1 = 0.13 + 0.09 * Grey0TemplateParameters.restP;
  return { h1, o1: h1 + 0.22, u0: h1 + 0.16, u1: h1 + 0.36, s1: h1 + 0.42, c1: 0.94 };
}
function swPh(Grey0TemplateParameters: any) {
  const h1 = 0.12 + 0.08 * Grey0TemplateParameters.restP;
  return { h1, o1: h1 + 0.18, s1: h1 + 0.5, c1: h1 + 0.76 };
}
function toOPh(Grey0TemplateParameters: any) {
  const h1 = 0.13 + 0.08 * Grey0TemplateParameters.restP;
  return { h1, o1: h1 + 0.24, s1: h1 + 0.46, c1: h1 + 0.72 };
}

function swGrid(Grey0TemplateParameters: any, e: any) {
  const n = e.N;
  const cols = Math.max(2, Math.min(n, Math.round(Math.sqrt(n * e.asp * 1.15))));
  const rows = Math.ceil(n / cols);
  const g = Grey0TemplateParameters.gapS;
  const VH = fitF(e);
  const VW = VH * e.asp;
  const sc = Math.min((2 * VW * 0.9) / (cols * e.w * (1 + g)), (2 * VH * 0.86) / (rows * e.h * (1 + g)));
  const px = e.w * sc * (1 + g);
  const py = e.h * sc * (1 + g);
  const cells: [number, number][] = [];
  for (let r = 0; r < rows; r++) {
    const inRow = r < rows - 1 ? cols : n - cols * (rows - 1);
    for (let c = 0; c < inRow; c++) cells.push([(c - (inRow - 1) / 2) * px, ((rows - 1) / 2 - r) * py]);
  }
  cells.sort((a, b) => Math.hypot(a[0], a[1] * 1.1) - Math.hypot(b[0], b[1] * 1.1) || a[0] - b[0] || b[1] - a[1]);
  const maxR = Math.hypot(cells[cells.length - 1][0], cells[cells.length - 1][1]) || 1;
  return { cells, sc, maxR };
}

const BASE_TWIST = {
  cat: 'twist' as const,
  isNew: true,
  pro: true,
  frame: '5:4' as const,
  style: LIT,
};

export const GREY0_TWIST_TEMPLATES: Grey0Template[] = [
  // 1. Hover Flip
  cine({
    ...BASE_TWIST,
    id: 'hover-flip',
    name: 'Hover Flip',
    n: 10,
    aspect: 0.8,
    cardH: 0.8,
    dur: 30,
    fov: 30,
    desc: 'The view glides slowly along a row of big photos after an unseen cursor; each one floats over to a new photo as it arrives.',
    params: params([
      G('Layout'),
      range('hfSize', 'Photo size', 0.55, 0.85, 0.76),
      range('hfGap', 'Gap', 0.04, 0.5, 0.16),
      range('hfCurve', 'Row curve', 0, 1, 0.5),
      seg('hfAxis', 'Flip axis', { y: 'Sideways', x: 'Over the top' }, 'y'),
      G('Motion'),
      range('hfRun', 'Glide time', 0.3, 0.7, 0.5),
      range('hfFlip', 'Flip time', 0.3, 0.8, 0.55),
      range('hfBounce', 'Drift past', 0, 1, 0.4),
      range('hfLift', 'Flip lift', 0, 1, 0.5),
      G('Look'),
      range('hfDim', 'Side shade', 0, 0.7, 0.35),
      range('hfGlint', 'Glint', 0, 1, 0.6),
      MBLUR,
    ]),
    fill: (_P, env) => ({ count: Math.max(2, Math.ceil(E(env).n / 2)) }),
    camera(_P, env) {
      const e = E(env);
      return { eye: [0.004 * wobble(e.p, 0.3, 2), 0.003 * wobble(e.p, 0.8, 2), e.D], target: [0, 0, 0] };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const N = e.count;
      const [fx, fy] = FR(e);
      const A = e.asp < 0.9 ? 0.7 : 0.8;
      const Hh = Math.min(p.hfSize * 2 * fy, ((e.asp < 1 ? 0.88 : 0.64) * 2 * fx) / A);
      const sH = Hh / e.h;
      const w = Hh * A;
      const pitch = w * (1 + p.hfGap);
      const K = 2 * N;
      const cc = e.p * K;
      const k = Math.floor(cc) % K;
      const f = cc - Math.floor(cc);
      const stop = (j: number) => {
        const jj = ((j % K) + K) % K;
        return jj < N ? jj : K - 1 - jj;
      };
      const RT = p.hfRun;
      const X = lerp(stop(k - 1), stop(k), glideCos(f / RT)) * pitch;
      const FT = p.hfFlip;
      const ov = 0.06 * p.hfBounce;
      const t1 = (cc - i - RT * 0.7) / FT;
      const t2 = (cc - (K - 1 - i) - RT * 0.7) / FT;
      const fl = softFlip(t1, ov) - softFlip(t2, ov);
      const th = PI * fl;
      const showB = Math.cos(th) < 0;
      const ang = showB ? th - PI : th;
      const dx = i * pitch - X;
      const nd = dx / pitch;
      const lift = p.hfLift * 0.25 * (bump2(t1) + bump2(t2));
      const z = -p.hfCurve * 0.22 * nd * nd + lift;
      const ry0 = Math.atan(p.hfCurve * 0.45 * nd) * 0.8;
      const ax = p.hfAxis === 'x';
      const gq = clamp01(((t2 > 0 ? t2 : t1) - 0.45) / 0.8);
      return {
        x: dx,
        z,
        ry: ry0 + (ax ? 0 : ang),
        rx: ax ? ang : 0,
        s: sH,
        aspect: A,
        b: 1 - p.hfDim * Math.min(1, ab(nd)) - 0.2 * Math.abs(Math.sin(th)),
        glare: p.hfGlint * bump2(gq),
        glareP: lerp(-0.5, 1.9, gq),
        o: 1 - smoother(1.6, 2.4, (ab(nd) * pitch) / Math.max(fx, 0.5)),
        zBias: lift * 4 - ab(nd),
        img: showB ? (i + N) % e.n : i,
      };
    },
  }),

  // 2. Spin Flick
  cine({
    ...BASE_TWIST,
    id: 'spin-flick',
    name: 'Spin Flick',
    n: 8,
    aspect: 0.8,
    cardH: 1,
    step: true,
    perCard: 2.8,
    resBoost: 1.3,
    fov: 30,
    desc: 'A finger flicks the photo into a fast spin that flashes through photos like a flip book, slows and lands on the next one.',
    params: params([
      G('Layout'),
      range('heroSize', 'Size', 0.6, 0.9, 0.8),
      seg('axis', 'Spin axis', { v: 'Vertical', h: 'Horizontal', mix: 'Alternate' }, 'mix'),
      G('Motion'),
      range('turns', 'Turns', 1, 6, 3, 1),
      range('windup', 'Finger press', 0, 1, 0.6),
      range('friction', 'Friction', 2, 6, 3.6, 0.1),
      range('throwSide', 'Throw', 0, 1, 0.5),
      range('settleWob', 'Landing wobble', 0, 1, 0.5),
      range('heroHold', 'Hero hold', 0, 1, 0.5),
      G('Look'),
      seg('flipBook', 'Spin photos', { on: 'Flip book', off: 'Two photos' }, 'on'),
      range('glint', 'Light sweep', 0, 1, 0.8),
      MBLUR,
    ]),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const u = e.p * e.n;
      const fr = u - Math.floor(u);
      const h1 = 0.12 + 0.2 * p.heroHold;
      const push = fr < h1 ? smoother(0, 1, fr / h1) : 1 - smoother(h1, h1 + 0.12, fr);
      return camPush(e, 1 - 0.05 * push, 0.005 * wobble(e.p, 0.5, 3), 0.004 * wobble(e.p, 0.1, 3));
    },
    layout(i, Grey0TemplateParameters, env) {
      if (i > 0) return { o: 0 };
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const u = e.p * n;
      const j = Math.floor(u);
      const fr = u - j;
      const h1 = 0.12 + 0.2 * p.heroHold;
      const A = heroAsp(e);
      const H = 2 * Math.round(p.turns) + 1;
      const total = H * PI;
      const dirS = j % 2 ? -1 : 1;
      const hAx = p.axis === 'h' || (p.axis === 'mix' && j % 2);
      const press = p.windup * 0.3 * Math.pow(Math.sin((PI / 2) * win(fr, h1, h1 + 0.1)), 2) * (1 - expoOut(win(fr, h1 + 0.13, h1 + 0.17)));
      const s0 = h1 + 0.14;
      const sp = win(fr, s0, 0.94);
      const decay = (1 - Math.exp(-p.friction * sp)) / (1 - Math.exp(-p.friction));
      const phi =
        sp <= 0
          ? 0
          : sp >= 1
            ? 1
            : (1 - 0.02 * p.settleWob) * decay + 0.02 * p.settleWob * sett(win(sp, 0.6, 1), 1.4, 4.5);
      const th = phi * total;
      const half = Math.min(H, Math.round(th / PI));
      const ang = dirS * (th - half * PI) - dirS * press;
      const img = half === 0 ? j : half >= H ? j + 1 : p.flipBook !== 'off' ? j + 1 + half : half % 2 ? j + 1 : j;
      const cv = Math.cos(ang);
      if (cv < 0.03) return { o: 0 };
      const Hh = heroH(e, p.heroSize, A);
      const push = Math.pow(bell(sp), 0.7) * (fr > s0 ? 1 : 0);
      const x = p.throwSide * 0.15 * dirS * push * (hAx ? 0 : 1);
      const y = p.throwSide * 0.12 * push * (hAx ? dirS : 0) + 0.06 * push;
      const z = -0.6 * push - 0.06 * press;
      const wob = 0.08 * push * Math.sin(TAU * 1.5 * sp);
      const rx = hAx ? ang : wob;
      const ry = hAx ? wob : ang;
      const land = win(fr, 0.9, 1);
      return {
        x,
        y,
        z,
        rx,
        ry,
        s: Hh / e.h,
        aspect: A,
        o: clamp01(cv * 10),
        img: wrap(img, n),
        glare: p.glint * (Math.pow(Math.sin(ang), 2) * push * 0.7 + (fr < h1 ? bell(0.5 + (0.5 * fr) / h1) : bell(land * 0.5))),
        glareP: fr < h1 ? lerp(0.4, 1.8, fr / h1) : fr > 0.9 ? lerp(-0.6, 0.4, land) : 0.5 - Math.sin(ang) * 1.4,
      };
    },
  }),

  // 3. Crescent Column
  cine({
    ...BASE_TWIST,
    id: 'crescent-column',
    name: 'Crescent Column',
    n: 10,
    aspect: 0.8,
    cardH: 1.22,
    step: true,
    perCard: 3.6,
    fov: 30,
    desc: 'A tall column of photos bowed into a crescent slithers up, its bow snapping from side to side.',
    params: params([
      G('Layout'),
      range('bowK', 'Bow', 0, 1, 0.55),
      range('colGap', 'Gap', 0, 0.4, 0.06),
      range('sideS', 'Neighbour size', 0.55, 1, 0.72),
      range('arcDepth', 'Arc depth', 0, 1, 0.5),
      G('Motion'),
      seg('bowMode', 'Bow', { flip: 'Sways side to side', keep: 'Stays on one side' }, 'flip'),
      range('whip', 'Settle', 0, 1, 0.5),
      range('lag', 'Follow-through', 0, 1, 0.5),
      range('restP', 'Hold', 0, 1, 0.5),
      G('Look'),
      CREEP,
      GLARE,
      MBLUR6,
    ]),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const { k, f } = beat(e);
      const hP = 0.3 + 0.26 * p.restP;
      const kap = ccBow(p, e, k, f, hP);
      const t = clamp01((f - hP) / (1 - hP));
      const away = bump2(t) * 0.08;
      const vis =
        heroVis(e, e.h, 0.58) *
        Math.max(1, Math.pow(e.asp / 1.25, 0.6)) *
        (1 + away - 0.04 * p.creep * creepOf(f, hP));
      return {
        eye: [((-0.5 * p.arcDepth * kap) / Math.max(0.05, 0.22 + 0.55 * p.bowK)) * 0.5, 0.05, camD(e, vis)],
        target: [0, 0, 0],
      };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const { k, f } = beat(e);
      const hP = 0.3 + 0.26 * p.restP;
      const t = clamp01((f - hP) / (1 - hP));
      const mv = glide(t, 0.05 * p.whip);
      const u = k + mv;
      const r = rel(i, u, n);
      const ar = Math.abs(r);
      const h = e.h;
      const sS = p.sideS;
      const gp = p.colGap * h;
      const kap = ccBow(p, e, k, f, hP);
      const e1 = sstep(0, 1, ar);
      const s1 = ar * (h * sS + gp) + (e1 * h * (1 - sS)) / 2;
      const a = arcAt(Math.sign(r) * s1, kap);
      const sc = lerp(1, sS, smoother(0, 1, ar)) * (1 - (0.06 * Math.pow(Math.max(0, ar - 1), 2)) / (1 + Math.max(0, ar - 1)));
      const z = -p.arcDepth * 1.1 * Math.abs(a.x);
      const ry = -p.arcDepth * 0.55 * Math.atan(a.x);
      const rg = ar < 0.5 && f < hP ? roll((f / hP) * 1.3, p.glareS) : {};
      return {
        m: M(T(a.x, a.y, z), RY(ry), RZ(a.a)),
        s: sc,
        o: clamp01((n / 2 - ar) * 1.5) * clamp01((2 - Math.abs(a.a)) * 2.5),
        b: 1 - 0.08 * Math.min(1, ar),
        zBias: -ar * 0.1,
        ...rg,
      };
    },
  }),

  // 4. Turntable
  cine({
    ...BASE_TWIST,
    id: 'turntable',
    name: 'Turntable',
    n: 12,
    aspect: 0.8,
    cardH: 0.86,
    step: true,
    perCard: 4.2,
    fov: 34,
    desc: 'Photos lie round a huge turning table; each one swings to the front and stands up to face you.',
    params: params([
      G('Layout'),
      range('ringR', 'Table size', 0.75, 1.3, 1, 0.01, { unit: '×' }),
      range('heroS', 'Standing size', 1.2, 2, 1.6, 0.01, { unit: '×' }),
      range('camH', 'Camera height', 0, 1, 0.6),
      G('Motion'),
      range('standK', 'Stand-up settle', 0, 1, 0.6),
      range('restP', 'Hold', 0, 1, 0.5),
      G('Look'),
      CREEP,
      GLARE,
      MBLUR6,
    ]),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const { f } = beat(e);
      const ph = ttPhases(p);
      const hh = e.h * p.heroS;
      const yF = -hh * 0.52;
      const bt = bump2(clamp01((f - ph.h) / (ph.up1 - 0.02 - ph.h)));
      const vis = heroVis(e, hh, 0.74) * (1 + 0.22 * bt - 0.04 * p.creep * creepOf(f, ph.h));
      const el = 0.2 + 0.22 * p.camH + 0.3 * bt;
      const d = camD(e, vis);
      const sw = 0.1 * bump2(clamp01((f - ph.turn0) / (ph.turn1 - ph.turn0)));
      return {
        eye: [sw, yF + hh * 0.5 + d * Math.sin(el), d * Math.cos(el)],
        target: [0, yF + hh * 0.5 - 0.04, -0.15],
      };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const { k, f } = beat(e);
      const ph = ttPhases(p);
      const hh = e.h * p.heroS;
      const yF = -hh * 0.52;
      const Rr = 1.85 * p.ringR * Math.max(1, Math.pow(e.asp / 1.25, 0.4));
      const d = TAU / n;
      const tt = clamp01((f - ph.turn0) / (ph.turn1 - ph.turn0));
      const turn = smoother(0, 1, tt);
      const s0 = wrap(i - k, n);
      const phi = (s0 - turn) * d;
      const hn = e.h;
      let al = -PI / 2;
      let sc = 1;
      let rg: Record<string, any> = {};
      const lean = -0.16;
      if (s0 === 0 && f < ph.down) {
        const t = clamp01((f - ph.h) / (ph.down - ph.h));
        const ex = smoother(0, 1, t);
        al = lerp(lean, -PI / 2, ex);
        sc = lerp(p.heroS, 1, smoother(0, 1, t));
        if (f < ph.h) rg = roll((f / ph.h) * 1.3, p.glareS);
      }
      if (s0 === 1 && f > ph.up0) {
        const t = clamp01((f - ph.up0) / (ph.up1 - ph.up0));
        const ex = glide(t, 0.08 * p.standK);
        al = lerp(-PI / 2, lean, ex);
        sc = lerp(1, p.heroS, Math.min(1, ex));
      }
      const piv = Rr + hn * 0.5;
      const px = piv * Math.sin(phi);
      const pz = -Rr + piv * Math.cos(phi);
      return {
        m: M(T(px, yF, pz), RY(phi), RX(al), T(0, (hn * sc) / 2, 0)),
        s: sc,
        b: al > -1.2 ? 1 : 0.94,
        zBias: al > -1.4 ? 2 : 0,
        ...rg,
      };
    },
  }),

  // 5. Swing Ride
  cine({
    ...BASE_TWIST,
    id: 'swing-ride',
    name: 'Swing Ride',
    n: 10,
    aspect: 0.8,
    cardH: 0.6,
    step: true,
    perCard: 5.4,
    fov: 32,
    desc: 'Photos on chains swing out into a whirling, tilting ring and gather back with a new hero in front.',
    params: params([
      G('Layout'),
      range('flare', 'Swing out', 0.4, 1.1, 0.85),
      range('chainL', 'Chain length', 0.8, 1.4, 1.1),
      range('heroS', 'Hero size', 1.5, 2.3, 2, 0.01, { unit: '×' }),
      G('Motion'),
      range('turnsS', 'Turns', 1, 3, 1, 1, { unit: ' turns' }),
      range('tiltK', 'Canopy tilt', 0, 1, 0.5),
      range('stagger', 'Stagger', 0, 1, 0.5),
      range('restP', 'Hold', 0, 1, 0.5),
      G('Look'),
      range('lookUp', 'Look up', 0, 1, 0.6),
      GLARE,
      MBLUR6,
    ]),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const { f } = beat(e);
      const ph = srPhases(p);
      const w = srEnv(f, ph);
      const vH = heroVis(e, e.h * p.heroS, 0.76);
      const r = 0.45 + p.chainL * Math.sin(p.flare);
      const vF = Math.max(0.95 + 0.25 * p.chainL, ((r + e.h * 0.5) / e.asp) * 0.95);
      const vis = lerp(vH, vF, w);
      const ty = lerp(0, srTop(p) - p.chainL * Math.cos(p.flare) - 0.05, w);
      return {
        eye: [0.15 * w * Math.sin(TAU * f), ty - 1.3 * p.lookUp * w + 0.03, camD(e, vis)],
        target: [0, ty, 0],
      };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const { k, f } = beat(e);
      const ph = srPhases(p);
      const s0 = wrap(i - k, n);
      const sN = wrap(s0 - 1, n);
      const d = TAU / n;
      const u = clamp01((f - ph.h1) / (ph.c1 - ph.h1));
      const turns = Math.round(p.turnsS);
      const spinC = (q: number) =>
        q * q * q * (q * (q * 6 - 15) + 10) * 0.55 + (q - Math.sin(TAU * q) / TAU) * 0.45;
      const Th = -(turns * TAU + d) * spinC(u);
      const th = s0 * d + Th;
      const st = Math.min(0.015 * p.stagger, Math.max(0, SW - ph.h1 - 0.25) / Math.max(1, n - 1));
      const env2 = srEnv(f, ph, s0 * st, (n - 1 - sN) * st);
      const be = p.flare * env2;
      const rc = 0.45 * env2;
      const L = p.chainL;
      const yT = srTop(p);
      const dir: Grey0Vector3 = [Math.sin(be) * Math.sin(th), -Math.cos(be), Math.sin(be) * Math.cos(th)];
      const pt: Grey0Vector3 = [rc * Math.sin(th) + L * dir[0], L * dir[1], rc * Math.cos(th) + L * dir[2]];
      const tilt = p.tiltK * 0.32 * env2 * env2;
      const psi = TAU * u * 2;
      const Rt = M(RY(psi), RX(tilt), RY(-psi));
      const pw = mat4.transform(Rt, pt[0], pt[1], pt[2]);
      const upw = mat4.transform(Rt, -dir[0], -dir[1], -dir[2]);
      const rank = f < SW ? s0 : sN;
      const zs = -(1 - env2) * rank * 0.035;
      const X = cross([upw[0], upw[1], upw[2]], [0, 0, 1]);
      const heroK = rank === 0 ? 1 - smoother(0, 0.55, env2) : 0;
      const sc = lerp(1, p.heroS, heroK);
      const wS = clamp01((f - 0.76) / 0.24);
      const sway = (1 - env2) * 0.035 * Math.sin(TAU * wS) * smoother(0, 0.25, wS) * (1 - wS) * (1 - wS);
      const m = frame3(pw[0], yT + pw[1], pw[2] + zs, X, [0, 0, 1]);
      const rg = rank === 0 && f < ph.h1 ? roll((f / ph.h1) * 1.3, p.glareS) : {};
      return { m: M(m, RZ(sway)), s: sc, zBias: rank === 0 && env2 < 0.3 ? 3 : 0, b: lerp(1, 0.95, env2), ...rg };
    },
  }),

  // 6. Wring
  cine({
    ...BASE_TWIST,
    id: 'wring',
    name: 'Wring',
    n: 9,
    aspect: 1.25,
    cardH: 1.34,
    step: true,
    perCard: 6.2,
    fov: 30,
    desc: 'The hero opens into a tall column of photos that is wrung like a towel, then spins loose onto the next photo.',
    params: params([
      G('Layout'),
      range('colS', 'Column photo size', 0.3, 0.56, 0.46),
      range('gapW', 'Gap', 0, 0.3, 0.07),
      range('coil', 'Coil', 0, 1, 0.5),
      G('Motion'),
      range('turnsW', 'Wring', 0.3, 1.8, 1.1, 0.05, { unit: ' turns' }),
      range('springW', 'Spin-out swing', 0, 1, 0.5),
      range('stagger', 'Stagger', 0, 1, 0.5),
      HOLD,
      G('Look'),
      CREEP,
      range('orbitW', 'Camera arc', 0, 1, 0.5),
      GLARE,
      MBLUR6,
    ]),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const { f } = beat(e);
      const ph = wrPh(p);
      const open = smoother(ph.h1, ph.o1, f) * (1 - smoother(ph.r1, ph.c1, f));
      const push = creepIn(f, ph.h1, ph.o1);
      const d = e.D * (1 + 0.26 * open) * (1 - 0.05 * p.creep * push);
      const az = p.orbitW * 0.42 * open * -Math.cos(PI * sine(win(f, ph.h1 + 0.05, ph.r1)));
      return { eye: [d * Math.sin(az), 0.05 + 0.12 * open, d * Math.cos(az)], target: [0, 0, 0] };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const { k, f } = beat(e);
      const ph = wrPh(p);
      const hN = Math.max(1, Math.floor(n / 2));
      const q = wrap(i - k + Math.floor(n / 2), n) - Math.floor(n / 2);
      const sc = p.colS;
      const pitch = e.h * sc * (1 + p.gapW);
      const Ymax = hN * pitch;
      const st = Math.min(0.004 + 0.01 * p.stagger, 0.05 / hN);
      const g = Math.min(ss(win(f, ph.h1, ph.h1 + 0.12)), 1 - ss(win(f, ph.c1 - 0.12, ph.c1)));
      const slide = ss(win(f, ph.w1, ph.r1));
      const qe = q - slide;
      const a = Math.min(hN, Math.abs(qe));
      const tO = win(f, ph.h1 + 0.04 + Math.abs(q) * st, ph.o1 - (hN - Math.abs(q)) * st * 0.3);
      const c0 = ph.r1 + (hN - a) * st;
      const tC = win(f, c0, c0 + 0.14 - hN * st);
      const r = Math.min(ss(tO), 1 - ss(tC));
      const tW = win(f, ph.w0, ph.w1);
      const amp = f < ph.w1 ? ss(tW) : letGo(win(f, ph.w1, ph.r1), p.springW);
      const W = p.turnsW * TAU * amp;
      const psi = clamp01(Math.abs(amp));
      const raw = (W * qe * pitch) / Ymax;
      const cA = 0.1 * p.coil * psi * r;
      const hero = f < (ph.w1 + ph.r1) / 2 ? q === 0 : q === 1;
      let s = lerp(hero ? 1 : 0.985, sc, g);
      let glare = 0;
      let glareP = 0;
      if (hero && f > ph.c1) s *= settle(win(f, ph.c1, 1));
      if (q === 0 && f < ph.h1) ({ glare, glareP } = shine((f / ph.h1) * 1.3, p.glareS));
      return {
        x: cA * Math.sin(raw),
        y: qe * pitch * r * (1 - 0.07 * psi),
        z: cA * (Math.cos(raw) - 1) - a * 0.004 * (1 - r),
        ry: face(raw),
        s,
        zBias: hero ? 1 : -a * 0.01,
        glare,
        glareP,
      };
    },
  }),

  // 7. Twist Ticker
  cine({
    ...BASE_TWIST,
    id: 'twist-ticker',
    name: 'Twist Ticker',
    n: 8,
    aspect: 0.8,
    cardH: 1.3,
    step: true,
    perCard: 3.8,
    fov: 30,
    desc: 'A row of photos runs through a twisted ribbon, each one rolling about the row and squaring up at the centre.',
    params: params([
      G('Layout'),
      range('gapT', 'Gap', 0, 0.4, 0.08),
      range('arcT', 'Depth arc', 0, 1, 0.4),
      range('slant', 'Slant', -0.4, 0.4, 0),
      G('Motion'),
      range('twistT', 'Twist', 0.2, 1.3, 0.8),
      range('windT', 'Wind-up in move', 0, 1.5, 0.8),
      range('restT', 'Hold', 0, 1, 0.5),
      seg('rollT', 'Roll', { fwd: 'Top toward you', back: 'Top away' }, 'fwd'),
      G('Look'),
      range('dimT', 'Side shade', 0, 0.5, 0.15),
      CREEP,
      GLARE,
      MBLUR6,
    ]),
    fill(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const pitch = e.w * (1 + p.gapT);
      const c = Math.max(1, Math.ceil(((2 * e.vx * 1.15) / pitch + 4) / e.n));
      return { m: e.n * c, cc: c, count: e.n * c };
    },
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const { f } = beat(e);
      const h1 = 0.3 + 0.25 * p.restT;
      const t = win(f, h1, 1);
      const push = f < h1 ? smoother(0, h1, f) : 1 - ss(win(t, 0, 0.5));
      const d = e.D * (1 - 0.05 * p.creep * push) * (1 + 0.05 * bump2(t));
      const lead = 0.18 * bump2(t);
      return { eye: [lead, 0.04, d], target: [lead * 0.35, 0, 0] };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const { k, f } = beat(e);
      const m = e.m;
      const c = e.cc || 1;
      const h1 = 0.3 + 0.25 * p.restT;
      const t = win(f, h1, 1);
      const mv = ss(t);
      const U = (k + mv) * c;
      const r = wrap(i - U + m / 2, m) - m / 2;
      const pitch = e.w * (1 + p.gapT);
      const tau = p.twistT * (1 + p.windT * bump2(t)) * (p.rollT === 'back' ? -1 : 1);
      const x = r * pitch;
      const z = -p.arcT * 0.12 * r * r;
      let glare = 0;
      let glareP = 0;
      if (Math.abs(r) < 0.5 && f < h1) ({ glare, glareP } = shine(win(f, 0, h1 * 0.8), p.glareS));
      return {
        m: M(RZ(-p.slant), T(x, 0, z), RX(face(tau * r))),
        img: lapImg(i, c, e.n),
        b: 1 - p.dimT * Math.min(1, Math.abs(r) / 2.5),
        zBias: -Math.abs(r) * 0.01,
        glare,
        glareP,
      };
    },
  }),

  // 8. Torsion
  cine({
    ...BASE_TWIST,
    id: 'torsion',
    name: 'Torsion',
    n: 8,
    aspect: 0.8,
    cardH: 1.4,
    step: true,
    perCard: 5.6,
    fov: 30,
    desc: 'The deck stretches into a spring that twists into a spiral, the front photo unscrews toward you, and the spring unwinds.',
    params: params([
      G('Layout'),
      range('stretch', 'Spring length', 0.2, 0.6, 0.4),
      range('view', 'Side view', 0, 1, 0.6),
      seg('dirT', 'Twist', { cw: 'Clockwise', ccw: 'Counter-clockwise' }, 'cw'),
      G('Motion'),
      range('twistA', 'Twist', 0.3, 1.4, 1),
      range('lagT', 'Ripple lag', 0, 1, 0.5),
      range('bounceT', 'Unwind swing', 0, 1, 0.5),
      HOLD,
      G('Look'),
      range('depthDim', 'Depth shade', 0, 0.6, 0.3),
      CREEP,
      GLARE,
      MBLUR6,
    ]),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const { f } = beat(e);
      const ph = toPh(p);
      const n = e.n;
      const open = Math.min(smoother(ph.h1, ph.o1, f), 1 - smoother(ph.s1 + 0.04, ph.c1, f));
      const push = creepIn(f, ph.h1, ph.o1);
      const az = (p.dirT === 'ccw' ? -1 : 1) * p.view * 0.62 * open;
      const el = 0.2 * open + 0.03;
      const d = e.D * (1 + 0.3 * open) * (1 - 0.05 * p.creep * push);
      const tz = -(n - 1) * p.stretch * 0.42 * open;
      return {
        eye: [d * Math.cos(el) * Math.sin(az), d * Math.sin(el), tz + d * Math.cos(el) * Math.cos(az)],
        target: [0, 0, tz],
      };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const { k, f } = beat(e);
      const ph = toPh(p);
      const q = wrap(i - k, n);
      const sg = p.dirT === 'ccw' ? -1 : 1;
      const ST = Math.min(ss(win(f, ph.h1, ph.o1)), 1 - ss(win(f, ph.s1 + 0.04, ph.c1)));
      const sp = lerp(0.03, p.stretch, ST);
      const sh = ss(win(f, ph.u0, ph.u1));
      const lag = Math.min(0.006 + 0.012 * p.lagT, 0.085 / Math.max(1, n - 1));
      const theta = (fx: number) =>
        fx < ph.s1
          ? p.twistA * (ss(win(fx, ph.h1 + 0.02, ph.o1 + 0.04)) + 0.06 * smoother(ph.o1 + 0.04, ph.s1, fx))
          : p.twistA * 1.06 * letGo(win(fx, ph.s1, ph.c1 - 0.04), p.bounceT);
      let qv: number;
      let o = 1;
      let flyV = 0;
      if (q === 0) {
        if (sh < 0.78) {
          qv = 0;
          flyV = sh / 0.78;
        } else {
          qv = n - 1;
          o = smoother(0.78, 1, sh);
        }
      } else {
        qv = q - sh;
      }
      const depth = n > 1 ? qv / (n - 1) : 0;
      let rz = sg * theta(f - qv * lag) * Math.pow(depth, 0.85);
      let z = -qv * sp;
      let x = 0;
      let y = 0;
      if (flyV > 0) {
        const ex = flyV * flyV;
        rz = sg * (PI * 0.85 * smoother(0, 1, flyV));
        z += ex * 3.2;
        x = -sg * 0.5 * ex;
        y = 0.15 * ex;
        o = 1 - smoother(0.55, 1, flyV);
      }
      const hero = f < ph.u1 ? q === 0 : q === 1;
      let s = 1;
      let glare = 0;
      let glareP = 0;
      if (q === 1 && f > ph.c1) s = settle(win(f, ph.c1, 1));
      if (q === 0 && f < ph.h1) ({ glare, glareP } = shine((f / ph.h1) * 1.3, p.glareS));
      return {
        x,
        y,
        z,
        rz,
        s,
        o,
        b: 1 - p.depthDim * depth * ST,
        zBias: (hero ? 0.3 : 0) - qv * 0.02 + flyV * 2,
        glare,
        glareP,
      };
    },
  }),

  // 9. Swirl
  cine({
    ...BASE_TWIST,
    id: 'swirl',
    name: 'Swirl',
    n: 12,
    aspect: 0.8,
    cardH: 1.4,
    step: true,
    perCard: 6,
    fov: 30,
    desc: 'The deck bursts into a wall of photos, a whirlpool stirs it into a spiral funnel, and it drains back onto a new photo.',
    fill: (_P, env) => {
      const e = E(env);
      const N = e.n * Math.max(1, Math.ceil(24 / e.n));
      return { N, count: N };
    },
    params: params([
      G('Layout'),
      range('gapS', 'Gap', 0, 0.3, 0.08),
      range('funnel', 'Funnel depth', 0, 1, 0.55),
      seg('dirS', 'Stir', { cw: 'Clockwise', ccw: 'Counter-clockwise' }, 'ccw'),
      G('Motion'),
      range('stir', 'Stir', 0.5, 5, 3.2),
      range('reach', 'Reach', 0.4, 1.2, 0.75),
      range('leanS', 'Lean with flow', 0, 1, 0.45),
      range('stagger', 'Stagger', 0, 1, 0.5),
      HOLD,
      G('Look'),
      range('camEl', 'Look down', 0, 0.6, 0.32),
      CREEP,
      GLARE,
      MBLUR6,
    ]),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const { f } = beat(e);
      const ph = swPh(p);
      const open = smoother(ph.h1, ph.o1, f) * (1 - smoother(ph.s1, ph.c1, f));
      const stirE = smoother(ph.o1 - 0.02, ph.o1 + 0.14, f) * (1 - smoother(ph.s1 - 0.04, ph.s1 + 0.14, f));
      const push = creepIn(f, ph.h1, ph.o1);
      const d = e.D * (1 + 0.06 * open) * (1 - 0.05 * p.creep * push);
      const el = p.camEl * stirE;
      const az = 0.05 * stirE * Math.sin(PI * sine(win(f, ph.o1, ph.s1)));
      return {
        eye: [d * Math.cos(el) * Math.sin(az), d * Math.sin(el), d * Math.cos(el) * Math.cos(az)],
        target: [0, -0.1 * stirE, -0.15 * stirE * p.funnel],
      };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.N;
      const { k, f } = beat(e);
      const ph = swPh(p);
      const q = wrap(i - k, n);
      const { cells, sc, maxR } = swGrid(p, e);
      const sg = p.dirS === 'cw' ? -1 : 1;
      const cell = cells[Math.min(q, cells.length - 1)];
      const rr = Math.hypot(cell[0], cell[1]);
      const st = ((0.002 + 0.006 * p.stagger) * 12) / n;
      const g = Math.min(ss(win(f, ph.h1, ph.h1 + 0.11)), 1 - ss(win(f, ph.c1 - 0.1, ph.c1)));
      const tB = win(f, ph.h1 + 0.02 + q * st * 0.6, ph.o1 + q * st * 0.4);
      const rB = ss(tB);
      const ord = q === 1 ? n : q;
      const d0 = ph.s1 + ord * st * 1.4;
      const tD = win(f, d0, d0 + 0.16 - n * st * 0.5);
      const rd = 1 - ss(tD);
      const spread = Math.min(rB, rd);
      const sigma = maxR * p.reach * 0.62 + 0.15;
      const fall = Math.exp(-(rr * rr) / (sigma * sigma));
      const A = p.stir * linger(win(f, ph.o1 - 0.04, ph.s1 + 0.06), 0.5);
      const th = sg * (A * fall + (1 - rB) * -0.6 + p.stir * 0.7 * (1 - rd));
      const c = Math.cos(th);
      const s0 = Math.sin(th);
      const x = (cell[0] * c - cell[1] * s0) * spread;
      const y = (cell[0] * s0 + cell[1] * c) * spread;
      const z = -p.funnel * 0.9 * (A / p.stir) * fall * spread - 0.004 * q * (1 - spread);
      const hero = f < ph.s1 ? q === 0 : q === 1;
      let s = lerp(1, sc, g);
      let glare = 0;
      let glareP = 0;
      if (q === 1 && f > ph.c1) s *= settle(win(f, ph.c1, 1));
      if (q === 0 && f < ph.h1) ({ glare, glareP } = shine((f / ph.h1) * 1.3, p.glareS));
      return {
        x,
        y,
        z,
        img: i % e.n,
        rz: p.leanS * 0.7 * Math.tanh(th / 1.4) * spread,
        s,
        zBias: (spread < 0.02 ? (hero ? 1 : 0) : 0) + (f > ph.s1 ? ((ord * 0.25 * 12) / n) : 0),
        glare,
        glareP,
      };
    },
  }),

  // 10. Pirouette
  cine({
    ...BASE_TWIST,
    id: 'pirouette',
    name: 'Pirouette',
    n: 9,
    aspect: 0.8,
    cardH: 1.38,
    step: true,
    perCard: 5.6,
    fov: 30,
    desc: 'The hero spins like a dancer while a skirt of photos flares out round it, and stops on a new photo.',
    params: params([
      G('Layout'),
      range('skirtS', 'Skirt photo size', 0.25, 0.45, 0.34),
      range('waistR', 'Waist', 0.5, 1.1, 0.78),
      range('waistY', 'Waist height', -0.4, 0.2, -0.08),
      G('Motion'),
      whole('turnsP', 'Turns', 1, 5, 2),
      range('flare', 'Flare', 0, 1, 0.75),
      range('slowP', 'Linger', 0, 1, 0.5),
      HOLD,
      G('Look'),
      range('camEl', 'View height', 0, 0.5, 0.24),
      CREEP,
      GLARE,
      MBLUR6,
    ]),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const { f } = beat(e);
      const h1 = 0.13 + 0.08 * p.restP;
      const c1 = 0.9;
      const oS = smoother(h1, h1 + 0.16, f) * (1 - smoother(c1 - 0.16, c1, f));
      const push = creepIn(f, h1, h1 + 0.16);
      const d = e.D * (1 + 0.32 * oS) * (1 - 0.05 * p.creep * push);
      const el = p.camEl * oS + 0.03;
      return { eye: [0, d * Math.sin(el) - 0.12 * oS, d * Math.cos(el)], target: [0, -0.12 * oS, 0] };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const { k, f } = beat(e);
      const h1 = 0.13 + 0.08 * p.restP;
      const c1 = 0.9;
      const N = Math.round(p.turnsP);
      const spinAt = (fx: number) => TAU * N * linger(win(fx, h1 + 0.02, c1), p.slowP);
      const th = spinAt(f);
      const om = Math.abs(spinAt(f + 0.003) - spinAt(f - 0.003)) / 0.006 / (TAU * N * 2.2);
      const oS = Math.min(ss(win(f, h1 + 0.01, h1 + 0.17)), 1 - ss(win(f, c1 - 0.16, c1 - 0.01)));
      if (i === n - 1) {
        let glare = 0;
        let glareP = 0;
        if (f < h1) ({ glare, glareP } = shine((f / h1) * 1.3, p.glareS));
        return {
          x: 0,
          y: 0.05 * oS,
          z: 0,
          ry: face(th),
          img: (th > TAU * N - PI / 2 ? k + 1 : k) % n,
          s: f > c1 ? settle(win(f, c1, 1)) : 1,
          zBias: 0.2,
          glare,
          glareP,
        };
      }
      const K = Math.max(1, n - 1);
      const a = spinAt(f - 0.012) * 0.97 + (i * TAU) / K;
      const hs = e.h * p.skirtS;
      const beta = oS * (0.1 + 0.9 * smoother(0.12, 0.8, om)) * p.flare * 1.3;
      const R0 = p.waistR * oS;
      const el = p.camEl * oS + 0.03;
      const nz = Math.sin(beta) * Math.sin(el) + Math.cos(a) * Math.cos(beta) * Math.cos(el);
      return {
        m: M(
          T(R0 * Math.sin(a), p.waistY + 0.05 * oS, R0 * Math.cos(a) - 0.07 * (1 - oS)),
          RY(a),
          RX(-beta),
          T(0, -hs / 2, 0),
          nz < 0 ? RY(PI) : RY(0),
        ),
        s: lerp(((0.9 * p.skirtS) / 0.34) * 0.34, p.skirtS, oS),
        img: (k + 1 + i) % n,
        b: 1 - 0.1 * (1 - Math.cos(a)) * oS,
      };
    },
  }),

  // 11. Unravel
  cine({
    ...BASE_TWIST,
    id: 'unravel',
    name: 'Unravel',
    n: 9,
    aspect: 0.8,
    cardH: 0.72,
    step: true,
    perCard: 5.6,
    fov: 30,
    desc: 'Three columns of photos wind into a turning rope, then unravel into straight columns on the next photo.',
    fill(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const pitch = e.h * (1 + p.gapU);
      const c = Math.max(1, Math.ceil(((2 * 1.7 * fitF(e)) / pitch + 5) / e.n));
      return { m: e.n * c, cc: c, count: 3 * e.n * c };
    },
    params: params([
      G('Layout'),
      range('gapU', 'Gap', 0, 0.3, 0.08),
      range('ropeR', 'Rope thickness', 0.3, 0.7, 0.46),
      range('heroF', 'Close-up size', 0.6, 0.9, 0.78),
      G('Motion'),
      range('twistU', 'Twist', 0.8, 3.5, 2.1),
      range('spinU', 'Rope turn', 0.25, 1.5, 0.75, 0.05, { unit: ' turns' }),
      range('swingU', 'Unravel swing', 0, 1, 0.5),
      HOLD,
      G('Look'),
      range('dimU', 'Strand shade', 0, 0.5, 0.2),
      GLARE,
      MBLUR6,
    ]),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const { f } = beat(e);
      const h1 = 0.12 + 0.08 * p.restP;
      const wide = ss(win(f, h1, h1 + 0.18)) * (1 - ss(win(f, 0.72, 0.95)));
      const rope = smoother(h1 + 0.1, h1 + 0.3, f) * (1 - smoother(h1 + 0.46, h1 + 0.64, f));
      const dC = (e.h * e.D) / (2 * p.heroF);
      const dW = e.D * 1.18;
      const d = lerp(dC, dW, wide) * (1 - 0.03 * creepIn(f, h1, h1 + 0.18));
      const az = 0.22 * rope * Math.sin(PI * sine(win(f, h1 + 0.1, h1 + 0.64)));
      return { eye: [d * Math.sin(az), 0.08 * rope, d * Math.cos(az)], target: [0, 0, 0] };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const { k, f } = beat(e);
      const h1 = 0.12 + 0.08 * p.restP;
      const m = e.m;
      const c = e.cc || 1;
      const n = e.n;
      const col = (i % 3) - 1;
      const row = Math.floor(i / 3);
      const pitch = e.h * (1 + p.gapU);
      const dx = e.w * (1 + p.gapU);
      const ex = f < h1 + 0.46 ? ss(win(f, h1 + 0.08, h1 + 0.32)) : letGo(win(f, h1 + 0.46, h1 + 0.7), p.swingU);
      const mv = ss(win(f, h1 + 0.16, h1 + 0.62));
      const U = (k + mv) * c;
      const rp = wrap(row - U + m / 2, m) - m / 2;
      const y = rp * pitch * (1 - 0.1 * clamp01(ex));
      const Om = p.spinU * TAU * smoother(h1 + 0.1, h1 + 0.7, f);
      const phi = (col === 0 ? 0 : (col * TAU) / 3) + p.twistU * y + Om;
      const R = p.ropeR;
      const x = lerp(col * dx, R * Math.sin(phi), ex);
      const z = lerp(0, R * Math.cos(phi), ex);
      const ry = face(phi * ex);
      const base = lapImg(row, c, n);
      const img = (base + wrap(col, 3) * Math.ceil(n / 3)) % n;
      const hero = col === 0 && Math.abs(rp) < 0.5;
      let glare = 0;
      let glareP = 0;
      let s = 1;
      if (hero && f < h1) ({ glare, glareP } = shine((f / h1) * 1.3, p.glareS));
      if (hero && f > 0.9) s = settle(win(f, 0.9, 1));
      return {
        x,
        y,
        z,
        ry,
        s,
        img,
        b: 1 - p.dimU * clamp01(ex) * (1 - Math.cos(phi)) * 0.5,
        zBias: hero ? 0.02 : 0,
        glare,
        glareP,
      };
    },
  }),

  // 12. Twist Open
  cine({
    ...BASE_TWIST,
    id: 'twist-open',
    name: 'Twist Open',
    n: 10,
    aspect: 0.8,
    cardH: 1.4,
    step: true,
    perCard: 5.8,
    fov: 30,
    desc: 'Two drums of photos screw shut round the hero like a canister, turn, and unscrew to reveal a new photo inside.',
    fill: Grey0TemplateParameters => ({ count: 2 * Math.round(nP(Grey0TemplateParameters).drumN) + 1 }),
    params: params([
      G('Layout'),
      whole('drumN', 'Photos per drum', 6, 10, 8),
      range('drumS', 'Drum photo size', 0.45, 0.7, 0.56),
      range('heroIn', 'Hero inside', 0.4, 0.6, 0.5),
      G('Motion'),
      range('screwK', 'Thread', 0.5, 3, 1.6),
      range('turnO', 'Canister turn', 0, 1, 0.5, 0.01, { unit: ' turns' }),
      range('slowO', 'Linger', 0, 1, 0.5),
      HOLD,
      G('Look'),
      range('sideO', 'Side shade', 0, 0.5, 0.25),
      CREEP,
      GLARE,
      MBLUR6,
    ]),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const { f } = beat(e);
      const ph = toOPh(p);
      const shut = smoother(ph.h1 + 0.08, ph.o1, f) * (1 - smoother(ph.s1, ph.s1 + 0.14, f));
      const push = creepIn(f, ph.h1, ph.h1 + 0.14);
      const d = e.D * (1 + 0.08 * shut) * (1 - 0.05 * p.creep * push);
      const az = 0.28 * shut * -Math.cos(PI * sine(win(f, ph.o1 - 0.08, ph.s1 + 0.06)));
      return { eye: [d * Math.sin(az), 0.02, d * Math.cos(az)], target: [0, 0, 0] };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const K = Math.round(p.drumN);
      const { k, f } = beat(e);
      const ph = toOPh(p);
      if (i === 2 * K) {
        const inn = Math.min(ss(win(f, ph.h1, ph.h1 + 0.15)), 1 - ss(win(f, ph.s1 + 0.04, ph.c1)));
        let glare = 0;
        let glareP = 0;
        if (f < ph.h1) ({ glare, glareP } = shine((f / ph.h1) * 1.3, p.glareS));
        return {
          x: 0,
          y: 0,
          z: 0,
          s: lerp(1, p.heroIn, inn) * (f > ph.c1 ? settle(win(f, ph.c1, 1)) : 1),
          img: (f < (ph.o1 + ph.s1) / 2 ? k : k + 1) % n,
          glare,
          glareP,
        };
      }
      const top = i < K;
      const j = i % K;
      const hd = e.h * p.drumS;
      const wd = hd * 0.8;
      const R = (wd * 0.97) / (2 * Math.tan(PI / K));
      const out = (fitF(e) * 1.25 + hd) * 1.15;
      const tc = win(f, ph.h1 + 0.02, ph.o1);
      const L = f < (ph.o1 + ph.s1) / 2 ? out * (1 - ss(tc)) : out * ss(win(f, ph.s1, ph.s1 + 0.26)) * 1.02;
      const spinC = p.turnO * TAU * linger(win(f, ph.o1 - 0.08, ph.s1 + 0.08), p.slowO);
      const a = (j * TAU) / K + (top ? spinC + L * p.screwK : spinC - L * p.screwK + PI / K);
      const y = (top ? 1 : -1) * ((hd * 1.015) / 2 + L);
      return {
        m: M(T(R * Math.sin(a), y, R * Math.cos(a)), RY(a), flipBack(a)),
        s: p.drumS,
        img: (j + (top ? 0 : K) + k * 3 + 1) % n,
        b: 1 - p.sideO * (1 - Math.max(0, Math.cos(a))),
      };
    },
  }),

  // 13. Corkscrew
  cine({
    ...BASE_TWIST,
    id: 'corkscrew',
    name: 'Corkscrew',
    n: 9,
    aspect: 0.8,
    cardH: 1.4,
    step: true,
    perCard: 5.6,
    fov: 30,
    desc: 'The hero drills upward and the deck follows in a corkscrew that climbs out of frame round the next photo.',
    fill: (_P, env) => ({ count: 2 * E(env).n }),
    params: params([
      G('Layout'),
      range('coilR', 'Coil width', 0.6, 1.3, 1),
      range('coilS', 'Coil photo size', 0.16, 0.36, 0.27),
      range('perTurn', 'Photos per turn', 6, 14, 10, 0.5),
      G('Motion'),
      range('threadL', 'Thread length', 0.4, 0.8, 0.62),
      range('slowK', 'Linger', 0, 1, 0.5),
      range('leanK', 'Lean', 0, 1, 0.5),
      HOLD,
      G('Look'),
      range('coreS', 'Core size', 0.4, 0.65, 0.5),
      CREEP,
      GLARE,
      MBLUR6,
    ]),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const { f } = beat(e);
      const h1 = 0.13 + 0.08 * p.restP;
      const open = smoother(h1, h1 + 0.16, f) * (1 - smoother(0.8, 0.96, f));
      const push = creepIn(f, h1, h1 + 0.16);
      const d = e.D * (1 + 0.2 * open) * (1 - 0.05 * p.creep * push);
      const ty = 0.12 * open;
      return { eye: [0, ty + 0.06 + 0.75 * open, d], target: [0, ty, 0] };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const { k, f } = beat(e);
      const h1 = 0.13 + 0.08 * p.restP;
      const ex = i >= n;
      const q = ex ? n + i : wrap(i - k, n);
      const c1 = 0.95;
      const shrink = Math.min(ss(win(f, h1 + 0.02, h1 + 0.17)), 1 - ss(win(f, 0.82, c1)));
      const deckS = lerp(0.985, p.coreS * 0.85, shrink);
      if (q === 1) {
        let s = lerp(1, p.coreS, shrink);
        if (f > c1) s *= settle(win(f, c1, 1));
        return { x: 0, y: 0, z: -0.05 * (1 - smoother(0.82, c1, f)) - 0.1 * shrink, s, zBias: 0.5 };
      }
      const F = 2 * n - 3;
      const idx = q === 0 ? 0 : ex ? i - 2 : q - 1;
      const Dl = p.threadL / F;
      const tot = 1 + F * Dl + 0.03;
      const W = tot * linger(win(f, h1 + 0.01, 0.9), p.slowK);
      const tau = W - idx * Dl;
      const yE = fitF(e) * 1.2 + 0.6;
      let glare = 0;
      let glareP = 0;
      if (q === 0 && f < h1) ({ glare, glareP } = shine((f / h1) * 1.3, p.glareS));
      if (tau <= 0 || tau >= 1) {
        const back = tau >= 1;
        return {
          x: 0,
          y: 0,
          z: q === 0 && !back ? 0 : -0.2 - idx * 0.005,
          s: q === 0 && !back ? 1 : deckS,
          zBias: q === 0 && !back ? 1 : -idx * 0.01,
          img: ex ? (i + k + 4) % n : undefined,
          glare,
          glareP,
        };
      }
      const Om = TAU / (p.perTurn * Dl);
      const th = Om * tau;
      const r = p.coilR * smoother(0, 0.22, tau);
      const y = yE * Math.pow(tau, 1.1) - 0.8 * smoother(0, 0.14, tau) * (1 - smoother(0.3, 0.9, tau));
      const thR = th * smoother(0, 0.12, tau);
      const s0 = q === 0 ? 1 : deckS;
      const s = lerp(s0, p.coilS, smoother(0, 0.25, tau));
      const lean = p.leanK * 0.3 * smoother(0, 0.2, tau);
      return {
        x: r * Math.sin(th),
        y,
        z: r * Math.cos(th) - (q === 0 ? 0 : 0.2 + idx * 0.005) * (1 - smoother(0, 0.1, tau)),
        ry: face(thR),
        rz: folded(thR) ? lean : -lean,
        s,
        b: 1 - 0.32 * (1 - Math.cos(th)) * 0.5,
        zBias: q === 0 ? 1 - smoother(0, 0.1, tau) : 0,
        img: ex ? (i + k + 4) % n : undefined,
        glare,
        glareP,
      };
    },
  }),
];



