import { TAU, clamp01, smoother, wrap } from '../../engine/math';
import type { Grey0Vector3 } from '../../engine/math';
import { ab, lerp, M, T, RX, RY, RZ, S, frame3 } from '../kit';
import { cine, expoOut, expoIn, expoInOut, wobble } from '../c3fx';
import type { Grey0Template } from '../types';
import { E, G, LIT, nP, params, range, seg, whole } from './proHelpers';

const PI = Math.PI;
const HALF = PI / 2;
const MBLUR = range('mblur', 'Motion blur', 0, 2, 1);
const MBLUR6 = range('mblur', 'Motion blur', 0, 2, 0.35);
const CREEP = range('creep', 'Camera push-in', 0, 1, 0.5);
const GLARE = range('glareS', 'Landing glare', 0, 1, 0.6);

const bump = (t: number) => Math.sin(PI * clamp01(t));
const bump2 = (t: number) => {
  const b = Math.sin(PI * clamp01(t));
  return b * b;
};
const wrapPi = (a: number) => a - TAU * Math.round(a / TAU);
const fallIn = (t: number) => smoother(0, 1, t) * 0.35 + expoIn(t) * 0.65;
const stg = (f: number, t0: number, t1: number, j: number, m: number, spread: number) => {
  const L = t1 - t0;
  const d = L * (1 - spread);
  const off = m > 1 ? (j / (m - 1)) * L * spread : 0;
  return clamp01((f - t0 - off) / Math.max(1e-4, d));
};
const seg01 = (q: number, a: number, b: number) => clamp01((q - a) / Math.max(1e-5, b - a));
const win = (f: number, a: number, b: number) => clamp01((f - a) / (b - a));

// ---- c5-unfold helpers ----
function beatU(e: any, Grey0TemplateParameters: any, o: { open: number; show: number; showV: number; close: number }) {
  const n = e.n;
  const c = e.p * n;
  const k = Math.floor(c);
  const f = c - k;
  const c1 = 0.965;
  const h1 = 0.14 + Grey0TemplateParameters.restP * 0.14;
  const o1 = h1 + o.open;
  const s1 = Math.min(o1 + o.show + Grey0TemplateParameters.showP * o.showV, c1 - o.close);
  return { n, k, f, h1, o1, s1, c1, Lo: o1 - h1, Lc: c1 - s1 };
}
const DK = (i: number, s: number, e: any) => {
  const c = Math.min(s, 12);
  return { x: 0, y: c * 0.006, z: -c * 0.02, rz: s ? (e.rnd(i, 3) - 0.5) * 0.07 : 0, sc: 1 - Math.min(s, 3) * 0.004 };
};
function rest(i: number, Grey0TemplateParameters: any, e: any, B: any, s0: number, sN: number, o: { dy?: number; squeeze?: boolean } = {}) {
  const { f, h1, s1, c1 } = B;
  const closing = f >= s1;
  const s = closing ? sN : s0;
  const D = DK(i, s, e);
  const sq = o.squeeze === false ? 1 : 1 - 0.025 * bump((f - h1 + 0.05) / 0.07) * (f < h1 + 0.02 ? 1 : 0);
  const tl = (f - c1) / (1 - c1);
  const settleV = closing && sN === 0 && tl > 0 ? 1 - 0.035 * Math.exp(-5 * tl) * Math.sin(3 * PI * tl) : 1;
  let glare = 0;
  let glareP = 0;
  if (!closing && s0 === 0 && f < h1) {
    const g = f / h1;
    glare = Grey0TemplateParameters.glareS * bump(g * 1.5);
    glareP = lerp(-0.6, 1.8, clamp01(g * 1.5));
  }
  return { x: D.x, y: D.y + (o.dy || 0), z: D.z, rz: D.rz, s: D.sc * sq * settleV, zBias: -s * 0.2, glare, glareP };
}
function liveCam(Grey0TemplateParameters: any, e: any, B: any, o: { ax?: number; ex?: number; ey?: number; ay?: number; ty?: number; back?: number } = {}) {
  const { f, h1, o1, s1, c1 } = B;
  const push = f < h1 ? smoother(0, 1, f / h1) : 1 - smoother(h1, o1, f);
  const open = smoother(h1, o1, f) * (1 - smoother(s1, c1, f));
  const sw = Math.sin(PI * clamp01((f - h1) / (c1 - h1)) - HALF);
  const d = e.D * (1 - 0.05 * Grey0TemplateParameters.creep * push) * (1 + (o.back || 0) * open);
  return {
    eye: [
      (o.ax ?? 0.3) * open * sw + (o.ex || 0) * open + 0.006 * wobble(e.p, 0.2, 3),
      0.05 + (o.ey || 0) * open + (o.ay || 0) * open * sw + 0.005 * wobble(e.p, 0.6, 2),
      d,
    ] as Grey0Vector3,
    target: [0, (o.ty || 0) * open, 0] as Grey0Vector3,
  };
}
function faceOut(m: Float32Array, eye: Grey0Vector3) {
  const d = m[8] * (eye[0] - m[12]) + m[9] * (eye[1] - m[13]) + m[10] * (eye[2] - m[14]);
  return d < 0 ? M(m, S(-1, 1, 1)) : m;
}
const COMMON = (restDef = 0.5) => [
  range('stagger', 'Stagger', 0, 1, 0.5),
  range('restP', 'Hero hold', 0, 1, restDef),
  range('showP', 'Time open', 0, 1, 0.5),
];
const LOOK = [G('Look'), CREEP, GLARE, MBLUR];

const glide = (t: number) => smoother(0, 1, t);
const drift = (t: number) => 0.5 - 0.5 * Math.cos(PI * clamp01(t));
const softOut = (t: number) => smoother(0, 1, 1 - Math.pow(1 - clamp01(t), 1.7));
const settle = (t: number, a = 0.22) => {
  const c = clamp01(t);
  const s = Math.sin(PI * c);
  return smoother(0, 1, c) + a * c * s * s;
};
const SPIN_C = 0.7;
const spinU = (u: number) => {
  const c = clamp01(u);
  const k = SPIN_C;
  return (
    c -
    (Math.sin(TAU * c) / TAU) * (1 - k / 2) -
    (k * Math.sin(2 * TAU * c)) / (2 * TAU) +
    (k * Math.sin(3 * TAU * c)) / (6 * TAU)
  );
};
const spinV = (u: number) => {
  const s = Math.sin(PI * clamp01(u));
  return (s * s * (1 - SPIN_C * Math.cos(2 * TAU * u))) / 1.033;
};
const LOOK6 = [G('Look'), CREEP, GLARE, MBLUR6];
function rest6(i: number, Grey0TemplateParameters: any, e: any, B: any, s0: number, sN: number, o: { dy?: number } = {}) {
  const { f, h1, s1 } = B;
  const closing = f >= s1;
  const s = closing ? sN : s0;
  const D = DK(i, s, e);
  let glare = 0;
  let glareP = 0;
  if (!closing && s0 === 0 && f < h1) {
    const g = clamp01((f / h1) * 1.3);
    glare = Grey0TemplateParameters.glareS * bump2(g);
    glareP = lerp(-0.6, 1.8, g);
  }
  return { x: D.x, y: D.y + (o.dy || 0), z: D.z, rz: D.rz, s: D.sc, zBias: -s * 0.2, glare, glareP };
}
function calmCam(Grey0TemplateParameters: any, e: any, B: any, o: { ax?: number; ex?: number; ey?: number; ay?: number; ty?: number; back?: number } = {}) {
  const { f, h1, o1, s1, c1 } = B;
  const push = f < h1 ? drift(f / h1) : 1 - glide((f - h1) / (o1 - h1));
  const open = glide((f - h1) / (o1 - h1)) * (1 - glide((f - s1) / (c1 - s1)));
  const sw = Math.sin(PI * clamp01((f - h1) / (c1 - h1)) - HALF);
  const d = e.D * (1 - 0.05 * Grey0TemplateParameters.creep * push) * (1 + (o.back || 0) * open);
  return {
    eye: [
      (o.ax ?? 0.3) * open * sw + (o.ex || 0) * open,
      0.05 + (o.ey || 0) * open + (o.ay || 0) * open * sw,
      d,
    ] as Grey0Vector3,
    target: [0, (o.ty || 0) * open, 0] as Grey0Vector3,
  };
}

const PK = { open: 0.26, show: 0.08, showV: 0.16, close: 0.22 };
const SF = { open: 0.32, show: 0.08, showV: 0.14, close: 0.28 };
const NT = { open: 0.36, show: 0.1, showV: 0.12, close: 0.28 };
const PR = { open: 0.32, show: 0.1, showV: 0.12, close: 0.27 };
const FS = { open: 0.32, show: 0.1, showV: 0.12, close: 0.32 };
const FS_CAM = { ax: 0.32, ex: 0.3, ey: 1.3, back: 0.12, ty: 0.12 };
const FW = { open: 0.3, show: 0.12, showV: 0.14, close: 0.26 };

const fiboVec = (i: number, n: number): Grey0Vector3 => {
  const y = 1 - (2 * (i + 0.5)) / n;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const a = i * 2.399963229728653;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
};

// ---- c5-persp helpers ----
const beatSimple = (e: any) => {
  const c = e.p * e.n;
  const k = Math.floor(c);
  return { k, f: c - k };
};
const glareAt = (Grey0TemplateParameters: any, t: number) =>
  t <= 0 || t >= 1 ? {} : { glare: Grey0TemplateParameters.glareS * bump(t), glareP: lerp(-0.6, 1.8, t) };
const fitOf = (e: any) => (e.asp < 1.25 ? Math.pow(1.25 / e.asp, 0.8) : 1);
const unfit = (e: any, eye: Grey0Vector3, target: Grey0Vector3) => {
  const k = 1 / fitOf(e);
  return { eye: eye.map((v, j) => target[j] + (v - target[j]) * k) as Grey0Vector3, target };
};
const belt = (j: number, s: number, m: number, h0 = m / 2) => {
  const q = wrap(j + s + h0, m) - h0;
  return { q, A: Math.round(q - s) };
};
const imgOf = (A: number, lane: number, e: any) => wrap(A + Math.floor(e.rnd(lane, 31) * e.n), e.n);

