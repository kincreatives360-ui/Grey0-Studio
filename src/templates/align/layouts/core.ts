import type { CardPose, Env, P } from '../types';
import {
  rel, stepU, stepSpeed, wrapFade, stripFill, laneFill,
  M, T, RX, RY, RZ, ab, sgn, lerp, num, str, TAU, wrap, tiltPt,
} from '../kit';
import { clamp01 } from './shared';
/** Classic horizontal carousel - continuous motion. */
export function carouselLayout(i: number, P: P, env: Env): CardPose {
  const n = env.n;
  const spread = Math.min(n, 7);
  const offset = i - (spread - 1) / 2;
  const phase = (env.p + i / Math.max(1, n)) % 1;
  const x = (offset + Math.sin(phase * Math.PI * 2) * num(P.drift, 0.35)) * (env.w + 0.12) * num(P.spacing, 1);
  return {
    x,
    y: Math.sin(phase * Math.PI * 2 + i) * num(P.lift, 0.05),
    z: -Math.abs(offset) * num(P.depth, 0.12),
    ry: offset * -0.18,
  };
}

/** Stepped stack - cards flip one at a time. */
export function stackShuffleLayout(i: number, P: P, env: Env): CardPose {
  const n = env.n;
  const u = stepU(env.p, n, env.hold, env.ez);
  const r = rel(i, u, n);
  const j1 = (env.rnd(i, 3) - 0.5) * num(P.scatter);
  const j2 = (env.rnd(i, 4) - 0.5) * num(P.scatter);
  
  const slot = (rr: number) => ({
    x: rr * env.w * 0.07 * num(P.spread, 1) + j1 * env.w * 0.15,
    y: rr * env.h * 0.04 * num(P.spread, 1) + j2 * env.h * 0.1,
    z: -rr * num(P.deckDepth, 0.22),
    s: 1 - rr * num(P.shrink, 0.05),
    b: 1 - rr * num(P.deckShade, 0.1),
    rz: rr * num(P.fanAngle) * 0.06 + j2 * 0.25,
    blur: rr * num(P.deckBlur) * 0.15,
  });
  
  if (r > n - 1) {
    const q = n - r;
    const s0 = slot(0);
    const s1 = slot(n - 1);
    const w = Math.sin(q * Math.PI);
    return {
      x: lerp(s0.x, s1.x, q) + w * env.w * num(P.throwX, 1.05),
      y: lerp(s0.y, s1.y, q) + w * env.h * 0.5 * num(P.throwLift),
      z: lerp(s0.z, s1.z, q),
      s: lerp(s0.s, s1.s, q),
      rz: lerp(s0.rz, s1.rz, q) + w * num(P.throwSpin, 0.12),
      b: lerp(1, s1.b, q),
      blur: lerp(s0.blur, s1.blur, q),
      zBias: q < 0.5 ? 2 : 0,
      o: lerp(1, clamp01(5.5 - (n - 1)), Math.sin(q * Math.PI)),
    };
  }
  
  return { ...slot(r), o: clamp01(5.5 - r) };
}

/** Ring layout - cards orbit in a circle. */
export function ringLayout(i: number, P: P, env: Env): CardPose {
  const n = env.n;
  const angle = (i / n) * TAU + env.p * TAU * num(P.turns, 1);
  const radius = (env.w * 0.8 + 0.5) * num(P.radius, 1);
  const x = Math.cos(angle) * radius;
  const z = Math.sin(angle) * radius;
  const ry = angle + Math.PI / 2;
  
  const y = Math.sin(env.p * TAU * 2 + i) * num(P.wobble, 0.1);
  
  return { x, y, z, ry, s: 1, o: 1 };
}

/** Grid layout - cards in a responsive grid. */
export function gridLayout(i: number, P: P, env: Env): CardPose {
  const n = env.n;
  const cols = Math.max(1, Math.min(n, Math.round(num(P.cols, Math.ceil(Math.sqrt(n))))));
  const rows = Math.ceil(n / cols);
  const col = i % cols;
  const row = Math.floor(i / cols);
  
  const spacing = 1.2;
  const gap = num(P.gap, 0.1);
  const x = (col - (cols - 1) / 2) * spacing * (env.w + gap);
  const y = (row - (rows - 1) / 2) * spacing * (env.h + gap) * -1;
  
  const breath = Math.sin(env.p * TAU + i * 0.5) * num(P.breath, 0.05);
  const ry = Math.sin(env.p * TAU * 0.5 + i) * 0.1;
  
  return {
    x: x + breath,
    y: y + breath,
    z: breath * 0.5,
    ry,
    s: 1 + breath * 0.1,
    o: 1,
  };
}

