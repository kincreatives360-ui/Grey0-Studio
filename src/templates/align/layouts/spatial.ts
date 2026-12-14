import type { CardPose, Env, P } from '../types';
import {
  rel, stepU, stepSpeed, wrapFade, stripFill, laneFill,
  M, T, RX, RY, RZ, ab, sgn, lerp, num, str, TAU, wrap, tiltPt,
} from '../kit';
import { clamp01 } from './shared';
import { ringR } from './core';
export function spiralLayout(i: number, P: P, E: Env): CardPose {
  const R = 0.9 * num(P.radius, 1);
  const ph = E.p * TAU;
  const a = (i / E.n) * TAU + ph * Math.round(num(P.ringTurns, 1));
  
  const pitch = (i / E.n) * TAU * num(P.twist, 1.5) + ph * Math.round(num(P.curlRate, 2));
  
  const m = M(
    RX(num(P.lean, 0.32) + Math.sin(ph) * 0.12 * num(P.tumble, 1)),
    RY(Math.cos(ph) * 0.3 * num(P.tumble, 1)),
    T(R * Math.cos(a), R * num(P.ellipse, 1) * Math.sin(a), 0),
    RZ(a),
    RX(pitch)
  );
  
  return {
    m,
    bend: num(P.curve, 1.6) * 1.4,
    b: 1 - num(P.backShade) * clamp01(0.5 - m[14] / (2 * R)),
    o: 1 - num(P.edgeFade) * (1 - ab(m[10])),
  };
}

/** Cylinder - turning wall of curved panels. */
export function cylinderLayout(i: number, P: P, E: Env): CardPose {
  const R = ringR(P, E);
  const a = (i / E.n) * TAU - E.p * TAU + num(P.surge) * 0.6 * Math.sin(E.p * TAU);
  const c = Math.cos(a);
  const cam = str(P.facing) === 'cam';
  
  return {
    x: R * Math.sin(a) * num(P.ellipse, 1),
    y: num(P.rimWave) * E.h * 0.25 * Math.sin(2 * a),
    z: R * c,
    ry: cam ? 0 : a,
    bend: cam ? 0 : 1 / R,
    s: 1 + num(P.pop) * Math.max(0, c) ** 4,
    b: 1 - num(P.backShade, 0.45) + num(P.backShade, 0.45) * Math.max(0, c),
    o: 1 - num(P.backFade) * Math.max(0, -c),
  };
}

/** Cylinder camera. */
export function cylinderCamera(P: P, E: Env): { eye: [number, number, number]; target: [number, number, number] } {
  const R = ringR(P, E);
  return { eye: [0, R * num(P.tilt) * 2, R + E.D * 1.05], target: [0, 0, 0] };
}

/** Orbit - images orbit in depth. */
export function orbitLayout(i: number, P: P, E: Env): CardPose {
  const a0 = (i / E.n) * TAU + E.p * TAU;
  const a = a0 + num(P.surge) * Math.sin(a0);
  const c = Math.cos(a);
  
  return {
    x: num(P.rx, 1.9) * Math.sin(a),
    y: num(P.incline) * num(P.rz, 1.5) * 0.4 * c + num(P.bob) * 0.25 * Math.sin(3 * a),
    z: num(P.rz, 1.5) * c - 0.4,
    ry: str(P.facing) === 'out' ? a : 0,
    s: 1 + num(P.pop) * Math.max(0, c) ** 3,
    b: 1 - num(P.backShade) * (1 - c) * 0.5,
    o: 1 - num(P.backFade) * Math.max(0, -c),
  };
}

/** Orbit camera. */
export function orbitCamera(_P: P, E: Env): { eye: [number, number, number]; target: [number, number, number] } {
  return { eye: [0, 0, E.D + 0.6], target: [0, 0, 0] };
}

/** Fan - hand of cards. */
export function fanLayout(i: number, P: P, E: Env): CardPose {
  const c = (E.n - 1) / 2;
  const d = i - c;
  const e = c ? ab(d) / c : 0;
  const open = 0.5 - 0.5 * Math.cos(TAU * (Math.round(num(P.beats, 1)) * E.p - num(P.cascade) * 0.5 * i / E.n));
  const a = d * 0.24 * num(P.spread, 1) * (num(P.minOpen, 0.2) + (1 - num(P.minOpen, 0.2)) * open) + num(P.fanLean);
  const R = num(P.pivot, 1.9);
  
  return {
    x: Math.sin(a) * R,
    y: Math.cos(a) * R - R - 0.1,
    rz: -a,
    ry: d * num(P.cardTurn) * 0.15 * open,
    z: i * num(P.layering, 0.012),
    b: 1 - num(P.outerShade) * e,
    blur: num(P.outerBlur) * e,
  };
}

