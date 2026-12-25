import { TAU, clamp01, smoother, wrap } from '../../engine/math';
import type { Grey0Vector3 } from '../../engine/math';
import { lerp, M, T, RX, RY, RZ } from '../kit';
import { cine, expoOut, expoIn, expoInOut, spring, windowed, wobble } from '../c3fx';
import type { Grey0CardPose, Grey0Template } from '../types';
import { E, G, LIT, nP, off, params, range, seg, whole } from './proHelpers';

const PI = Math.PI;
const MBLUR = range('mblur', 'Motion blur', 0, 2, 1);
const MBLUR6 = range('mblur', 'Motion blur', 0, 2, 0.35);
const CREEP = range('creep', 'Camera push-in', 0, 1, 0.5);
const GLARE = range('glareS', 'Landing glare', 0, 1, 0.6);
const GLINT = range('glint', 'Glint', 0, 1, 0.6, 0.01, {
  hint: 'a sweep of light across each photo as it lands',
});
const FLAT = RX(-PI / 2);
const HIDE: Grey0CardPose = { o: 0, s: 0.001 };

const bump = (t: number) => Math.sin(PI * clamp01(t));
const bump2 = (t: number) => Math.pow(Math.sin(PI * clamp01(t)), 2);
const prog = (p: number, a: number, d: number) => clamp01((p - a) / Math.max(1e-4, d));
const springTo = (t: number, zeta = 0.5, w = 1.1) =>
  t <= 0 ? 0 : t >= 1 ? 1 : spring(t * 1.6, zeta, w);
const fitZ = (e: any) => (e.asp < 1.25 ? Math.pow(1.25 / e.asp, 0.8) : 1);
const FR = (e: any): [number, number] => {
  const fit = fitZ(e);
  return [fit * e.asp, fit];
};
const heroAsp = (e: any) => (e.asp < 0.9 ? 0.7 : 0.8);
const oddUp = (v: number) => ((v | 1) === v ? v : v + 1);
const beat = (e: any) => {
  const c = e.p * e.n;
  const k = Math.floor(c);
  return { k, f: c - k };
};
const beatOf = (e: any): [number, number] => {
  const c = e.p * e.n;
  const k = Math.floor(c);
  return [k, c - k];
};

// ---- Pinwheel Deck ----
function pwPhases(Grey0TemplateParameters: any) {
  const h1 = 0.2 + Grey0TemplateParameters.restP * 0.2;
  const o1 = h1 + 0.2;
  const s1 = o1 + 0.1 + Grey0TemplateParameters.spinP * 0.16;
  return { h1, o1, s1, c1: 0.975 };
}

// ---- Rain Pile ----
const RP = { drop: 0.045, rain0: 0.07, rain1: 0.56, hero: 0.655, crane0: 0.665, crane1: 0.79 };
const RP_SEC = 14;
const RP_G = 16;
function rpBody(t: number, H: number, v: number, e: number) {
  const tf = Math.sqrt((2 * H) / RP_G);
  const vi = RP_G * tf;
  const v1 = vi * e;
  const t1 = (2 * v1) / RP_G;
  const v2 = v1 * e;
  const t2 = (2 * v2) / RP_G;
  const a = 2.6;
  const vs = v * 0.35;
  const ts = vs / a;
  const D0 = v * tf;
  const D1 = v * 0.65 * t1;
  const D2 = v * 0.5 * t2;
  const D3 = (vs * ts) / 2;
  const Dt = D0 + D1 + D2 + D3;
  let y = 0;
  let s = 0;
  let tt = t;
  if (tt < tf) {
    y = H - (RP_G * tt * tt) / 2;
    s = v * tt;
  } else if ((tt -= tf) < t1) {
    y = v1 * tt - (RP_G * tt * tt) / 2;
    s = D0 + v * 0.65 * tt;
  } else if ((tt -= t1) < t2) {
    y = v2 * tt - (RP_G * tt * tt) / 2;
    s = D0 + D1 + v * 0.5 * tt;
  } else {
    tt -= t2;
    const u = Math.min(tt, ts);
    s = D0 + D1 + D2 + vs * u - (a * u * u) / 2;
  }
  return { y, s, Dt, tf, landed: t >= tf, since: t - tf };
}
const rpSX = (e: any) => Math.min(1.35, Math.max(0.8, e.asp / 1.25));
const rpLift = (i: number, Grey0TemplateParameters: any, e: any) => 0.004 + 0.009 * rpCount(i, Grey0TemplateParameters, e);
function rpRest(i: number, Grey0TemplateParameters: any, e: any): [number, number] {
  if (i === e.n - 1) return [0, 0.06];
  const a = TAU * e.rnd(i, 1);
  const r = Grey0TemplateParameters.pileR * (0.12 + 0.88 * Math.pow(e.rnd(i, 2), 0.6 + Grey0TemplateParameters.mound * 0.9));
  return [r * Math.cos(a) * 1.1 * rpSX(e), r * Math.sin(a) * 0.75];
}
function rpCount(i: number, Grey0TemplateParameters: any, e: any) {
  const a = rpRest(i, Grey0TemplateParameters, e);
  let c = 0;
  for (let j = 0; j < i; j++) {
    const b = rpRest(j, Grey0TemplateParameters, e);
    if (Math.abs(a[0] - b[0]) < e.w * 0.9 && Math.abs(a[1] - b[1]) < e.h * 0.9) c++;
  }
  return c;
}
function rpLand(i: number, Grey0TemplateParameters: any, e: any) {
  const n = e.n;
  if (i === n - 1) return RP.hero;
  const u = n > 2 ? i / (n - 2) : 0;
  const k = 1 - Grey0TemplateParameters.quicken * 0.45;
  return RP.rain0 + 0.04 + (RP.rain1 - RP.rain0 - 0.04) * Math.pow(u, k) + (e.rnd(i, 9) - 0.5) * 0.012;
}
function rpPose(j: number, pp: number, Grey0TemplateParameters: any, e: any): Grey0CardPose | null {
  const n = e.n;
  const hero = j === n - 1;
  const R = (k: number) => e.rnd(j, k);
  const restPos = rpRest(j, Grey0TemplateParameters, e);
  const lift = rpLift(j, Grey0TemplateParameters, e);
  const tL = rpLand(j, Grey0TemplateParameters, e);
  const H = hero ? Grey0TemplateParameters.dropH * 1.3 : Grey0TemplateParameters.dropH * (0.85 + 0.3 * R(8));
  const tf = Math.sqrt((2 * H) / RP_G) / RP_SEC;
  const t0 = tL - tf;
  const tD = 1 + RP.drop + (0.045 * Math.hypot(restPos[0], restPos[1])) / Math.max(0.3, Grey0TemplateParameters.pileR) + R(12) * 0.01;
  if (pp < t0 || pp > tD + 0.07) return null;
  const ts = (pp - t0) * RP_SEC;
  const hdg = R(4) * TAU;
  const v = hero ? 0.05 : (0.25 + 0.9 * R(5)) * Grey0TemplateParameters.drift;
  const el = Grey0TemplateParameters.bounceE * (hero ? 0.8 : 0.7 + 0.5 * R(6));
  const B = rpBody(ts, H, v, el);
  const back = B.Dt - B.s;
  const x = restPos[0] - Math.cos(hdg) * back;
  const z = restPos[1] - Math.sin(hdg) * back;
  let y = lift + B.y;
  const tilt0 = Grey0TemplateParameters.tumble * (hero ? 0.25 : 0.55) * (R(7) - 0.5) * 2;
  const tilt1 = Grey0TemplateParameters.tumble * 0.3 * (R(9) - 0.5) * 2;
  const air = clamp01(1 - ts / B.tf);
  let tx = B.landed
    ? tilt0 * 0.35 * Math.exp(-7 * B.since) * Math.cos(19 * B.since)
    : tilt0 * (0.35 + 0.65 * air) + 0.4 * Grey0TemplateParameters.tumble * Math.sin(ts * 6 + R(10) * 9) * air * air;
  let tz = B.landed
    ? tilt1 * 0.3 * Math.exp(-8 * B.since) * Math.cos(23 * B.since + 1)
    : tilt1 * (0.3 + 0.7 * air);
  const yawR = hero ? 0 : (R(3) - 0.5) * PI * 0.7;
  const om = (hero ? 0.5 : 2.5) * (R(11) - 0.5) * Grey0TemplateParameters.tumble;
  const tot = om * B.tf + om / 4;
  const sofar = ts < B.tf ? om * ts : om * B.tf + (om / 4) * (1 - Math.exp(-4 * B.since));
  const ry = yawR - (tot - sofar);
  let o = 1;
  if (pp > tD) {
    const td = (pp - tD) * RP_SEC;
    y -= (RP_G * td * td) / 2;
    tx += Grey0TemplateParameters.tumble * 0.9 * (R(13) - 0.5) * td * 3;
    tz += Grey0TemplateParameters.tumble * 0.9 * (R(14) - 0.5) * td * 3;
    o = 1 - smoother(0.5, 0.95, td);
  }
  let glare = 0;
  let glareP = 0;
  if (hero) {
    const g = clamp01((pp - (RP.crane1 - 0.02)) / 0.1);
    glare = Grey0TemplateParameters.glareS * bump(g);
    glareP = lerp(-0.7, 1.8, g);
  }
  return {
    m: M(T(x, y, z), RY(ry), FLAT, RX(tx), RY(tz)),
    s: hero ? Grey0TemplateParameters.heroS : 1,
    o,
    glare,
    glareP,
    zBias: pp > tD ? -4 + j * 0.06 : B.landed ? j * 0.06 : 4 + j * 0.06,
  };
}

