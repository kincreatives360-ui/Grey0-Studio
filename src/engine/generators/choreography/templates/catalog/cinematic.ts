import { TAU, clamp01, smoother, wrap, hash, lookAt, mat4 } from '../../engine/math';
import type { Grey0Vector3 } from '../../engine/math';
import { ab, lerp, M, T, RX, RY, RZ, S, frame3 } from '../kit';
import { cine, speedRamp, expoOut, expoIn, expoInOut, spring, windowed, wobble, STUDIO } from '../c3fx';
import type { Grey0CardPose, Grey0TemplateEnvironment, Grey0TemplateParameters, Grey0Template } from '../types';
import { E, G, LIT, nP, off, params, range, seg, whole } from './proHelpers';

const PI = Math.PI;
const MBLUR = range('mblur', 'Motion blur', 0, 2, 1);
const MBLUR_HINT = range('mblur', 'Motion blur', 0, 2, 1, 0.01, {
  hint: 'shutter blur on fast moves; holds stay sharp',
});
const MB_TRAVEL = range('mblur', 'Motion blur', 0, 2, 1, 0.01, {
  hint: 'blur from real on-screen travel: holds stay sharp, fast moves smear',
});
const MBLUR6 = range('mblur', 'Motion blur', 0, 2, 0.35);
const SHEEN_CTRL = (def = 0.6) => range('sheen', 'Light sweep', 0, 1, def);
const SHAKE = (def = 0.3) => range('shake', 'Handheld', 0, 1, def);
const GLARE = range('glareS', 'Landing glare', 0, 1, 0.6);
const HIDE: Grey0CardPose = { o: 0, s: 0.001 };
const HIDE_O: Grey0CardPose = { o: 0 };
const FLAT = RX(-PI / 2);

// ---- Shared helpers for Comet Arc, Rise Hero, Parallax Pan ----
const beat = (i: number, e: any, pre = 1) => wrap(e.p * e.n - i + pre, e.n) - pre;
const transit = (e: any) => Math.min(0.85, Math.max(0.2, 1 - e.hold));
const sin2 = (q: number) => {
  const s = Math.sin(PI * clamp01(q));
  return s * s;
};
const bez = (A: Grey0Vector3, B: Grey0Vector3, C: Grey0Vector3, D: Grey0Vector3, t: number): Grey0Vector3 => {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return [
    a * A[0] + b * B[0] + c * C[0] + d * D[0],
    a * A[1] + b * B[1] + c * C[1] + d * D[1],
    a * A[2] + b * B[2] + c * C[2] + d * D[2],
  ];
};
const land = (q: number, os = 0.03, k = 8) => {
  if (q <= 0) return 0;
  if (q >= 1) return 1;
  const w = lerp(3, 10, Math.sqrt(clamp01(os / 0.08)));
  const v = 1 - Math.exp(-k * q) * Math.cos(w * q);
  return lerp(v, 1, smoother(0.75, 1, q));
};
const E0 = Math.pow(2, -10);
const launch = (q: number, ant = 0) => {
  const c = clamp01(q);
  return ((expoIn(c) - E0) / (1 - E0) + c * c * c) / 2 - ant * sin2(Math.min(1, c / 0.55)) * (c < 0.55 ? 1 : 0);
};
const view2d = (L: any, C: { x: number; y: number; z: number; r: number }): Grey0CardPose => {
  const x = (L.x || 0) - C.x;
  const y = (L.y || 0) - C.y;
  const c = Math.cos(C.r);
  const s = Math.sin(C.r);
  return { ...L, x: x * c + y * s, y: -x * s + y * c, z: (L.z || 0) + C.z, rz: (L.rz || 0) - C.r };
};

// ---- Comet Arc ----
function cometSetup(Grey0TemplateParameters: any, e: any) {
  const tr = transit(e);
  const Te = tr * 1.3;
  const Tx = tr * 0.6;
  const tx0 = 1 - Te - Tx * 0.3;
  return { Te, Tx, tx0, W: (Grey0TemplateParameters.reach * e.vx) / 1.25, Y: Grey0TemplateParameters.arcLow, Z: Grey0TemplateParameters.arcZ, lag: Grey0TemplateParameters.lagC * 0.14, os: Grey0TemplateParameters.settleC * 0.025 };
}
const cometSide = (k: number, Grey0TemplateParameters: any) => (Grey0TemplateParameters.side === 'left' ? -1 : Grey0TemplateParameters.side === 'alt' ? (k % 2 ? -1 : 1) : 1);
function cometCard(k: number, Grey0TemplateParameters: any, e: any, S0: any, p = e.p): any {
  const t = beat(k, { ...e, p }, S0.Te);
  const sd = cometSide(k, Grey0TemplateParameters);
  const { W, Y, Z } = S0;
  const ex = (t + S0.Te) / S0.Te;
  const f = (t - S0.tx0) / S0.Tx;
  if (ex <= 0 || f >= 1) return null;
  if (ex < 1) {
    const q = land(Math.pow(ex, 1.5), S0.os);
    const r = land(Math.pow(Math.max(0, (ex - S0.lag) / (1 - S0.lag)), 1.5), S0.os * 1.5);
    const ra = 1 - r;
    const [x, y, z] = bez(
      [sd * 2.1 * W, -2.9 * Y, 0.2 * Z],
      [sd * 2.9 * W, -0.1 * Y, -2.8 * Z],
      [sd * 1.3 * W, 0.75 * Y, -1.2 * Z],
      [0, 0, 0],
      q,
    );
    return {
      x,
      y,
      z,
      ry: -sd * 0.8 * ra,
      rz: -sd * Grey0TemplateParameters.bank * 0.55 * ra,
      rx: -0.18 * ra,
      o: smoother(0, 0.1, ex),
      glare: Grey0TemplateParameters.sheen * windowed(ex, 0.22, 1, 0.3),
      glareP: lerp(-0.5, 1.9, smoother(0.25, 0.95, ex)),
      _e: ex,
      _f: -1,
    };
  }
  if (f <= 0) return { x: 0, y: 0, z: 0, _e: 1, _f: 0 };
  const q = launch(f, Grey0TemplateParameters.kick * 0.045);
  const qr = launch(f - S0.lag * 0.4, Grey0TemplateParameters.kick * 0.045);
  const [x, y, z] = bez(
    [0, 0, 0],
    [-sd * 0.55 * W, 0.22 * Y, 0.12],
    [-sd * 1.9 * W, 0.95 * Y, 0.9 * Z],
    [-sd * 3.8 * W, 2 * Y, 2.1],
    q,
  );
  return {
    x,
    y,
    z,
    ry: -sd * 0.7 * qr,
    rz: -sd * Grey0TemplateParameters.bank * 0.45 * qr,
    rx: 0.25 * qr,
    o: 1 - smoother(0.82, 1, f),
    _e: 1,
    _f: f,
  };
}
function cometPan(Grey0TemplateParameters: any, e: any, S0: any, p: number): Grey0Vector3 {
  let x = 0;
  let y = 0;
  let z = 0;
  for (let k = 0; k < e.n; k++) {
    const L = cometCard(k, Grey0TemplateParameters, e, S0, p);
    if (!L) continue;
    const pr = e.D / Math.max(0.5, e.D - L.z);
    const a = smoother(0.2, 0.55, L._e) * (1 - smoother(0, 0.45, L._f));
    x += a * L.x * pr;
    y += a * L.y * pr;
    const t = beat(k, { ...e, p }, S0.Te);
    z += smoother(-S0.Te * 0.55, S0.tx0, t) * (1 - smoother(0, 0.5, L._f));
  }
  return [x * Grey0TemplateParameters.follow * 0.3, y * Grey0TemplateParameters.follow * 0.22, z * Grey0TemplateParameters.creep * 0.32];
}
function cometCam(Grey0TemplateParameters: any, e: any, S0: any) {
  const d = 0.25 / (e.n * 30);
  const a = cometPan(Grey0TemplateParameters, e, S0, e.p);
  const b = cometPan(Grey0TemplateParameters, e, S0, wrap(e.p - d, 1));
  const c = cometPan(Grey0TemplateParameters, e, S0, wrap(e.p + d, 1));
  const vx = (c[0] - b[0]) / (2 * d * e.n);
  const hh = Grey0TemplateParameters.handheld;
  return {
    x: a[0] + hh * 0.02 * wobble(e.p, 0.3, 3),
    y: a[1] + hh * 0.015 * wobble(e.p, 0.7, 3),
    z: a[2],
    r: -Math.max(-0.06, Math.min(0.06, vx * 0.035)) * Grey0TemplateParameters.follow + hh * 0.006 * wobble(e.p, 0.1, 2),
  };
}

// ---- Rise Hero ----
function riseSetup(Grey0TemplateParameters: any, e: any) {
  const tr = transit(e);
  const Te = tr * 1.05;
  const tArr = Te * 0.42;
  const Lmax = Math.max(0, Math.min(Math.round(Grey0TemplateParameters.layers), e.n - 3));
  return { Te, tArr, Lmax, os: Grey0TemplateParameters.settleR * 0.02, lag: 0.12 };
}
const riseY = (ex: number, _P: any, e: any, S0: any) =>
  -(e.vy + e.h * 0.62) * (1 - land(Math.pow(ex, 1.4), S0.os));
