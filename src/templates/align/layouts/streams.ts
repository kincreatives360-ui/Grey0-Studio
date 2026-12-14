import type { CardPose, Env, P } from '../types';
import {
  rel, stepU, stepSpeed, wrapFade, stripFill, laneFill,
  M, T, RX, RY, RZ, ab, sgn, lerp, num, str, TAU, wrap, tiltPt,
} from '../kit';
import { clamp01 } from './shared';
export function elevatorLayout(i: number, P: P, E: Env): CardPose {
  const cols = Math.max(1, Math.round(num(P.cols, 3)));
  const m = E.m;
  const col = i % cols;
  const row = Math.floor(i / cols);
  const odd = col % 2;
  
  const dir = (odd && str(P.flow) !== 'same' ? -1 : 1) * (odd ? Math.round(num(P.oddSpeed, 1)) : 1);
  const r = rel(row, E.p * num(E.mb) * dir, m);
  
  const x = (col - (cols - 1) / 2) * E.w * (1 + num(P.gap) + num(P.colSpace));
  const y = (r + odd * num(P.colOffset)) * E.h * (1 + num(P.gap));
  const c = Math.cos(num(P.slant, -0.14));
  const s = Math.sin(num(P.slant, -0.14));
  const e = clamp01(ab(y) / E.vy);
  
  return {
    x: x * c - y * s,
    y: x * s + y * c,
    z: odd ? -num(P.colDepth) : 0,
    rz: num(P.slant, -0.14),
    o: wrapFade(r, m),
    b: 1 - num(P.edgeShade) * e,
    blur: num(P.edgeBlur) * e * e,
    img: (row % num(E.mb)) * cols + col,
  };
}

/** Elevator fill. */
export function elevatorFill(P: P, E: Env): { m: number; count: number } {
  const cols = Math.max(1, Math.round(num(P.cols, 3)));
  return laneFill(E, (E.vy + E.vx * ab(Math.sin(num(P.slant, -0.14)))) * (1 + num(P.colDepth) / E.D), E.h * (1 + num(P.gap)), cols);
}

/** Image Repeater - rows of scrolling images. */
export function imageRepeaterLayout(i: number, P: P, E: Env): CardPose {
  const rows = Math.max(1, Math.round(num(P.rows, 3)));
  const m = E.m;
  const row = i % rows;
  const col = Math.floor(i / rows);
  const odd = row % 2;
  const mid = (rows - 1) / 2;
  
  const r = rel(col, E.p * num(E.mb) * (odd && str(P.flow) !== 'same' ? -1 : 1) * (odd ? Math.round(num(P.altSpeed, 1)) : 1), m);
  
  const x = (r + odd * num(P.rowOffset)) * E.w * (1 + num(P.gap));
  const y = (row - mid) * E.h * (1 + num(P.gap) * 1.2 + num(P.rowSpace));
  const c = Math.cos(num(P.slant));
  const s = Math.sin(num(P.slant));
  const e = clamp01(ab(x) / E.vx);
  
  return {
    x: x * c - y * s,
    y: x * s + y * c,
    z: -num(P.rowDepth) * ab(row - mid),
    rz: num(P.slant),
    o: wrapFade(r, m),
    b: 1 - num(P.edgeShade) * e,
    blur: num(P.edgeBlur) * e * e,
    img: (col % num(E.mb)) * rows + row,
  };
}

/** Image Repeater fill. */
export function imageRepeaterFill(P: P, E: Env): { m: number; count: number } {
  const rows = Math.max(1, Math.round(num(P.rows, 3)));
  return laneFill(E, (E.vx + E.vy * ab(Math.sin(num(P.slant)))) * (1 + num(P.rowDepth) * 2 / E.D), E.w * (1 + num(P.gap)), rows);
}

/** Melt Row - one row melting into glass. */
export function meltRowLayout(i: number, P: P, E: Env): CardPose {
  const r = rel(i, E.p * E.n, E.m);
  const x = r * E.w * (1 + num(P.gap));
  const k = i % E.n;
  const e = clamp01(ab(x) / E.vx);
  const g = Math.max(0, 1 - ab(x) / (E.w * (1 + num(P.gap)) * 1.5));
  
  return {
    x,
    y: -num(P.arc) * 0.15 * x * x + num(P.wave) * E.h * 0.4 * Math.sin(r * TAU / 4) + num(P.bob) * E.h * 0.1 * Math.sin(TAU * (2 * E.p + k * 0.37)),
    z: -num(P.dish) * 0.15 * x * x,
    ry: Math.atan(0.3 * num(P.dish) * x),
    rz: Math.atan(-0.3 * num(P.arc) * x),
    s: (1 - num(P.sizeVar) * E.rnd(k, 5)) * (1 + num(P.pop) * g * g),
    o: wrapFade(r, E.m),
    b: 1 - num(P.edgeShade) * e,
    blur: num(P.edgeBlur) * e * e,
  };
}