// ---- Scatter Gust ----
const glint = (Grey0TemplateParameters: any, q: number) =>
  q <= 0 || q >= 1 ? {} : { glare: (Grey0TemplateParameters.glint ?? 0.6) * bump(q), glareP: lerp(-0.7, 1.7, q) };
const SG_TH = 0.006;
const SG_DOWN = 0.22;
const sgR = (Grey0TemplateParameters: any, e: any) => 1.2 * Grey0TemplateParameters.spread * Math.sqrt(e.n / 12);
const sgSX = (e: any) => Math.min(1.35, Math.max(0.8, e.asp / 1.25));
const sgSettle = (t: number) =>
  t <= 0 || t >= 0.3
    ? 1
    : 1 - 0.04 * Math.exp(-t / 0.05) * Math.sin((TAU * t) / 0.08) * (1 - smoother(0.2, 0.3, t));

// ---- Loupe & Checker Flip ----
const punch = (t: number) => {
  const c = clamp01(t);
  return smoother(0, 0.2, c) * expoOut(c);
};
const ovk = (t: number) => {
  const c = clamp01(t);
  return (Math.pow(c, 4) * Math.pow(1 - c, 2)) / 0.0219479;
};
const land = (t: number, ov = 0) => punch(t) + ov * ovk(t);
const move = (t: number, ov = 0, ant = 0.05) =>
  land((t - 0.08) / 0.92, ov) - ant * bump2(t / 0.22) * (1 - smoother(0.08, 0.22, t));
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const STRIDES = new Map<number, [number, number]>();
function strides(n: number): [number, number] {
  const cached = STRIDES.get(n);
  if (cached) return cached;
  const v = strides0(n);
  STRIDES.set(n, v);
  return v;
}
function strides0(n: number): [number, number] {
  if (n < 3) return [1, 1];
  const h = Math.floor(n / 2);
  const bad = (v: number) => {
    const w = wrap(v, n);
    return w === 0 || (n > 4 && w === h);
  };
  const A = Math.max(1, Math.round(n * 0.3));
  const B = Math.max(1, Math.round(n * 0.4));
  for (let da = 0; da < n; da++) {
    for (let db = 0; db < n; db++) {
      const a = ((A + da - 1) % (n - 1)) + 1;
      const b = ((B + db - 1) % (n - 1)) + 1;
      if (gcd(a, n) === 1 && ![a, b, a + b, a - b, 2 * a, 2 * b].some(bad)) return [a, b];
    }
  }
  return [1, Math.max(1, h - 1)];
}
const tileImg = (ci: number, ri: number, n: number, k = 0) => {
  const [a, b] = strides(n);
  return wrap(a * ci + b * ri + k, n);
};
function loupeSheet(Grey0TemplateParameters: any, e: any) {
  const [fx, fy] = FR(e);
  const a = heroAsp(e);
  const vis = Math.max(3, Grey0TemplateParameters.cols * Math.pow(e.asp / 1.25, 0.5));
  const px = (2 * fx) / vis;
  const h = px / (a + Grey0TemplateParameters.gap);
  const py = h * (1 + Grey0TemplateParameters.gap);
  const Hh = Math.min(Grey0TemplateParameters.mag * 2 * fy, (0.88 * 2 * fx) / a);
  const shX = Math.max(0, (Hh * a) / 2 + Grey0TemplateParameters.gap * h + (h * a) / 2 - px);
  const shY = Math.max(0, Hh / 2 + Grey0TemplateParameters.gap * h + h / 2 - py);
  let C = oddUp(Math.ceil((2 * fx / 0.8 + 2 * shX) / px) + 2);
  let R = oddUp(Math.ceil((2 * fy / 0.8 + 2 * shY) / py) + 2);
  while (C * R > 120 && R > 5) R -= 2;
  while (C * R > 120 && C > 5) C -= 2;
  return { C, R, h, a, px, py, fx, fy, mHi: Hh / h, shX, shY };
}
const RING = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
];
const loupeStop = (s: number, S: number) => RING[(((s % S) + S) % S) * 3 % 8];
const part = (u: number) => Math.sign(u) * smoother(0, 1, Math.abs(u));
function checkerBoard(Grey0TemplateParameters: any, e: any) {
  const [fx, fy] = FR(e);
  const a = heroAsp(e);
  const g = Grey0TemplateParameters.gap;
  const cell = (2 * 0.96) / Grey0TemplateParameters.rows;
  const R = Math.max(3, oddUp(Math.round((2 * fy * 0.96) / cell) - 1));
  const h = (2 * fy * Grey0TemplateParameters.board) / (R + (R - 1) * g);
  let C = Math.floor((2 * fx * 0.97 + g * h) / (h * (a + g)));
  if (C % 2 === 0) C--;
  C = Math.max(3, C);
  const hw = Math.min(h, (2 * fx * 0.97) / (C * a + (C - 1) * g));
  const hh = Math.min(h, hw);
  return { C, R, h: hh, a, px: hh * (a + g), py: hh * (1 + g), fx, fy };
}
const flipE = (q: number, ov: number) => move(q, ov, 0.05);

// ---- Venetian ----
const win = (t: number, a: number, b: number) => clamp01((t - a) / Math.max(1e-4, b - a));
const bell = (q: number) => Math.sin(PI * clamp01(q));
function sett(t: number, wob = 1.5, damp = 5) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const b = TAU * wob * 0.5 + PI * 0.25;
  const x = (q: number) => 1 - Math.exp(-damp * q) * (Math.cos(b * q) + (damp / b) * Math.sin(b * q));
  return x(t) + (1 - x(1)) * smoother(0, 1, t);
}
const heroH = (e: any, size: number, a = 0.8) => 2 * fitZ(e) * Math.min(size, (e.asp * 0.88) / a);
const camPush = (e: any, k: number, x = 0, y = 0) => ({
  eye: [x, y, e.D * k] as Grey0Vector3,
  target: [x * 0.6, y * 0.6, 0] as Grey0Vector3,
});
const venGrid = (e: any) => ({ cols: e.asp >= 1.5 ? 7 : e.asp >= 0.95 ? 5 : 4, rows: e.asp >= 0.95 ? 3 : 5 });
function venBeat(Grey0TemplateParameters: any, e: any) {
  const c = e.p * e.n;
  const k = Math.floor(c);
  const f = c - k;
  const h1 = 0.1 + 0.16 * Grey0TemplateParameters.heroHold;
  return { k, f, h1, c0: h1 + 0.02, o0: 0.6 };
}

// ---- c5-poster helpers ----
const rollPoster = (v: number, amt: number) =>
  v > 0 && v < 1 ? { glare: amt * bump(v * 1.25), glareP: lerp(-0.6, 1.8, clamp01(v * 1.25)) } : { glare: 0, glareP: 0 };
const squashPoster = (v: number, amt = 0.05) =>
  v <= 0 || v >= 1 ? 1 : 1 + amt * (1 - smoother(0, 1, v));
function slap(f: number, th: number, fly: number, settle: number, from: number, spin: number, tilt: number, sq = 0.05) {
  const u = (f - th + fly) / fly;
  if (u <= 0) return { o: 0, z: from, s: 1, rz: spin, rx: tilt, v: -1 };
  if (u < 1) {
    const q = 1 - u;
    return {
      o: smoother(0, 0.18, u),
      z: from * (1 - Math.pow(u, 2.2)),
      s: 1 + sq * Math.pow(u, 6),
      rz: spin * q * q,
      rx: tilt * Math.pow(q, 1.5),
      v: -1,
    };
  }
  const v = (f - th) / settle;
  return { o: 1, z: 0, s: squashPoster(v, sq), rz: 0, rx: 0, v };
}
const SR = { fly: 0.16, hit: 0.5, rot: 0.4 };
const TP = { t: [0.4, 0.5, 0.565], fall: 0.34 };
function srHit(Grey0TemplateParameters: any) {
  return 0.45 + 0.25 * Grey0TemplateParameters.restP;
}
function tpTimes(Grey0TemplateParameters: any) {
  const a = 0.28 + 0.12 * Grey0TemplateParameters.restP;
  const g = Math.min(0.16, 0.14 / Grey0TemplateParameters.flurry);
  return [a, a + g, a + g * 1.85];
}
function pcPhases(Grey0TemplateParameters: any) {
  const h1 = 0.12 + 0.1 * Grey0TemplateParameters.restP;
  return { h1, t1: 0.82 };
}

// ---- c5-mosaic helpers ----
const shine = (g: number, amt: number) =>
  g <= 0 || g >= 1 ? {} : { glare: amt * bump(g), glareP: lerp(-0.6, 1.8, g) };
function holdPush(f: number, start: number, end: number, back = 0.16) {
  const HL = 1 - end + start;
  if (f >= end) return smoother(0, 1, (f - end) / HL);
  if (f < start) return smoother(0, 1, (f + 1 - end) / HL);
  return 1 - smoother(start, start + back, f);
}
const stride = (n: number, f = 0.38) => {
  let s = Math.max(1, Math.round(n * f));
  while (n > 2 && gcd(s, n) !== 1) s++;
  return s;
};
const wob2 = (p: number, a = 1): [number, number] => [0.006 * a * wobble(p, 0.21, 3), 0.005 * a * wobble(p, 0.67, 2)];
const glideM = (t: number, ov = 0) => smoother(0, 1, t) + ov * ovk(t);
const glideBack = (t: number, ov = 0, ant = 0.04) => glideM((t - 0.15) / 0.85, ov) - ant * bump2(t / 0.3);
const NF_B0 = 0.72;
const NF_B1 = 0.94;
const NF_TEL = (f: number) => windowed(f, 0.5, 0.8, 0.14);
const HT_CAND = [
  [0, 0],
  [1, 0],
  [-1, 1],
  [0, -1],
  [1, 1],
  [-1, 0],
  [1, -1],
  [0, 1],
  [-1, -1],
];