function riseCard(k: number, Grey0TemplateParameters: any, e: any, S0: any): Grey0CardPose | null {
  const t = beat(k, e, S0.Te);
  const ex = (t + S0.Te) / S0.Te;
  if (ex <= 0) return null;
  if (ex < 1) {
    const ra = 1 - land(Math.pow(Math.max(0, (ex - S0.lag) / (1 - S0.lag)), 1.4), S0.os * 1.6);
    return {
      y: riseY(ex, Grey0TemplateParameters, e, S0),
      z: 0.3 * ra,
      rx: -Grey0TemplateParameters.riseTilt * 0.75 * ra,
      bendY: (-Grey0TemplateParameters.riseCurl * 2.4 * ra) / e.h,
      o: smoother(0, 0.06, ex),
      zBias: 0.6,
      glare: Grey0TemplateParameters.sheen * windowed(ex, 0.35, 1, 0.3),
      glareP: lerp(-0.4, 1.9, smoother(0.35, 0.95, ex)),
    };
  }
  let L = 0;
  for (let j = 1; j <= S0.Lmax + 1; j++) {
    const q = (t - (j - S0.Te + S0.tArr * 0.8) - Grey0TemplateParameters.ripple * 0.045 * (j - 1)) / 0.3;
    if (q > 0) L += spring(q, 0.55, 1.05);
  }
  if (L >= S0.Lmax + 1) return null;
  const lv = Math.min(1, L);
  return {
    y: L * Grey0TemplateParameters.layerPeek * e.h * 0.2,
    z: -L * 0.45 * Grey0TemplateParameters.sinkDepth,
    rx: Grey0TemplateParameters.riseTilt * 0.1 * lv,
    s: 1 - 0.03 * L,
    b: 1 - Grey0TemplateParameters.stackDim * 0.22 * Math.min(L, 3),
    blur: Grey0TemplateParameters.stackBlur * 0.12 * L,
    o: 1 - smoother(S0.Lmax + 0.15, S0.Lmax + 1, L),
    zBias: -L,
  };
}

// ---- Parallax Pan ----
const fitZ = (e: any) => (e.asp < 1.25 ? Math.pow(1.25 / e.asp, 0.8) : 1);
const heroF = (Grey0TemplateParameters: any, e: any) => Math.max(1, e.w / (Grey0TemplateParameters.size || 1) / (1.84 * e.asp));
function heroCam(Grey0TemplateParameters: any, e: any, { push = 0, x = 0, y = 0, tx = 0, ty = 0, el = 0 } = {}) {
  const d = (e.D * heroF(Grey0TemplateParameters, e)) / fitZ(e) * (1 - push);
  return { eye: [tx + x, ty + y + d * Math.sin(el), d * Math.cos(el)] as Grey0Vector3, target: [tx, ty, 0] as Grey0Vector3 };
}

// ---- Crane Shot, Match Cut, Parallax Layers ----
const heroD = (e: any, frac: number, lens = 1) => (e.D * lens * e.h) / (2 * frac);
const stepMid = (u: number, mw: number, c: number, fn: (t: number) => number) => {
  const k = Math.floor(u);
  const f = u - k;
  return k + c * f + (1 - c) * fn(clamp01((f - 0.5 + mw / 2) / mw));
};
const beatClock = (u: number, mw: number, c: number, fn: (t: number) => number) =>
  stepMid(u + 0.5, mw, c, fn) - 1;
const springTo = (t: number, zeta = 0.5, w = 1.1) =>
  t <= 0 ? 0 : t >= 1 ? 1 : spring(t * 1.6, zeta, w);
const sweep = (Grey0TemplateParameters: any, q: number) => ({
  glare: Grey0TemplateParameters.sheen * windowed(q, 0, 1, 0.22),
  glareP: lerp(-0.6, 1.8, clamp01(q)),
});
const hand = (Grey0TemplateParameters: any, e: any, cyc: number, k = 1) => ({
  yaw: Grey0TemplateParameters.shake * 0.006 * k * wobble(e.p, 0.2, cyc),
  pitch: Grey0TemplateParameters.shake * 0.005 * k * wobble(e.p, 0.6, cyc),
  roll: Grey0TemplateParameters.shake * 0.004 * k * wobble(e.p, 0.9, cyc),
});

function rig(e: any, c: { yaw?: number; pitch?: number; roll?: number; eye?: Grey0Vector3; lens?: number }) {
  const yaw = c.yaw || 0;
  const pit = c.pitch || 0;
  const rol = c.roll || 0;
  const eye = c.eye || [0, 0, 0];
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pit);
  const sp = Math.sin(pit);
  const f = [-sy * cp, sp, -cy * cp];
  const r0 = [cy, 0, -sy];
  const u0 = [
    r0[1] * f[2] - r0[2] * f[1],
    r0[2] * f[0] - r0[0] * f[2],
    r0[0] * f[1] - r0[1] * f[0],
  ];
  const cr = Math.cos(rol);
  const sr = Math.sin(rol);
  const r = [0, 1, 2].map(idx => r0[idx] * cr + u0[idx] * sr);
  const u = [0, 1, 2].map(idx => u0[idx] * cr - r0[idx] * sr);
  const vy = Math.max(0.3, e.vy || 1);
  const k = (c.lens || 1) / vy;
  const R = e.D * vy;
  const V = new Float32Array(16);
  for (let idx = 0; idx < 3; idx++) {
    V[idx * 4] = k * r[idx];
    V[idx * 4 + 1] = k * u[idx];
    V[idx * 4 + 2] = -f[idx];
  }
  V[12] = -(V[0] * eye[0] + V[4] * eye[1] + V[8] * eye[2]);
  V[13] = -(V[1] * eye[0] + V[5] * eye[1] + V[9] * eye[2]);
  V[14] = R - (V[2] * eye[0] + V[6] * eye[1] + V[10] * eye[2]);
  V[15] = 1;
  return { V, f, e: eye, R };
}
const look = (e: any, eye: Grey0Vector3, tg: Grey0Vector3, c: { yaw?: number; pitch?: number; roll?: number; lens?: number } = {}) => {
  const dx = tg[0] - eye[0];
  const dy = tg[1] - eye[1];
  const dz = tg[2] - eye[2];
  const l = Math.hypot(dx, dy, dz) || 1;
  return rig(e, {
    ...c,
    eye,
    yaw: Math.atan2(-dx, -dz) + (c.yaw || 0),
    pitch: Math.asin(dy / l) + (c.pitch || 0),
  });
};
function shot(C: { V: Float32Array; R: number }, W: Float32Array, L: Grey0CardPose = {}, near = 0.45): Grey0CardPose {
  const m = mat4.mul(C.V, W);
  const d = C.R - m[14];
  const o = (L.o ?? 1) * smoother(near * 0.35, near, d);
  return o < 0.005 ? HIDE_O : { ...L, m, o };
}
const place = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, s = 1) =>
  mat4.model(x, y, z, rx, ry, rz, s, s);
const CR_C = 9;
const CR_R = 8;
const PL_T = 5;
const PL_M = 7;

// ---- Flight helpers (Skyline, Freefall, Low Orbit, Hyperjump, V Grey0Formation, Hanging Garden, Switchback) ----
const bump = (t: number) => Math.sin(PI * clamp01(t));
const hz = (a: number, k: number) => hash(a + 1, k + 101, 7);
const add3 = (a: Grey0Vector3, b: Grey0Vector3, k = 1): Grey0Vector3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const norm3 = (a: Grey0Vector3): Grey0Vector3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross3 = (a: Grey0Vector3, b: Grey0Vector3): Grey0Vector3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const mix3 = (a: Grey0Vector3, b: Grey0Vector3, t: number): Grey0Vector3 => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];
const yawV = (v: Grey0Vector3, a: number): Grey0Vector3 => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c * v[0] + s * v[2], v[1], -s * v[0] + c * v[2]];
};
const rollUp = (fwd: Grey0Vector3, up: Grey0Vector3, a: number): Grey0Vector3 => {
  const cr = cross3(fwd, up);
  const ca = Math.cos(a);
  return norm3(add3([up[0] * ca, up[1] * ca, up[2] * ca], cr, Math.sin(a)));
};
const fitK = (e: any) => (e.asp < 1.25 ? Math.pow(1.25 / e.asp, 0.8) : 1);
const CAM = (_P: Grey0TemplateParameters, env: Grey0TemplateEnvironment) => {
  const e = E(env);
  return { eye: [0, 0, e.D / fitK(e)] as Grey0Vector3, target: [0, 0, 0] as Grey0Vector3 };
};
const heroFrac = (e: any, a = 0.78) => Math.min(a, (0.86 * e.asp * e.h) / e.w);
const heroDist = (e: any, hs = 1, a?: number) => (hs * e.h * e.D) / (2 * heroFrac(e, a));
const viewFlight = (eye: Grey0Vector3, fwd: Grey0Vector3, up: Grey0Vector3, e: any) => M(T(0, 0, e.D), lookAt(eye, add3(eye, fwd), up));
function seen(m: Float32Array, hs: number, e: any, far = 0, nr = 0.42) {
  const d = e.D - m[14];
  if (d < 0.08) return 0;
  const fr = (hs * e.h * e.D) / (2 * d);
  return (1 - smoother(nr, nr + 0.3, fr)) * (far ? 1 - smoother(far * 0.7, far, d) : 1);
}
function cruise(f: number, hold: number, o: { creep?: number; kick?: number; over?: number; expo?: number } = {}) {
  const creep = o.creep ?? 0.04;
  const kick = o.kick ?? 0.025;
  const over = o.over ?? 0;
  const ex = o.expo ?? 0.6;
  const q = clamp01((f - hold) / (1 - hold));
  let g = ex * expoInOut(q) + (1 - ex) * smoother(0, 1, q);
  if (over) g += over * Math.pow(Math.sin(PI * smoother(0.55, 1, q)), 2);
  return creep * f + (1 - creep) * g - kick * bump((f - hold + 0.05) / 0.14);
}
const HOLD = (Grey0TemplateParameters: any) => 0.1 + 0.32 * (Grey0TemplateParameters.hold ?? 0.5);
function beatOf(Grey0TemplateParameters: any, e: any, o?: { creep?: number; kick?: number; over?: number; expo?: number }) {
  const c = e.p * e.n;
  const k = Math.floor(c);
  const f = c - k;
  const h = HOLD(Grey0TemplateParameters);
  return { k, f, h, s: k + cruise(f, h, o), q: clamp01((f - h) / (1 - h)) };
}
const heroR = (i: number, n: number, s: number) => ({
  j: i % n,
  r: wrap((i % n) - s + 1, n) - 1 + (i >= n ? n : 0),
});
const ringA = (i: number, R: number, pos: number, back: number) => {
  const a0 = Math.floor(pos) - back;
  return a0 + wrap(i - a0, R);
};
const glareOf = (Grey0TemplateParameters: any, f: number, h: number) => {
  const x = clamp01(f / Math.max(0.12, h * 1.1));
  return { glare: Grey0TemplateParameters.glareS * bump(x), glareP: lerp(-0.6, 1.8, x) };
};
const GLIDE = { creep: 0.035, kick: 0, expo: 0 };
const ovk = (t: number) => {
  const c = clamp01(t);
  return (Math.pow(c, 4) * Math.pow(1 - c, 2)) / 0.0219479;
};
const riseSoft = (u: number, b: number) => smoother(0, 1, u) + 0.07 * b * ovk(u);