/** Perspective layout - custom camera for dramatic 3D. */
export function perspectiveLayout(i: number, P: P, env: Env): CardPose {
  const n = env.n;
  const spread = Math.min(n, 7);
  const offset = i - (spread - 1) / 2;
  const phase = (env.p + i / Math.max(1, n)) % 1;
  
  const x = offset * (env.w + 0.2) * num(P.spacing, 1);
  const y = Math.sin(phase * Math.PI * 2 + i) * 0.1 * num(P.sway, 1);
  const z = -Math.abs(offset) * num(P.depth, 0.3) + Math.sin(phase * Math.PI * 2) * 0.2 * num(P.sway, 1);
  const ry = offset * -0.25;
  const rx = Math.sin(phase * Math.PI * 2) * 0.2 * num(P.sway, 1);
  
  return { x, y, z, rx, ry, s: 1, o: 1 };
}

/** Custom camera for perspective template. */
export function perspectiveCamera(_P: P, _env: Env): { eye: [number, number, number]; target: [number, number, number] } {
  return { eye: [0, 1.5, 3], target: [0, 0, 0] };
}

/** Ring radius helper. */
export function ringR(P: P, _E: Env): number {
  return 1.2 * num(P.radius, 1);
}

/** Carousel radius follows card width, spacing, and the template's radius control. */
export function carouselR(P: P, E: Env): number {
  return Math.max(1.5, E.n * E.w * (1 + num(P.gap, 0.2)) / TAU) * num(P.radius, 1);
}

/** Glass Carousel - continuous ring with glass edges. */
export function glassCarouselLayout(i: number, P: P, E: Env): CardPose {
  const R = carouselR(P, E);
  const a = (i / E.n - E.p) * TAU;
  const c = Math.cos(a);
  
  const m = M(RY(-a), T(0, 0, -R));
  return {
    m: M(
      T(
        m[12] * (num(P.ellipse, 1) - 1),
        num(P.rimWave) * Math.sin(2 * a) + num(P.bob) * Math.sin(TAU * (2 * E.p + i * 0.37)),
        0
      ),
      m
    ),
    bend: -num(P.curve, 1) / R,
    s: 1 + num(P.pop) * Math.max(0, c) ** 4,
    b: 1 - num(P.sideShade) * (1 - c) * 0.5,
    blur: num(P.sideBlur) * (1 - c) * 0.5,
  };
}

/** Glass Carousel camera. */
export function glassCarouselCamera(P: P, E: Env): { eye: [number, number, number]; target: [number, number, number] } {
  const R = carouselR(P, E);
  return { eye: [0, num(P.camH), R * 0.12], target: [0, 0, -R] };
}

/** Orb Marquee - horizontal strip with glass. */
export function orbMarqueeLayout(i: number, P: P, E: Env): CardPose {
  const r = rel(i, E.p * E.n, E.m);
  const x = r * E.w * (1 + num(P.gap));
  const e = clamp01(ab(x) / E.vx);
  const g = Math.max(0, 1 - ab(x) / (E.w * (1 + num(P.gap)) * 1.5));
  
  return {
    x,
    y: -num(P.arc) * 0.15 * x * x + num(P.wave) * E.h * 0.5 * Math.sin(r * TAU / 4),
    z: -num(P.dish) * 0.15 * x * x,
    ry: Math.atan(0.3 * num(P.dish) * x),
    rz: Math.atan(-0.3 * num(P.arc) * x) - num(P.roll) * x / (E.h * 0.5),
    s: (1 - num(P.sizeVar) * E.rnd(i % E.n, 5)) * (1 + num(P.pop) * g * g),
    o: wrapFade(r, E.m),
    b: 1 - num(P.edgeShade) * e,
    blur: num(P.edgeBlur) * e * e,
  };
}