// ---- c5-paper helpers ----
function hermite3(t: number[], Grey0TemplateParameters: Grey0Vector3[], x: number): Grey0Vector3 {
  const N = t.length;
  let j = 0;
  while (j < N - 2 && x > t[j + 1]) j++;
  const vel = (a: number): Grey0Vector3 =>
    a === 0 || a === N - 1
      ? [0, 0, 0]
      : ([0, 1, 2].map(c => (Grey0TemplateParameters[a + 1][c] - Grey0TemplateParameters[a - 1][c]) / (t[a + 1] - t[a - 1])) as Grey0Vector3);
  const h = t[j + 1] - t[j];
  const u = clamp01((x - t[j]) / h);
  const u2 = u * u;
  const u3 = u2 * u;
  const v0 = vel(j);
  const v1 = vel(j + 1);
  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;
  return [0, 1, 2].map(c => h00 * Grey0TemplateParameters[j][c] + h10 * h * v0[c] + h01 * Grey0TemplateParameters[j + 1][c] + h11 * h * v1[c]) as Grey0Vector3;
}
const rollGlare = (g: number, amt: number) => ({
  glare: amt * bump(g),
  glareP: lerp(-0.6, 1.8, clamp01(g)),
});
function pbBeat(Grey0TemplateParameters: any) {
  const c0 = 0.16 + 0.12 * Grey0TemplateParameters.restP;
  const c1 = c0 + 0.16;
  const t0 = c1 - 0.04;
  const e = 0.35 + 0.5 * Grey0TemplateParameters.bounceE;
  const r = Math.sqrt(e / 0.62);
  const tB = t0 + 0.15;
  const tC = tB + 0.12 * r;
  const tD = tC + 0.08 * r;
  const tH = Math.max(0.76, tD + 0.06);
  const o0 = tH - 0.02;
  const o1 = Math.min(0.97, o0 + 0.17);
  return { c0, c1, t0, tB, tC, tD, tH, o0, o1, e };
}
function pmSlot(j: number, Grey0TemplateParameters: any, e: any) {
  const n = e.n;
  const cols = Math.max(1, Math.min(n, Math.round(Math.sqrt((n * e.asp) / 1.25))));
  const rows = Math.ceil(n / cols);
  const g = 1 + Grey0TemplateParameters.gapM;
  const h = Math.min(
    (1.78 * e.asp) / (cols * 1.25 * g - 1.25 * Grey0TemplateParameters.gapM),
    1.78 / (rows * g - Grey0TemplateParameters.gapM),
  );
  const w = h * 1.25;
  const r = Math.floor(j / cols);
  const c = j % cols;
  const inRow = r === rows - 1 ? n - cols * (rows - 1) : cols;
  return { x: (c - (inRow - 1) / 2) * w * g, y: ((rows - 1) / 2 - r) * h * g, w, h };
}
const pmAir = (p: number, Grey0TemplateParameters: any) => {
  const hold = 0.1 + 0.1 * Grey0TemplateParameters.restP;
  const q = wrap(p, 0.5);
  return smoother(hold, hold + 0.08, q) * (1 - smoother(0.42, 0.5, q));
};
const psTimes = (Grey0TemplateParameters: any) => {
  const s0 = 0.24;
  const s1 = 0.34;
  const r0 = 0.62 + 0.1 * Grey0TemplateParameters.restP;
  const r1 = r0 + 0.12;
  return { s0, s1, r0, r1 };
};
function psCoil(p: number, Grey0TemplateParameters: any) {
  const { s0, s1, r0, r1 } = psTimes(Grey0TemplateParameters);
  if (p < s0 || p >= r1 + 0.2) return 1;
  if (p < s1) {
    const u = seg01(p, s0, s1);
    return 1 - expoInOut(u);
  }
  if (p < r0) {
    const u = seg01(p, s1, s1 + 0.1);
    return u < 1 ? -0.06 * Grey0TemplateParameters.boing * Math.sin(PI * u) * (1 - u) : 0;
  }
  if (p < r1) return expoIn(seg01(p, r0, r1)) * 0.7 + smoother(r0, r1, p) * 0.3;
  const u = seg01(p, r1, r1 + 0.2);
  return 1 + Grey0TemplateParameters.boing * 0.12 * Math.exp(-5 * u) * Math.sin(TAU * 1.5 * u) * (1 - u);
}
const pbTimes = (Grey0TemplateParameters: any) => {
  const c0 = 0.06 + 0.06 * Grey0TemplateParameters.restP;
  return { c0, g0: c0 + 0.05, g1: c0 + 0.19, b0: c0 + 0.22, b1: c0 + 0.36 };
};
function pbSlot(j: number, Grey0TemplateParameters: any, e: any) {
  const n = e.n;
  const cols = Math.max(2, Math.round(Math.sqrt((n * e.asp) / 0.8)));
  const rows = Math.ceil(n / cols);
  const cw = (2 * e.asp * 0.86) / cols;
  const ch = (2 * 0.84) / rows;
  const r = Math.floor(j / cols);
  const c = j % cols;
  const inRow = r === rows - 1 ? n - cols * (rows - 1) : cols;
  const s = Math.min(cw / e.w, ch / e.h) * (1 + 0.3 * Grey0TemplateParameters.overlap);
  const jx = (e.rnd(j, 21) - 0.5) * cw * 0.3 * Grey0TemplateParameters.loose;
  const jy = (e.rnd(j, 22) - 0.5) * ch * 0.3 * Grey0TemplateParameters.loose;
  return {
    x: (c - (inRow - 1) / 2) * cw + jx,
    y: ((rows - 1) / 2 - r) * ch + jy,
    z: e.rnd(j, 23) * 0.03,
    rz: (e.rnd(j, 24) - 0.5) * 0.4 * Grey0TemplateParameters.loose,
    s,
  };
}

// ---- c5-hinge helpers ----
const HOLD_H = (label = 'Hero hold') => range('restP', label, 0, 1, 0.5);
const softRing = (q: number, amt = 0.5) =>
  smoother(0, 0.78, q) + amt * 0.06 * bump2(clamp01((q - 0.55) / 0.45));
const smin = (a: number, b: number, k: number) => {
  const h = clamp01(0.5 + (0.5 * (b - a)) / k);
  return lerp(b, a, h) - k * h * (1 - h);
};
const rollH = (Grey0TemplateParameters: any, g: number) =>
  g <= 0 || g >= 1 ? {} : { glare: Grey0TemplateParameters.glareS * bump(g), glareP: lerp(-0.6, 1.8, g) };
const heroD = (e: any, fill = 0.78, w = e.w) =>
  Math.max((e.h * e.D) / (2 * fill), (w * e.D) / (2 * e.asp * 0.86)) / fitOf(e);
const fitD = (e: any, wid: number, hei: number, fill = 0.88) =>
  Math.max((hei * e.D) / (2 * fill), (wid * e.D) / (2 * e.asp * fill)) / fitOf(e);
const realCam = (c: { eye: Grey0Vector3; target: Grey0Vector3 }, e: any) => {
  const f = fitOf(e);
  const t = c.target;
  return { eye: c.eye.map((v, j) => t[j] + (v - t[j]) * f) as Grey0Vector3, target: t };
};
const orbitEye = (t: Grey0Vector3, d: number, el: number, az: number): Grey0Vector3 => [
  t[0] + d * Math.cos(el) * Math.sin(az),
  t[1] + d * Math.sin(el),
  t[2] + d * Math.cos(el) * Math.cos(az),
];
const sub3 = (a: Grey0Vector3, b: Grey0Vector3): Grey0Vector3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot3 = (a: Grey0Vector3, b: Grey0Vector3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a: Grey0Vector3, b: Grey0Vector3): Grey0Vector3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm3 = (a: Grey0Vector3): Grey0Vector3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
function basis(p: Grey0Vector3, X: Grey0Vector3, Y: Grey0Vector3): Float32Array {
  X = norm3(X);
  const d = dot3(Y, X);
  Y = norm3([Y[0] - d * X[0], Y[1] - d * X[1], Y[2] - d * X[2]]);
  const Z = cross3(X, Y);
  const m = new Float32Array(16);
  m[0] = X[0];
  m[1] = X[1];
  m[2] = X[2];
  m[4] = Y[0];
  m[5] = Y[1];
  m[6] = Y[2];
  m[8] = Z[0];
  m[9] = Z[1];
  m[10] = Z[2];
  m[12] = p[0];
  m[13] = p[1];
  m[14] = p[2];
  m[15] = 1;
  return m;
}
function showFront(m: Float32Array, cam: { eye: Grey0Vector3; target: Grey0Vector3 }) {
  const ex = cam.eye;
  const c: Grey0Vector3 = [m[12] - ex[0], m[13] - ex[1], m[14] - ex[2]];
  if (-(m[8] * c[0] + m[9] * c[1] + m[10] * c[2]) >= 0) return { m, back: false };
  const v = norm3(sub3(cam.target, ex));
  const up = norm3([-v[1] * v[0], 1 - v[1] * v[1], -v[1] * v[2]]);
  const Y: Grey0Vector3 = [m[4], m[5], m[6]];
  const numV = dot3(Y, up) * dot3(c, v) - dot3(c, up) * dot3(Y, v);
  return { m: M(m, numV >= 0 ? RY(PI) : RX(PI)), back: true };
}
const secsOf = (t: Grey0Template, Grey0TemplateParameters: any) =>
  ((t.step ? (t.perCard || 1.4) * (t.fixedN ? t.n : Number(Grey0TemplateParameters.count) || t.n) : t.dur || 10) /
    (Number(Grey0TemplateParameters.speed) || 1));
function spinMB(t: Grey0Template): Grey0Template {
  const inner = t.layout;
  t.layout = (i, PObj, env) => {
    const p = nP(PObj);
    const e = E(env);
    const L = inner(i, PObj, env);
    const k = p.mblur ?? 1;
    if (!L || !L.m || k <= 0 || (L.o ?? 1) < 0.01) return L;
    const L0 = inner(i, PObj, { ...env, p: wrap(e.p - 1 / 60 / Math.max(0.5, secsOf(t, p)), 1) });
    if (!L0 || !L0.m) return L;
    const s = L.s ?? 1;
    const hh = ((L.h || e.h) * s) / 2;
    const hw = ((L.aspect ? (L.h || e.h) * L.aspect : L.w || e.w) * s) / 2;
    const pr = (m: Float32Array, x: number, y: number): [number, number] => {
      const px = m[0] * x + m[4] * y + m[12];
      const py = m[1] * x + m[5] * y + m[13];
      const pz = m[2] * x + m[6] * y + m[14];
      const q = e.D / Math.max(0.2, e.D - pz);
      return [px * q, py * q];
    };
    const mv = (x: number, y: number) => {
      const a = pr(L.m!, x, y);
      const b = pr(L0.m!, x, y);
      const c = pr(L0.m!, -x, -y);
      const a0 = pr(L.m!, 0, 0);
      const b0 = pr(L0.m!, 0, 0);
      const d1 = Math.hypot(a[0] - b[0] - (a0[0] - b0[0]), a[1] - b[1] - (a0[1] - b0[1]));
      const d2 = Math.hypot(a[0] - c[0] - (a0[0] - b0[0]), a[1] - c[1] - (a0[1] - b0[1]));
      return Math.min(d1, d2);
    };
    const d = Math.max(mv(hw, 0), mv(0, hh));
    const add = Math.min(0.5, Math.max(0, d - 0.006) * 6 * k);
    return add > 0.002 ? { ...L, blur: clamp01((L.blur || 0) + add) } : L;
  };
  return t;
}
const cine2 = (t: Grey0Template) => cine(spinMB(t));