function fly(t: Grey0Template): Grey0Template {
  const inner = t.layout;
  t.layout = (i: number, PObj: Grey0TemplateParameters, env: Grey0TemplateEnvironment) =>
    inner(i, PObj, env.p0 != null && env.p > (env.p0 as number) + 0.5 ? { ...env, p: env.p - 1 } : env);
  cine(t);
  const outer = t.layout;
  t.layout = (i: number, PObj: Grey0TemplateParameters, env: Grey0TemplateEnvironment) => outer(i, PObj, { ...env, p0: env.p });
  return t;
}

const skyRows = (Grey0TemplateParameters: any) => 3 * Math.ceil(Grey0TemplateParameters.riseD + 0.4) + 3;
function skyRig(Grey0TemplateParameters: any, e: any) {
  const { k, f, h, s, q } = beatOf(Grey0TemplateParameters, e, GLIDE);
  const hy = e.h / 2;
  const sq = smoother(0, 1, q);
  const side = wrap(k, 2) ? 1 : -1;
  const cx = side * Grey0TemplateParameters.weave * 0.45 * Math.sin(TAU * sq);
  const cy = lerp(hy, hy * (1 - 0.8 * Grey0TemplateParameters.swoop), bump(sq));
  const roll = side * Grey0TemplateParameters.weave * 0.1 * Math.sin(TAU * sq);
  const eye: Grey0Vector3 = [cx, cy, 0];
  const fwd = norm3([-cx * 0.04, (hy - cy) * 0.12, -1]);
  return { k, f, h, s, V: viewFlight(eye, fwd, rollUp(fwd, [0, 1, 0], roll), e) };
}
const lieDown = (u: number) => smoother(0, 1, u);

function ffRig(Grey0TemplateParameters: any, e: any) {
  const { k, f, h, s, q } = beatOf(Grey0TemplateParameters, e, { ...GLIDE, over: 0.05 * Grey0TemplateParameters.chute });
  const Ly = Grey0TemplateParameters.layerGap;
  const dH = heroDist(e);
  const sq = smoother(0, 1, q);
  const a = Grey0TemplateParameters.tiltF * 0.8 * bump(sq);
  const psi = (TAU * Math.round(Grey0TemplateParameters.spinT) * s) / e.n;
  const eyeY = -s * 3 * Ly + dH;
  const fwd = yawV([0, -Math.cos(a), -Math.sin(a)], psi);
  const up = yawV([0, Math.sin(a), -Math.cos(a)], psi);
  return { k, f, h, s, Ly, dH, eyeY, V: viewFlight([0, eyeY, 0], fwd, up, e) };
}
const ffGap = (Grey0TemplateParameters: any, e: any) => Grey0TemplateParameters.gapW * 0.5 * Math.hypot(e.w, e.h) + 0.3 * e.h;

function loDims(Grey0TemplateParameters: any, e: any) {
  const Rp = Grey0TemplateParameters.planetR;
  const ts = 0.55;
  const dA = (ts * e.h * 1.12) / Rp;
  const dB = (ts * e.w * 1.12) / Rp;
  const dH = heroDist(e);
  const alt = Math.max(dH + 0.45, 2.4 * Grey0TemplateParameters.altP);
  const dip = Math.acos(Rp / (Rp + alt));
  const Bn = 2 * Math.round(Grey0TemplateParameters.bandW) + 1;
  return { Rp, ts, dA, dB, dH, alt, dip, Bn, Gp: Math.round(Grey0TemplateParameters.gapB), rows: Math.ceil((dip + 0.12) / dA) + 4 };
}
function loRig(Grey0TemplateParameters: any, e: any) {
  const D = loDims(Grey0TemplateParameters, e);
  const { k, f, h, s, q } = beatOf(Grey0TemplateParameters, e, { ...GLIDE, creep: 0.05 });
  const half = Math.atan(1 / e.D);
  const pc = -(D.dip + lerp(-0.3, 0.85, Grey0TemplateParameters.horizonH) * half);
  const w = smoother(h - 0.02, h + 0.3, f) * (1 - smoother(0.7, 0.98, f));
  const pitch = lerp(-PI / 2, pc, w);
  const side = wrap(k, 2) ? 1 : -1;
  const fwd: Grey0Vector3 = [0, Math.sin(pitch), -Math.cos(pitch)];
  const up = rollUp(
    fwd,
    [0, Math.cos(pitch), Math.sin(pitch)],
    side * Grey0TemplateParameters.bank * 0.14 * Math.sin(PI * smoother(0, 1, q)),
  );
  const eye: Grey0Vector3 = [0, D.alt, 0];
  return { ...D, k, f, h, s, eye, V: viewFlight(eye, fwd, up, e) };
}
function loTile(R: any, al: number, be: number, lift: number) {
  const ca = Math.cos(al);
  const sa = Math.sin(al);
  const cb = Math.cos(be);
  const sb = Math.sin(be);
  const r = R.Rp + lift;
  const n: Grey0Vector3 = [sb, cb * ca, -cb * sa];
  const pos: Grey0Vector3 = [r * n[0], -R.Rp + r * n[1], r * n[2]];
  const v: Grey0Vector3 = [R.eye[0] - pos[0], R.eye[1] - pos[1], R.eye[2] - pos[2]];
  const facing = (n[0] * v[0] + n[1] * v[1] + n[2] * v[2]) / (Math.hypot(v[0], v[1], v[2]) || 1);
  return { m: frame3(pos[0], pos[1], pos[2], [cb, -sb * ca, sb * sa], n), facing };
}

function hjDims(Grey0TemplateParameters: any) {
  const R = Math.round(Grey0TemplateParameters.starN);
  const J = Grey0TemplateParameters.jumpL;
  const sp0 = 30 / R;
  const K = Math.max(1, Math.round(J / sp0));
  return { R, J, K, sp: J / K };
}
function hjRig(Grey0TemplateParameters: any, e: any) {
  const o = { creep: 0.03, kick: 0.05 * Grey0TemplateParameters.charge, expo: 0.92 };
  const { k, f, h, s, q } = beatOf(Grey0TemplateParameters, e, o);
  const Hd = HOLD(Grey0TemplateParameters);
  const v = (cruise(f + 0.004, Hd, o) - cruise(f - 0.004, Hd, o)) / 0.008;
  const side = wrap(k, 2) ? 1 : -1;
  const roll = side * Grey0TemplateParameters.roll * 0.55 * bump(smoother(0, 1, q));
  const fwd: Grey0Vector3 = [0, 0, -1];
  const eye: Grey0Vector3 = [0.008 * wobble(e.p, 0.1, 3), 0.006 * wobble(e.p, 0.6, 2), 0];
  return { ...hjDims(Grey0TemplateParameters), k, f, h, s, w: smoother(0.6, 3.2, Math.abs(v)), V: viewFlight(eye, fwd, rollUp(fwd, [0, 1, 0], roll), e) };
}

function vfDims(Grey0TemplateParameters: any, e: any) {
  const Lb = 8 * Grey0TemplateParameters.flow;
  const R = Math.round(Grey0TemplateParameters.streamN);
  const sp0 = 34 / R;
  const K = Math.max(1, Math.round(Lb / sp0));
  return { Lb, R, K, sp: Lb / K, dH: heroDist(e) };
}
const vfS = (Grey0TemplateParameters: any, e: any, p: number) => {
  const c = p * e.n;
  const k = Math.floor(c);
  const f = c - k;
  return k + cruise(f, HOLD(Grey0TemplateParameters), { creep: 0, kick: 0.04 });
};

const HG_ROWS = 10;
const HG_PER = 4;
const HG_TOP = 3.4;
function hgRig(Grey0TemplateParameters: any, e: any) {
  const { k, f, h, s, q } = beatOf(Grey0TemplateParameters, e, GLIDE);
  const sq = smoother(0, 1, q);
  const side = wrap(k, 2) ? 1 : -1;
  const cx = side * Grey0TemplateParameters.weaveH * 0.6 * Math.sin(TAU * sq);
  const cy = 0.05 + 0.12 * Grey0TemplateParameters.weaveH * bump(sq) * Math.sin(PI * sq);
  const fwd = norm3([side * Grey0TemplateParameters.weaveH * 0.14 * Math.cos(TAU * sq) * bump(sq), 0, -1]);
  const eye: Grey0Vector3 = [cx, cy, 0];
  return {
    k,
    f,
    h,
    s,
    eye,
    Lb: Grey0TemplateParameters.beatL,
    V: viewFlight(eye, fwd, rollUp(fwd, [0, 1, 0], -side * Grey0TemplateParameters.weaveH * 0.08 * Math.sin(TAU * sq)), e),
  };
}