/** Melt Row fill. */
export function meltRowFill(P: P, E: Env): { m: number; count: number } {
  return stripFill(E, E.vx, E.w * (1 + num(P.gap)));
}

/** Glass Stream - three columns streaming. */
export function glassStreamLayout(i: number, P: P, E: Env): CardPose {
  const cols = Math.round(num(P.cols, 3));
  const m = E.m;
  const col = i % cols;
  const row = Math.floor(i / cols);
  const odd = col % 2;
  const centre = (cols - 1) / 2;
  const r = rel(row, E.p * E.mb * (odd && str(P.flow) !== 'same' ? -1 : 1) * (odd ? Math.round(num(P.oddSpeed, 1)) : 1), m);
  const y = (r + odd * num(P.colOffset)) * E.h * (1 + num(P.gap));
  const edge = clamp01(ab(y) / E.vy);
  const centreScale = Math.max(0, 1 - ab(y) / (E.h * (1 + num(P.gap)) * 1.5));

  return {
    x: (col - centre) * E.w * (1 + num(P.gap) + num(P.colSpace)),
    y,
    ry: centre ? -num(P.colTurn) * 0.6 * (col - centre) / centre : 0,
    s: 1 + num(P.pop) * centreScale * centreScale,
    o: wrapFade(r, m),
    b: 1 - num(P.edgeShade) * edge,
    blur: num(P.edgeBlur) * edge * edge,
    img: (row % num(E.mb)) * cols + col,
  };
}

/** Glass Stream fill. */
export function glassStreamFill(P: P, E: Env): { m: number; mb: number; count: number } {
  const cols = Math.round(num(P.cols, 3));
  return laneFill(E, E.vy, E.h * (1 + num(P.gap)), cols);
}

/** Prism Slider - cards sit on faces of a turning prism. */
export function prismSliderLayout(i: number, P: P, E: Env): CardPose {
  const n = E.n;
  const a0 = TAU / n;
  const apo = E.w * (1 + num(P.gap)) / (2 * Math.tan(Math.PI / n)) * num(P.prismDepth, 1);
  const u = stepU(E.p, n, E.hold, E.ez);
  const r = rel(i, u, n);
  const a = r * a0;
  const k = Math.min(1, Math.abs(r));
  const tw = Math.sin(Math.PI * (u - Math.floor(u)));
  
  return {
    m: M(
      T(r * E.w * num(P.sideSpread), tw * num(P.turnLift) * E.h * 0.25, 0),
      RX(num(P.axisTilt) + tw * num(P.lean) * 0.35),
      T(0, 0, -apo),
      RY(a),
      T(0, 0, apo)
    ),
    o: Math.max(0, Math.min(1, (Math.cos(a) + num(P.reach, 0.05)) * 6)),
    s: 1 + num(P.pop) * (1 - k),
    b: 1 - num(P.sideShade) * k * 0.6,
    blur: num(P.sideBlur) * k,
  };
}

/** Portal - fly through images one after another. */
export function portalLayout(i: number, P: P, E: Env): CardPose {
  const u = stepU(E.p, E.n, E.hold, E.ez);
  const r = wrap(i - u + 1, E.n) - 1;
  const c = r * num(P.curl);
  
  const o = r < 0 
    ? Math.max(0, Math.min(1, 1 + r * num(P.exitFade, 1.6)))
    : Math.max(0, Math.min(1, 1 - (r - num(P.queue, 2.2)) / 1.2));
  
  return {
    x: r * num(P.drift) * E.w * 0.5 + Math.sin(c) * r * 0.35,
    y: (1 - Math.cos(c)) * r * 0.35,
    z: -r * num(P.depth, 1.8),
    rz: r * num(P.twist),
    ry: r < 0 ? -r * num(P.exitTurn) : 0,
    s: r < 0 ? 1 - r * num(P.exitGrow) : 1,
    o,
    blur: Math.max(0, Math.min(1, Math.abs(r) * 0.45 * num(P.depthBlur, 1))),
    b: r < 0 ? 1 : 1 - Math.min(0.5, r * 0.15) * num(P.depthDim, 1),
  };
}

/** Ring - tilted ring of curved cards. */