function sbPh(Grey0TemplateParameters: any) {
  const h1 = 0.16 + 0.12 * Grey0TemplateParameters.restP;
  return { h1, o1: h1 + 0.28, sp0: h1 + 0.17, s1: 0.66, c1: 0.94 };
}
function sbCam(Grey0TemplateParameters: any, e: any) {
  const { f } = beatSimple(e);
  const { h1, o1, s1, c1 } = sbPh(Grey0TemplateParameters);
  const dH = heroD(e);
  const ob = smoother(h1, o1, f) * (1 - smoother(s1 + 0.04, c1 + 0.05, f));
  const push = smoother(0, h1, f) * (1 - smoother(h1, h1 + 0.1, f));
  const az = 0.3 * ob * Math.sin(PI * clamp01((f - h1) / (c1 - h1)) - HALF);
  const eye = orbitEye(
    [0, 0, 0],
    lerp(dH * (1 - 0.05 * Grey0TemplateParameters.creep * push), Math.max(dH * Grey0TemplateParameters.pull, fitD(e, 2.3 * e.w, e.h * 1.5)), ob),
    0.05 + Grey0TemplateParameters.elev * ob,
    az,
  );
  return { eye, target: [0, 0, 0] as Grey0Vector3 };
}
function bwPh(Grey0TemplateParameters: any) {
  const h1 = 0.16 + 0.08 * Grey0TemplateParameters.restP;
  const g0 = h1 + 0.06;
  const span = 0.26 * Grey0TemplateParameters.sweep;
  return { h1, g0, span, L: Math.min(0.4, 0.96 - g0 - span - 0.008) };
}
function bwCam(Grey0TemplateParameters: any, e: any) {
  const { f } = beatSimple(e);
  const { h1 } = bwPh(Grey0TemplateParameters);
  const dH = heroD(e);
  const ob = smoother(h1 - 0.02, h1 + 0.2, f) * (1 - smoother(0.72, 1, f));
  const push = smoother(0, h1, f) * (1 - smoother(h1, h1 + 0.12, f));
  const eye = orbitEye(
    [0, 0, 0],
    lerp(dH * (1 - 0.05 * Grey0TemplateParameters.creep * push), dH * Grey0TemplateParameters.pull, ob),
    0.04 + 0.08 * ob,
    0.14 * ob * (-1 + 2 * smoother(h1, h1 + 0.6, f)),
  );
  return { eye, target: [0, 0, 0] as Grey0Vector3 };
}
function bwFlap(tau: number, Phi: number, swing: number) {
  if (tau <= 0 || tau >= 1) return 0;
  return (
    Phi * (smoother(0, 0.42, tau) - smoother(0.5, 0.88, tau)) -
    Phi * 0.04 * bump2(seg01(tau, 0.25, 0.55)) -
    Phi * 0.1 * swing * bump2(seg01(tau, 0.7, 1))
  );
}
const ruAdv = (Grey0TemplateParameters: any, f: number) => {
  const q = (f - 0.16) / 0.5;
  return q <= 0
    ? 0
    : q >= 1
      ? 1
      : smoother(0.12, 0.76, q) - 0.035 * bump2(q / 0.34) + 0.05 * Grey0TemplateParameters.springR * bump2((q - 0.58) / 0.42);
};
function ruCam(Grey0TemplateParameters: any, e: any) {
  const { f } = beatSimple(e);
  const dH = heroD(e);
  const mv = smoother(0.14, 0.38, f) * (1 - smoother(0.48, 0.82, f));
  const push =
    f >= 0.62 ? smoother(0.62, 1.32, f) : smoother(-0.38, 0.32, f) * (1 - smoother(0.32, 0.48, f));
  const tg: Grey0Vector3 = [0, 0.02 + 0.08 * Grey0TemplateParameters.lookUp + 0.35 * mv * Grey0TemplateParameters.lookUp, 0];
  const d = dH * (1 - 0.05 * Grey0TemplateParameters.creep * push) * lerp(1, Grey0TemplateParameters.pull, mv);
  return { eye: [0, -0.05 - 0.12 * Grey0TemplateParameters.lookUp - 0.2 * mv, d] as Grey0Vector3, target: tg };
}
function ruTrack(s: number, Y0: number, r: number): Grey0Vector3 {
  if (s < 0) return [0, Y0 + s, 0];
  if (s <= HALF * r) {
    const a = s / r;
    return [0, Y0 + r * Math.sin(a), r * (1 - Math.cos(a))];
  }
  return [0, Y0 + r, r + (s - HALF * r)];
}
const HM_TH0 = [0, 1.1, -0.8, 1.9, -1.5, 0.6, 2.4, -2.2];
function hmPlace(Grey0TemplateParameters: any, e: any, d: (l: number) => number) {
  const n = e.n;
  const ph = e.h;
  const tA = 0.3 * Grey0TemplateParameters.drop;
  const tP = 0.12 * Grey0TemplateParameters.drop;
  const out: { p: Grey0Vector3; arm: number }[] = [];
  let H: Grey0Vector3 = [0, 0, 0];
  for (let l = 0; l < n - 1; l++) {
    const t = HM_TH0[l % 8] + d(l);
    const dx = Math.cos(t);
    const dz = -Math.sin(t);
    const sg = l % 2 ? 1 : -1;
    const s = Grey0TemplateParameters.spread * Math.pow(0.9, l);
    const aP = 0.62 * s;
    const aN = 0.4 * s;
    out[l] = { p: [H[0] + sg * aP * dx, H[1] - tP - ph / 2, H[2] + sg * aP * dz], arm: l };
    if (l === n - 2) {
      out[n - 1] = { p: [H[0] - sg * aN * dx, H[1] - tP - ph / 2, H[2] - sg * aN * dz], arm: l };
    }
    H = [H[0] - sg * aN * dx, H[1] - tA, H[2] - sg * aN * dz];
  }
  return out;
}
function hmRig(Grey0TemplateParameters: any, e: any) {
  const restArr = hmPlace(Grey0TemplateParameters, e, () => 0);
  const ph = e.h;
  let y0 = 1e9;
  const y1 = 0;
  let rmax = 0;
  for (const o of restArr) {
    y0 = Math.min(y0, o.p[1] - ph / 2);
    rmax = Math.max(rmax, Math.hypot(o.p[0], o.p[2]) + e.w / 2);
  }
  const oy = -(y0 + y1) / 2;
  return {
    oy,
    ph,
    rmax,
    bh: y1 - y0,
    pc: restArr.map(o => [o.p[0], o.p[1] + oy, o.p[2]] as Grey0Vector3),
    psi: restArr.map(o => Math.atan2(o.p[0], o.p[2] + 1e-6)),
  };
}
const hmMul = (l: number) => [1, -1, 2, -1, 1, -2, 1][l % 7];
const angDiff = (a: number, b: number) => wrap(b - a + PI, TAU) - PI;
function hmPh(Grey0TemplateParameters: any) {
  const h1 = 0.16 + 0.1 * Grey0TemplateParameters.restP;
  return { h1 };
}
const hmTh = (Grey0TemplateParameters: any, f: number, h1: number) => (l: number) => {
  const q = (f - h1 - 0.06 - l * 0.012) / (0.56 - l * 0.012);
  return TAU * hmMul(l) * Math.round(Grey0TemplateParameters.gust) * softRing(q, 0.2 + 0.5 * Grey0TemplateParameters.sway);
};
function hmCam(Grey0TemplateParameters: any, e: any) {
  const { k, f } = beatSimple(e);
  const { h1 } = hmPh(Grey0TemplateParameters);
  const n = e.n;
  if (n < 2) return { eye: [0, 0, heroD(e)] as Grey0Vector3, target: [0, 0, 0] as Grey0Vector3 };
  const R = hmRig(Grey0TemplateParameters, e);
  const dH = heroD(e);
  const dW = fitD(e, 1.7 * R.rmax, R.bh, 0.86);
  const now = hmPlace(Grey0TemplateParameters, e, hmTh(Grey0TemplateParameters, f, h1)).map(o => [o.p[0], o.p[1] + R.oy, o.p[2]] as Grey0Vector3);
  const cen = now.reduce((a, q) => [a[0] + q[0] / n, a[1] + q[1] / n, a[2] + q[2] / n] as Grey0Vector3, [0, 0, 0] as Grey0Vector3);
  const ia = k % n;
  const ib = (k + 1) % n;
  const pa = R.psi[ia];
  const pb = pa + angDiff(R.psi[ia], R.psi[ib]);
  const push = smoother(0, h1, f) * (1 - smoother(h1, h1 + 0.1, f));
  const out = smoother(h1, h1 + 0.24, f);
  const back = smoother(0.72, 1, f);
  const wideAz = lerp(pa, pb, smoother(h1, 1, f));
  const first = f < 0.5;
  const w = first ? out : 1 - back;
  const hero = first ? now[ia] : now[ib];
  const hAz = first ? pa : pb;
  const tg: Grey0Vector3 = [lerp(hero[0], cen[0], w), lerp(hero[1], cen[1] * 0.5, w), lerp(hero[2], cen[2], w)];
  const eye = orbitEye(tg, lerp(dH * (1 - 0.05 * Grey0TemplateParameters.creep * push), dW, w), 0.02 + 0.12 * w, lerp(hAz, wideAz, w));
  return { eye, target: tg };
}

const BASE_UNFOLD = {
  cat: 'unfold' as const,
  isNew: true,
  pro: true,
  n: 10,
  aspect: 0.8,
  frame: '5:4' as const,
  cardH: 1.42,
  step: true,
  fov: 30,
  style: LIT,
};

