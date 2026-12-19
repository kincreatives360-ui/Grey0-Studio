export const TAU = Math.PI * 2;

export function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

export function clamp(x: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, x));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function sstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function smoother(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function wrap(x: number, n: number): number {
  const r = x % n;
  return r < 0 ? r + n : r;
}

export function ease(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export function expoIn(t: number): number {
  return t === 0 ? 0 : Math.pow(2, 10 * (t - 1));
}

export function expoOut(t: number): number {
  return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

export function expoInOut(t: number): number {
  if (t === 0) return 0;
  if (t === 1) return 1;
  return t < 0.5
    ? Math.pow(2, 20 * t - 10) / 2
    : (2 - Math.pow(2, -20 * t + 10)) / 2;
}

export function spring(t: number, damping: number, stiffness: number): number {
  const w = Math.sqrt(stiffness);
  const d = damping * w;
  if (d >= 1) return 1 - Math.exp(-d * w * t) * (1 + d * w * t);
  const wd = w * Math.sqrt(1 - d * d);
  return 1 - Math.exp(-d * w * t) * (Math.cos(wd * t) + (d * w / wd) * Math.sin(wd * t));
}

export function windowed(t: number, start: number, end: number, falloff = 0): number {
  if (t <= start) return 0;
  if (t >= end) return 1;
  const p = (t - start) / (end - start);
  return falloff > 0 ? 1 - Math.pow(1 - p, falloff) : p;
}

export function speedRamp(t: number, hold: number): number {
  const transit = 1 - hold;
  if (t < transit * 0.5) return expoIn(t / (transit * 0.5)) * 0.5;
  if (t < transit) return 0.5 + expoOut((t - transit * 0.5) / (transit * 0.5)) * 0.5;
  return 1;
}

export const E0 = Math.pow(2, -10);

export function launch(q: number, ant = 0): number {
  q = clamp01(q);
  return ((expoIn(q) - E0) / (1 - E0) + q * q * q) / 2 - ant * sin2(Math.min(1, q / 0.55)) * (q < 0.55 ? 1 : 0);
}

export function sin2(q: number): number {
  const s = Math.sin(Math.PI * clamp01(q));
  return s * s;
}

export function land(q: number, os = 0.03, k = 8): number {
  if (q <= 0) return 0;
  if (q >= 1) return 1;
  const w = lerp(3, 10, Math.sqrt(clamp01(os / 0.08)));
  const v = 1 - Math.exp(-k * q) * Math.cos(w * q);
  return lerp(v, 1, smoother(0.75, 1, q));
}

export function beat(i: number, E: AlignCanvasContext, pre = 1): number {
  return wrap(E.p * E.n - i + pre, E.n) - pre;
}

export function transit(E: AlignCanvasContext): number {
  return Math.min(0.85, Math.max(0.2, 1 - E.hold));
}

export function stepU(p: number, n: number, hold: number, ez: number | ((t: number) => number)): number {
  const c = p * n;
  const k = Math.floor(c);
  const f = c - k;
  const u = clamp01((f - hold) / Math.max(1e-3, 1 - hold));
  if (typeof ez === 'function') {
    return k + ez(u);
  }
  const eased = lerp(u, expoInOut(u), clamp01(ez));
  return k + eased;
}

export function stepSpeed(p: number, n: number, hold: number, ez: number | ((t: number) => number)): number {
  return Math.abs(stepU(p + 0.002, n, hold, ez) - stepU(p - 0.002, n, hold, ez)) / 0.004 / Math.max(1, n);
}

export function fract(v: number): number {
  return v - Math.floor(v);
}

export function loopDelta(a: number, b: number, n: number): number {
  let d = wrap(a - b, n);
  if (d > n / 2) d -= n;
  return d;
}

export function tiltPt(x: number, y: number, z: number, rx: number, ry: number): [number, number, number] {
  const cy = Math.cos(rx), sy = Math.sin(rx);
  const y1 = y * cy - z * sy;
  const z1 = y * sy + z * cy;
  const cx = Math.cos(ry), sx = Math.sin(ry);
  return [x * cx + z1 * sx, y1, -x * sx + z1 * cx];
}

export function aim(fx: number, fy: number, fz: number): { ry: number; rx: number } {
  const len = Math.hypot(fx, fy, fz) || 1;
  return {
    ry: Math.atan2(fx, fz),
    rx: -Math.asin(Math.max(-1, Math.min(1, fy / len))),
  };
}

export function fibo(i: number, n: number): [number, number, number] {
  const y = 1 - (2 * (i + 0.5)) / Math.max(1, n);
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const a = i * 2.399963229728653;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
}

export function rel(i: number, u: number, m: number): number {
  const r = i - u;
  return r - m * Math.round(r / m);
}

export function dU(a: number, b: number, n: number): number {
  const x = a - b;
  return x - n * Math.round(x / n);
}

export function fitS(E: AlignCanvasContext, fh: number, fw = 0.9): number {
  return Math.min(fh * E.vy / (E.h / 2), fw * E.vx / (E.w / 2));
}

export function eyeZ(E: AlignCanvasContext): number {
  return E.D * Math.max(1, E.vy);
}

export function sgn(x: number): number {
  return x > 0 ? 1 : x < 0 ? -1 : 0;
}

export function ab(x: number): number {
  return Math.abs(x);
}

export function wrapFade(r: number, m: number): number {
  return clamp01(1.2 - Math.abs(r) / m * 2.4);
}

export function fillSlots(n: number, m: number, repeat: boolean): number[] {
  const slots: number[] = [];
  if (repeat) {
    for (let i = 0; i < n; i++) slots.push(i % m);
  } else {
    for (let i = 0; i < Math.min(n, m); i++) slots.push(i);
    for (let i = m; i < n; i++) slots.push(i % m);
  }
  return slots;
}

export function stripFill(E: AlignCanvasContext, viewport: number, itemSize: number): number[] {
  const count = Math.max(1, Math.ceil(viewport / itemSize) + 2);
  const slots: number[] = [];
  for (let i = 0; i < count; i++) slots.push(i % E.m);
  return slots;
}

export function laneFill(E: AlignCanvasContext, laneLength: number, itemSize: number, lanes: number): number[] {
  const perLane = Math.max(1, Math.ceil(laneLength / itemSize) + 2);
  const slots: number[] = [];
  for (let lane = 0; lane < lanes; lane++) {
    for (let i = 0; i < perLane; i++) {
      slots.push(lane * perLane + i);
    }
  }
  return slots;
}

export const FILL_X = (E: AlignCanvasContext) => stripFill(E, E.vx, E.w);
export const FILL_Y = (E: AlignCanvasContext) => stripFill(E, E.vy, E.h);

export function M(...matrices: number[][]): number[] {
  let result = identity();
  for (const m of matrices) {
    result = multiply(result, m);
  }
  return result;
}

export function identity(): number[] {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

export function multiply(a: number[], b: number[]): number[] {
  const out = new Array(16);
  // Column-major 4x4 matrix multiplication: out = a * b
  for (let col = 0; col < 4; col++) {
    const b0 = b[col * 4];
    const b1 = b[col * 4 + 1];
    const b2 = b[col * 4 + 2];
    const b3 = b[col * 4 + 3];
    out[col * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    out[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    out[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

export function S(sx: number, sy = sx, sz = 1): number[] {
  return [
    sx, 0, 0, 0,
    0, sy, 0, 0,
    0, 0, sz, 0,
    0, 0, 0, 1
  ];
}

export function T(x: number, y: number, z: number): number[] {
  return [
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 1, 0,
    x, y, z, 1
  ];
}

export function RX(a: number): number[] {
  const c = Math.cos(a), s = Math.sin(a);
  return [
    1, 0, 0, 0,
    0, c, s, 0,
    0, -s, c, 0,
    0, 0, 0, 1
  ];
}

export function RY(a: number): number[] {
  const c = Math.cos(a), s = Math.sin(a);
  return [
    c, 0, -s, 0,
    0, 1, 0, 0,
    s, 0, c, 0,
    0, 0, 0, 1
  ];
}

export function RZ(a: number): number[] {
  const c = Math.cos(a), s = Math.sin(a);
  return [
    c, s, 0, 0,
    -s, c, 0, 0,
    0, 0, 1, 0,
    0, 0, 0, 1
  ];
}

export function applyMatrix4(m: number[], v: { x: number; y: number; z: number }): { x: number; y: number; z: number } {
  const x = v.x, y = v.y, z = v.z;
  return {
    x: m[0] * x + m[4] * y + m[8] * z + m[12],
    y: m[1] * x + m[5] * y + m[9] * z + m[13],
    z: m[2] * x + m[6] * y + m[10] * z + m[14]
  };
}

export function matrixToQuaternion(m: number[]): { x: number; y: number; z: number; w: number } {
  const sx = Math.hypot(m[0], m[1], m[2]) || 1;
  const sy = Math.hypot(m[4], m[5], m[6]) || 1;
  const sz = Math.hypot(m[8], m[9], m[10]) || 1;

  // Orthonormalized 3x3 rotation matrix (column-major)
  const m11 = m[0] / sx, m12 = m[4] / sy, m13 = m[8] / sz;
  const m21 = m[1] / sx, m22 = m[5] / sy, m23 = m[9] / sz;
  const m31 = m[2] / sx, m32 = m[6] / sy, m33 = m[10] / sz;

  const trace = m11 + m22 + m33;
  let x = 0, y = 0, z = 0, w = 1;

  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1.0);
    w = 0.25 / s;
    x = (m32 - m23) * s;
    y = (m13 - m31) * s;
    z = (m21 - m12) * s;
  } else if (m11 > m22 && m11 > m33) {
    const s = 2.0 * Math.sqrt(1.0 + m11 - m22 - m33);
    w = (m32 - m23) / s;
    x = 0.25 * s;
    y = (m12 + m21) / s;
    z = (m13 + m31) / s;
  } else if (m22 > m33) {
    const s = 2.0 * Math.sqrt(1.0 + m22 - m11 - m33);
    w = (m13 - m31) / s;
    x = (m12 + m21) / s;
    y = 0.25 * s;
    z = (m23 + m32) / s;
  } else {
    const s = 2.0 * Math.sqrt(1.0 + m33 - m11 - m22);
    w = (m21 - m12) / s;
    x = (m13 + m31) / s;
    y = (m23 + m32) / s;
    z = 0.25 * s;
  }

  return { x, y, z, w };
}

export function decomposeMatrix(m: number[]): {
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number };
  scale: { x: number; y: number; z: number };
  quaternion: { x: number; y: number; z: number; w: number };
} {
  const sx = Math.hypot(m[0], m[1], m[2]) || 1;
  const sy = Math.hypot(m[4], m[5], m[6]) || 1;
  const sz = Math.hypot(m[8], m[9], m[10]) || 1;

  const rx = Math.atan2(m[6] / sy, m[10] / sz);
  const ry = Math.atan2(-m[2] / sx, Math.sqrt((m[6] / sy) ** 2 + (m[10] / sz) ** 2));
  const rz = Math.atan2(m[1] / sx, m[0] / sx);

  return {
    position: { x: m[12], y: m[13], z: m[14] },
    rotation: { x: rx, y: ry, z: rz },
    scale: { x: sx, y: sy, z: sz },
    quaternion: matrixToQuaternion(m),
  };
}

export function mat4Model(
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1
): number[] {
  return M(T(x, y, z), RY(ry), RX(rx), RZ(rz), S(sx, sy, 1));
}

export const ALIGN_EASING: Record<string, (t: number) => number> = {
  linear: (t: number) => t,
  inOutSine: (t: number) => -(Math.cos(Math.PI * t) - 1) / 2,
  inOutCubic: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  inOutQuint: (t: number) => (t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2),
  inOutExpo: expoInOut,
  outCubic: (t: number) => 1 - Math.pow(1 - t, 3),
  outQuint: (t: number) => 1 - Math.pow(1 - t, 5),
  outExpo: expoOut,
  outBack: (t: number) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
  inOutBack: (t: number) => {
    const c1 = 1.70158;
    const c2 = c1 * 1.525;
    return t < 0.5
      ? (Math.pow(2 * t, 2) * ((c2 + 1) * 2 * t - c2)) / 2
      : (Math.pow(2 * t - 2, 2) * ((c2 + 1) * (t * 2 - 2) + c2) + 2) / 2;
  },
};

export function frame3(m: number[]): { x: number; y: number; z: number; rx: number; ry: number; rz: number; s: number } {
  const d = decomposeMatrix(m);
  return {
    x: d.position.x,
    y: d.position.y,
    z: d.position.z,
    rx: d.rotation.x,
    ry: d.rotation.y,
    rz: d.rotation.z,
    s: (d.scale.x + d.scale.y + d.scale.z) / 3
  };
}

export function mat4(): number[] {
  return identity();
}

export function lerpVec(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }, t: number): { x: number; y: number; z: number } {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t)
  };
}

export function bezier3(A: number[], B: number[], C: number[], D: number[], t: number): number[] {
  const u = 1 - t;
  const uu = u * u;
  const uuu = uu * u;
  const tt = t * t;
  const ttt = tt * t;

  return [
    uuu * A[0] + 3 * uu * t * B[0] + 3 * u * tt * C[0] + ttt * D[0],
    uuu * A[1] + 3 * uu * t * B[1] + 3 * u * tt * C[1] + ttt * D[1],
    uuu * A[2] + 3 * uu * t * B[2] + 3 * u * tt * C[2] + ttt * D[2]
  ];
}

export interface AlignCanvasContext {
  p: number;
  n: number;
  asp: number;
  w: number;
  h: number;
  D: number;
  rnd: (i: number, k: number) => number;
  ez: ((t: number) => number) | number;
  hold: number;
  vx: number;
  vy: number;
  m: number;
  mb: number;
}

export interface AlignCanvasParams {
  [key: string]: number;
}

export interface AlignCanvasLayoutResult {
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  s?: number;
  o?: number;
  blur?: number;
  b?: number;
  glare?: number;
  glareP?: number;
  bend?: number;
  bendY?: number;
  w?: number;
  h?: number;
  aspect?: number;
  img?: number;
  m?: number[];
  zBias?: number;
  _e?: number;
  _f?: number;
}

export function hash2(a: number, b: number): number {
  let h = a * 374761393 + b * 668265263;
  h = (h ^ (h >>> 13)) * 1199540897;
  h = (h ^ (h >>> 16)) * 1199540897;
  return (h >>> 0) / 4294967296;
}

export function rnd(i: number, k: number): number {
  return hash2(i, k);
}

/** Ensure a value is a number (handles seg params that may be strings) */
export function n(val: number | string): number {
  return typeof val === 'number' ? val : Number(val);
}