import type { Grey0CardPose, Grey0TemplateEnvironment, Grey0TemplateParameters } from '../templates/types';
import { mat4, TAU, D2R, clamp01, ease } from './math';

/**
 * Layout utilities for computing per-card poses.
 * Ported from the reference engine.js layout logic.
 */

/** Get numeric value from Grey0ParameterValue. */
function num(v: any, def = 0): number {
  return typeof v === 'number' ? v : def;
}

/** Compute the group matrix for pose/transform/pan. */
export function groupMatrix(Grey0TemplateParameters: Grey0TemplateParameters, p: number): Float32Array | null {
  const pan = Math.round(num(Grey0TemplateParameters.panSpeed)) * p * TAU;
  const x = num(Grey0TemplateParameters.offX) + (num(Grey0TemplateParameters.panX) ? num(Grey0TemplateParameters.panX) * Math.sin(pan) : 0);
  const z = num(Grey0TemplateParameters.offZ) + (num(Grey0TemplateParameters.panZ) ? num(Grey0TemplateParameters.panZ) * Math.sin(pan + Math.PI / 2) - num(Grey0TemplateParameters.panZ) : 0);

  const ry = num(Grey0TemplateParameters.poseRy) * D2R + (num(Grey0TemplateParameters.spin) ? Math.round(num(Grey0TemplateParameters.spin)) * p * TAU : 0);
  const rx = num(Grey0TemplateParameters.poseRx) * D2R;
  const rz = num(Grey0TemplateParameters.poseRz) * D2R;
  const s = num(Grey0TemplateParameters.scale, 1);

  if (!x && !num(Grey0TemplateParameters.offY) && !z && !rx && !ry && !rz && s === 1) return null;

  const m = mat4.model(x, num(Grey0TemplateParameters.offY), z, rx, ry, rz, 1, 1);
  return s === 1 ? m : mat4.mul(m, mat4.scaling(s, s, s));
}

/** Compute bend values for a card. */
export function bendFor(Grey0TemplateParameters: Grey0TemplateParameters, L: Grey0CardPose, p: number, k: number): { bend: number; bendY: number } {
  const flex = num(Grey0TemplateParameters.flex) ? num(Grey0TemplateParameters.flex) * Math.sin(TAU * (Math.round(num(Grey0TemplateParameters.flexSpeed)) * p + k * (num(Grey0TemplateParameters.flexOffset, 0.25)))) : 0;
  const extra = num(Grey0TemplateParameters.bend) + flex;
  const ax = typeof Grey0TemplateParameters.bendAxis === 'string' && Grey0TemplateParameters.bendAxis ? Grey0TemplateParameters.bendAxis : 'h';
  return {
    bend: (num(L.bend) || 0) + (ax === 'v' ? 0 : extra),
    bendY: (num(L.bendY) || 0) + (ax === 'h' ? 0 : extra),
  };
}

/** Animation in order. */
export function animOrder(Grey0TemplateParameters: Grey0TemplateParameters, n: number, E: Grey0TemplateEnvironment): number[] {
  const idx = Array.from({ length: n }, (_, i) => i);
  if (String(Grey0TemplateParameters.animOrder) === 'center') return idx.map(i => Math.abs(i - (n - 1) / 2));
  if (String(Grey0TemplateParameters.animOrder) === 'random') {
    const r = idx.map(i => E.rnd(i, 21));
    const sorted = idx.slice().sort((a, b) => r[a] - r[b]);
    const slot: number[] = [];
    sorted.forEach((i, k) => { slot[i] = k; });
    return slot;
  }
  return idx;
}

/**
 * Apply animation-in effects to a card.
 * Returns { o0, blur0, ay, dz, local, sc0 }
 */
export function applyAnimIn(
  Grey0TemplateParameters: Grey0TemplateParameters,
  k: number,
  Tc: number,
  n: number,
  E: Grey0TemplateEnvironment,
  o0: number,
  blur0: number,
  sc0: number
): { o0: number; blur0: number; ay: number; dz: number; local: Float32Array | null; sc0: number } {
  if (!num(Grey0TemplateParameters.animIn)) return { o0, blur0, ay: 0, dz: 0, local: null, sc0 };

  const anim = animOrder(Grey0TemplateParameters, n, E);
  const aEase = ease[(String(Grey0TemplateParameters.animEase) as keyof typeof ease) || 'outQuint'] || ease.outQuint;
  const e = aEase(clamp01((Tc - anim[k % n] * num(Grey0TemplateParameters.animStagger)) / Math.max(0.01, num(Grey0TemplateParameters.animDur))));
  const q = 1 - e;
  const st2 = String(Grey0TemplateParameters.animStyle);

  let local: Float32Array | null = null;
  let ay = 0;
  let dz = 0;

  if (st2 === 'fade') o0 *= e;
  else if (st2 === 'rise') ay = -q * 1.1;
  else if (st2 === 'fall') ay = q * 1.6;
  else if (st2 === 'fly') dz += -q * 5;
  else if (st2 === 'scale') sc0 *= 0.35 + 0.65 * e;
  else if (st2 === 'spin') {
    local = mat4.rotY(q * Math.PI);
    sc0 *= 0.7 + 0.3 * e;
  }
  else if (st2 === 'pop') o0 *= clamp01(e * 2.2);
  blur0 += q * 0.5;

  return { o0, blur0, ay, dz, local, sc0 };
}