export const GREY0_UNFOLD_TEMPLATES: Grey0Template[] = [
  // 1. Peacock
  cine({
    ...BASE_UNFOLD,
    id: 'peacock',
    name: 'Peacock',
    perCard: 5.4,
    desc: "Photos rise behind the hero and fan open into a peacock's tail, breathe, then fold down onto a new photo.",
    params: params([
      G('Layout'),
      range('tailR', 'Tail size', 0.75, 1.2, 1, 0.01, { unit: '×' }),
      range('fanW', 'Fan width', 0.5, 1, 0.85),
      range('featherS', 'Feather size', 0.75, 1.25, 1, 0.01, { unit: '×' }),
      range('dish', 'Dish', 0, 1, 0.5),
      G('Motion'),
      range('breathe', 'Breathe', 0, 1, 0.5),
      ...COMMON(),
      ...LOOK6,
    ]),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      return calmCam(p, e, beatU(e, p, PK), { ax: 0.18, ey: 0.04, ty: 0.08 });
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const B = beatU(e, p, PK);
      const { n, f, h1, o1, s1, c1, Lo, Lc } = B;
      const s0 = wrap(i - B.k, n);
      const sN = wrap(s0 - 1, n);
      const closing = f >= s1;
      if (n < 2) return rest6(i, p, e, B, s0, sN);
      const sp = 0.2 + 0.5 * p.stagger;
      const m = n - 1;
      const Rf = 1.14 * p.tailR;
      const py = -0.64 - 0.1 * (p.tailR - 1);
      const kx = Math.min(1.3, Math.max(1, e.asp / 1.25));
      const sf = 0.4 * p.featherS;
      const by = -0.46;
      if (s0 === 0) {
        const D = DK(i, closing ? sN : 0, e);
        if (!closing) {
          const t = glide(stg(f, h1, h1 + 0.8 * Lo, 0, 1, 0));
          if (t <= 0) return rest6(i, p, e, B, s0, sN);
          return { x: D.x, y: lerp(D.y, by, t), z: lerp(D.z, 0.3, t), rz: D.rz * (1 - t), s: lerp(D.sc, 0.4, t), zBias: 3 };
        }
        const up = glide(stg(f, s1 + 0.02 * Lc, s1 + 0.4 * Lc, 0, 1, 0));
        const dn = glide(stg(f, s1 + 0.3 * Lc, c1, 0, n, sp));
        if (dn >= 1) return rest6(i, p, e, B, s0, sN);
        const byy = lerp(by, py + Rf, up);
        const bz = lerp(0.3, -0.3, up);
        const bsc = lerp(0.4, sf, up);
        return { x: lerp(0, D.x, dn), y: lerp(byy, D.y, dn), z: lerp(bz, D.z, dn), rz: D.rz * dn, s: lerp(bsc, D.sc, dn), zBias: -8 };
      }
      const j = s0 - 1;
      const q = j === 0 ? 0 : j % 2 ? (j + 1) / 2 : -j / 2;
      const aq = Math.abs(q);
      const qMax = Math.ceil((m - 1) / 2);
      const qMin = -Math.floor((m - 1) / 2);
      const Phi = 1.45 * p.fanW;
      const dphi = m > 1 ? (2 * Phi) / (m - 1) : 0;
      const phi = (q - (qMax + qMin) / 2) * dphi;
      const td = stg(f, s1 + 0.3 * Lc, c1, m - j, n, sp);
      const rise = closing ? 1 - glide(td) : softOut(stg(f, h1 + 0.04 * Lo, h1 + 0.66 * Lo, j, m, sp));
      if (rise <= 0) return rest6(i, p, e, B, s0, sN);
      const fan = closing
        ? 1 - glide(stg(f, s1, s1 + 0.46 * Lc, qMax - aq, qMax + 1, 0.5))
        : settle(stg(f, h1 + 0.3 * Lo, o1, aq, qMax + 1, 0.45), 0.14);
      const sw = clamp01((f - o1) / Math.max(0.02, s1 - o1));
      const env2 = bump2(sw);
      const pc = phi * fan * (1 + 0.07 * p.breathe * env2);
      const fx = kx * Rf * Math.sin(pc);
      const fy = py + Rf * Math.cos(pc);
      const fz = -0.14 - 0.34 * (1 - Math.cos(pc)) - (j % 2) * 0.05;
      const D = DK(i, closing ? sN : s0, e);
      const r = rise;
      return {
        m: M(
          T(lerp(D.x, fx, r), lerp(D.y, fy, r), lerp(D.z, fz, r)),
          RZ(D.rz * (1 - r) - pc * r),
          RX(p.dish * 0.55 * fan * r),
        ),
        s: lerp(D.sc, sf, glide(r)),
        zBias: 1 + (m - j) * 0.02,
      };
    },
  }),

  // 2. Starfish
  cine({
    ...BASE_UNFOLD,
    id: 'starfish',
    name: 'Starfish',
    perCard: 5.2,
    desc: 'The deck uncurls into a five-armed starfish that ripples and turns, then curls back up onto a new photo.',
    params: params([
      G('Layout'),
      whole('arms', 'Arms', 3, 7, 5),
      range('armS', 'Photo size', 0.75, 1.25, 1, 0.01, { unit: '×' }),
      range('reach', 'Reach', 0.8, 1.25, 1, 0.01, { unit: '×' }),
      G('Motion'),
      range('curl', 'Curl', 0, 1, 0.6),
      range('ripple', 'Ripple', 0, 1, 0.5),
      ...COMMON(),
      ...LOOK6,
    ]),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      return calmCam(p, e, beatU(e, p, SF), { ax: 0.24, ay: 0.08 });
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const B = beatU(e, p, SF);
      const { n, f, h1, o1, s1, c1 } = B;
      const s0 = wrap(i - B.k, n);
      const sN = wrap(s0 - 1, n);
      const closing = f >= s1;
      if (n < 2) return rest6(i, p, e, B, s0, sN);
      const A = Math.max(2, Math.min(Math.round(p.arms), n));
      const segs = Math.ceil(n / A);
      const arm = s0 % A;
      const sg = Math.floor(s0 / A);
      const h = e.h;
      const sp = 0.15 + 0.4 * p.stagger;
      const tO = stg(f, h1, o1, s0, n, sp);
      const tC = stg(f, s1, c1, n - 1 - sN, n, sp);
      const ex = Math.min(glide(tO), 1 - glide(tC));
      if (ex <= 0) return rest6(i, p, e, B, s0, sN);
      const S0 = 0.36 * p.armS * Math.pow(Math.min(1, 2 / segs), 0.55);
      const scOf = (k: number) => S0 * Math.pow(0.8, k);
      let d = 0.2 + (h * scOf(0)) / 2;
      for (let k = 0; k < sg; k++) d += ((h * (scOf(k) + scOf(k + 1))) / 2) * 0.96;
      d *= p.reach;
      const u = clamp01((f - h1) / (c1 - h1));
      const turn = drift(u);
      const Th = (-TAU / A) * turn;
      const wv = u;
      const life = bump2(wv);
      const ripple = p.ripple * Math.sin(TAU * 1.5 * wv - sg * 1.3 - (arm * TAU) / A);
      const curl = p.curl * 3.4 * Math.pow(1 - ex, 1.4) + 0.35 * ripple * life;
      const ref = closing ? -TAU / A : 0;
      const base = wrapPi((arm * TAU) / A + ref) + (Th - ref);
      const rot = base + curl * d;
      const th = HALF + rot;
      const R = d * Math.pow(ex, 0.8);
      const kx = Math.min(1.25, Math.max(1, e.asp / 1.25));
      const x = kx * R * Math.cos(th);
      const y = R * Math.sin(th) - 0.03;
      const z = (0.05 + 0.22 * life * ripple) * sg * ex;
      const D = DK(i, closing ? sN : s0, e);
      const ee = smoother(0, 1, ex);
      return {
        m: M(T(lerp(D.x, x, ex), lerp(D.y, y, ex), lerp(D.z, z, ex)), RZ(lerp(D.rz, rot, ee)), RX(0.3 * life * ripple * sg * ex)),
        s: lerp(D.sc, scOf(sg), ee),
        zBias: 2 - sg * 0.15 - s0 * 0.002,
      };
    },
  }),

  // 3. Nautilus
  cine({
    ...BASE_UNFOLD,
    id: 'nautilus',
    name: 'Nautilus',
    perCard: 5.6,
    desc: 'The deck spirals out into a nautilus shell of shrinking photos that dives one chamber deeper to a new hero.',
    params: params([
      G('Layout'),
      range('shellS', 'Shell size', 0.75, 1.2, 1, 0.01, { unit: '×' }),
      range('shrink', 'Chamber shrink', 0.7, 0.86, 0.79),
      range('chambers', 'Chambers per turn', 4.5, 9, 6.2, 0.1),
      range('curlC', 'Turn with shell', 0, 1, 0.7),
      range('gapK', 'Gap', 0.85, 1.3, 1),
      G('Motion'),
      ...COMMON(),
      ...LOOK6,
    ]),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      return calmCam(p, e, beatU(e, p, NT), { ax: 0.26, ay: 0.06, ex: 0.05 });
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const B = beatU(e, p, NT);
      const { n, f, h1, o1, s1, c1, Lo, Lc } = B;
      const s0 = wrap(i - B.k, n);
      const sN = wrap(s0 - 1, n);
      const closing = f >= s1;
      if (n < 2) return rest6(i, p, e, B, s0, sN);
      const q = p.shrink;
      const Dl = TAU / p.chambers;
      const S0 = 0.66 * p.shellS;
      const R0 = S0 * e.h * 0.88 * p.gapK;
      const sp = 0.1 + 0.2 * p.stagger;
      const th0 = PI * 1.02;
      const cx = R0 * 0.3;
      const cy = -0.24;
      const cham = (ch: number) => {
        const ang = th0 - ch * Dl;
        const r = R0 * Math.pow(q, ch);
        return {
          x: cx + r * Math.cos(ang),
          y: cy + r * Math.sin(ang),
          z: -0.05 * ch + (ch < 0 ? 2.4 * Math.pow(-ch, 1.7) : 0),
          rz: -ch * Dl * p.curlC,
          sc: S0 * Math.pow(q, ch),
        };
      };
      const dive = drift(stg(f, o1 - 0.15 * Lo, s1, 0, 1, 0));
      let ch: number;
      let t: number;
      let o = 1;
      let s: number;
      let zb: number;
      if (!closing) {
        t = glide(stg(f, h1, h1 + 0.5 * Lo, 0, 1, 0));
        if (t <= 0) return rest6(i, p, e, B, s0, sN);
        ch = s0 * glide(stg(f, h1 + 0.12 * Lo, o1, s0, n, sp)) - dive;
        if (s0 === 0) o = 1 - smoother(0.3, 0.75, dive);
        s = s0;
        zb = 2 - ch * 0.05 - s * 0.01;
      } else {
        t = 1 - glide(stg(f, s1 + 0.46 * Lc, c1, 0, 1, 0));
        if (t <= 0) return rest6(i, p, e, B, s0, sN);
        ch = s0 === 0 ? 0 : (s0 - 1) * (1 - glide(stg(f, s1, s1 + 0.68 * Lc, n - 1 - sN, n, sp * 0.6)));
        if (s0 === 0) o = smoother(s1 + 0.05 * Lc, s1 + 0.4 * Lc, f);
        s = sN;
        zb = s0 === 0 ? -6 : 2 - ch * 0.05 - s * 0.01;
      }
      const C = cham(ch);
      const D = DK(i, s, e);
      return {
        x: lerp(D.x, C.x, t),
        y: lerp(D.y, C.y, t),
        z: lerp(D.z, C.z, t),
        rz: lerp(D.rz, C.rz, t),
        s: lerp(D.sc, C.sc, t),
        o,
        zBias: zb,
      };
    },
  }),

  // 4. Propeller
  cine({
    ...BASE_UNFOLD,
    id: 'propeller',
    name: 'Propeller',
    perCard: 5.4,
    desc: 'The deck fans open into two counter-turning propellers whose blades feather flat to show each photo.',
    params: params([
      G('Layout'),
      range('bladeS', 'Blade size', 0.8, 1.2, 1, 0.01, { unit: '×' }),
      range('rotorGap', 'Rotor depth', 0, 1, 0.5),
      seg('spinDir', 'Spin', { cw: 'Clockwise', ccw: 'Counter-clockwise' }, 'cw'),
      G('Motion'),
      whole('turnsP', 'Turns', 1, 3, 1),
      range('pitch', 'Blade pitch', 0, 1, 0.6),
      ...COMMON(),
      ...LOOK6,
    ]),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      return calmCam(p, e, beatU(e, p, PR), { ax: 0.36, ex: 0.15, ey: 0.12 });
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const B = beatU(e, p, PR);
      const { n, f, h1, o1, s1, c1, Lo, Lc } = B;
      const s0 = wrap(i - B.k, n);
      const sN = wrap(s0 - 1, n);
      const closing = f >= s1;
      if (n < 2) return rest6(i, p, e, B, s0, sN);
      const rot = s0 % 2;
      const b = Math.floor(s0 / 2);
      const m = rot ? Math.floor(n / 2) : Math.ceil(n / 2);
      const sp = 0.3 + 0.4 * p.stagger;
      const g = closing
        ? 1 - glide(stg(f, s1 + 0.52 * Lc, c1, n - 1 - sN, n, sp * 0.25))
        : glide(stg(f, h1, h1 + 0.46 * Lo, s0, n, sp * 0.25));
      if (g <= 0) return rest6(i, p, e, B, s0, sN);
      const w0 = h1 + 0.22 * Lo;
      const w1 = s1 + 0.5 * Lc;
      const u = clamp01((f - w0) / (w1 - w0));
      const sg = p.spinDir === 'ccw' ? 1 : -1;
      const Th = sg * TAU * Math.round(p.turnsP) * spinU(u) * (rot ? -1 : 1);
      const spd = spinV(u);
      const ex = closing
        ? 1 - glide(stg(f, s1, s1 + 0.52 * Lc, b, m, 0.25))
        : settle(stg(f, h1 + 0.22 * Lo, o1, b, m, 0.25), 0.12);
      const off = wrapPi((b * TAU) / Math.max(1, m) + (rot ? PI / Math.max(1, m) : 0));
      const a = Th + ex * off;
      const sb = (rot ? 0.5 : 0.38) * p.bladeS;
      const Rb = 0.1 + 0.12 * ex + (e.h * sb) / 2;
      const zr = (rot ? -0.3 : 0.3) * p.rotorGap;
      const pitch = (p.pitch * 1.1 * spd + 0.2) * (rot ? -1 : 1) * ex;
      const D = DK(i, closing ? sN : s0, e);
      const ge = g;
      const ang = ge < 1 ? lerp(D.rz, wrapPi(a), ge) : a;
      const px = -Math.sin(a) * Rb;
      const py = Math.cos(a) * Rb;
      return {
        m: M(T(lerp(D.x, px, ge), lerp(D.y, py, ge), lerp(D.z, zr * ex, ge)), RZ(ang), RY(pitch)),
        s: lerp(D.sc, sb, glide(ge)),
        zBias: lerp(-(closing ? sN : s0) * 0.2, rot ? 0 : 1, ex),
      };
    },
  }),

  // 5. Folding Screen
  cine({
    ...BASE_UNFOLD,
    id: 'folding-screen',
    name: 'Folding Screen',
    perCard: 5.6,
    desc: 'The deck unfolds hinge by hinge into a zigzag folding screen, ripples, then folds up onto a new photo.',
    params: params([
      G('Layout'),
      range('panelS', 'Panel size', 0.4, 0.75, 0.62),
      range('pleat', 'Pleat angle', 0.3, 1.2, 0.95),
      range('curve', 'Curve away', 0, 1, 0.75),
      G('Motion'),
      range('wave', 'Ripple', 0, 1, 0.7),
      ...COMMON(),
      ...LOOK6,
    ]),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      return calmCam(p, e, beatU(e, p, FS), FS_CAM);
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const B = beatU(e, p, FS);
      const { n, f, h1, o1, s1, c1, Lo, Lc } = B;
      const s0 = wrap(i - B.k, n);
      const sN = wrap(s0 - 1, n);
      const closing = f >= s1;
      if (n < 2) return rest6(i, p, e, B, s0, sN);
      const g = closing
        ? 1 - glide(stg(f, s1 + 0.64 * Lc, c1, 0, 1, 0))
        : glide(stg(f, h1, h1 + 0.36 * Lo, 0, 1, 0));
      if (g <= 0) return rest6(i, p, e, B, s0, sN);
      const sp = 0.25 + 0.3 * p.stagger;
      const sc = p.panelS;
      const W = e.h * 0.8 * sc * (e.w / (e.h * 0.8));
      const chain = s0 === 0 ? 0 : s0 % 2 ? (s0 + 1) / 2 : s0 / 2;
      const dir = s0 === 0 ? 1 : s0 % 2 ? 1 : -1;
      const half = Math.ceil((n - 1) / 2);
      const sw = clamp01((f - h1 - 0.55 * Lo) / Math.max(0.02, s1 + 0.35 * Lc - h1 - 0.55 * Lo));
      const wpos = lerp(-1.5, half + 1.5, sw);
      const wAmp = 0.75 * p.wave * glide(sw / 0.25) * glide((1 - sw) / 0.25);
      const open = (j: number) =>
        closing
          ? 1 - glide(stg(f, s1, s1 + 0.7 * Lc, half - j, half, sp))
          : settle(stg(f, h1 + 0.2 * Lo, o1, j - 1, half, sp), 0.12);
      const beta = p.pleat;
      const gam = p.curve * 0.4;
      const target = (j: number) =>
        j * gam + (j % 2 ? beta : -beta) * (1 - wAmp * Math.exp(-Math.pow(j - wpos, 2) * 1.2));
      let px = W / 2;
      let pz = 0;
      let ps = 0;
      let cx = 0;
      let cz = 0;
      for (let j = 1; j <= chain; j++) {
        const ex = open(j);
        const fold = j % 2 ? (closing && j === 1 ? -PI : PI) : 0;
        ps = lerp(fold, target(j), ex);
        cx = px + (Math.cos(ps) * W) / 2;
        cz = pz - (Math.sin(ps) * W) / 2 + (1 - ex) * 0.004 * j * (j === 1 && closing ? 1 : -1);
        px += Math.cos(ps) * W;
        pz -= Math.sin(ps) * W;
      }
      const D = DK(i, closing ? sN : s0, e);
      const ge = g;
      const x = dir * cx;
      const yaw = dir * ps;
      const eye = calmCam(p, e, B, FS_CAM).eye;
      const flat = chain === 0 ? 1 : 1 - open(1);
      let m = M(T(lerp(D.x, x, ge), lerp(D.y, 0, ge), lerp(D.z, cz, ge)), RY(yaw), RZ(D.rz * (1 - ge)));
      m = faceOut(m, eye);
      return {
        m,
        s: lerp(D.sc, sc, ge),
        zBias: -(closing ? sN : s0) * 0.2 * Math.max(flat, 1 - ge) + (chain ? 0 : 0.001),
      };
    },
  }),

  // 6. Firework
  cine({
    ...BASE_UNFOLD,
    id: 'firework',
    name: 'Firework',
    perCard: 3.5,
    desc: 'The deck shoots up and bursts into a hanging shell of photos that droop and fall back onto a new photo.',
    params: params([
      G('Layout'),
      range('burstR', 'Burst size', 0.75, 1.25, 1, 0.01, { unit: '×' }),
      range('sparkS', 'Photo size', 0.8, 1.3, 1, 0.01, { unit: '×' }),
      range('height', 'Burst height', 0, 1, 0.4),
      G('Motion'),
      range('droop', 'Droop', 0, 1, 0.6),
      range('twinkle', 'Twinkle', 0, 1, 0.7),
      ...COMMON(),
      ...LOOK,
    ]),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      return liveCam(p, e, beatU(e, p, FW), { ax: 0.28, ty: 0.12 * p.height, ay: 0.08 });
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const B = beatU(e, p, FW);
      const { n, f, h1, o1, s1, c1, Lo, Lc } = B;
      const s0 = wrap(i - B.k, n);
      const sN = wrap(s0 - 1, n);
      const closing = f >= s1;
      if (n < 2) return rest(i, p, e, B, s0, sN);
      const sp = 0.3 + 0.5 * p.stagger;
      const crouch = -0.06 * bump((f - h1 + 0.07) / 0.08) * (f < h1 + 0.01 ? 1 : 0);
      const yb = 0.02 + 0.3 * p.height;
      const sb = 0.3 * p.sparkS * Math.pow(Math.min(1, 14 / n), 0.35);
      const Rb = 0.86 * p.burstR * Math.min(1.3, Math.max(1, e.asp / 1.25));
      const lt = stg(f, h1, h1 + 0.32 * Lo, s0, n, 0.18);
      const launchV = expoIn(lt);
      const tb = h1 + 0.32 * Lo;
      const bt = clamp01((f - tb) / (o1 + 0.4 * (s1 - o1) - tb));
      const burst = expoOut(bt);
      const tC = stg(f, s1, c1, n - 1 - sN, n, sp);
      const home = fallIn(tC);
      if (!closing && lt <= 0) return rest(i, p, e, B, s0, sN, { dy: crouch, squeeze: false });
      if (closing && tC >= 1) return rest(i, p, e, B, s0, sN);
      const d0 = fiboVec(s0, n);
      const hang = clamp01((f - tb) / (s1 + 0.3 * Lc - tb));
      const ry = 0.8 * hang + 0.3 * burst;
      const dx = d0[0] * Math.cos(ry) + d0[2] * Math.sin(ry);
      const dz = -d0[0] * Math.sin(ry) + d0[2] * Math.cos(ry);
      const dy = d0[1];
      const R = Rb * burst * (1 + 0.1 * hang);
      const fallT = Math.max(0, f - (o1 + 0.35 * (s1 - o1)));
      const droop = p.droop * 16 * fallT * fallT;
      const sx = dx * R * 1.15;
      const sy = yb + dy * R * 0.85 - droop;
      const sz = dz * R * 0.45;
      const spin = (e.rnd(i, 9) - 0.5) * 1.6 * burst * (1 - home);
      const Dl = DK(i, s0, e);
      const DN = DK(i, sN, e);
      let x = lerp(Dl.x, 0, launchV);
      let y = lerp(Dl.y, yb, launchV) - s0 * 0.03 * launchV * (1 - burst);
      let z = lerp(Dl.z, 0, launchV);
      let sc = lerp(Dl.sc, sb, smoother(0, 1, lt));
      if (bt > 0) {
        x = sx;
        y = sy;
        z = sz;
        sc = sb;
      }
      if (closing) {
        x = lerp(x, DN.x, home);
        y = lerp(y, DN.y, home);
        z = lerp(z, DN.z, home);
        sc = lerp(sb, DN.sc, expoIn(tC));
      }
      const tw = p.twinkle * bump((bt - 0.02 - e.rnd(i, 5) * 0.15) / 0.25);
      return {
        x,
        y,
        z,
        rz: lerp(Dl.rz * (1 - launchV) + spin, DN.rz, closing ? home : 0),
        s: sc,
        zBias: closing ? lerp(1, -sN * 0.2, home) : lerp(-s0 * 0.2, 1, launchV),
        glare: tw,
        glareP: lerp(-0.4, 1.6, clamp01((bt - e.rnd(i, 5) * 0.15) / 0.3)),
      };
    },
  }),

  // 7. Horizon Swell
  cine({
    id: 'horizon-swell',
    name: 'Horizon Swell',
    cat: 'unfold',
    isNew: true,
    pro: true,
    n: 10,
    aspect: 0.8,
    frame: '5:4',
    cardH: 0.5,
    step: true,
    perCard: 5,
    fov: 32,
    desc: 'A swell rolls in across a floor of photos from the horizon, standing them up as it passes, and delivers a hero at your feet.',
    style: LIT,
    params: params([
      G('Layout'),
      whole('colsH', 'Columns', 7, 13, 11, { step: 2 }),
      range('gapH', 'Gap', 0.03, 0.3, 0.1),
      range('heroS', 'Hero size', 1.4, 2.8, 2.2, 0.01, { unit: '×' }),
      range('camLow', 'Camera height', 0.2, 1, 0.5),
      G('Motion'),
      range('swellH', 'Swell height', 0.3, 1, 0.9),
      range('swellW', 'Swell width', 0.3, 1.2, 0.6),
      range('heroP', 'Hero hold', 0, 1, 0.5),
      G('Look'),
      range('sway', 'Camera drift', 0, 1, 0.5),
      GLARE,
      MBLUR6,
    ]),
    fill: Grey0TemplateParameters => ({ count: Math.round(nP(Grey0TemplateParameters).colsH) * 14 }),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const { f } = beatSimple(e);
      const hs = smoother(0.4, 0.62, f) * (1 - smoother(0.7 + 0.08 * p.heroP, 0.9 + 0.05 * p.heroP, f));
      const ey = -0.3 + p.camLow * 1.6;
      return unfit(e, [p.sway * 0.3 * Math.sin(TAU * e.p), ey - 0.12 * hs, 3.75 - 0.15 * hs], [0, -0.78 + 0.12 * hs, -0.8]);
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const C = Math.round(p.colsH);
      const NR = 14;
      const c = i % C;
      const j = Math.floor(i / C);
      const { k, f } = beatSimple(e);
      const pz = e.h * (1 + p.gapH);
      const px = e.w * (1 + p.gapH);
      const zH = 0.5;
      const yF = -1;
      const s = k + 0.2 * f + 0.8 * smoother(0.76, 1, f);
      const b = belt(j, -s, NR, 3);
      const q = b.q;
      const zc = zH - q * pz;
      const x = (c - (C - 1) / 2) * px;
      const tw = win(f, 0.03, 0.48);
      const zw = lerp(zH - 9 * pz, zH, 0.5 - 0.5 * Math.cos(PI * tw));
      const amp = p.swellH * (0.3 + 0.7 * glide(tw)) * smoother(0, 0.12, f) * (1 - smoother(0.42, 0.6, f));
      const wd = (0.3 + p.swellW * 0.9) * (0.6 + 0.4 * glide(tw));
      const wave =
        amp * Math.exp(-Math.pow((zc - zw) / wd, 2)) * (zc > zH ? Math.exp(-Math.pow((zc - zH) / 0.3, 2)) : 1);
      const isHero = c === (C - 1) / 2 && b.A === k;
      const a1 = 0.68 + 0.08 * p.heroP;
      const down = glide(win(f, a1, a1 + 0.2));
      let stand = Math.min(1, wave);
      const lift = wave * e.h * 0.35;
      const sc = 1;
      let glr: Record<string, any> = {};
      if (isHero) {
        const hu = settle(win(f, 0.4, 0.68), 0.16) * (1 - down);
        stand = 1 - (1 - stand * (1 - smoother(0.4, 0.52, f))) * (1 - hu);
        glr = glareAt(p, win(f, 0.5, 0.82));
      }
      const o = clamp01((9.6 - q) / 3);
      return {
        m: M(T(x, yF + lift, zc + e.h / 2), RX((-PI / 2) * (1 - stand)), T(0, (e.h * sc) / 2, 0)),
        s: sc,
        o,
        img: imgOf(b.A, c, e),
        zBias: isHero ? 4 * Math.min(1, stand * 3) : stand * 0.5,
        ...glr,
      };
    },
  }),

  // 8. Paper Ball
  cine({
    id: 'paper-ball',
    name: 'Paper Ball',
    cat: 'unfold',
    isNew: true,
    pro: true,
    n: 8,
    aspect: 0.8,
    frame: '5:4',
    cardH: 1.56,
    step: true,
    perCard: 6,
    fov: 30,
    desc: 'The photo is scrunched into a paper ball, tossed and bounced, then smoothed open as the next photo.',
    style: LIT,
    params: params([
      G('Layout'),
      range('ballS', 'Ball size', 0.25, 0.6, 0.42),
      range('tossH', 'Toss height', 0, 1, 0.6),
      range('bounceW', 'Bounce spread', 0, 1, 0.6),
      seg('side', 'Toss to', { l: 'Left', r: 'Right', alt: 'Alternate' }, 'alt'),
      G('Motion'),
      range('crush', 'Crumple', 0.4, 1, 1),
      range('twistC', 'Twist', 0, 1, 0.5),
      range('bounceE', 'Bounce', 0, 1, 0.55),
      range('restP', 'Hero hold', 0, 1, 0.5),
      G('Look'),
      CREEP,
      range('ballDim', 'Ball shade', 0, 0.4, 0.12),
      GLARE,
      MBLUR6,
    ]),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const { f } = beatSimple(e);
      const T6 = pbBeat(p);
      const push = smoother(0, T6.c0 + 0.04, f) * (1 - smoother(T6.c0 + 0.02, T6.c0 + 0.18, f));
      const wide = smoother(T6.c0 + 0.04, T6.c0 + 0.2, f) * (1 - smoother(T6.tH - 0.1, T6.o1, f));
      const d = e.D * (1 - 0.05 * p.creep * push + 0.1 * wide);
      return { eye: [0.06 * wide * Math.sin(TAU * f), 0.04 * wide, d], target: [0, -0.12 * wide, 0] };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const { k, f } = beatSimple(e);
      if (i !== k % n) return { o: 0, zBias: 0 };
      const T6 = pbBeat(p);
      const { c0, c1, t0, tB, tC, tD, tH, o0, o1, e: bounceEl } = T6;
      const side = p.side === 'l' ? -1 : p.side === 'r' ? 1 : k % 2 ? 1 : -1;
      const bs = p.ballS;
      const fl = -0.78 * Math.min(1, e.asp < 1 ? 1.2 : 1);
      const W = (0.35 + 0.5 * p.bounceW) * Math.max(0.7, Math.min(1.25, e.asp));
      const rB = e.h * bs * 0.42;
      const yF = fl + rB;
      const H: Grey0Vector3 = [0, 0, 0];
      const B: Grey0Vector3 = [side * W, yF, -0.7];
      const C: Grey0Vector3 = [-side * W * 0.45, yF, -0.25];
      const D: Grey0Vector3 = [side * W * 0.15, yF, 0.05];
      let pos: Grey0Vector3 = H;
      let img = k;
      const cr = smoother(c0, c1, f);
      const op = smoother(o0, o1, f);
      const ball = Math.min(cr, 1 - op);
      const ant = bump2(seg01(f, c0 - 0.06, c0 + 0.03)) * 0.02;
      const crumple = p.crush * ball;
      const s = lerp(1, bs, smoother(0, 1, ball)) * (1 - ant);
      if (f > t0 && f < tH) {
        const xz = hermite3([t0, tB, tC, tD, tH], [H, B, C, D, H], f);
        let y: number;
        if (f < tB) {
          const u = seg01(f, t0, tB);
          const ue = u * u * (2 - u);
          y = lerp(0, yF, ue) + 4 * (0.3 + 0.5 * p.tossH) * ue * (1 - ue);
        } else if (f < tC) {
          const u = seg01(f, tB, tC);
          y = yF + 4 * (0.45 * bounceEl + 0.05) * u * (1 - u);
        } else if (f < tD) {
          const u = seg01(f, tC, tD);
          y = yF + 4 * (0.18 * bounceEl * bounceEl + 0.02) * u * (1 - u);
        } else {
          const u = seg01(f, tD, tH);
          const ue = 1 - (1 - u) * (1 - u) * (1 + u);
          y = lerp(yF, 0, ue) + 4 * (0.14 + 0.1 * p.tossH) * ue * (1 - ue);
        }
        pos = [xz[0], y, xz[2]];
      }
      const gs = (t: number, a: number) => a * Math.exp(-Math.pow((f - t) / 0.022, 2));
      const sq = gs(tB, 0.12 * bounceEl) + gs(tC, 0.08 * bounceEl) + gs(tD, 0.05);
      if (f > (tB + tC) / 2) img = k + 1;
      const rz = p.twistC * 0.9 * (e.rnd(k, 2) > 0.5 ? 1 : -1) * (smoother(c0, c1, f) - smoother(o0, o1, f));
      const rot = rz + side * TAU * smoother(t0, o1, f);
      const settleV = 1 + 0.015 * bump2(seg01(f, o1 - 0.06, 1));
      let glare = 0;
      let glareP = 0;
      if (f > o0 + 0.06) {
        const g = seg01(f, o1 - 0.06, o1 + 0.12);
        ({ glare, glareP } = rollGlare(g, p.glareS));
      }
      const sy = 1 - sq;
      const sx = 1 + sq * 0.8;
      const tilt = 0.25 * ball * Math.sin(TAU * f * 2 + k);
      return {
        m: M(T(pos[0], pos[1], pos[2]), S(sx, sy, 1), RZ(rot), RX(tilt * 0.4), RY(tilt * 0.3)),
        s: s * settleV,
        crumple,
        crSeed: ((k % n) * 0.618) % 1,
        b: 1 - p.ballDim * ball,
        img: img % n,
        glare,
        glareP,
        zBias: 1,
      };
    },
  }),

  // 9. Paper Moths
  cine({
    id: 'paper-moths',
    name: 'Paper Moths',
    cat: 'unfold',
    isNew: true,
    pro: true,
    n: 9,
    aspect: 1.25,
    frame: '5:4',
    cardH: 0.6,
    dur: 16,
    fov: 30,
    desc: 'A grid of photos takes off flapping like paper moths, wheels round and lands in new places.',
    style: LIT,
    params: params([
      G('Layout'),
      range('gapM', 'Gap', 0, 0.3, 0.07),
      range('flyS', 'Size in flight', 0.4, 1, 0.66),
      range('loopR', 'Loop size', 0.3, 1.2, 0.75),
      G('Motion'),
      range('flap', 'Wing beat', 0, 1, 0.65),
      range('beatHz', 'Beat speed', 0.5, 2, 1, 0.01, { unit: '×' }),
      range('bank', 'Bank', 0, 1, 0.5),
      range('staggerM', 'Stagger', 0, 1, 0.55),
      range('restP', 'Grid hold', 0, 1, 0.5),
      G('Look'),
      range('creep', 'Camera drift', 0, 1, 0.5),
      GLARE,
      MBLUR,
    ]),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const ph = e.p;
      const air = pmAir(ph, p);
      return {
        eye: [
          0.12 * p.creep * Math.sin(TAU * ph) + 0.006 * wobble(ph, 0.4, 3),
          0.05 * p.creep * Math.cos(TAU * ph) + 0.005 * wobble(ph, 0.1, 2),
          e.D * (1 + 0.14 * air),
        ],
        target: [0, 0, 0],
      };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const ph = e.p;
      const hold = 0.1 + 0.1 * p.restP;
      const fly = 0.5 - hold;
      const perm = (j: number) => (n - 1 - j + 2) % n;
      const slotA = i;
      const slotB = perm(i);
      const half = ph < 0.5 ? 0 : 1;
      const q0 = ph - half * 0.5;
      const from = half ? slotB : slotA;
      const to = half ? slotA : slotB;
      const G0 = pmSlot(from, p, e);
      const G1 = pmSlot(to, p, e);
      const sw = G0.w;
      if (q0 < hold) return { m: T(G0.x, G0.y, 0), w: G0.w, h: G0.h };
      const st = p.staggerM * 0.1;
      const a = st * e.rnd(i, 1 + half);
      const q = seg01(q0, hold + a, 0.5 - (st - a) - 0.005);
      const tk = smoother(0, 0.18, q);
      const ld = smoother(0.8, 1, q);
      const go = smoother(0.08, 0.88, q);
      const th = TAU * (e.rnd(i, 4 + half) + q * (0.8 + 0.4 * e.rnd(i, 6))) * (e.rnd(i, 7) > 0.5 ? 1 : -1);
      const R = p.loopR * (0.7 + 0.5 * e.rnd(i, 8)) * Math.max(0.8, Math.min(1.3, e.asp));
      const env2 = Math.sin(PI * go);
      const x = lerp(G0.x, G1.x, go) * (1 - 0.3 * env2) + env2 * R * Math.cos(th) * 0.9;
      const y = lerp(G0.y, G1.y, go) * (1 - 0.35 * env2) + env2 * R * 0.42 * Math.sin(th) + 0.08 * Math.sin(PI * q);
      const z = 0.55 * Math.sin(PI * Math.min(1, q * 1.15)) + env2 * 0.45 * Math.sin(th * 0.5 + i);
      const vx = -Math.sin(th) * env2;
      const vy = Math.cos(th) * env2;
      const s = lerp(1, p.flyS, Math.min(tk, 1 - ld));
      const hz = (5 + 2 * e.rnd(i, 9)) * p.beatHz;
      const ph2 = (q * fly * 16 * hz) / 16;
      const fa = p.flap * Math.min(tk, 1 - smoother(0.82, 1, q) * 0.85) * (1 - smoother(0.97, 1, q));
      const wing = fa * (Math.sin(TAU * ph2 * (1 - 0.3 * ld)) * 1.3 + 0.5);
      let glare = 0;
      let glareP = 0;
      if (q > 0.9) ({ glare, glareP } = rollGlare(seg01(q, 0.9, 1) * 1.2, p.glareS));
      return {
        m: M(T(x, y, z), RZ(-p.bank * 0.5 * vx * vy), RY(p.bank * 0.45 * vx), RX(-p.bank * 0.3 * vy), S(s, s, 1)),
        w: sw,
        h: G0.h,
        bend: (wing * 2.2) / (sw * s),
        zBias: 0.5 + z,
        glare,
        glareP,
      };
    },
  }),

  // 10. Paper Spring
  cine({
    id: 'paper-spring',
    name: 'Paper Spring',
    cat: 'unfold',
    isNew: true,
    pro: true,
    n: 10,
    aspect: 0.8,
    frame: '5:4',
    cardH: 0.8,
    dur: 15,
    fov: 30,
    desc: 'A strip of photos wound into a coil is yanked out straight, glides along, and springs back into a coil.',
    style: LIT,
    params: params([
      G('Layout'),
      range('turnsC', 'Coil turns', 1.2, 3, 1.6, 0.05),
      range('gapC', 'Gap', 0, 0.3, 0.06),
      range('riseC', 'Coil height', 0.6, 1.4, 1, 0.01, { unit: '×' }),
      G('Motion'),
      range('spinC', 'Coil spin', 0, 2, 1, 1, { unit: ' turns' }),
      range('boing', 'Bounce', 0, 1, 0.6),
      range('panC', 'Row glide', 0, 1, 0.6),
      range('restP', 'Row hold', 0, 1, 0.5),
      G('Look'),
      range('innerShade', 'Inner shade', 0, 0.8, 0.55),
      range('glareS', 'Row glare', 0, 1, 0.5),
      MBLUR,
    ]),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const c = psCoil(e.p, p);
      return {
        eye: [
          0.008 * wobble(e.p, 0.2, 3),
          0.1 + 0.25 * Math.min(1, c) + 0.006 * wobble(e.p, 0.7, 2),
          e.D * (1.02 + 0.36 * Math.min(1, c)),
        ],
        target: [0, 0, 0],
      };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const ph = e.p;
      const pitch = e.w * (1 + p.gapC);
      const L = n * pitch;
      const c = Math.max(1e-3, psCoil(ph, p));
      const T5 = psTimes(p);
      const k0 = (p.turnsC * TAU) / L;
      const kap = c * k0;
      const beta = (p.riseC * e.h * 1.12 * k0) / TAU;
      const pan = p.panC * pitch * 2.2 * (smoother(T5.s1, T5.r0, ph) - smoother(T5.r0, T5.r1, ph));
      const s = (i - (n - 1) / 2) * pitch - pan;
      const tb = seg01(ph, T5.r1 - 0.03, T5.r1 + 0.2);
      const jos = tb > 0 && tb < 1 ? p.boing * 0.35 * Math.exp(-4 * tb) * Math.sin(TAU * 2.2 * tb) : 0;
      const spin = TAU * Math.round(p.spinC) * ph;
      const phi = kap * s + spin * c;
      const R = 1 / kap;
      const x = Math.sin(phi) * R;
      const z = (Math.cos(phi) - 1) * R + c * c * R;
      const y = -beta * c * (1 + jos) * s;
      const X: Grey0Vector3 = [Math.cos(phi), -beta * c * (1 + jos), -Math.sin(phi)];
      const Z: Grey0Vector3 = [Math.sin(phi), 0, Math.cos(phi)];
      const front = Math.cos(phi) * Math.min(1, c * 3) + (1 - Math.min(1, c * 3));
      let glare = 0;
      let glareP = 0;
      if (ph > T5.s0 && ph < T5.r0) {
        ({ glare, glareP } = rollGlare(seg01(ph, T5.s1 - 0.02, T5.s1 + 0.1) * 1.2 - s / (L * 0.8), p.glareS));
      }
      return {
        m: frame3(x, y, z, X, Z),
        bend: kap,
        b: 1 - p.innerShade * (1 - Math.max(0, front)) * 0.9,
        glare,
        glareP,
      };
    },
  }),

  // 11. Paper Burst
  cine({
    id: 'paper-burst',
    name: 'Paper Burst',
    cat: 'unfold',
    isNew: true,
    pro: true,
    n: 12,
    aspect: 0.8,
    frame: '5:4',
    cardH: 0.7,
    dur: 22,
    fov: 30,
    desc: 'A collage of photos is scrunched into paper balls that cluster, burst out and smooth open in new places.',
    style: LIT,
    params: params([
      G('Layout'),
      range('loose', 'Collage mess', 0, 1, 0.5),
      range('overlap', 'Overlap', 0, 1, 0.4),
      range('clusterR', 'Cluster size', 0.2, 0.7, 0.3),
      G('Motion'),
      range('burstZ', 'Burst toward you', 0, 1, 0.6),
      range('spinB', 'Cluster spin', 0, 1, 0.5),
      range('crushB', 'Crumple', 0.4, 1, 1),
      range('staggerB', 'Stagger', 0, 1, 0.5),
      range('restP', 'Collage hold', 0, 1, 0.5),
      G('Look'),
      range('ballDim', 'Ball shade', 0, 0.4, 0.12),
      range('glareS', 'Landing glare', 0, 1, 0.55),
      MBLUR6,
    ]),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const q = wrap(e.p, 0.5);
      const B = pbTimes(p);
      const mid = smoother(B.c0, B.g1, q) * (1 - smoother(B.b0, B.b1, q));
      return { eye: [0, 0, e.D * (1 - 0.12 * mid)], target: [0, 0, 0] };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const ph = e.p;
      const half = ph < 0.5 ? 0 : 1;
      const q = ph - half * 0.5;
      const B = pbTimes(p);
      const perm = (j: number) => (j * 5 + 3) % n;
      const A = pbSlot(half ? perm(i) : i, p, e);
      const Bs = pbSlot(half ? i : perm(i), p, e);
      if (q < B.c0) return { x: A.x, y: A.y, z: A.z, rz: A.rz, s: A.s, zBias: A.z };
      const dist = Math.min(1, Math.hypot(A.x / e.asp, A.y));
      const st = p.staggerB * 0.05;
      const tc = B.c0 + (1 - dist) * st;
      const cr = smoother(tc, tc + 0.08, q);
      const tg = B.g0 + (1 - dist) * st * 0.6;
      const ga = smoother(tg, B.g1, q);
      const spin = p.spinB * TAU * 0.5 * smoother(B.g0, B.b0 + 0.04, q);
      const fb = fiboVec(i, n);
      const ca = Math.cos(spin);
      const sa = Math.sin(spin);
      const rc = p.clusterR * (1 - 0.1 * bump2(seg01(q, B.b0 - 0.07, B.b0 + 0.03)));
      const C: Grey0Vector3 = [(fb[0] * ca + fb[2] * sa) * rc, fb[1] * rc, (-fb[0] * sa + fb[2] * ca) * rc + 0.3];
      const tb = B.b0 + e.rnd(i, 3 + half) * 0.02;
      const bu = seg01(q, tb, B.b1);
      const be = glide(bu);
      const op = smoother(0.12, 0.8, bu);
      let x = lerp(A.x, C[0], ga);
      let y = lerp(A.y, C[1], ga);
      let z = lerp(A.z, C[2], ga);
      let rz = lerp(A.rz, A.rz + 2.5 * (e.rnd(i, 5) - 0.5), ga);
      if (bu > 0) {
        x = lerp(C[0], Bs.x, be);
        y = lerp(C[1], Bs.y, be);
        z = lerp(C[2], Bs.z, be) + p.burstZ * 1.1 * bump2(Math.pow(bu, 0.8)) * (1 - be * 0.5);
        rz = lerp(rz, Bs.rz, smoother(0, 1, bu));
      }
      const ball = bu > 0 ? 1 - op : cr;
      const ss = bu > 0 ? Bs.s : A.s;
      const sp = 1 + 0.025 * bump2(seg01(bu, 0.55, 1));
      let glare = 0;
      let glareP = 0;
      if (bu > 0.55) ({ glare, glareP } = rollGlare(seg01(bu, 0.55, 1), p.glareS));
      return {
        m: M(T(x, y, z), RZ(rz)),
        s: ss * lerp(1, 0.44, smoother(0, 1, ball)) * sp,
        crumple: p.crushB * ball,
        b: 1 - p.ballDim * ball,
        glare,
        glareP,
        zBias: bu > 0 ? z + 1 : z,
      };
    },
  }),

  // 12. Star Book
  cine2({
    id: 'star-book',
    name: 'Star Book',
    cat: 'unfold',
    isNew: true,
    pro: true,
    n: 8,
    aspect: 0.8,
    frame: '5:4',
    cardH: 1.5,
    step: true,
    perCard: 5.6,
    fov: 30,
    desc: 'A book of photos fans open round its spine into a spinning star, then folds shut with a new photo on the cover.',
    style: LIT,
    params: params([
      G('Layout'),
      range('pull', 'Open view', 1.3, 2.5, 1.8, 0.01, { unit: '×' }),
      range('elev', 'View height', 0, 0.8, 0.38),
      G('Motion'),
      whole('turnsW', 'Extra turns', 0, 2, 0),
      HOLD_H('Cover hold'),
      G('Look'),
      CREEP,
      GLARE,
      MBLUR6,
    ]),
    camera: (Grey0TemplateParameters, env) => sbCam(nP(Grey0TemplateParameters), E(env)),
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const { k, f } = beatSimple(e);
      const { h1, o1, sp0, s1, c1 } = sbPh(p);
      const D = TAU / n;
      const s = wrap(i - k, n);
      const sN = wrap(s - 1, n);
      if (n < 2) return {};
      const span = (n - 1) * D;
      const qo = clamp01((f - h1) / (o1 - h1));
      const qs = clamp01((f - sp0) / (c1 - 0.04 - sp0));
      const qc = clamp01((f - s1) / (c1 - s1));
      const kS = 0.6 * D;
      const Sw = (span + kS) * smoother(0, 1, qo);
      const Th = (Math.round(p.turnsW) * TAU + TAU - D) * smoother(0, 1, qs);
      const Sc = (span + kS) * (1 - smoother(0, 1, qc));
      const beta = sN * D;
      const A = (s ? smin(s * D, Sw, kS) : 0) + Th - (sN ? beta - smin(beta, Sc, kS) : 0);
      const of = clamp01(Math.min(Sw, Sc) / span);
      const rank = f < s1 ? s : sN;
      const xs = (-e.w / 2) * (1 - smoother(0, 1, of));
      let m = M(T(xs, 0, 0), RY(A), T(e.w / 2, 0, -lerp(s, sN, smoother(s1 - 0.06, s1, f)) * 0.006));
      m = showFront(m, realCam(sbCam(p, e), e)).m;
      const settleV = f > c1 ? 1 - 0.025 * bump2((f - c1) / (1 - c1)) : 1;
      const g = s === 0 ? rollH(p, f / (h1 * 1.1)) : {};
      return {
        m,
        s: settleV * (1 - Math.min(rank, 3) * 0.012 * (1 - smoother(0, 0.15, of))),
        zBias: -rank * 0.01,
        b: 1 - 0.08 * Math.min(1, of * 2) * (rank ? 1 : 0),
        ...g,
      };
    },
  }),

  // 13. Breeze Wall
  cine2({
    id: 'breeze-wall',
    name: 'Breeze Wall',
    cat: 'unfold',
    isNew: true,
    pro: true,
    n: 8,
    aspect: 0.8,
    frame: '5:4',
    cardH: 1.5,
    step: true,
    perCard: 5.2,
    fov: 30,
    desc: 'A gust crosses a wall of top-hinged photos; each flap lifts, catches the wind and falls back as a new photo.',
    style: LIT,
    params: params([
      G('Layout'),
      range('pull', 'Wall view', 1.6, 3, 2.4, 0.01, { unit: '×' }),
      range('windA', 'Wind angle', -60, 60, 25, 1, { unit: '°' }),
      G('Motion'),
      range('lift', 'Flap lift', 1.9, 2.8, 2.35),
      range('sweep', 'Gust length', 0.5, 1.4, 1),
      range('swing', 'Swing back', 0, 1, 0.5),
      HOLD_H(),
      G('Look'),
      CREEP,
      GLARE,
      MBLUR6,
    ]),
    fill(_P, env) {
      const e = E(env);
      const rows = e.asp < 0.9 ? 9 : 7;
      const cols = e.asp > 1.5 ? 11 : e.asp > 1.05 ? 9 : 7;
      return { count: rows * cols, cols, rows };
    },
    camera: (Grey0TemplateParameters, env) => bwCam(nP(Grey0TemplateParameters), E(env)),
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const { k, f } = beatSimple(e);
      const { h1, g0, span, L } = bwPh(p);
      const cols = e.cols || 5;
      const rows = e.rows || 5;
      const h = e.h;
      const c = i % cols;
      const rr = Math.floor(i / cols);
      const cx = c - (cols - 1) / 2;
      const cy = (rows - 1) / 2 - rr;
      const px = e.w * 1.08;
      const py = h * 1.08;
      const a = (p.windA * PI) / 180;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const ext = Math.abs(ca) * ((cols - 1) / 2) * px + Math.abs(sa) * ((rows - 1) / 2) * py;
      const t0 = g0 + (span * (cx * px * ca - cy * py * sa + ext)) / (2 * ext || 1) + (e.rnd(i, 2) - 0.5) * 0.015;
      const tau = (f - t0) / L;
      const Phi = p.lift * (1 + (e.rnd(i, 3) - 0.5) * 0.12);
      const phi = bwFlap(tau, Phi, p.swing);
      const yT = cy * py + h / 2;
      const fr = showFront(M(T(cx * px, yT, 0), RX(-phi), T(0, -h / 2, 0)), realCam(bwCam(p, e), e));
      const base = wrap(c + 3 * rr - ((cols - 1) / 2 + 3 * ((rows - 1) / 2)), n);
      const fresh = tau >= 0.4 || fr.back;
      const hero = cx === 0 && cy === 0;
      const g = hero ? rollH(p, f / (h1 * 1.1)) : {};
      return { m: fr.m, img: wrap(base + k + (fresh ? 1 : 0), n), b: fr.back ? 0.9 : 1, ...g };
    },
  }),

  // 14. Roll-Up Door
  cine2({
    id: 'roll-up-door',
    name: 'Roll-Up Door',
    cat: 'unfold',
    isNew: true,
    pro: true,
    n: 8,
    aspect: 0.8,
    frame: '5:4',
    cardH: 1.5,
    step: true,
    perCard: 4.6,
    fov: 32,
    desc: 'Photos are the hinged panels of a roll-up door; each one rises, tips over the top and glides away overhead.',
    style: LIT,
    params: params([
      G('Layout'),
      range('radR', 'Corner radius', 0.1, 0.8, 0.35),
      range('gapR', 'Gap', 0, 0.2, 0.05),
      range('pull', 'Pull back', 1, 2, 1.4, 0.01, { unit: '×' }),
      range('lookUp', 'Look up', 0, 1, 0.5),
      G('Motion'),
      range('springR', 'Overshoot', 0, 1, 0.5),
      G('Look'),
      CREEP,
      GLARE,
      MBLUR6,
    ]),
    fill: (_P, env) => ({ count: E(env).n * Math.ceil(9 / E(env).n) }),
    camera: (Grey0TemplateParameters, env) => ruCam(nP(Grey0TemplateParameters), E(env)),
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const { k, f } = beatSimple(e);
      const h = e.h;
      const g = p.gapR * h;
      const pitch = h + g;
      const r = p.radR * h;
      const Y0 = h / 2 + g / 2;
      const u = k + ruAdv(p, f);
      const q = wrap(u - (i % n) + 3, n) - 3 + n * Math.floor(i / n);
      const sT = q * pitch - g / 2;
      const Pt = ruTrack(sT, Y0, r);
      const Pb = ruTrack(sT - h, Y0, r);
      const m = basis(
        [(Pt[0] + Pb[0]) / 2, (Pt[1] + Pb[1]) / 2, (Pt[2] + Pb[2]) / 2],
        [1, 0, 0],
        sub3(Pt, Pb),
      );
      const o = clamp01((2.6 - q) * 2) * clamp01((q + 2.6) * 2);
      const gl = ab(q) < 0.3 ? rollH(p, (f - 0.58) / 0.34) : {};
      return { m, o, b: 1 - 0.15 * clamp01(q), img: i % n, ...gl };
    },
  }),

  // 15. Hanging Mobile
  cine2({
    id: 'hanging-mobile',
    name: 'Hanging Mobile',
    cat: 'unfold',
    isNew: true,
    pro: true,
    n: 6,
    aspect: 0.8,
    frame: '5:4',
    cardH: 0.72,
    step: true,
    perCard: 5.8,
    fov: 30,
    desc: 'Photos hang from a cascade of balanced arms that turn in the wind, then settle as the camera moves to the next.',
    style: LIT,
    params: params([
      G('Layout'),
      range('spread', 'Arm length', 0.7, 1.4, 1),
      range('drop', 'Thread length', 0.7, 1.4, 1),
      G('Motion'),
      whole('gust', 'Gust', 1, 3, 1),
      range('sway', 'Sway', 0, 1, 0.5),
      HOLD_H(),
      G('Look'),
      CREEP,
      GLARE,
      MBLUR6,
    ]),
    camera: (Grey0TemplateParameters, env) => hmCam(nP(Grey0TemplateParameters), E(env)),
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const { k, f } = beatSimple(e);
      const { h1 } = hmPh(p);
      if (n < 2) return {};
      const R = hmRig(p, e);
      const th = hmTh(p, f, h1);
      const o = hmPlace(p, e, th)[i];
      const pos: Grey0Vector3 = [o.p[0], o.p[1] + R.oy, o.p[2]];
      const spinOwn =
        TAU * (i % 3 === 0 ? 1 : i % 3 === 1 ? -1 : 0) * softRing((f - h1 - 0.08) / 0.54, 0.3);
      const fr = showFront(M(T(pos[0], pos[1], pos[2]), RY(R.psi[i] + th(o.arm) + spinOwn)), realCam(hmCam(p, e), e));
      const hero = i === k % n;
      const next = i === (k + 1) % n;
      const gl = hero ? rollH(p, f / (h1 * 1.1)) : {};
      return { m: fr.m, b: hero || next ? 1 : 0.9, img: i, ...gl };
    },
  }),
];