/** Fill for Orb Marquee. */
export function orbMarqueeFill(P: P, E: Env): { m: number; count: number } {
  return stripFill(E, E.vx, E.w * (1 + num(P.gap)));
}

/** CoverFlow - classic album wall. */
export function coverflowLayout(i: number, P: P, E: Env): CardPose {
  const u = stepU(E.p, E.n, E.hold, E.ez);
  const r = rel(i, u, E.m);
  const a = Math.min(1, ab(r));
  const b2 = Math.max(0, ab(r) - 1);
  const tw = Math.sin(Math.PI * (u - Math.floor(u)));
  
  return {
    x: sgn(r) * (E.w * num(P.sideOffset, 0.66) * a + E.w * num(P.gap) * b2),
    y: num(P.hop) * tw * (1 - a) * E.h * 0.2,
    z: -a * num(P.sideDepth, 0.9) - b2 * num(P.stackDepth, 0.05),
    ry: -sgn(r) * a * num(P.angle, 0.95) + num(P.lean) * tw * 0.4,
    s: lerp(1, num(P.sideScale, 1), a),
    o: wrapFade(r, E.m),
    b: 1 - num(P.sideShade) * a,
    blur: num(P.sideBlur) * a,
  };
}

/** CoverFlow fill. */
export function coverflowFill(P: P, E: Env): { m: number; count: number } {
  return stripFill(E, E.vx, E.w * Math.max(0.05, num(P.gap)));
}

/** Feed - vertical glass feed. */
export function feedLayout(i: number, P: P, E: Env): CardPose {
  const r = rel(i, E.p * E.n, E.m);
  const y = -r * E.h * (1 + num(P.gap));
  const c = 0.15 * num(P.drum);
  const e = clamp01(ab(y) / E.vy);
  const g = Math.max(0, 1 - ab(y) / (E.h * (1 + num(P.gap)) * 1.5));
  
  return {
    m: M(
      RX(-num(P.lieBack)),
      T(
        num(P.snake) * E.w * 0.4 * Math.sin(r * TAU / 4),
        y,
        -c * y * y - num(P.scatterZ) * E.rnd(i % E.n, 6)
      ),
      RX(Math.atan(-2 * c * y))
    ),
    s: 1 + num(P.pop) * g * g,
    o: wrapFade(r, E.m),
    b: 1 - num(P.edgeShade) * e,
    blur: num(P.edgeBlur) * e * e,
  };
}

/** Feed fill. */
export function feedFill(P: P, E: Env): { m: number; count: number } {
  return stripFill(E, E.vy / Math.max(0.3, Math.cos(num(P.lieBack))), E.h * (1 + num(P.gap)));
}

/** Liquid Lens - glass sweep over a row. */
export function liquidLensLayout(i: number, P: P, E: Env): CardPose {
  const r = rel(i, E.p * E.n, E.m);
  const x = r * E.w * (1 + num(P.gap));
  const k = i % E.n;
  const e = clamp01(ab(x) / E.vx);
  const g = Math.max(0, 1 - ab(x) / (E.w * (1 + num(P.gap)) * 1.5));
  
  return {
    x,
    y: -num(P.arc) * 0.15 * x * x + num(P.wave) * E.h * 0.4 * Math.sin(r * TAU / 4),
    rz: Math.atan(-0.3 * num(P.arc) * x),
    ry: -num(P.edgeTurn) * 0.8 * Math.max(-1, Math.min(1, x / E.asp)),
    s: (1 - num(P.sizeVar) * E.rnd(k, 5)) * (1 + num(P.pop) * g * g) * (1 + num(P.breathe) * 0.12 * Math.sin(TAU * (2 * E.p + k * 0.37))),
    o: wrapFade(r, E.m),
    b: 1 - num(P.edgeShade) * e,
    blur: num(P.edgeBlur) * e * e,
  };
}

/** Liquid Lens fill. */
export function liquidLensFill(P: P, E: Env): { m: number; count: number } {
  return stripFill(E, E.vx, E.w * (1 + num(P.gap)));
}

/** Spiral Collection - twisting ring. */