/** Apply per-card tilt (rx, ry, rz). */
export function applyTilt(Grey0TemplateParameters: Grey0TemplateParameters, k: number, E: Grey0TemplateEnvironment, p: number): { tx: number; ty: number; tz: number } {
  const tx = num(Grey0TemplateParameters.tiltX) +
    (num(Grey0TemplateParameters.tiltRand) ? (E.rnd(k, 11) - 0.5) * 2 * num(Grey0TemplateParameters.tiltRand) : 0) +
    (num(Grey0TemplateParameters.tiltSway) ? Math.sin(TAU * Math.round(num(Grey0TemplateParameters.swaySpeed)) * p + k * 1.3) * num(Grey0TemplateParameters.tiltSway) : 0);

  const ty = num(Grey0TemplateParameters.tiltY) +
    (num(Grey0TemplateParameters.tiltRand) ? (E.rnd(k, 12) - 0.5) * 2 * num(Grey0TemplateParameters.tiltRand) : 0) +
    (num(Grey0TemplateParameters.tiltSway) ? Math.cos(TAU * Math.round(num(Grey0TemplateParameters.swaySpeed)) * p + k * 1.3) * num(Grey0TemplateParameters.tiltSway) * 0.6 : 0);

  const tz = num(Grey0TemplateParameters.tiltZ) +
    (num(Grey0TemplateParameters.tiltRand) ? (E.rnd(k, 13) - 0.5) * 2 * num(Grey0TemplateParameters.tiltRand) : 0);

  return { tx, ty, tz };
}

/** Apply shape (ramp, stagger). */
export function applyShape(Grey0TemplateParameters: Grey0TemplateParameters, k: number, n: number, h: number): { sY: number; sZ: number } {
  const odd = k % 2 ? 1 : -1;
  const sY = (num(Grey0TemplateParameters.ramp) ? num(Grey0TemplateParameters.ramp) * (n > 1 ? k / (n - 1) - 0.5 : 0) * h * 2 : 0) +
    (num(Grey0TemplateParameters.staggerY) ? odd * num(Grey0TemplateParameters.staggerY) * h * 0.5 : 0);
  const sZ = num(Grey0TemplateParameters.staggerZ) ? odd * num(Grey0TemplateParameters.staggerZ) * 0.5 : 0;
  return { sY, sZ };
}

/** Apply card spin. */
export function applySpin(Grey0TemplateParameters: Grey0TemplateParameters, k: number, p: number): number {
  return num(Grey0TemplateParameters.cardSpin) ? Math.round(num(Grey0TemplateParameters.cardSpin)) * p * TAU + (num(Grey0TemplateParameters.spinOffset) || 0) * k * TAU : 0;
}

/** Apply wave displacement. */
export function applyWave(Grey0TemplateParameters: Grey0TemplateParameters, px: number, py: number, p: number): { dz: number; ay: number; wave: Float32Array | null } {
  if (!num(Grey0TemplateParameters.waveDepth)) return { dz: 0, ay: 0, wave: null };

  const ripple = String(Grey0TemplateParameters.waveStyle) === 'ripple';
  const u = ripple ? Math.hypot(px, py) : String(Grey0TemplateParameters.waveDir) === 'v' ? py : px;
  const kf = (num(Grey0TemplateParameters.waveFreq) || 1) * Math.PI;
  const arg = u * kf - TAU * Math.round(num(Grey0TemplateParameters.waveSpeed)) * p;
  const A = num(Grey0TemplateParameters.waveDepth) * 0.5;
  const dz = A * Math.sin(arg);
  const slope = Math.atan(A * kf * Math.cos(arg)) * 0.8;

  let wave: Float32Array | null = null;
  if (ripple) {
    const d = Math.hypot(px, py) || 1;
    wave = mat4.mul(mat4.rotY(-slope * px / d), mat4.rotX(slope * py / d));
  } else {
    wave = String(Grey0TemplateParameters.waveDir) === 'v' ? mat4.rotX(slope) : mat4.rotY(-slope);
  }

  const ay = ripple ? 0 : (String(Grey0TemplateParameters.waveDir) === 'v' ? slope : 0);
  return { dz, ay, wave };
}

/** Apply displacement (dispZ, dispY). */
export function applyDisplacement(Grey0TemplateParameters: Grey0TemplateParameters, p: number, k: number, mode: 'normal' | 'organic' = 'normal'): { dz: number; ay: number } {
  let dz = 0;
  let ay = 0;
  const phase = TAU * (Math.round(num(Grey0TemplateParameters.dispSpeed)) * p + k * (num(Grey0TemplateParameters.dispOffset) || 0));
  if (mode === 'organic') {
    if (num(Grey0TemplateParameters.dispZ)) dz += num(Grey0TemplateParameters.dispZ) * (Math.sin(phase) * 0.68 + Math.sin(phase * 2 + k * 0.37) * 0.32);
    if (num(Grey0TemplateParameters.dispY)) ay += num(Grey0TemplateParameters.dispY) * (Math.sin(phase + 0.25) * 0.68 + Math.sin(phase * 2 + k * 0.61 + 0.25) * 0.32);
  } else {
    if (num(Grey0TemplateParameters.dispZ)) dz += num(Grey0TemplateParameters.dispZ) * Math.sin(phase);
    if (num(Grey0TemplateParameters.dispY)) ay += num(Grey0TemplateParameters.dispY) * Math.sin(phase + 0.25);
  }
  return { dz, ay };
}

/* ------------------------------------------------------------------ */
/* Labels, title, logo rendering                                      */
/* ------------------------------------------------------------------ */