const BASE_DECK = {
  cat: 'deck' as const,
  isNew: true,
  pro: true,
  frame: '5:4' as const,
  style: LIT,
};

export const GREY0_DECK_TEMPLATES: Grey0Template[] = [
  // 1. Pinwheel Deck
  cine({
    ...BASE_DECK,
    id: 'pinwheel-deck',
    name: 'Pinwheel Deck',
    n: 10,
    aspect: 0.8,
    cardH: 1.42,
    step: true,
    perCard: 5.0,
    fov: 30,
    desc: 'The deck winds open into a spinning pinwheel of upright photos, then winds closed with a new photo on top.',
    params: params([
      G('Layout'),
      range('wheelR', 'Wheel size', 0.7, 1.2, 1, 0.01, { unit: '×' }),
      range('bladeS', 'Blade size', 0.3, 0.55, 0.42),
      range('pitch', 'Blade pitch', 0, 1, 0.55),
      seg('windDir', 'Wind', { cw: 'Clockwise', ccw: 'Counter-clockwise' }, 'cw'),
      G('Motion'),
      range('turnsW', 'Spin', 0.5, 2, 1.25, 0.05, { unit: ' turns' }),
      range('spiral', 'Spiral arms', 0, 1, 0.6),
      range('lean', 'Lean into spin', 0, 1, 0.5),
      range('stagger', 'Stagger', 0, 1, 0.5),
      range('restP', 'Hero hold', 0, 1, 0.5),
      range('spinP', 'Time open', 0, 1, 0.5),
      G('Look'),
      CREEP,
      GLARE,
      MBLUR,
    ]),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const c = e.p * e.n;
      const f = c - Math.floor(c);
      const { h1, o1, s1 } = pwPhases(p);
      const push = f < h1 ? smoother(0, 1, f / h1) : 1 - smoother(h1, o1, f);
      const open = smoother(h1, o1, f) * (1 - smoother(s1, 0.9, f));
      const d = e.D * (1 - 0.05 * p.creep * push);
      const ax = 0.35 * open * Math.sin(PI * clamp01((f - h1) / (0.9 - h1)) - PI / 2);
      return { eye: [ax + 0.006 * wobble(e.p, 0.2, 3), 0.05 + 0.005 * wobble(e.p, 0.6, 2), d], target: [0, 0, 0] };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const c = e.p * n;
      const k = Math.floor(c);
      const f = c - k;
      const { h1, o1, s1, c1 } = pwPhases(p);
      const sg = p.windDir === 'ccw' ? 1 : -1;
      const s0 = wrap(i - k, n);
      const sN = wrap(s0 - 1, n);
      const jit = (s: number) => (s ? (e.rnd(i, 3) - 0.5) * 0.07 : 0);
      const deck = (s: number) => ({ x: 0, y: s * 0.006, z: -s * 0.02, rz: jit(s), sc: 1 - Math.min(s, 3) * 0.004 });
      if (n < 2) return {};
      const Ry0 = 0.6 * p.wheelR;
      const Rx = Ry0 * Math.min(1.35, Math.max(1, e.asp));
      const Ry = Ry0 * (e.asp < 1 ? Math.min(1.45, Math.pow(1 / e.asp, 0.6)) : 1);
      const sO = p.bladeS;
      const th = (s: number) => PI / 2 + (sg * s) / n * TAU;
      const turn = (u: number) => 0.25 * smoother(0, 1, u) + 0.75 * (u + (0.9 * Math.sin(TAU * u)) / TAU);
      const u = clamp01((f - h1) / (c1 - h1));
      const Th = sg * TAU * p.turnsW * turn(u);
      const om = (sg * TAU * p.turnsW * (turn(clamp01(u + 0.01)) - turn(u))) / 0.01;
      const st = 0.004 + p.stagger * 0.012;
      const tO = clamp01((f - h1 - s0 * st) / (o1 - h1 - (n - 1) * st * 0.4));
      const tC = clamp01((f - s1 - (n - 1 - sN) * st) / (c1 - s1 - (n - 1) * st));
      const rO = expoOut(tO);
      const rC = 1 - smoother(0, 1, tC) * 0.35 - expoIn(tC) * 0.65;
      const r = Math.min(rO, Math.max(0, rC));
      const sq = 1 - 0.025 * bump((f - h1 + 0.05) / 0.07) * (f < h1 + 0.02 ? 1 : 0);
      if (r <= 0) {
        const D = deck(f >= s1 ? sN : s0);
        const tl = (f - c1) / (1 - c1);
        const settleV = sN === 0 && tl > 0 ? 1 - 0.035 * Math.exp(-5 * tl) * Math.sin(3 * PI * tl) : 1;
        let glare = 0;
        let glareP = 0;
        if (s0 === 0 && f < h1) {
          const g = f / h1;
          glare = p.glareS * bump(g * 1.5);
          glareP = lerp(-0.6, 1.8, clamp01(g * 1.5));
        }
        return { x: D.x, y: D.y, z: D.z, rz: D.rz, s: D.sc * sq * settleV, zBias: -(f >= s1 ? sN : s0) * 0.2, glare, glareP };
      }
      const closing = f >= s1;
      const sl = s0;
      const arm = sg * p.spiral * 1.6 * (1 - r);
      const a = th(sl) + Th - arm;
      const x = Rx * r * Math.cos(a);
      const y = Ry * r * Math.sin(a);
      const D = deck(closing ? sN : s0);
      const env2 = r;
      const pt = p.pitch * 0.6 * env2;
      const leanZ = -clamp01(Math.abs(om) / 12) * Math.sign(om) * p.lean * 0.22 * env2;
      const sc = lerp(D.sc, sO, smoother(0, 1, r));
      return {
        m: M(T(lerp(D.x, x, 1), lerp(D.y, y, 1), lerp(D.z, 0.02 * Math.sin(a), r)), RZ(a), RX(pt), RZ(-a), RZ(leanZ + D.rz * (1 - r))),
        s: sc,
        zBias: 2 + Math.sin(a) * 0.02 - sl * 0.01,
      };
    },
  }),

  // 2. Rain Pile
  cine({
    ...BASE_DECK,
    id: 'rain-pile',
    name: 'Rain Pile',
    n: 30,
    aspect: 0.8,
    cardH: 0.46,
    dur: 22,
    fov: 30,
    resBoost: 4,
    desc: 'Photos fall under real gravity, bounce and skid into a growing pile; the camera cranes onto the last, then the floor drops away.',
    params: params([
      G('Layout'),
      range('pileR', 'Pile size', 0.5, 1.4, 1),
      range('mound', 'Gather', 0, 1, 0.5, 0.01, { hint: 'how tightly the photos land toward the middle' }),
      range('camEl', 'View height', 0.35, 1, 0.78),
      range('heroS', 'Last photo size', 1, 1.6, 1.3, 0.01, { unit: '×' }),
      G('Motion'),
      range('dropH', 'Drop height', 1.5, 4, 3),
      range('bounceE', 'Bounce', 0, 0.5, 0.3),
      range('drift', 'Skid', 0, 1, 0.5),
      range('tumble', 'Tumble', 0, 1, 0.5),
      range('quicken', 'Rain quickens', 0, 1, 0.6),
      G('Look'),
      range('camArc', 'Camera arc', 0, 1, 0.5),
      GLARE,
      MBLUR,
    ]),
    fill: (_P, env) => ({ count: E(env).n * 2 }),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const ph = e.p;
      const top = rpLift(e.n - 1, p, e);
      const fz = fitZ(e);
      const sx = rpSX(e);
      const dH = (Math.max((e.h * p.heroS) / (2 * 0.8), (e.w * p.heroS) / (2 * 0.86 * e.asp)) * e.D) / fz;
      const elH = 1.48;
      const el0 = p.camEl;
      const d0 =
        (Math.max((p.pileR * 1.1 * sx + 0.2) / (1.12 * e.asp), (p.pileR * 0.75 * Math.sin(el0) + 0.25) / 1.0) * e.D) / fz;
      let wD: number;
      let wE: number;
      if (ph < RP.crane0) {
        const u = (ph - RP.drop) / 0.15;
        wD = 1 - expoInOut(u);
        wE = 1 - smoother(0.3, 1, u);
      } else {
        const u = (ph - RP.crane0) / (RP.crane1 - RP.crane0);
        wD = expoInOut(u) * 0.7 + smoother(0, 1, u) * 0.3;
        wE = smoother(0, 0.75, u);
      }
      const az =
        p.camArc *
        (-0.3 * smoother(RP.drop, RP.drop + 0.18, ph) + 0.42 * smoother(RP.drop + 0.1, RP.crane0 + 0.04, ph)) *
        (1 - wE);
      const hold =
        ph >= RP.crane1
          ? (ph - RP.crane1) / (1 + RP.drop - RP.crane1)
          : ph < RP.drop
            ? (ph + 1 - RP.crane1) / (1 + RP.drop - RP.crane1)
            : ph < RP.crane0
              ? 1
              : 0;
      const el = lerp(el0, elH, wE);
      const d = lerp(d0, dH * (1 - 0.06 * smoother(0, 1, hold)), wD);
      const ty = lerp(0.05, top, wD);
      const tz = lerp(0, 0.06, wD);
      const ce = Math.cos(el);
      const hw = 1 - wD * 0.7;
      const wx = 0.01 * wobble(ph, 0.4, 2) * hw;
      const wy = 0.008 * wobble(ph, 0.9, 3) * hw;
      return { eye: [d * ce * Math.sin(az) + wx, ty + d * Math.sin(el) + wy, tz + d * ce * Math.cos(az)], target: [wx * 0.5, ty, tz] };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const j = i % n;
      const pp = e.p + (i >= n ? 1 : 0);
      const L = rpPose(j, pp, p, e);
      if (L) return L;
      const A = rpPose(j, pp - 1, p, e) || rpPose(j, pp + 1, p, e);
      return A ? { ...A, o: 0 } : HIDE;
    },
  }),

  // 3. Scatter Gust
  cine({
    ...BASE_DECK,
    id: 'scatter-gust',
    name: 'Scatter Gust',
    n: 12,
    aspect: 0.8,
    cardH: 0.8,
    dur: 22,
    fov: 30,
    desc: 'A gust peels the stack apart and floats the photos down into a loose spread; they skate back with a new photo on top.',
    params: params([
      G('Layout'),
      range('spread', 'Spread size', 0.6, 1.4, 1),
      range('view', 'View from above', 0.9, 1.45, 1.15),
      range('wind', 'Wind', 0, 1.5, 0.8),
      G('Motion'),
      range('lift', 'Lift', 0.3, 1.6, 0.7),
      range('flutter', 'Flutter', 0, 1, 0.6),
      range('stagger', 'Stagger', 0, 1, 0.5),
      range('airTime', 'Air time', 0.2, 0.4, 0.3),
      range('gather', 'Gather hop', 0, 1, 0.5),
      G('Look'),
      range('camArc', 'Camera arc', 0, 1, 0.5),
      GLINT,
      MBLUR,
    ]),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const c = e.p * 2;
      const b = Math.floor(c);
      const f = c - b;
      const wd = b % 2 ? -1 : 1;
      const n = e.n;
      const fz = fitZ(e);
      const top = (n - 1) * SG_TH;
      const dC = (Math.max(e.h / (2 * 0.8), e.w / (2 * 0.86 * e.asp)) * e.D) / fz;
      const R = sgR(p, e);
      const sx = sgSX(e);
      const dW = (Math.max((R * sx + 0.45) / (1.2 * e.asp), (R * 0.9 + 0.45) / 1.0) * e.D) / fz;
      const out = expoInOut(prog(f, 0.1, 0.3)) * 0.7 + smoother(0.1, 0.4, f) * 0.3;
      const back = expoInOut(prog(f, 0.7, 0.27)) * 0.6 + smoother(0.7, 0.97, f) * 0.4;
      const w = out * (1 - back);
      const push = 1 - 0.05 * smoother(0, 0.1, f);
      const el = lerp(1.42, p.view, w);
      const d = lerp(dC * (f < 0.5 ? push : 1), dW, w);
      const cx = wd * SG_DOWN * R * w;
      const az = p.camArc * 0.22 * wd * Math.sin(PI * clamp01((f - 0.13) / 0.84)) * w;
      const ty = lerp(top, 0, w);
      const hw = 0.006 + 0.01 * w;
      const wx = hw * wobble(e.p, 0.3, 2);
      const wz = hw * wobble(e.p, 0.8, 3);
      return {
        eye: [cx + d * Math.cos(el) * Math.sin(az) + wx, ty + d * Math.sin(el), d * Math.cos(el) * Math.cos(az) + wz],
        target: [cx + wx * 0.5, ty, 0],
      };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const c = e.p * 2;
      const b = Math.floor(c);
      const f = c - b;
      const wd = b % 2 ? -1 : 1;
      const r = (k: number) => e.rnd(i, k) - 0.5;
      const d0 = b % 2 ? n - 1 - i : i;
      const d1 = n - 1 - d0;
      const stackAt = (d: number) => ({ x: r(1) * 0.014, y: (n - 1 - d) * SG_TH, z: r(2) * 0.014, yaw: d ? r(3) * 0.05 : 0 });
      const S0 = stackAt(d0);
      const S1 = stackAt(d1);
      const R = sgR(p, e);
      const sx = sgSX(e);
      const k = d0;
      const rk = Math.sqrt((k + 0.5) / n) * R;
      const ang = k * 2.39996 + b * 1.3 + r(4) * 0.6;
      const Tx = wd * SG_DOWN * R + rk * Math.cos(ang) * sx;
      const Tz = rk * Math.sin(ang) * 0.9;
      const Ty = 0.002 + d0 * 0.0015;
      const yawT = r(5) * 1.6;
      const flat = (x: number, y: number, z: number, yaw: number, tz = 0, tx = 0) =>
        M(T(x, y, z), RZ(tz), RX(tx), RY(yaw), FLAT);
      const st = (0.05 + 0.11 * p.stagger) / Math.max(1, n - 1);
      const fl = p.airTime;
      const tl = 0.16 + d0 * st;
      const u = prog(f, tl, fl);
      const gs = (0.93 - 0.13 - 0.64) / Math.max(1, n - 1);
      const tg = 0.64 + d0 * gs;
      const u2 = prog(f, tg, 0.13);
      const shiver =
        f < tl ? p.flutter * 0.05 * smoother(0.06, tl, f) * Math.max(0, 1 - d0 / 4) * Math.sin(TAU * 9 * f + i) : 0;
      if (f < tl) {
        const L: Grey0CardPose = { m: flat(S0.x, S0.y, S0.z, S0.yaw), bendY: shiver / e.h, zBias: 3 + (n - 1 - d0) * 0.1 };
        if (d0 === 0) {
          const q = (f + 1 - 0.93) / 0.2;
          if (q < 1) Object.assign(L, glint(p, q), { s: sgSettle(f + 1 - 0.93) });
        }
        return L;
      }
      if (u < 1) {
        const ex = 1 - Math.pow(1 - u, 2.2);
        const hgt = p.lift * (0.7 + 0.6 * e.rnd(i, 6)) * (1 - (d0 / n) * 0.3);
        const y = lerp(S0.y, Ty, u) + hgt * Math.pow(Math.sin(PI * Math.pow(u, 0.6)), 1.2);
        const ph = TAU * 1.5 * u + r(7) * 4;
        const sw = p.flutter * 0.2 * Math.sin(ph) * Math.sin(PI * u) * smoother(0.15, 0.45, u);
        const sa = r(8) * PI;
        const x = lerp(S0.x, Tx, ex) + Math.cos(sa) * sw;
        const z = lerp(S0.z, Tz, ex) + Math.sin(sa) * sw;
        const peel = -wd * 0.75 * bump(u / 0.4) * Math.pow(1 - u, 0.5);
        const lean = p.flutter * 0.5 * Math.cos(ph) * Math.sin(PI * u) * smoother(0.15, 0.45, u);
        return {
          m: flat(x, y, z, lerp(S0.yaw, yawT, ex) + 0.5 * r(9) * Math.sin(PI * u), peel + Math.cos(sa) * lean, -Math.sin(sa) * lean),
          zBias: 50 + y * 10,
        };
      }
      if (f < tg) return { m: flat(Tx, Ty, Tz, yawT), zBias: 10 + d0 * 0.1 };
      if (u2 < 1) {
        const ex = expoInOut(u2) * 0.7 + smoother(0, 1, u2) * 0.3;
        const a0 = Math.atan2(Tz - S1.z, Tx - S1.x);
        const r0 = Math.hypot(Tx - S1.x, Tz - S1.z);
        const a = a0 - wd * 0.9 * ex;
        const rr = r0 * (1 - ex);
        const hop = p.gather * 0.14 * bump((u2 - 0.45) / 0.55);
        const yaw = lerp(yawT, S1.yaw + Math.round((yawT - S1.yaw) / TAU) * TAU, springTo(u2, 0.55, 1.2));
        return {
          m: flat(S1.x + rr * Math.cos(a), lerp(Ty, S1.y, smoother(0.5, 1, u2)) + hop, S1.z + rr * Math.sin(a), yaw, -wd * 0.18 * bump(u2 / 0.7)),
          zBias: 30 + (n - 1 - d1) * 0.1,
        };
      }
      return {
        m: flat(S1.x, S1.y, S1.z, S1.yaw),
        zBias: 3 + (n - 1 - d1) * 0.1,
        ...(d1 === 0 ? { ...glint(p, (f - 0.93) / 0.2), s: sgSettle(f - 0.93) } : {}),
      };
    },
  }),

  // 4. Loupe
  cine({
    ...BASE_DECK,
    id: 'loupe',
    name: 'Loupe',
    n: 10,
    aspect: 0.8,
    cardH: 0.5,
    step: true,
    perCard: 4.8,
    desc: 'A contact sheet whips under an unseen loupe; at each stop one photo lifts up large and the sheet parts round it.',
    params: params([
      G('Layout'),
      range('cols', 'Columns', 3.5, 7, 5, 0.5),
      range('gap', 'Gap', 0.04, 0.3, 0.1),
      range('sheetTilt', 'Sheet tilt', 0, 0.5, 0.14),
      G('Motion'),
      range('travel', 'Travel time', 0.3, 0.6, 0.42),
      range('settle', 'Spring', 0, 1, 0.55),
      range('pullBack', 'Pull back', 0, 1, 0.6),
      range('heroHold', 'Hero hold', 0, 1, 0.5),
      G('Look'),
      range('mag', 'Hero size', 0.6, 0.86, 0.8),
      range('soft', 'Sheet blur', 0, 1, 0.3),
      range('dim', 'Sheet shade', 0, 0.5, 0.2),
      range('glint', 'Glint', 0, 1, 0.6),
      MBLUR,
    ]),
    fill: (Grey0TemplateParameters, env) => {
      const L = loupeSheet(nP(Grey0TemplateParameters), E(env));
      return { lp: L, count: L.C * L.R };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const L = e.lp;
      const { C, R, h, a, px, py, mHi, shX, shY } = L;
      const ci = i % C;
      const ri = Math.floor(i / C);
      const cx = (C - 1) / 2;
      const cy = (R - 1) / 2;
      const S0 = e.n;
      const c = e.p * S0;
      const s = Math.floor(c);
      const f = c - s;
      const h1 = 0.12 + 0.2 * p.heroHold;
      const Tt = p.travel;
      const sa = loupeStop(s - 1, S0);
      const sb = loupeStop(s, S0);
      const lift = expoInOut(clamp01((f - h1) / 0.14));
      const tr = move(clamp01((f - h1 - 0.1) / Tt), 0.02, 0.07);
      const drop =
        f < h1 + 0.1 + Tt * 0.7
          ? 0
          : spring(clamp01((f - h1 - 0.1 - Tt * 0.7) / (1 - h1 - 0.1 - Tt * 0.7)) * 1.6, 0.62 - 0.3 * p.settle, 1.05);
      const str = clamp01(1 - lift + drop) + (drop > 1 ? drop - 1 : 0);
      const lx = lerp(sa[0], sb[0], f < h1 ? 0 : tr);
      const ly = lerp(sa[1], sb[1], f < h1 ? 0 : tr);
      const ux = ci - cx - (f < h1 ? sa[0] : lx);
      const uy = ri - cy - (f < h1 ? sa[1] : ly);
      const kk = (1 - smoother(0, 0.55, Math.abs(ux))) * (1 - smoother(0, 0.55, Math.abs(uy))) * clamp01(str);
      const sc = lerp(1, mHi, kk) * (1 + (kk > 0.5 ? (str - clamp01(str)) * 0.5 : 0));
      let X = ux * px + part(ux) * shX * clamp01(str);
      let Y = -uy * py - part(uy) * shY * clamp01(str);
      const z0 = 1 - p.pullBack * 0.22 * (1 - clamp01(str));
      X *= z0;
      Y *= z0;
      const tl = p.sheetTilt * (1 - clamp01(str) * 0.5);
      const zl = 0.3 * kk;
      const wy = Y * Math.cos(tl) + zl * Math.sin(tl);
      const wz = -Y * Math.sin(tl) + zl * Math.cos(tl);
      const g0 = h1 + 0.1 + Tt * 0.75;
      const tg = clamp01((f - g0) / Math.max(0.05, 1 - g0)) * 0.6;
      const hero = Math.abs(ux) < 0.5 && Math.abs(uy) < 0.5;
      const gq = f < h1 ? clamp01(f / h1) * 0.4 + 0.6 : tg;
      const gl = hero ? p.glint * bump2(gq) : 0;
      return {
        m: M(T(X, wy, wz), RX(-tl * (1 - kk * kk))),
        s: sc * z0,
        h,
        aspect: a,
        blur: p.soft * 0.35 * (1 - kk) * clamp01(str),
        b: 1 - p.dim * (1 - kk) * clamp01(str),
        glare: gl,
        glareP: lerp(-0.5, 1.9, gq),
        zBias: kk * 8,
        img: wrap(tileImg(ci, ri, e.n), e.n),
      };
    },
  }),

  // 5. Checker Flip
  cine({
    ...BASE_DECK,
    id: 'checker-flip',
    name: 'Checker Flip',
    n: 10,
    aspect: 0.8,
    cardH: 0.5,
    step: true,
    perCard: 5.8,
    desc: 'A hero drops into a checkerboard of photos that flips over in a wave, then the centre tile lifts up as the new hero.',
    params: params([
      G('Layout'),
      range('rows', 'Rows', 3, 7, 5, 1),
      range('gap', 'Gap', 0, 0.25, 0.06),
      range('board', 'Board size', 0.8, 1, 0.96),
      G('Motion'),
      range('flipT', 'Flip time', 0.06, 0.16, 0.1),
      range('stagFr', 'Wave stagger', 0, 1, 0.5),
      range('settle', 'Overshoot', 0, 1, 0.5),
      range('lift', 'Lift', 0, 0.8, 0.3),
      range('heroHold', 'Hero hold', 0, 1, 0.5),
      G('Look'),
      range('sway', 'Board sway', 0, 1, 0.5),
      range('turnShade', 'Turn shade', 0, 1, 0.4),
      range('glint', 'Glint', 0, 1, 0.6),
      MBLUR,
    ]),
    fill: (Grey0TemplateParameters, env) => {
      const B = checkerBoard(nP(Grey0TemplateParameters), E(env));
      return { cb: B, count: B.C * B.R };
    },
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const c = e.p * e.n;
      const f = c - Math.floor(c);
      const h1 = 0.1 + 0.14 * p.heroHold;
      const push = f < h1 ? smoother(0, 1, f / h1) : 1 - smoother(h1, h1 + 0.1, f);
      const d = e.D * (1 - 0.05 * push);
      const sw = p.sway * bump2((f - h1) / (0.82 - h1));
      return {
        eye: [0.12 * sw * Math.sin(TAU * f) + 0.004 * wobble(e.p, 0.2, 3), -0.06 * sw + 0.004 * wobble(e.p, 0.7, 2), d],
        target: [0, 0, 0],
      };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const B = e.cb;
      const { C, R, h, a, px, py } = B;
      const ci = i % C;
      const ri = Math.floor(i / C);
      const dc = ci - (C - 1) / 2;
      const dr = ri - (R - 1) / 2;
      const n = e.n;
      const c = e.p * n;
      const k = Math.floor(c);
      const f = c - k;
      const h1 = 0.1 + 0.14 * p.heroHold;
      const ft = p.flipT;
      const st = 0.004 + 0.012 * p.stagFr;
      const centre = dc === 0 && dr === 0;
      const dark = (ci + ri + (C - 1) / 2 + (R - 1) / 2) % 2 === 0 ? 1 : 0;
      const ring = Math.max(Math.abs(dc), Math.abs(dr));
      const rMax = Math.max((C - 1) / 2, (R - 1) / 2);
      const diag = (ci + ri) / (C + R - 2);
      const x = dc * px;
      const y = -dr * py;
      const ov = 0.05 * p.settle;
      const qIn = (f - h1 - 0.06 - ring * st - (1 - dark) * 0.03) / ft;
      const qOv = (f - 0.47 - diag * rMax * st * 1.6 - (1 - dark) * 0.035) / ft;
      const qOut = (f - 0.74 - ring * st - dark * 0.03) / ft;
      const Hs = Math.min(0.8 * 2 * B.fy, (0.88 * 2 * B.fx) / a) / h;
      if (centre) {
        const down = expoInOut(clamp01((f - h1) / 0.14));
        const up = expoInOut(clamp01((f - 0.72) / 0.2));
        const tl = (f - 0.92) / 0.08;
        const sq = tl > 0 && tl < 1 ? 1 - 0.03 * Math.exp(-4.5 * tl) * Math.sin(3 * PI * tl) : 1;
        const th = PI * flipE(qOv, ov);
        const after = th > PI / 2;
        const ang = after ? th - PI : th;
        const s = lerp(lerp(Hs, 1, down), Hs, up) * sq;
        const z = p.lift * 0.3 * bump2(qOv);
        let glare = 0;
        let glareP = 0;
        if (f < h1) {
          const g = clamp01(f / h1);
          glare = p.glint * bump2(g);
          glareP = lerp(-0.6, 1.8, g);
        } else if (qOv > 0.5 && qOv < 2) {
          const g = clamp01((qOv - 0.5) / 1.2);
          glare = p.glint * 0.7 * bump2(g);
          glareP = lerp(-0.5, 1.9, g);
        }
        return {
          m: M(T(0, 0, z + 0.02 * up), RX(-ang)),
          s,
          h,
          aspect: a,
          img: wrap(k + (after ? 1 : 0), n),
          zBias: 6,
          b: 1 - p.turnShade * Math.abs(Math.sin(th)) * 0.6,
          glare,
          glareP,
        };
      }
      if (qIn <= 0 || qOut >= 1) return { o: 0 };
      const phi = -PI / 2 + (PI / 2) * flipE(qIn, ov * 0.6) + PI * flipE(qOv, ov) + (PI / 2) * flipE(qOut, 0);
      const cnt = Math.round(phi / PI);
      const ang = phi - cnt * PI;
      const cv = Math.cos(ang);
      if (cv < 0.03) return { o: 0 };
      const R2 = dark ? RX : RY;
      const z = p.lift * 0.25 * (bump2(qOv) + 0.5 * bump2(qIn) + 0.5 * bump2(qOut));
      const gq = clamp01((qOv - 0.5) / 1.2);
      return {
        m: M(T(x, y, z), R2(dark ? -ang : ang)),
        h,
        aspect: a,
        o: clamp01(cv * 8),
        img: tileImg(ci, ri, n, k * 3 + (cnt > 0 ? Math.floor(n / 2) : 0)),
        b: 1 - p.turnShade * Math.abs(Math.sin(ang)),
        glare: p.glint * bump2(gq),
        glareP: lerp(-0.5, 1.9, gq),
        zBias: z * 4,
      };
    },
  }),

  // 6. Venetian
  cine({
    ...BASE_DECK,
    id: 'venetian',
    name: 'Venetian',
    n: 10,
    aspect: 0.8,
    cardH: 0.5,
    step: true,
    perCard: 5.4,
    fov: 30,
    resBoost: 1.6,
    desc: 'Vertical blinds of photos close over a big hero in a wave, hold as a wall, then turn on and open on the next photo.',
    params: params([
      G('Layout'),
      range('slatGap', 'Gap', 0, 0.1, 0.03),
      range('gridSize', 'Wall size', 0.8, 1, 0.96),
      range('heroSize', 'Hero size', 0.6, 0.9, 0.8),
      G('Motion'),
      range('wave', 'Wave spread', 0.05, 0.3, 0.16),
      range('twist', 'Row twist', 0, 1, 0.4),
      range('turnLen', 'Turn time', 0.08, 0.22, 0.14),
      range('swing', 'Overshoot', 0, 1, 0.5),
      range('lift', 'Lift in turn', 0, 1, 0.5),
      range('heroHold', 'Hero hold', 0, 1, 0.5),
      G('Look'),
      range('push', 'Camera move', 0, 2, 1),
      range('sheen', 'Sheen', 0, 1, 0.8),
      range('slatShade', 'Turn shade', 0, 1, 0.5),
      GLARE,
      MBLUR,
    ]),
    fill: (_P, env) => {
      const { cols, rows } = venGrid(E(env));
      return { count: 1 + cols * rows };
    },
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const { f, h1 } = venBeat(p, e);
      const push = f < h1 ? smoother(0, 1, f / h1) : 1 - smoother(h1, h1 + 0.25, f);
      const drift = 0.12 * p.push * (bell(win(f, h1, 0.6)) - bell(win(f, 0.6, 0.98)));
      return camPush(e, 1 - p.push * 0.04 * push, drift + 0.005 * wobble(e.p, 0.4, 3), 0.004 * wobble(e.p, 0.8, 2));
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const { k, f, h1, c0, o0 } = venBeat(p, e);
      const n = e.n;
      const A = heroAsp(e);
      const fit = fitZ(e);
      if (i === 0) {
        const shut = smoother(h1 + 0.1, h1 + 0.3, f) * (1 - smoother(0.66, 0.94, f));
        const Hh = heroH(e, p.heroSize, A);
        const z = -0.25 - 0.35 * shut;
        let glare = 0;
        let glareP = 0;
        const g = f < h1 ? 0.45 + 0.55 * clamp01(f / h1) : clamp01((f - 0.8) / 0.2) * 0.45;
        if (f < h1 || f > 0.8) {
          glare = p.glareS * bell(g);
          glareP = lerp(-0.6, 1.8, g);
        }
        return {
          x: 0,
          y: 0,
          z,
          s: (Hh / e.h) * ((e.D - z) / e.D),
          aspect: A,
          img: wrap(k + (f > 0.5 ? 1 : 0), n),
          b: 1 - 0.25 * shut,
          zBias: -2,
          glare,
          glareP,
        };
      }
      const { cols, rows } = venGrid(e);
      const j = i - 1;
      const c = j % cols;
      const r = Math.floor(j / cols);
      const g = p.slatGap;
      let h = (2 * fit * p.gridSize - (rows - 1) * g) / rows;
      const wMax = (2 * fit * e.asp * p.gridSize - (cols - 1) * g) / cols;
      if (h * A > wMax) h = wMax / A;
      const w = h * A;
      const x = (c - (cols - 1) / 2) * (w + g);
      const y = ((rows - 1) / 2 - r) * (h + g);
      const cd = cols > 1 ? c / (cols - 1) : 0;
      const rd = Math.abs(r - (rows - 1) / 2) * p.twist * 0.02;
      const wob = 0.9 + 0.6 * p.swing;
      const damp = 6.5 - 3 * p.swing;
      const qc = (f - c0 - cd * p.wave - rd) / p.turnLen;
      const qo = (f - o0 - cd * p.wave - rd) / p.turnLen;
      const ry = (-PI / 2) * (1 - sett(qc, wob, damp)) + (PI / 2) * sett(qo, wob * 0.8, damp + 1);
      const cv = Math.cos(ry);
      if (qc <= 0 || qo >= 1 || cv < 0.03) return { o: 0 };
      const z = 0.12 + p.lift * 0.2 * (bell(qc) + bell(qo));
      const sn = Math.sin(ry);
      return {
        x,
        y,
        z,
        ry,
        o: clamp01(cv * 10),
        h,
        aspect: A,
        img: wrap(k + 2 + (j % Math.max(1, n - 2)), n),
        zBias: 2,
        b: 1 - p.slatShade * 0.45 * (1 - cv),
        glare: p.sheen * Math.min(1, sn * sn * 2.2),
        glareP: 0.5 - sn * 1.3,
      };
    },
  }),

  // 7. Slam Rosette
  cine({
    ...BASE_DECK,
    id: 'slam-rosette',
    name: 'Slam Rosette',
    n: 9,
    aspect: 0.8,
    cardH: 1.45,
    step: true,
    perCard: 6.4,
    fov: 30,
    desc: 'Each photo slams down square on the pile from behind the camera, twisting the pile beneath into a rosette.',
    params: params([
      G('Layout'),
      range('fanA', 'Fan angle', 4, 22, 12, 1, { unit: '°' }),
      range('pileN', 'Pile depth', 2, 7, 6, 1),
      range('shrink', 'Pile taper', 0, 1, 0.3),
      seg('fanDir', 'Twist', { cw: 'Clockwise', ccw: 'Counter-clockwise' }, 'ccw'),
      G('Motion'),
      range('spinT', 'Spin in flight', 0, 1, 0.6),
      range('wobT', 'Twist overshoot', 0, 1, 0.5),
      range('restP', 'Hold', 0, 1, 0.5),
      G('Look'),
      CREEP,
      GLARE,
      MBLUR6,
    ]),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const [, f] = beatOf(e);
      const hit = srHit(p);
      const push = 0.5 - 0.5 * Math.cos(TAU * wrap(f - hit, 1));
      return { eye: [0, 0.05, e.D * (1 - 0.05 * p.creep * push)], target: [0, 0, 0] };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const [k, f] = beatOf(e);
      const n = e.n;
      const d = wrap(k - i, n);
      const hit = srHit(p);
      const K = Math.max(1, Math.min(Math.round(p.pileN), n - 2));
      const sg = p.fanDir === 'cw' ? -1 : 1;
      const da = (sg * p.fanA * PI) / 180;
      if (n < 3) return {};
      if (d === n - 1) {
        const from = e.D * 0.6;
        const S0 = slap(f, hit, SR.fly, 0.26, from, -sg * 2.2 * p.spinT, 0.5 * p.spinT, 0.06);
        if (S0.o <= 0) return { o: 0 };
        const g = S0.v >= 0 ? rollPoster(S0.v * 1.2, p.glareS) : {};
        const a = S0.z / from;
        const side = wrap(k, 2) ? 1 : -1;
        return {
          x: side * 1.6 * a * a,
          y: -1.3 * a * a,
          z: S0.z + 0.004,
          rz: S0.rz,
          rx: S0.rx,
          s: S0.s,
          o: Math.min(S0.o, 1),
          zBias: 5,
          ...g,
        };
      }
      const tw = (f - hit) / SR.rot;
      const twist =
        tw <= 0
          ? 0
          : tw >= 1
            ? 1
            : 1 - Math.pow(1 - tw, 3) * (1 + 3 * tw) + 0.12 * p.wobT * bump2((tw - 0.35) / 0.65);
      const lay = d + twist;
      const sc = 1 - p.shrink * 0.035 * lay;
      const sq = 1 - 0.02 * bump2((f - hit) / 0.2);
      const fadeOut = d === K ? 1 - smoother(0, 1, clamp01(tw)) : d > K ? 0 : 1;
      if (fadeOut <= 0) return { rz: lay * da, s: sc, o: 0 };
      return { x: 0, y: 0, z: -lay * 0.004, rz: lay * da, s: sc * sq, o: fadeOut, zBias: -d };
    },
  }),

  // 8. Tear Pad
  cine({
    ...BASE_DECK,
    id: 'tear-pad',
    name: 'Tear Pad',
    n: 8,
    aspect: 0.8,
    cardH: 1.45,
    step: true,
    perCard: 8.0,
    fov: 30,
    desc: 'Sheets are torn off a pad of photos in a quick flurry, tumbling past the lens, until a new photo is on top.',
    params: params([
      G('Layout'),
      range('padT', 'Pad thickness', 0, 1, 0.5),
      range('mess', 'Messiness', 0, 1, 0.3),
      seg('fallDir', 'Fall', { down: 'Down past us', side: 'Tossed aside' }, 'down'),
      G('Motion'),
      range('grip', 'Grip and pull', 0, 1, 0.6),
      range('flutter', 'Flutter', 0, 1, 0.6),
      range('flurry', 'Flurry speed', 0.6, 1.4, 1),
      range('restP', 'Hold', 0, 1, 0.5),
      G('Look'),
      CREEP,
      GLARE,
      MBLUR6,
    ]),
    fill: (_P, env) => ({ count: 3 * E(env).n }),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const [, f] = beatOf(e);
      const ts = tpTimes(p);
      const push = smoother(0, ts[0], f) * (1 - smoother(ts[0], ts[0] + 0.2, f));
      return { eye: [0.15 * Math.sin(TAU * e.p), 0.1, e.D * (1 - 0.05 * p.creep * push)], target: [0, -0.02, 0] };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const [k, f] = beatOf(e);
      const n = e.n;
      const N = 3 * n;
      const d = wrap(i - 3 * k, N);
      const H = e.h;
      const ts = tpTimes(p);
      const g = wrap(i, N);
      const img = g % 3 === 0 ? wrap(g / 3, n) : wrap(Math.floor(g / 3) + 2 + (g % 3), n);
      const jx = (e.rnd(i, 1) - 0.5) * 0.02 * H * p.mess;
      const rz = (e.rnd(i, 2) - 0.5) * 0.03 * p.mess;
      const landT = ts[2] + 0.06;
      const lv = (f - landT) / 0.2;
      const bounce = -0.01 * H * bump2(lv);
      const depth = (dd: number) => -dd * 0.006 * (0.4 + p.padT);
      const dy = (dd: number) => -dd * 0.004 * H * p.padT;
      const K = 7;
      if (d >= 3) {
        if (d > K + 3) return { o: 0, img };
        const live = Math.max(0, d - 3 * smoother(ts[0], landT, f));
        const g2 = d === 3 ? rollPoster((f - landT) / 0.3, p.glareS) : {};
        return { x: jx, y: dy(live) + bounce, z: depth(live), rz, img, zBias: -d, o: live > K ? 0 : 1, ...g2 };
      }
      const t0 = ts[d];
      const Dg = 0.16 * p.grip + 0.001;
      const Df = Math.min(TP.fall / p.flurry, 0.97 - ts[2]);
      const tg = (f - (t0 - Dg)) / Dg;
      const tf = (f - t0) / Df;
      if (tg <= 0) return { x: jx, y: dy(d), z: depth(d), rz, img, zBias: -d };
      const sg = e.rnd(i, 5) < 0.5 ? -1 : 1;
      const a0 = 0.35 * p.grip * (d === 0 ? 1 : 0.6);
      if (tf <= 0) {
        const a = a0 * tg * tg;
        return {
          m: M(T(jx, dy(d) + H / 2, depth(d)), RZ(rz), RX(-a), T(0, -H / 2, 0)),
          img,
          bendY: (-0.5 * a) / H,
          zBias: 2 - d,
        };
      }
      const q = clamp01(tf);
      const side = p.fallDir === 'side' ? sg : 0;
      const r0 = (2 * a0 * Df) / Dg;
      const rot = r0 * q + Math.max(0, 1.5 - r0) * q * q;
      const fl = p.flutter * Math.sin(q * 5 + i) * 0.5 * q;
      const x = jx + (side * 3.4 + sg * 0.5 * p.flutter) * q * q * H;
      const y = dy(d) + H / 2 - (side ? 1 : 3.2) * q * q * H;
      const z = depth(d) + 1.4 * q * q;
      const bend = -(0.5 * a0 * (1 - smoother(0, 1, q)) + 0.5 * bump(q)) / H;
      return {
        m: M(T(x, y, z), RZ(rz + sg * (side ? 1.8 : 0.8) * q * q), RX(-(a0 + rot)), RY(fl), T(0, -H / 2, 0)),
        img,
        o: 1 - smoother(0.7, 1, q),
        bendY: bend,
        zBias: 4 - d,
      };
    },
  }),

  // 9. Poster Column
  cine({
    ...BASE_DECK,
    id: 'poster-column',
    name: 'Poster Column',
    n: 10,
    aspect: 0.8,
    cardH: 1.35,
    step: true,
    perCard: 9.2,
    fov: 30,
    desc: 'An advertising column of posters turns round, and a new poster is pasted on the front, wrapping round the drum.',
    params: params([
      G('Layout'),
      range('rows', 'Rows', 1, 3, 3, 1),
      range('gapC', 'Gap', 0, 0.15, 0.03),
      range('lookC', 'Camera height', -1, 1, 0.35),
      seg('turnDir', 'Turn', { cw: 'Left', ccw: 'Right' }, 'cw'),
      G('Motion'),
      range('whip', 'Extra turns', 0, 2, 1, 1),
      range('rowStag', 'Row stagger', 0, 1, 0.5),
      range('restP', 'Hold', 0, 1, 0.5),
      G('Look'),
      CREEP,
      GLARE,
      MBLUR6,
    ]),
    fill: (Grey0TemplateParameters, env) => ({ count: Math.round(nP(Grey0TemplateParameters).rows) * E(env).n }),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const [, f] = beatOf(e);
      const ph = pcPhases(p);
      const open = smoother(ph.h1 - 0.04, ph.h1 + 0.2, f) * (1 - smoother(ph.t1 - 0.14, 1, f));
      const push = smoother(0, ph.h1, f) * (1 - smoother(ph.h1, ph.h1 + 0.15, f));
      const d = e.D * (1 + 0.3 * open - 0.05 * p.creep * push);
      const y = p.lookC * (0.25 + 0.7 * open);
      return { eye: [0.25 * open * Math.sin(TAU * e.p), y, d], target: [0, 0, 0] };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const [k, f] = beatOf(e);
      const n = e.n;
      const rows = Math.round(p.rows);
      const r = Math.floor(i / n);
      const j = i % n;
      const ri = r - (rows - 1) / 2;
      const S0 = Math.max(3, Math.min(8, n - 2));
      const W = e.w * (1 + p.gapC);
      const R = (S0 * W) / TAU;
      const al = TAU / S0;
      const H = e.h;
      const ph = pcPhases(p);
      const sg = p.turnDir === 'ccw' ? -1 : 1;
      const d = wrap(k - j, n);
      const y = -ri * H * (1 + p.gapC);
      const img = wrap(j + Math.round(ri * 3), n);
      const u = clamp01((f - ph.h1) / (ph.t1 - ph.h1));
      const turn = smoother(0, 1, u) * (al + TAU * Math.round(p.whip));
      const pasteT = ph.t1 - 0.05 + (rows > 1 ? (r / (rows - 1)) * 0.08 * p.rowStag : 0);
      const onDrum = (pos: number, o = 1, extra: Record<string, any> = {}) => ({
        m: M(T(0, y, -R), RY(sg * (-pos * al - turn)), T(0, 0, R)),
        bend: 1 / R,
        img,
        o,
        zBias: 0,
        ...extra,
      });
      if (d === n - 1) {
        const S2 = slap(f, pasteT, 0.12, 0.14, 1.4, (r % 2 ? -1 : 1) * 0.25, -0.25, 0.04);
        if (S2.o <= 0) return { o: 0, img };
        const wrapT = S2.v < 0 ? 0 : clamp01(S2.v * 2.2);
        const g = S2.v >= 0 ? rollPoster(S2.v * 1.1, p.glareS) : {};
        const bendNow = lerp(0.15, 1, smoother(0, 1, wrapT)) / R;
        return { x: 0, y, z: S2.z + 0.004, rz: S2.rz, rx: S2.rx, s: S2.s, bend: bendNow, o: S2.o, img, zBias: 4, ...g };
      }
      if (d > S0) return { o: 0, img };
      const covered = d === S0 - 1 && f > pasteT + 0.05;
      return onDrum(d, covered ? 0 : d === S0 ? 0 : 1);
    },
  }),

  // 10. Nesting Frames
  cine({
    ...BASE_DECK,
    id: 'nesting-frames',
    name: 'Nesting Frames',
    n: 10,
    aspect: 1.25,
    cardH: 1.5,
    step: true,
    perCard: 13.5,
    fov: 30,
    desc: 'Smaller and smaller photos land inside each other like nested frames, then the innermost blooms out to fill the frame.',
    params: params([
      G('Layout'),
      whole('levels', 'Frames', 2, 5, 4),
      range('ratio', 'Mat width', 0.6, 0.86, 0.74, 0.01, {
        hint: 'how much smaller each frame is than the last',
      }),
      range('baseS', 'Size', 0.7, 1, 0.9),
      off('tiltA', 'Alternate tilt', 1),
      G('Motion'),
      range('quicken', 'Quicken', 0, 1, 0.6),
      range('dropT', 'Drop length', 0, 1, 0.5),
      range('telescope', 'Telescope', 0, 1, 0.55),
      range('settle', 'Overshoot', 0, 1, 0.5),
      G('Look'),
      CREEP,
      GLARE,
      MBLUR6,
    ]),
    fill(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const [fx, fy] = FR(e);
      const a = e.asp >= 1 ? 1.25 : 0.8;
      const K = Math.round(p.levels);
      return { ns: { K, a, H: Math.min(2 * fy * p.baseS, (2 * fx * p.baseS) / a) }, count: K + 1 };
    },
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const { f } = beat(e);
      const tel = NF_TEL(f) * p.telescope;
      const d = e.D * (1 - 0.04 * p.creep * bump2(f));
      const az = 0.2 * tel * Math.sin(PI * clamp01((f - 0.48) / 0.3) - PI / 2) + 0.04 * tel;
      return { eye: [d * Math.sin(az), 0.06 * tel, d * Math.cos(az)], target: [0, 0, 0] };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const B = e.ns;
      const K = B.K;
      const { k, f } = beat(e);
      const n = e.n;
      const tel = NF_TEL(f) * p.telescope;
      const zt = i * 0.07 * tel * B.H;
      const img = wrap(k * K + i, n);
      const tilt = i ? p.tiltA * 0.05 * (i % 2 ? 1 : -1) : 0;
      const s0 = Math.pow(p.ratio, i);
      const base = { h: B.H, aspect: B.a, img };
      if (i === 0) return { ...base, z: zt, zBias: 0 };
      const g = 1 + 0.9 * p.quicken;
      const tj = 0.08 + 0.34 * (1 - Math.pow(1 - (i - 1) / Math.max(1, K - 1), g));
      const dd = 0.13 + 0.08 * p.dropT;
      const q = (f - tj) / dd;
      if (q <= 0) return HIDE;
      const ex = glideM(q, 0.06 * p.settle);
      let s = s0 * (1 + 0.15 * (1 - ex));
      let z = (1 - ex) * e.D * 0.36 + zt;
      let rz = tilt * ex + p.tiltA * 0.15 * (1 - ex) * (i % 2 ? 1 : -1);
      let gl = shine((q - 0.5) / 0.9, p.glareS * 0.6);
      if (i === K) {
        const qb = (f - NF_B0) / (NF_B1 - NF_B0);
        const eb = glideBack(qb, 0.06 * p.settle, 0.04);
        if (qb > 0) {
          s = lerp(s0, 1, eb);
          z = zt * (1 - clamp01(eb));
          rz = tilt * (1 - clamp01(eb));
          gl = shine((qb - 0.35) / 0.75, p.glareS);
        }
      }
      return { ...base, z, rz, s, o: smoother(0, 0.35, q), zBias: i * 2 + (1 - clamp01(ex)) * 3, ...gl };
    },
  }),

  // 11. Frame Conveyor
  cine({
    ...BASE_DECK,
    id: 'conveyor-frame',
    name: 'Frame Conveyor',
    n: 12,
    aspect: 1.25,
    cardH: 1,
    step: true,
    perCard: 4.8,
    fov: 30,
    desc: 'A border of small photos runs round the frame like a marquee while heroes drop through the window behind it.',
    params: params([
      G('Layout'),
      range('band', 'Border width', 0.1, 0.2, 0.14),
      range('tgap', 'Gap', 0, 0.15, 0.06),
      G('Motion'),
      whole('adv', 'Steps per beat', 1, 3, 1),
      range('creep', 'Steady flow', 0, 1, 0.35),
      range('chase', 'Chase round', 0, 1, 0.5),
      seg('dropDir', 'Hero enters', { top: 'From the top', bottom: 'From the bottom' }, 'top'),
      range('settle', 'Bounce', 0, 1, 0.5),
      G('Look'),
      range('push', 'Camera push-in', 0, 1, 0.4),
      GLARE,
      MBLUR,
    ]),
    fill(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const [fx, fy] = FR(e);
      const A = fx / fy;
      const t = p.band * 2 * fy;
      const g = t * p.tgap;
      const pr = A * t + g;
      const pc = t + g;
      const m0 = Math.max(Math.ceil((2 * fx) / pr), Math.ceil((2 * fy) / pc)) + 5;
      const c = Math.ceil(m0 / e.n);
      const m = c * e.n;
      return { cv: { fx, fy, A, t, g, pr, pc, m, c }, count: 4 * m + e.n };
    },
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const { f } = beat(e);
      const push = holdPush(f, 0.58, 0.86, 0.1);
      const d = e.D * (1 - 0.03 * p.push * push);
      const [wx, wy] = wob2(e.p, 0.6);
      return { eye: [wx, wy, d], target: [0, 0, 0] };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const C = e.cv;
      const { k, f } = beat(e);
      const n = e.n;
      const N = 4 * C.m;
      const adv = Math.round(p.adv) * C.c;
      const m = C.m;
      if (i >= N) {
        const ov = C.t * 0.4;
        const hh = 2 * (C.fy - C.t) + 2 * ov;
        const Dd = hh + C.g * 2;
        const ex = move((f - 0.6) / 0.26, 0.1 * p.settle, 0.04);
        const sd = p.dropDir === 'bottom' ? -1 : 1;
        const r = wrap(i - N - k, n);
        const nw = r === 1;
        if (r > 1) return HIDE;
        const y = nw ? sd * Dd * (1 - ex) : -sd * Dd * ex;
        return { x: 0, y, h: hh, aspect: C.A, img: i - N, zBias: 0, ...(nw ? shine((f - 0.74) / 0.22, p.glareS) : {}) };
      }
      const st = Math.floor(i / m);
      const j = i - st * m;
      const pitch = st % 2 ? C.pc : C.pr;
      const w0 = 0.56 + st * 0.035 * p.chase;
      const s = adv * (k + p.creep * f + (1 - p.creep) * expoInOut(clamp01((f - w0) / 0.26)));
      const u = (wrap(j + s, m) - m / 2) * pitch;
      const img = wrap(j + st * 3, n);
      const rowY = C.fy - C.t / 2;
      const colX = C.fx - (C.A * C.t) / 2;
      const pos = st === 0 ? [u, rowY] : st === 2 ? [-u, -rowY] : st === 1 ? [colX, -u] : [-colX, u];
      return { x: pos[0], y: pos[1], h: C.t, aspect: C.A, img, zBias: st % 2 ? 2 : 3 };
    },
  }),

  // 12. Halftone
  cine({
    ...BASE_DECK,
    id: 'halftone',
    name: 'Halftone',
    n: 12,
    aspect: 1,
    cardH: 0.4,
    step: true,
    perCard: 7.0,
    fov: 30,
    desc: 'A halftone wave wipes a photo mosaic to a new set, then one photo swells into the hero inside a halo of shrinking dots.',
    params: params([
      G('Layout'),
      whole('rows', 'Rows', 4, 9, 6),
      range('fillT', 'Tile size', 0.7, 0.95, 0.86),
      range('heroS', 'Hero size', 0.55, 0.85, 0.72),
      G('Motion'),
      range('waveW', 'Wave width', 0.2, 0.8, 0.45),
      range('halo', 'Halo width', 1, 4, 2.2),
      range('ripple', 'Ripple', 0, 1, 0.5),
      range('settle', 'Overshoot', 0, 1, 0.5),
      G('Look'),
      CREEP,
      range('glareS', 'Hero glare', 0, 1, 0.6),
      MBLUR,
    ]),
    fill(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const [fx, fy] = FR(e);
      const R = Math.round(p.rows);
      const c = (2 * fy) / R;
      const nc = 2 * Math.ceil(fx / c) + 3;
      const nr = 2 * Math.ceil(fy / c) + 3;
      return { ht: { c, nc, nr, fx, fy, sa: stride(e.n, 0.31), sb: stride(e.n, 0.45) }, count: nc * nr };
    },
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const { f } = beat(e);
      const d = e.D * (1 - 0.04 * p.creep * windowed(f, 0.32, 0.9, 0.3));
      const [wx, wy] = wob2(e.p);
      return { eye: [wx, wy, d], target: [0, 0, 0] };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const H = e.ht;
      const { k, f } = beat(e);
      const n = e.n;
      const c = H.c;
      const ci = i % H.nc;
      const ri = Math.floor(i / H.nc);
      const gx = ci - (H.nc - 1) / 2;
      const gy = (H.nr - 1) / 2 - ri;
      const x = gx * c;
      const y = gy * c;
      const tile = c * p.fillT;
      const hc = HT_CAND[wrap(k, 9)];
      const Tm = (a: number, b: number) => a * H.sa + b * H.sb;
      const set = (kk: number) => {
        const h = HT_CAND[wrap(kk, 9)];
        return wrap(Tm(gx, gy) - Tm(h[0], h[1]) + kk, n);
      };
      const wv = (x / H.fx - y / H.fy) / 2;
      const bp = lerp(-1.45 - p.waveW, 1.45 + p.waveW, smoother(0, 1, f / 0.28));
      const loc = clamp01((bp - wv) / p.waveW + 0.5);
      const sWave = 1 - Math.sin(PI * loc);
      const img = loc >= 0.5 ? set(k) : set(k - 1);
      const ef = move((f - 0.3) / 0.16, 0.08 * p.settle, 0.04);
      const er = land((f - 0.74) / 0.16, 0);
      const eH = f < 0.74 ? ef : 1 - er;
      const hx0 = hc[0] * c;
      const hy0 = hc[1] * c;
      const hs = lerp(tile, p.heroS * 2 * H.fy, eH);
      const hx = hx0 * (1 - eH);
      const hy = hy0 * (1 - eH);
      if (gx === hc[0] && gy === hc[1] && f > 0.28) {
        return { x: hx, y: hy, h: tile, s: hs / tile, img, zBias: 5, ...shine((f - 0.4) / 0.3, p.glareS) };
      }
      const dX = Math.max(0, Math.abs(x - hx) - hs / 2);
      const dY = Math.max(0, Math.abs(y - hy) - hs / 2);
      const dd = Math.hypot(dX, dY);
      const dot = 0.08 + 0.92 * Math.pow(smoother(0, 1, dd / (p.halo * c)), 1.2);
      const dc = Math.hypot(gx - hc[0], gy - hc[1]);
      const wr =
        f < 0.74
          ? clamp01(ef * 1.15)
          : 1 - land((f - 0.74 - dc * 0.012 * p.ripple) / 0.18, 0.12 * p.settle);
      const s = f < 0.28 ? sWave : lerp(1, dot, wr);
      return { x, y, h: tile, s: Math.max(0.001, s), img, zBias: 0 };
    },
  }),
];