const sbCol = (L: number, n: number) => (n % 2 === 1 && L === n - 1 && n > 1 ? 2 : L % 2);
const sbTurn = (L: number, _n: number, Grey0TemplateParameters: any) => ((L % 2 ? -1 : 1) * Grey0TemplateParameters.turnA * PI) / 180;
function sbRig(Grey0TemplateParameters: any, e: any) {
  const n = e.n;
  const c = e.p * n;
  const k = Math.floor(c);
  const f = c - k;
  const h = HOLD(Grey0TemplateParameters);
  const Lg = Grey0TemplateParameters.legL;
  const L0 = wrap(k, n);
  const ps = sbTurn(L0, n, Grey0TemplateParameters);
  const wd = lerp(0.26, 0.1, Grey0TemplateParameters.whipT);
  const uy = clamp01((f - h) / wd);
  const yaw = ps * (expoInOut(uy) * 0.8 + smoother(0, 1, uy) * 0.2);
  const g = cruise(clamp01((f - h - wd * 0.55) / (1 - h - wd * 0.55)), 0, { creep: 0, kick: 0 });
  const dk: Grey0Vector3 = [-Math.sin(ps), 0, -Math.cos(ps)];
  const rate = (expoInOut(clamp01(uy + 0.02)) - expoInOut(clamp01(uy - 0.02))) / 0.04;
  const fwd: Grey0Vector3 = [-Math.sin(yaw), 0, -Math.cos(yaw)];
  const eye = add3([0.01 * wobble(e.p, 0.3, 3), 0.008 * wobble(e.p, 0.7, 2), 0], dk, Lg * g);
  return {
    k,
    f,
    h,
    n,
    Lg,
    ps,
    dk,
    eye,
    V: viewFlight(eye, fwd, rollUp(fwd, [0, 1, 0], Math.sign(ps) * Grey0TemplateParameters.lean * 0.05 * Math.min(rate, 3)), e),
  };
}