/** Masonry - columns drifting. */
export function masonryLayout(i: number, P: P, E: Env): CardPose {
  const cols = Math.round(num(P.cols, 3));
  const m = E.m;
  const mb = num(E.mb);
  const col = i % cols;
  const row = Math.floor(i / cols);
  const odd = col % 2;
  
  const asp = [0.8, 1.25, 0.7, 1][(row % mb + col) % 4];
  const h = E.w / asp;
  
  let cum = 0, total0 = 0;
  for (let k = 0; k < mb; k++) {
    const hh = E.w / [0.8, 1.25, 0.7, 1][(k + col) % 4] * (1 + num(P.gap));
    if (k < row % mb) cum += hh;
    total0 += hh;
  }
  const total = total0 * m / mb;
  cum += Math.floor(row / mb) * total0;
  
  const dir = (odd && str(P.flow) !== 'same' ? -1 : 1) * (odd ? Math.round(num(P.oddSpeed, 1)) : 1);
  const y = wrap(cum + h / 2 + E.p * total0 * dir + col * num(P.colOffset) * E.w * 1.2, total) - total / 2;
  const x = (col - (cols - 1) / 2) * E.w * (1 + num(P.gap) * 1.5 + num(P.colSpace));
  const e = clamp01(ab(y) / E.vy);
  
  return {
    x,
    y,
    z: -num(P.barrel) * 0.25 * x * x - (odd ? num(P.colDepth) : 0),
    ry: Math.atan(0.5 * num(P.barrel) * x),
    w: E.w,
    h,
    aspect: asp,
    o: clamp01((total / 2 - ab(y)) / (h * num(P.edgeFade, 0.8))),
    blur: num(P.edgeBlur) * e * e,
    img: (row % mb) * cols + col,
  };
}

/** Masonry fill. */
export function masonryFill(P: P, E: Env): { m: number; mb: number; count: number } {
  const cols = Math.round(num(P.cols, 3));
  return laneFill(E, E.vy * (1 + num(P.colDepth) / E.D), E.w * 1.12 * (1 + num(P.gap)), cols);
}

/** Tilt Grid - endless tilted wall. */
export function tiltGridLayout(i: number, P: P, E: Env): CardPose {
  const cols = Math.round(num(P.cols, 6));
  const rows = E.m;
  const c = i % cols;
  const r = Math.floor(i / cols);
  const dir = str(P.flow) === 'alt' && c % 2 ? -1 : 1;
  
  const gx = E.w * (1 + num(P.gap));
  const gy = E.h * (1 + num(P.gap));
  const ur = wrap(r + E.p * num(E.mb) * dir, rows);
  
  const x = (c - (cols - 1) / 2) * gx + (r % 2) * num(P.brick) * gx * 0.5;
  const y = (ur - (rows - 1) / 2) * gy;
  const f = clamp01(0.5 + y / (E.vy * 3));
  
  const lift = num(P.centreLift) * 0.5 * Math.max(0, 1 - Math.hypot(x, y) / (gx * 2.5));
  
  return {
    m: M(RX(-num(P.tilt, 0.85)), RZ(num(P.gridTurn, 0.18)), T(x, y, lift), RX(num(P.faceCam) * num(P.tilt, 0.85))),
    o: clamp01(ur * 1.2) * clamp01((rows - ur) * 1.2 - 0.2),
    b: 1 - num(P.farShade) * f,
    blur: num(P.farBlur) * f * f,
    img: (r % num(E.mb)) * cols + c,
  };
}

/** Tilt Grid fill. */
export function tiltGridFill(P: P, E: Env): { m: number; count: number } {
  const cols = Math.round(num(P.cols, 6));
  return laneFill(E, E.vy / Math.max(0.25, Math.cos(num(P.tilt, 0.85))) + E.vx * Math.max(0.2, ab(Math.sin(num(P.gridTurn, 0.18)))), E.h * (1 + num(P.gap)), cols);
}

/** Slide Push - stepped with motion blur. */