export const GREY0_CINEMATIC_TEMPLATES: Grey0Template[] = [
  // 1. Comet Arc
  cine({
    id: 'comet-arc',
    name: 'Comet Arc',
    cat: 'cinematic',
    isNew: true,
    pro: true,
    n: 7,
    aspect: 1.25,
    frame: '5:4',
    cardH: 1.56,
    step: true,
    perCard: 2.3,
    fov: 30,
    mods: { hold: 0.45 },
    desc: 'Each photo sweeps in on a wide banked arc from deep on one side, brakes to a sharp hold at centre, then fires off up and past you.',
    style: { shade: { on: true, amount: 0, glare: 1 } },
    params: params([
      G('Layout'),
      seg('side', 'Comes from', { right: 'Right', left: 'Left', alt: 'Alternate' }, 'right'),
      range('reach', 'Arc width', 0.5, 1.6, 1, 0.01, { unit: '×' }),
      range('arcLow', 'Arc drop', 0, 1.5, 1, 0.01, { unit: '×' }),
      range('arcZ', 'Arc depth', 0.3, 1.6, 1, 0.01, { unit: '×' }),
      G('Motion'),
      range('settleC', 'Overshoot', 0, 1, 0.45),
      range('kick', 'Wind-up', 0, 1, 0.5),
      range('bank', 'Bank', 0, 1, 0.6),
      range('lagC', 'Turn lag', 0, 1, 0.5, 0.01, {
        hint: 'how long after the position the bank and turn land',
      }),
      range('follow', 'Camera follow', 0, 1, 0.5),
      range('creep', 'Hold push-in', 0, 1, 0.5),
      G('Look'),
      MB_TRAVEL,
      range('sheen', 'Landing light', 0, 1, 0.6),
      off('handheld', 'Handheld', 1),
    ]),
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      if (n < 2) return i ? HIDE : { glare: 0 };
      const S0 = cometSetup(p, e);
      const L = cometCard(i, p, e, S0);
      return L ? view2d(L, cometCam(p, e, S0)) : HIDE;
    },
  }),

  // 2. Rise Hero
  cine({
    id: 'rise-hero',
    name: 'Rise Hero',
    cat: 'cinematic',
    isNew: true,
    pro: true,
    n: 6,
    aspect: 0.8,
    frame: '5:4',
    cardH: 1.56,
    step: true,
    perCard: 2.4,
    fov: 30,
    mods: { hold: 0.45 },
    desc: 'The next photo surges up from below, curled and tipped back, lands flat at centre and knocks the stack behind one step back.',
    style: { ...STUDIO, shade: { on: true, amount: 0, glare: 1 } },
    params: params([
      G('Layout'),
      whole('layers', 'Layers behind', 0, 4, 3),
      range('sinkDepth', 'Layer depth', 0.3, 2, 1, 0.01, { unit: '×' }),
      range('layerPeek', 'Layer peek', -1, 1, 0.55, 0.01, {
        hint: 'how far the layers behind show above (or below) the hero',
      }),
      G('Motion'),
      range('riseTilt', 'Rise tilt', 0, 1, 0.55),
      range('riseCurl', 'Rise curl', 0, 1, 0.5),
      range('settleR', 'Overshoot', 0, 1, 0.45),
      range('ripple', 'Stack ripple', 0, 1, 0.5, 0.01, {
        hint: 'how much later each deeper layer takes the push',
      }),
      range('follow', 'Camera follow', 0, 1, 0.5),
      G('Look'),
      MB_TRAVEL,
      range('stackDim', 'Layer shade', 0, 1, 0.5),
      range('stackBlur', 'Layer blur', 0, 1, 0.25),
      range('sheen', 'Landing light', 0, 1, 0.6),
    ]),
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      if (n < 2) return i ? HIDE : {};
      const S0 = riseSetup(p, e);
      const L = riseCard(i, p, e, S0);
      if (!L) return HIDE;
      let cy = 0;
      let cz = 0;
      for (let k = 0; k < n; k++) {
        const t = beat(k, e, S0.Te);
        const ex = (t + S0.Te) / S0.Te;
        if (ex > 0 && ex < 1) cy += riseY(ex, p, e, S0) * smoother(0.05, 0.45, ex) * (1 - smoother(0.45, 1, ex));
        cz +=
          smoother(-S0.Te * 0.45, 1 - S0.Te * 0.6, t) *
          (1 - smoother(1 - S0.Te * 0.6, 1 - S0.Te * 0.3, t)) *
          (t > -S0.Te && t < 1.2 ? 1 : 0);
      }
      return view2d(L, {
        x: 0,
        y: cy * p.follow * 0.22 + e.h * 0.08 * p.layerPeek * Math.min(1, S0.Lmax),
        z: cz * 0.14,
        r: 0,
      });
    },
  }),

  // 3. Parallax Pan
  cine({
    id: 'parallax-pan',
    name: 'Parallax Pan',
    cat: 'cinematic',
    isNew: true,
    pro: true,
    n: 7,
    aspect: 1.25,
    frame: '5:4',
    cardH: 1.44,
    step: true,
    perCard: 2.2,
    fov: 32,
    mods: { hold: 0.55 },
    desc: 'A speed-ramped camera truck past three depths of photos; it near-freezes on each hero as the near layer smears by.',
    params: params([
      G('Layout'),
      range('ppGap', 'Hero gap', 0.05, 1, 0.32),
      range('ppBack', 'Back depth', 1, 6, 3),
      range('ppFront', 'Front nearness', 0.5, 2.2, 1.5),
      range('ppReach', 'Front reach', 0, 1, 0.3, 0.01, {
        hint: 'how far the near photos reach into the frame',
      }),
      range('ppDense', 'Back density', 0.5, 2, 1),
      G('Motion'),
      range('ppRamp', 'Speed ramp', 0, 1, 0.7, 0.01, {
        hint: 'how close to a stop the truck comes on each hero',
      }),
      range('ppHand', 'Handheld', 0, 1, 0.3),
      range('ppPop', 'Hero lift', 0, 0.3, 0.05),
      G('Look'),
      MBLUR_HINT,
      range('ppSide', 'Side shade', 0, 1, 0.45),
      range('ppDof', 'Depth blur', 0, 1, 0.6),
    ]),
    fill(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const Pm = e.w * (1 + p.ppGap);
      const F = heroF(p, e);
      const VX = F * e.asp;
      const De = e.D * F;
      const mH = n * Math.max(1, Math.ceil((2 * VX + 2.2 * Pm) / (n * Pm)));
      const plane = (z: number, sc: number, gap: number) => {
        const span = n * Pm;
        const c = Math.max(2, 2 * Math.round(span / (e.w * sc * gap) / 2));
        const vis = (VX * (De - z)) / De;
        const kk = Math.max(1, Math.ceil((2 * vis + e.w * sc * 1.6) / span));
        return { c, pitch: span / c, cnt: c * kk, len: kk * span, z, sc, vy: (F * (De - z)) / De };
      };
      const B = plane(-p.ppBack, 0.5, 1.3 / p.ppDense);
      const Fr = plane(Math.min(p.ppFront, De - 0.6), 0.9, 2.4);
      return { mH, Pm, B, Fr, count: mH + B.cnt + Fr.cnt };
    },
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const a = p.ppHand * 0.02;
      return heroCam(p, e, { x: a * wobble(e.p, 0.2, 2), y: a * 0.7 * wobble(e.p, 0.55, 3) });
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const { mH, Pm, B, Fr } = e;
      const n = e.n;
      const c = e.p * n + 0.5;
      const k = Math.floor(c);
      const U = k + speedRamp(c - k, lerp(0.3, 0.96, p.ppRamp)) - 0.5;
      const camX = U * Pm;
      const at = (j: number, pitch: number, len: number) => wrap(j * pitch - camX + len / 2, len) - len / 2;
      if (i < mH) {
        const x = at(i, Pm, mH * Pm);
        const g = Math.max(0, 1 - ab(x) / Pm);
        return {
          x,
          s: 1 + p.ppPop * g * g,
          b: 1 - p.ppSide * 0.55 * Math.min(1, ab(x) / Pm),
          zBias: 0.1,
          img: i % n,
        };
      }
      const back = i < mH + B.cnt;
      const L = back ? B : Fr;
      const j = i - mH - (back ? 0 : B.cnt);
      const jc = j % L.c;
      const sd = j % 2 ? 1 : -1;
      const x = at(j, L.pitch, L.len);
      if (back) {
        const y = sd * L.vy * (0.3 + 0.5 * e.rnd(jc, 5));
        return { x, y, z: L.z, s: L.sc, b: 0.64, blur: p.ppDof * 0.95, zBias: -0.2, img: (jc + 3) % n };
      }
      const y = sd * (L.vy + e.h * L.sc * (0.5 - p.ppReach * 0.3));
      return { x, y, z: L.z, s: L.sc, b: 0.9, blur: 0.35 + p.ppDof * 0.65, zBias: 0.3, img: (jc + 5) % n };
    },
  }),

  // 4. Crane Shot
  cine({
    id: 'crane-shot',
    name: 'Crane Shot',
    cat: 'cinematic',
    isNew: true,
    pro: true,
    n: 7,
    aspect: 1.25,
    frame: '5:4',
    cardH: 1,
    step: true,
    perCard: 3,
    fov: 30,
    style: LIT,
    desc: 'From straight above a flat lay of photos the camera cranes down to eye level as one photo stands up to meet it, then rises to the next.',
    params: params([
      G('Layout'),
      range('gridGap', 'Grid gap', 0.04, 0.5, 0.14),
      range('height', 'Crane height', 0.7, 1.5, 1),
      range('eyeH', 'Eye level', 0, 1, 0.35),
      range('twist', 'Crane twist', 0, 1, 0.45),
      G('Motion'),
      range('craneSp', 'Crane speed', 0, 1, 0.5),
      range('standUp', 'Stand-up bounce', 0, 1, 0.5),
      range('creep', 'Hold push-in', 0, 1, 0.4),
      SHAKE(0.25),
      G('Look'),
      range('dimF', 'Floor light', 0.4, 1, 0.8),
      SHEEN_CTRL(0.6),
      MBLUR,
    ]),
    fill: () => ({ count: CR_C * CR_R }),
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const h = e.h;
      const px = e.w * (1 + p.gridGap);
      const pz = h * (1 + p.gridGap);
      const dH = heroD(e, 0.6);
      const u = e.p * n;
      const K = Math.floor(u);
      const f = u - K;
      const sp = p.craneSp;
      const dA = 0.1;
      const dB = 0.5 - 0.07 * sp;
      const rA = 0.74;
      const rB = 0.96 - 0.03 * sp;
      const Xc = beatClock(u, 0.3, 0, expoInOut);
      const heavy = (q: number) => 0.5 * smoother(0, 1, q) + 0.5 * expoInOut(q);
      const A =
        f < dA
          ? 1
          : f < dB
            ? 1 - heavy((f - dA) / (dB - dA))
            : f < rA
              ? 0
              : 1 - (1 - heavy((f - rA) / (rB - rA)));
      const rise = springTo((f - dA - 0.07) / (dB - dA + 0.1), 0.62 - 0.32 * p.standUp, 1.15);
      const fall = expoInOut((f - rA) / 0.2);
      const upH = rise * (1 - fall);
      const upS = smoother(dA + 0.04, dB, f) * (1 - smoother(rA, rA + 0.2, f));
      const ctr = (x: number, up: number): Grey0Vector3 => {
        const t = -(PI / 2) * (1 - up);
        return [x, (h / 2) * Math.cos(t), h / 2 + (h / 2) * Math.sin(t)];
      };
      const tg = ctr(Xc * px, upS);
      const hq = clamp01((f - dB) / (rA - dB));
      const al = lerp(0.08 + 0.45 * p.eyeH, PI / 2, A);
      const Rq = lerp(dH * (1 - 0.07 * p.creep * smoother(0, 1, hq)), dH * 1.8 * p.height, smoother(0, 1, A));
      const yaw = p.twist * 0.4 * smoother(0, 1, A);
      const hs = hand(p, e, 2 * n);
      const eye: Grey0Vector3 = [
        tg[0] + Rq * Math.cos(al) * Math.sin(yaw),
        tg[1] + Rq * Math.sin(al),
        tg[2] + Rq * Math.cos(al) * Math.cos(yaw),
      ];
      const C = rig(e, { eye, yaw: yaw + hs.yaw, pitch: -al + hs.pitch, roll: hs.roll });
      const c = i % CR_C;
      const row = Math.floor(i / CR_C) - 1;
      const rPos = wrap(c - Xc + CR_C / 2, CR_C) - CR_C / 2;
      const g = Math.round(Xc + rPos);
      const hero = row === 0 && g === K;
      const up = hero ? upH : 0;
      const W = M(T(g * px, 0, -row * pz + h / 2), RX(-(PI / 2) * (1 - up)), T(0, h / 2, 0));
      const o = (1 - smoother(CR_C / 2 - 1.3, CR_C / 2 - 0.3, ab(rPos))) * (1 - smoother(4.6, 6.6, row));
      const held = hero && f >= dB && f < rA;
      return shot(C, W, {
        o,
        b: hero ? lerp(p.dimF, 1, clamp01(upS * 1.2)) : p.dimF * (1 - 0.22 * clamp01(row / 6)),
        zBias: hero ? 0.3 : 0,
        img: row === 0 ? wrap(g, n) : wrap(g + 3 * row + 1, n),
        ...(held ? sweep(p, (f - dB) / (rA - dB)) : { glare: 0 }),
      });
    },
  }),

  // 5. Match Cut
  cine({
    id: 'match-cut',
    name: 'Match Cut',
    cat: 'cinematic',
    isNew: true,
    pro: true,
    n: 6,
    aspect: 1.25,
    frame: '5:4',
    cardH: 1,
    step: true,
    perCard: 1.9,
    fov: 30,
    style: LIT,
    desc: 'A slow push into each photo bursts into a twisting rush that burns out to white and lands, matched, on the next photo.',
    params: params([
      G('Layout'),
      range('fillAmt', 'Frame fill', 0.6, 0.92, 0.78),
      G('Motion'),
      range('push', 'Push-in', 0, 1, 0.5),
      range('cutSp', 'Cut speed', 0, 1, 0.55),
      range('twist', 'Twist', 0, 1, 0.5),
      range('burst', 'Burst', 0, 1, 0.6),
      SHAKE(0.2),
      G('Look'),
      range('white', 'White-out length', 0, 1, 0.6),
      SHEEN_CTRL(0.5),
      MBLUR,
    ]),
    fill: () => ({ count: 1 }),
    layout(_i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const dH = heroD(e, p.fillAmt);
      const u = e.p * n;
      const K = Math.floor(u);
      const f = u - K;
      const w = 0.24 - 0.1 * p.cutSp;
      const xo = clamp01((f - (1 - w)) / w);
      const xi = clamp01(f / w);
      const creep = 1 - p.push * 0.1 * (f - 0.5);
      const out = expoIn(xo);
      const inn = 1 - expoOut(xi);
      const k = 0.55 + 0.3 * p.burst;
      const dist = dH * creep * (1 - k * out) * (1 - k * 0.82 * inn);
      const tw = p.twist * 0.55;
      const roll = tw * (out - inn) + 0.03 * p.twist * (f - 0.5);
      const wo = p.white;
      const o = (1 - smoother(lerp(0.8, 0.3, wo), 0.97, xo)) * smoother(0.02, lerp(0.25, 0.65, wo), xi);
      const hq = (f - w) / (1 - 2 * w);
      const kick = 0.02 * p.shake * (out + inn);
      const C = rig(e, {
        roll,
        yaw: hand(p, e, 2 * n).yaw + kick * wobble(e.p, 0.3, 4 * n),
        pitch: hand(p, e, 2 * n).pitch,
      });
      const zb = (p.mblur ?? 1) * 0.42 * (smoother(0.25, 0.95, xo) + 1 - smoother(0.05, 0.75, xi));
      return shot(
        C,
        place(0, 0, -dist),
        {
          o,
          blur: Math.min(0.6, zb),
          b: 1 + 0.12 * p.white * (out + inn),
          img: wrap(K, n),
          ...(hq > 0 && hq < 1 ? sweep(p, hq) : { glare: 0 }),
        },
        0.35,
      );
    },
  }),

  // 6. Parallax Layers
  cine({
    id: 'parallax-layers',
    name: 'Parallax Layers',
    cat: 'cinematic',
    isNew: true,
    pro: true,
    n: 6,
    aspect: 1.25,
    frame: '5:4',
    cardH: 1,
    step: true,
    perCard: 2.4,
    fov: 30,
    style: LIT,
    desc: 'Rows of photos rise in tiers into the distance; the camera glides up and over one row at a time while the rows slide apart in deep parallax.',
    params: params([
      G('Layout'),
      range('tierGap', 'Tier depth', 0.7, 1.6, 1),
      range('tierRise', 'Tier rise', 0.2, 1, 0.55),
      range('gapL', 'Photo gap', 0.05, 0.8, 0.22),
      range('zig', 'Zig-zag', 0, 1, 0.55),
      G('Motion'),
      range('glideSp', 'Glide speed', 0, 1, 0.5),
      range('swingOut', 'Swing out', 0, 1, 0.5),
      range('drift', 'Drift', 0, 1, 0.3),
      SHAKE(0.2),
      G('Look'),
      range('dimBack', 'Depth haze', 0, 1, 0.5),
      range('focusB', 'Lens blur', 0, 1, 0.25),
      SHEEN_CTRL(0.5),
      MBLUR,
    ]),
    fill: () => ({ count: PL_T * PL_M }),
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const h = e.h;
      const dH = heroD(e, 0.7);
      const Zs = h * 1.6 * p.tierGap;
      const Ys = h * 0.9 * p.tierRise * Math.max(1, Math.pow(1.25 / e.asp, 0.6));
      const pitch = e.w * (1 + p.gapL);
      const u = e.p * n;
      const f = u - Math.floor(u);
      const mw = 0.62 - 0.22 * p.glideSp;
      const cr = 0.04 + 0.12 * p.drift;
      const S0 = beatClock(u, mw, cr, expoInOut);
      const kz = Math.max(1, Math.floor(n / 2));
      const xh = (V: number) => p.zig * e.w * 0.55 * Math.cos((TAU * V * kz) / Math.max(1, n));
      const at = (V: number): Grey0Vector3 => [xh(V), V * Ys, -V * Zs];
      const SFloor = Math.floor(S0);
      const fr = S0 - SFloor;
      const A0 = at(SFloor);
      const A1 = at(SFloor + 1);
      const tg: Grey0Vector3 = [lerp(A0[0], A1[0], fr), lerp(A0[1], A1[1], fr), lerp(A0[2], A1[2], fr)];
      const side = Math.sign(A1[0] - A0[0]) || (wrap(SFloor, 2) ? 1 : -1);
      const sw = Math.sin(PI * fr) * p.swingOut * e.w * 0.9 * -side;
      const eye: Grey0Vector3 = [tg[0] + sw, tg[1] + h * 0.12, tg[2] + dH];
      const hs = hand(p, e, 2 * n);
      const C = look(e, eye, [tg[0], tg[1] + h * 0.04, tg[2]], {
        yaw: hs.yaw,
        pitch: hs.pitch,
        roll: hs.roll - sw * 0.03,
      });
      const jt = Math.floor(i / PL_M);
      const q = i % PL_M;
      const qc = (PL_M - 1) / 2;
      const r = wrap(jt - S0 + 1, PL_T) - 1;
      const V = Math.round(S0 + r);
      const lv = clamp01(S0 - V);
      const sink = h * 2.6 * smoother(0, 0.85, lv);
      const P0 = at(V);
      const x = P0[0] + (q - qc) * pitch;
      const o = (1 - smoother(0.55, 0.95, lv)) * (1 - smoother(PL_T - 1.9, PL_T - 1.1, r));
      const hero = q === qc;
      const hq = (f - mw / 2) / (1 - mw);
      const held = hero && ab(r) < 0.5 && hq > 0 && hq < 1;
      const haze = clamp01(r / (PL_T - 2));
      return shot(
        C,
        place(x, P0[1] - sink, P0[2]),
        {
          o,
          img: hero ? wrap(V, n) : wrap(V + 1 + ((q + PL_M - qc) % PL_M), n),
          b: lerp(hero ? 1 : 0.9, 1 - 0.5 * p.dimBack, haze),
          blur: p.focusB * 0.35 * clamp01(ab(r) - 0.2),
          zBias: hero ? 0.05 : 0,
          ...(held ? sweep(p, hq) : { glare: 0 }),
        },
        0.5,
      );
    },
  }),

  // 7. Skyline
  fly({
    id: 'skyline',
    name: 'Skyline',
    cat: 'cinematic',
    isNew: true,
    pro: true,
    n: 8,
    aspect: 0.8,
    frame: '5:4',
    cardH: 1.4,
    step: true,
    perCard: 5.2,
    fov: 34,
    desc: 'Fly low down an avenue as a city of photos springs up ahead; each hero stands up from the street to meet you, then lies back as you skim over it.',
    style: LIT,
    params: params([
      G('Layout'),
      range('blockL', 'Block length', 4, 9, 6),
      whole('towerN', 'Towers per side', 1, 3, 3),
      range('street', 'Street width', 0.9, 2.4, 1.3, 0.01, { unit: '×' }),
      range('towerVar', 'Tower variety', 0, 1, 0.6),
      G('Motion'),
      range('riseD', 'City rises ahead', 1.2, 3, 2, 0.05, { unit: ' blocks' }),
      range('bounceR', 'Rise bounce', 0, 1, 0.55),
      range('swoop', 'Swoop low', 0, 1, 0.6),
      range('weave', 'Weave', 0, 1, 0.4),
      G('Look'),
      GLARE,
      MBLUR6,
    ]),
    fill: (Grey0TemplateParameters, env) => ({ count: 2 * E(env).n + skyRows(nP(Grey0TemplateParameters)) * 2 * Math.round(nP(Grey0TemplateParameters).towerN) }),
    camera: CAM,
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const R = skyRig(p, e);
      const n = e.n;
      const Lz = p.blockL;
      if (i < 2 * n) {
        const { j, r } = heroR(i, n, R.s);
        if (r > 1.02 || r <= -1) return { o: 0 };
        const z = -(r * Lz + heroDist(e));
        let th: number;
        let g: Record<string, any> = {};
        if (r > 0) th = (PI / 2) * (1 - riseSoft(clamp01((0.6 - r) / 0.55), p.bounceR));
        else {
          th = (PI / 2) * lieDown(clamp01((R.f - R.h + 0.02) / 0.36));
          g = glareOf(p, R.f, R.h);
        }
        const m = M(R.V, T(0, 0, z), RX(-th), T(0, e.h / 2, 0));
        return { m, o: (1 - smoother(0.7, 1.02, r)) * (r < 0 ? seen(m, 1, e, 0, 0.75) : 1), img: j, ...g };
      }
      const t = i - 2 * n;
      const nc = Math.round(p.towerN);
      const per = 2 * nc;
      const Rw = skyRows(p);
      const row = Math.floor(t / per);
      const c = t % per;
      const sd = c < nc ? -1 : 1;
      const col = c % nc;
      const pos = R.s * 3;
      const rg = Lz / 3;
      const a = ringA(row, Rw, pos, 2);
      const key = wrap(a, 3 * n) * 8 + c;
      if (hz(key, 1) > 0.88) return { o: 0 };
      const tall = Math.min(1, e.asp / 1.25);
      const d = (a - pos) * rg + (hz(key, 4) - 0.5) * rg * 0.6;
      const sc = lerp(0.75, 0.4 + 0.85 * hz(key, 2), p.towerVar) / Math.pow(tall, 0.9);
      const x =
        sd *
        ((p.street * e.w * 0.5 + 0.12) * tall +
          sc * e.w * 0.5 * tall +
          (col + 0.6 * hz(key, 3)) * e.w * 1.3);
      const R1 = p.riseD * Lz;
      const u = clamp01((R1 * (1 - 0.15 * hz(key, 7)) - d) / (R1 * 0.28));
      const th = (PI / 2) * (1 - riseSoft(u, p.bounceR));
      const m = M(R.V, T(x, 0, -d), RY(-sd * (0.08 + 0.22 * hz(key, 5))), RX(-th), T(0, (sc * e.h) / 2, 0));
      return { m, s: sc, o: seen(m, sc, e, (Rw - 3.4) * rg, 0.22), img: Math.floor(hz(key, 6) * n) };
    },
  }),

  // 8. Freefall
  fly({
    id: 'freefall',
    name: 'Freefall',
    cat: 'cinematic',
    isNew: true,
    pro: true,
    n: 8,
    aspect: 0.8,
    frame: '5:4',
    cardH: 1.4,
    step: true,
    perCard: 5,
    fov: 34,
    desc: 'Fall through layers of photos lying like clouds; brake above each hero, then it slides away like a trapdoor and you drop on.',
    style: LIT,
    params: params([
      G('Layout'),
      range('layerGap', 'Layer gap', 1.2, 3, 1.8),
      whole('perLayer', 'Photos per layer', 4, 9, 7),
      range('gapW', 'Opening', 0.9, 1.6, 1.1, 0.01, { unit: '×' }),
      G('Motion'),
      range('tiltF', 'Dive angle', 0, 1, 0.55),
      whole('spinT', 'Spin', 0, 3, 1, { unit: ' turns' }),
      range('chute', 'Chute bounce', 0, 1, 0.5),
      range('part', 'Clouds part', 0, 1, 0.5),
      G('Look'),
      GLARE,
      MBLUR6,
    ]),
    fill: (Grey0TemplateParameters, env) => ({ count: 2 * E(env).n + 6 * Math.round(nP(Grey0TemplateParameters).perLayer) }),
    camera: CAM,
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const R = ffRig(p, e);
      const n = e.n;
      const Ly = R.Ly;
      const R0 = ffGap(p, e);
      if (i < 2 * n) {
        const { j, r } = heroR(i, n, R.s);
        if (r > 1.02 || r <= -1) return { o: 0 };
        const ps = (TAU * Math.round(p.spinT) * (R.s + r)) / n;
        const y = R.eyeY - R.dH - r * 3 * Ly;
        let x = 0;
        let z = 0;
        let o = 1 - smoother(0.6, 1, r);
        let g: Record<string, any> = {};
        if (r <= 0) {
          const u = clamp01((R.f - R.h + 0.03) / 0.36);
          const d = (expoIn(u) * 0.6 + smoother(0, 1, u) * u * 0.4) * (e.w * 1.3 + R0 * 1.2);
          const dir = yawV([1, 0, 0], ps);
          x = dir[0] * d;
          z = dir[2] * d;
          o = 1 - smoother(0.6, 0.98, u);
          g = glareOf(p, R.f, R.h);
        }
        return { m: M(R.V, T(x, y, z), RY(ps), FLAT), o, img: j, zBias: 0.3, ...g };
      }
      const t = i - 2 * n;
      const K = Math.round(p.perLayer);
      const row = Math.floor(t / K);
      const c = t % K;
      const a = ringA(row, 6, R.s * 3, 1);
      const key = wrap(a, 3 * n) * 16 + c;
      const y = -a * Ly;
      const dy = R.eyeY - y;
      const turn = (hz(key - c, 9) < 0.5 ? -1 : 1) * TAU * e.p;
      const ang = (TAU * (c + 0.6 * hz(key, 1))) / K + turn;
      const rad = (R0 + 1.3 * e.h * hz(key, 2)) * (1 + p.part * 0.6 * smoother(2.2 * Ly, 0.2, dy));
      const sc = 0.4 + 0.4 * hz(key, 3);
      const m = M(R.V, T(rad * Math.cos(ang), y, rad * Math.sin(ang)), RY(TAU * hz(key, 5)), FLAT);
      return { m, s: sc, o: seen(m, sc, e, 5 * Ly), img: Math.floor(hz(key, 4) * n) };
    },
  }),

  // 9. Low Orbit
  fly({
    id: 'low-orbit',
    name: 'Low Orbit',
    cat: 'cinematic',
    isNew: true,
    pro: true,
    n: 8,
    aspect: 0.8,
    frame: '5:4',
    cardH: 1,
    step: true,
    perCard: 5.2,
    fov: 38,
    desc: 'Skim a small planet tiled with photos; dive over each hero as it lifts off the surface to meet you, then pull back up to the curved horizon.',
    style: LIT,
    params: params([
      G('Layout'),
      range('planetR', 'Planet size', 4, 10, 6.5),
      whole('bandW', 'Band width', 1, 5, 3),
      range('altP', 'Altitude', 0.8, 1.4, 1, 0.01, { unit: '×' }),
      range('horizonH', 'Horizon height', 0, 1, 0.55),
      G('Motion'),
      whole('gapB', 'Tiles between heroes', 3, 6, 4),
      range('bank', 'Bank', 0, 1, 0.4),
      range('liftB', 'Lift bounce', 0, 1, 0.6),
      G('Look'),
      GLARE,
      MBLUR6,
    ]),
    fill: (Grey0TemplateParameters, env) => {
      const D = loDims(nP(Grey0TemplateParameters), E(env));
      return { count: 2 * E(env).n + D.rows * D.Bn };
    },
    camera: CAM,
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const R = loRig(p, e);
      const n = e.n;
      const pos = R.s * R.Gp;
      const lift = (r: number) =>
        r > 0
          ? r > 0.34
            ? 0
            : riseSoft(clamp01((0.34 - r) / 0.34), p.liftB)
          : 1 - smoother(R.h - 0.03, R.h + 0.26, R.f);
      if (i < 2 * n) {
        const { j, r } = heroR(i, n, R.s);
        if (r > 1.02 || r <= -1) return { o: 0 };
        const lk = lift(r);
        const T0 = loTile(R, r * R.Gp * R.dA, 0, lk * (R.alt - R.dH));
        return {
          m: M(R.V, T0.m),
          s: lerp(R.ts, 1, lk),
          o: smoother(0.02, 0.2, T0.facing),
          img: j,
          zBias: 0.5 * lk,
          ...(r <= 0 ? glareOf(p, R.f, R.h) : {}),
        };
      }
      const t = i - 2 * n;
      const row = Math.floor(t / R.Bn);
      const b = t % R.Bn;
      const a = ringA(row, R.rows, pos, 2);
      const mid = (R.Bn - 1) / 2;
      const hr = wrap(a, R.Gp) === 0;
      if (hr && b === mid) {
        const r = a / R.Gp - R.s;
        if (r > -1 && r <= 1.02) return { o: 0 };
      }
      const key = wrap(a, R.Gp * n) * 16 + b;
      const be = (b - mid + (wrap(a, R.Gp) % 2) * 0.5) * R.dB;
      const T0 = loTile(R, (a - pos) * R.dA, be, 0);
      const img = hr && b === mid ? wrap(Math.round(a / R.Gp), n) : Math.floor(hz(key, 1) * n);
      return {
        m: M(R.V, T0.m),
        s: R.ts * Math.cos(be),
        o: smoother(0.02, 0.2, T0.facing) * seen(M(R.V, T0.m), R.ts, e),
        img,
      };
    },
  }),

  // 10. Hyperjump
  fly({
    id: 'hyperjump',
    name: 'Hyperjump',
    cat: 'cinematic',
    isNew: true,
    pro: true,
    n: 8,
    aspect: 0.8,
    frame: '5:4',
    cardH: 1.4,
    step: true,
    perCard: 3.2,
    fov: 34,
    desc: 'A hero floats among star-like photos; then the jump: the stars stretch into streaks and the next hero emerges from the rush.',
    style: LIT,
    params: params([
      G('Layout'),
      whole('starN', 'Stars', 30, 90, 64),
      range('starS', 'Star size', 0.1, 0.45, 0.28),
      range('fieldR', 'Field width', 2, 6, 3.6),
      G('Motion'),
      range('jumpL', 'Jump length', 20, 80, 44, 1),
      range('warp', 'Streak', 0, 1, 0.6),
      range('roll', 'Roll', 0, 1, 0.35),
      range('charge', 'Charge-up', 0, 1, 0.5),
      G('Look'),
      GLARE,
      MBLUR,
    ]),
    fill: Grey0TemplateParameters => ({ count: 2 * 8 + Math.round(nP(Grey0TemplateParameters).starN) }),
    camera: CAM,
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const R = hjRig(p, e);
      const n = e.n;
      const dH = heroDist(e);
      if (i < 2 * n) {
        const { j, r } = heroR(i, n, R.s);
        if (r > 0.32 || r <= -1) return { o: 0 };
        let d = r * R.J + dH;
        let o = 1 - smoother(0.12, 0.3, r);
        let g: Record<string, any> = {};
        if (r <= 0) {
          const u = clamp01((R.f - R.h + 0.04) / 0.3);
          d = dH + R.J * 1.6 * expoIn(u) + r * R.J;
          o = 1 - smoother(0.25, 0.7, u);
          g = glareOf(p, R.f, R.h);
        }
        return { m: M(R.V, T(0, 0, -d)), o, img: j, zBias: 1, ...g };
      }
      const t = i - 2 * n;
      const pos = R.s * R.K;
      const a = ringA(t, R.R, pos, 3);
      const key = wrap(a, n * R.K);
      const th = TAU * hz(key, 1);
      const rMin = 0.62 * Math.hypot(e.w, e.h) + 0.2;
      const rr = rMin + (p.fieldR - rMin) * Math.sqrt(hz(key, 2));
      const x = rr * Math.cos(th);
      const y = rr * Math.sin(th);
      const z = -(a - pos) * R.sp;
      const w = R.w;
      const sc = p.starS * (0.6 + 0.8 * hz(key, 3));
      const Zv = norm3(mix3([0, 0, 1], [-Math.cos(th), -Math.sin(th), 0], w * 0.92));
      const st = 1 + p.warp * w * 16;
      const m = M(R.V, frame3(x, y, z, [-Math.sin(th), Math.cos(th), 0], Zv), S(1, st, 1));
      return {
        m,
        s: sc,
        o: seen(m, sc * Math.min(st, 4), e, R.R * R.sp * 0.9, 0.3),
        img: Math.floor(hz(key, 4) * n),
        b: 1 + 0.15 * w,
      };
    },
  }),

  // 11. V Grey0Formation
  fly({
    id: 'v-formation',
    name: 'V Grey0Formation',
    cat: 'cinematic',
    isNew: true,
    pro: true,
    n: 9,
    aspect: 0.8,
    frame: '5:4',
    cardH: 1.4,
    step: true,
    perCard: 2.8,
    fov: 34,
    desc: 'A V of photos flies ahead through a rushing stream; the formation ratchets along so each photo takes the lead in turn.',
    style: LIT,
    params: params([
      G('Layout'),
      whole('wingN', 'Wing length', 1, 4, 3),
      range('spreadV', 'V width', 0.6, 1.4, 1, 0.01, { unit: '×' }),
      range('depthV', 'V depth', 0.4, 2, 1),
      range('wingS', 'Wing size', 0.35, 0.8, 0.55),
      G('Motion'),
      range('lagW', 'Wing lag', 0, 1, 0.5),
      range('bankF', 'Bank', 0, 1, 0.5),
      range('flow', 'Stream speed', 0.4, 2, 1, 0.01, { unit: '×' }),
      G('Look'),
      whole('streamN', 'Stream density', 20, 80, 60),
      GLARE,
      MBLUR,
    ]),
    fill: (Grey0TemplateParameters, env) => ({ count: E(env).n + Math.round(nP(Grey0TemplateParameters).streamN) }),
    camera: CAM,
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const D = vfDims(p, e);
      const c = e.p * n;
      const k = Math.floor(c);
      const f = c - k;
      const h = HOLD(p);
      const bankN = Math.max(1, Math.round(n / 3));
      const roll = p.bankF * 0.2 * Math.sin(TAU * bankN * e.p);
      if (i < n) {
        const s0 = vfS(p, e, e.p);
        const u0 = wrap(i - s0 + n / 2, n) - n / 2;
        const lag = (p.lagW * 0.07 * Math.abs(u0)) / n;
        const u = wrap(i - vfS(p, e, e.p - lag) + n / 2, n) - n / 2;
        const du = (vfS(p, e, e.p - lag + 0.002) - vfS(p, e, e.p - lag - 0.002)) / (0.004 * n);
        const sa = Math.sqrt(u * u + 0.09) - 0.3;
        const Ve = Math.min(p.wingN, (n - 1) / 2);
        const o = 1 - smoother(Ve + 0.05, Ve + 0.5, Math.abs(u));
        if (o <= 0) return { o: 0 };
        const sc = lerp(1, p.wingS, smoother(0, 1, sa * 1.3));
        const x = u * e.w * 1.2 * p.spreadV;
        const y = -0.08 + sa * e.h * 0.5;
        const z = -D.dH - sa * p.depthV * 1.3;
        const lean = -clamp01(Math.abs(du) / 3) * Math.sign(du) * 0.2 + roll * (0.8 - 0.15 * sa);
        const m = M(
          T(0, 0, e.D),
          RZ(roll * 0.7),
          T(x + 0.01 * wobble(e.p, 0.2 + i * 0.13, 3), y + 0.01 * wobble(e.p, 0.5 + i * 0.07, 2), z),
          RY(-u * 0.1 - du * 0.04),
          RZ(lean),
        );
        return {
          m,
          s: sc,
          o,
          img: i,
          zBias: 2 - sa * 0.3,
          ...(Math.abs(u) < 0.5 && f < h + 0.2 ? glareOf(p, f, h) : {}),
        };
      }
      const t = i - n;
      const trav = k + 0.5 * f + 0.5 * cruise(f, h, { creep: 0, kick: 0 });
      const pos = trav * D.K;
      const a = ringA(t, D.R, pos, 2);
      const key = wrap(a, n * D.K);
      const th = TAU * hz(key, 1);
      const rMin = ((D.dH * Math.max(1, e.asp)) / e.D) * 1.15 + 0.2;
      const rr = rMin + 3.2 * Math.sqrt(hz(key, 2));
      const sc = 0.14 + 0.22 * hz(key, 3);
      const V = viewFlight([0, 0, 0], [0, 0, -1], rollUp([0, 0, -1], [0, 1, 0], -roll), e);
      const m = M(V, T(rr * Math.cos(th), rr * Math.sin(th) * 0.8, -(a - pos) * D.sp), RZ((hz(key, 5) - 0.5) * 0.4));
      return { m, s: sc, o: seen(m, sc, e, D.R * D.sp * 0.85), img: Math.floor(hz(key, 4) * n) };
    },
  }),

  // 12. Hanging Garden
  fly({
    id: 'hanging-garden',
    name: 'Hanging Garden',
    cat: 'cinematic',
    isNew: true,
    pro: true,
    n: 8,
    aspect: 0.8,
    frame: '5:4',
    cardH: 1.3,
    step: true,
    perCard: 5.2,
    fov: 34,
    desc: 'Weave through photos hanging on invisible threads; they turn to watch you pass, and each hero drops in on a bungee to meet you.',
    style: LIT,
    params: params([
      G('Layout'),
      range('fieldW', 'Field width', 2, 5, 3.2),
      range('beatL', 'Distance between heroes', 4, 9, 6),
      range('hangS', 'Photo size', 0.3, 0.8, 0.5),
      G('Motion'),
      range('bungee', 'Bungee', 0, 1, 0.55),
      range('twirl', 'Twirl', 0, 1, 0.5),
      range('watch', 'Turn to watch', 0, 1, 0.6),
      range('weaveH', 'Weave', 0, 1, 0.4),
      G('Look'),
      GLARE,
      MBLUR6,
    ]),
    fill: (_P, env) => ({ count: 2 * E(env).n + HG_ROWS * HG_PER }),
    camera: CAM,
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const R = hgRig(p, e);
      const n = e.n;
      const Lb = R.Lb;
      const dH = heroDist(e);
      if (i < 2 * n) {
        const { j, r } = heroR(i, n, R.s);
        if (r > 0.7 || r <= -1) return { o: 0 };
        let yo: number;
        let tw = 0;
        let g: Record<string, any> = {};
        if (r > 0) {
          const u = clamp01((0.55 - r) / 0.5);
          yo = 3.2 * (1 - riseSoft(u, p.bungee));
          tw = p.twirl * 0.6 * (1 - smoother(0, 1, u));
        } else {
          yo = 4 * smoother(0, 1, (R.f - R.h + 0.02) / 0.36);
          g = glareOf(p, R.f, R.h);
        }
        return {
          m: M(R.V, T(0, R.eye[1] + yo, -(r * Lb + dH)), RY(tw)),
          o: 1 - smoother(0.5, 0.7, r),
          img: j,
          zBias: 0.5,
          ...g,
        };
      }
      const t = i - 2 * n;
      const row = Math.floor(t / HG_PER);
      const c = t % HG_PER;
      const rpb = 4;
      const pos = R.s * rpb;
      const rg = Lb / rpb;
      const a = ringA(row, HG_ROWS, pos, 1);
      const key = wrap(a, rpb * n) * 8 + c;
      const cor = e.w * 0.62 + 0.15;
      const sd = c % 2 ? 1 : -1;
      const x = sd * (cor + (p.fieldW - cor) * (c < 2 ? hz(key, 1) * 0.5 : 0.5 + hz(key, 1) * 0.5));
      const z = -(a - pos) * rg - hz(key, 2) * rg;
      const sc = p.hangS * (0.7 + 0.6 * hz(key, 3));
      const y = -1.1 + 2.5 * hz(key, 4);
      const len = HG_TOP - y;
      const cyc = 1 + Math.floor(hz(key, 5) * 2);
      const tw0 = p.twirl * 0.55 * Math.sin(TAU * (cyc * e.p + hz(key, 6)));
      const dx = R.eye[0] - x;
      const d = -z;
      const face = Math.max(-1.2, Math.min(1.2, Math.atan2(dx, Math.max(0.2, d))));
      const ry = lerp(tw0, face, p.watch * smoother(5, 1.8, d));
      const sw = 0.04 * Math.sin(TAU * (cyc * e.p + hz(key, 7)));
      const m = M(R.V, T(x, HG_TOP, z), RZ(sw), T(0, -len, 0), RY(ry));
      return { m, s: sc, o: seen(m, sc, e, HG_ROWS * rg * 0.85), img: Math.floor(hz(key, 8) * n) };
    },
  }),

  // 13. Switchback
  fly({
    id: 'switchback',
    name: 'Switchback',
    cat: 'cinematic',
    isNew: true,
    pro: true,
    n: 8,
    aspect: 0.8,
    frame: '5:4',
    cardH: 1.4,
    step: true,
    perCard: 3,
    fov: 34,
    desc: 'Fly a zigzag route through clouds of photos; brake at each hero on a corner, then whip-pan round it and race down the next leg.',
    style: LIT,
    params: params([
      G('Layout'),
      range('legL', 'Leg length', 5, 12, 8),
      range('turnA', 'Turn angle', 60, 120, 90, 1, { unit: '°' }),
      whole('cloudN', 'Photos per leg', 6, 20, 16),
      range('cloudW', 'Cloud width', 1, 3, 1.8),
      G('Motion'),
      range('whipT', 'Whip speed', 0, 1, 0.6),
      range('lean', 'Bank into turn', 0, 1, 0.5),
      G('Look'),
      GLARE,
      MBLUR,
    ]),
    fill: (Grey0TemplateParameters, env) => ({ count: 8 * E(env).n + 3 * Math.round(nP(Grey0TemplateParameters).cloudN) }),
    camera: CAM,
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const R = sbRig(p, e);
      const n = e.n;
      const Lg = R.Lg;
      const dH = heroDist(e);
      const Fd = Lg + dH * 0.6;
      const K = Math.round(p.cloudN);
      const L0 = wrap(R.k, n);
      const L1 = wrap(R.k + 1, n);
      const ps1 = sbTurn(L1, n, p);
      const C1 = add3([0, 0, 0], R.dk, Lg);
      const fog = (m: Float32Array) => 1 - smoother(Fd * 0.7, Fd, Math.hypot(m[12], m[13], m[14] - e.D));
      if (i < 2 * n) {
        const j = i % n;
        const rr = wrap(j - R.k, n) + (i >= n ? n : 0);
        if (rr > 1) return { o: 0 };
        const m =
          rr === 0
            ? M(R.V, T(0, 0, -dH))
            : M(R.V, T(C1[0] + R.dk[0] * dH, 0, C1[2] + R.dk[2] * dH), RY(R.ps));
        return {
          m,
          o: rr === 0 ? seen(m, 1, e, 0, 0.85) : fog(m),
          img: j,
          zBias: 0.4,
          ...(rr === 0 ? glareOf(p, R.f, R.h) : {}),
        };
      }
      if (i < 8 * n) {
        const t = i - 2 * n;
        const hs = Math.floor(t / 3);
        const c = t % 3;
        const j = hs % n;
        const rr = wrap(j - R.k, n) + (hs >= n ? n : 0);
        if (rr > 1) return { o: 0 };
        const key = 5000 + j * 8 + c;
        const sd = c === 1 ? 1 : -1;
        const sc = 0.4 + 0.25 * hz(key, 1);
        const lx = sd * (e.w * (0.95 + 0.35 * hz(key, 2)) + sc * e.w * 0.5);
        const ly = (c === 2 ? 0.55 : -0.35) * e.h + (hz(key, 3) - 0.5) * 0.4;
        const lz = -(0.8 + 2.2 * hz(key, 4));
        const base =
          rr === 0 ? M(T(0, 0, -dH)) : M(T(C1[0] + R.dk[0] * dH, 0, C1[2] + R.dk[2] * dH), RY(R.ps));
        const m = M(R.V, base, T(lx, ly, lz), RY(-sd * 0.25));
        return { m, s: sc, o: seen(m, sc, e) * fog(m), img: Math.floor(hz(key, 5) * n) };
      }
      const t = i - 8 * n;
      const grp = Math.floor(t / K);
      const c = t % K;
      const which = sbCol(L0, n) === grp ? 0 : n > 1 && sbCol(L1, n) === grp ? 1 : -1;
      if (which < 0) return { o: 0 };
      const L = which ? L1 : L0;
      const a0 = which ? R.ps + ps1 : R.ps;
      const o0 = which ? C1 : ([0, 0, 0] as Grey0Vector3);
      const key = L * 64 + c;
      const d: Grey0Vector3 = [-Math.sin(a0), 0, -Math.cos(a0)];
      const eVec: Grey0Vector3 = [Math.cos(a0), 0, -Math.sin(a0)];
      const sd = c % 2 ? 1 : -1;
      const along = Lg * (0.12 + (0.7 * (c + hz(key, 1))) / K);
      const lat = sd * (e.w * 0.5 + p.cloudW * 0.7 * hz(key, 2));
      const up = (hz(key, 3) - 0.5) * 1.8;
      const pt = add3(add3(o0, d, along), eVec, lat);
      const sc = 0.35 + 0.45 * hz(key, 4);
      const m = M(R.V, T(pt[0], up, pt[2]), RY(a0 + (hz(key, 5) - 0.5) * 0.5 - sd * 0.15));
      return { m, s: sc, o: seen(m, sc, e) * fog(m), img: Math.floor(hz(key, 6) * n) };
    },
  }),
];



