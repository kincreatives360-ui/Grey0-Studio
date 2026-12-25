import type { Grey0CardPose, Grey0TemplateEnvironment, Grey0TemplateParameters } from './types';
import {
  rel,
  stepU,
  stepSpeed,
  wrapFade,
  stripFill,
  laneFill,
  M,
  T,
  RX,
  RY,
  RZ,
  ab,
  sgn,
  lerp,
  num,
  str,
  TAU,
  wrap,
  tiltPt,
} from './kit';

/** Classic horizontal carousel - continuous motion. */
export function carouselLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, env: Grey0TemplateEnvironment): Grey0CardPose {
  const n = env.n;
  const spread = Math.min(n, 7);
  const offset = i - (spread - 1) / 2;
  const phase = (env.p + i / Math.max(1, n)) % 1;
  const x = (offset + Math.sin(phase * Math.PI * 2) * num(Grey0TemplateParameters.drift, 0.35)) * (env.w + 0.12) * num(Grey0TemplateParameters.spacing, 1);
  return {
    x,
    y: Math.sin(phase * Math.PI * 2 + i) * num(Grey0TemplateParameters.lift, 0.05),
    z: -Math.abs(offset) * num(Grey0TemplateParameters.depth, 0.12),
    ry: offset * -0.18,
  };
}

/** Stepped stack - cards flip one at a time. */
export function stackShuffleLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, env: Grey0TemplateEnvironment): Grey0CardPose {
  const n = env.n;
  const u = stepU(env.p, n, env.hold, env.ez);
  const r = rel(i, u, n);
  const j1 = (env.rnd(i, 3) - 0.5) * num(Grey0TemplateParameters.scatter);
  const j2 = (env.rnd(i, 4) - 0.5) * num(Grey0TemplateParameters.scatter);
  
  const slot = (rr: number) => ({
    x: rr * env.w * 0.07 * num(Grey0TemplateParameters.spread, 1) + j1 * env.w * 0.15,
    y: rr * env.h * 0.04 * num(Grey0TemplateParameters.spread, 1) + j2 * env.h * 0.1,
    z: -rr * num(Grey0TemplateParameters.deckDepth, 0.22),
    s: 1 - rr * num(Grey0TemplateParameters.shrink, 0.05),
    b: 1 - rr * num(Grey0TemplateParameters.deckShade, 0.1),
    rz: rr * num(Grey0TemplateParameters.fanAngle) * 0.06 + j2 * 0.25,
    blur: rr * num(Grey0TemplateParameters.deckBlur) * 0.15,
  });
  
  if (r > n - 1) {
    const q = n - r;
    const s0 = slot(0);
    const s1 = slot(n - 1);
    const w = Math.sin(q * Math.PI);
    return {
      x: lerp(s0.x, s1.x, q) + w * env.w * num(Grey0TemplateParameters.throwX, 1.05),
      y: lerp(s0.y, s1.y, q) + w * env.h * 0.5 * num(Grey0TemplateParameters.throwLift),
      z: lerp(s0.z, s1.z, q),
      s: lerp(s0.s, s1.s, q),
      rz: lerp(s0.rz, s1.rz, q) + w * num(Grey0TemplateParameters.throwSpin, 0.12),
      b: lerp(1, s1.b, q),
      blur: lerp(s0.blur, s1.blur, q),
      zBias: q < 0.5 ? 2 : 0,
      o: lerp(1, clamp01(5.5 - (n - 1)), Math.sin(q * Math.PI)),
    };
  }
  
  return { ...slot(r), o: clamp01(5.5 - r) };
}

/** Ring layout - cards orbit in a circle. */
export function ringLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, env: Grey0TemplateEnvironment): Grey0CardPose {
  const n = env.n;
  const angle = (i / n) * TAU + env.p * TAU * num(Grey0TemplateParameters.turns, 1);
  const radius = (env.w * 0.8 + 0.5) * num(Grey0TemplateParameters.radius, 1);
  const x = Math.cos(angle) * radius;
  const z = Math.sin(angle) * radius;
  const ry = angle + Math.PI / 2;
  
  const y = Math.sin(env.p * TAU * 2 + i) * num(Grey0TemplateParameters.wobble, 0.1);
  
  return { x, y, z, ry, s: 1, o: 1 };
}

/** Grid layout - cards in a responsive grid. */
export function gridLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, env: Grey0TemplateEnvironment): Grey0CardPose {
  const n = env.n;
  const cols = Math.max(1, Math.min(n, Math.round(num(Grey0TemplateParameters.cols, Math.ceil(Math.sqrt(n))))));
  const rows = Math.ceil(n / cols);
  const col = i % cols;
  const row = Math.floor(i / cols);
  
  const spacing = 1.2;
  const gap = num(Grey0TemplateParameters.gap, 0.1);
  const x = (col - (cols - 1) / 2) * spacing * (env.w + gap);
  const y = (row - (rows - 1) / 2) * spacing * (env.h + gap) * -1;
  
  const breath = Math.sin(env.p * TAU + i * 0.5) * num(Grey0TemplateParameters.breath, 0.05);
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
export function perspectiveLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, env: Grey0TemplateEnvironment): Grey0CardPose {
  const n = env.n;
  const spread = Math.min(n, 7);
  const offset = i - (spread - 1) / 2;
  const phase = (env.p + i / Math.max(1, n)) % 1;
  
  const x = offset * (env.w + 0.2) * num(Grey0TemplateParameters.spacing, 1);
  const y = Math.sin(phase * Math.PI * 2 + i) * 0.1 * num(Grey0TemplateParameters.sway, 1);
  const z = -Math.abs(offset) * num(Grey0TemplateParameters.depth, 0.3) + Math.sin(phase * Math.PI * 2) * 0.2 * num(Grey0TemplateParameters.sway, 1);
  const ry = offset * -0.25;
  const rx = Math.sin(phase * Math.PI * 2) * 0.2 * num(Grey0TemplateParameters.sway, 1);
  
  return { x, y, z, rx, ry, s: 1, o: 1 };
}

/** Custom camera for perspective template. */
export function perspectiveCamera(_P: Grey0TemplateParameters, _env: Grey0TemplateEnvironment): { eye: [number, number, number]; target: [number, number, number] } {
  return { eye: [0, 1.5, 3], target: [0, 0, 0] };
}

/** Ring radius helper. */
export function ringR(Grey0TemplateParameters: Grey0TemplateParameters, _E: Grey0TemplateEnvironment): number {
  return 1.2 * num(Grey0TemplateParameters.radius, 1);
}

/** Carousel radius follows card width, spacing, and the template's radius control. */
export function carouselR(Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): number {
  return Math.max(1.5, E.n * E.w * (1 + num(Grey0TemplateParameters.gap, 0.2)) / TAU) * num(Grey0TemplateParameters.radius, 1);
}

/** Glass Carousel - continuous ring with glass edges. */
export function glassCarouselLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const R = carouselR(Grey0TemplateParameters, E);
  const a = (i / E.n - E.p) * TAU;
  const c = Math.cos(a);
  
  const m = M(RY(-a), T(0, 0, -R));
  return {
    m: M(
      T(
        m[12] * (num(Grey0TemplateParameters.ellipse, 1) - 1),
        num(Grey0TemplateParameters.rimWave) * Math.sin(2 * a) + num(Grey0TemplateParameters.bob) * Math.sin(TAU * (2 * E.p + i * 0.37)),
        0
      ),
      m
    ),
    bend: -num(Grey0TemplateParameters.curve, 1) / R,
    s: 1 + num(Grey0TemplateParameters.pop) * Math.max(0, c) ** 4,
    b: 1 - num(Grey0TemplateParameters.sideShade) * (1 - c) * 0.5,
    blur: num(Grey0TemplateParameters.sideBlur) * (1 - c) * 0.5,
  };
}

/** Glass Carousel camera. */
export function glassCarouselCamera(Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { eye: [number, number, number]; target: [number, number, number] } {
  const R = carouselR(Grey0TemplateParameters, E);
  return { eye: [0, num(Grey0TemplateParameters.camH), R * 0.12], target: [0, 0, -R] };
}

/** Orb Marquee - horizontal strip with glass. */
export function orbMarqueeLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const r = rel(i, E.p * E.n, E.m);
  const x = r * E.w * (1 + num(Grey0TemplateParameters.gap));
  const e = clamp01(ab(x) / E.vx);
  const g = Math.max(0, 1 - ab(x) / (E.w * (1 + num(Grey0TemplateParameters.gap)) * 1.5));
  
  return {
    x,
    y: -num(Grey0TemplateParameters.arc) * 0.15 * x * x + num(Grey0TemplateParameters.wave) * E.h * 0.5 * Math.sin(r * TAU / 4),
    z: -num(Grey0TemplateParameters.dish) * 0.15 * x * x,
    ry: Math.atan(0.3 * num(Grey0TemplateParameters.dish) * x),
    rz: Math.atan(-0.3 * num(Grey0TemplateParameters.arc) * x) - num(Grey0TemplateParameters.roll) * x / (E.h * 0.5),
    s: (1 - num(Grey0TemplateParameters.sizeVar) * E.rnd(i % E.n, 5)) * (1 + num(Grey0TemplateParameters.pop) * g * g),
    o: wrapFade(r, E.m),
    b: 1 - num(Grey0TemplateParameters.edgeShade) * e,
    blur: num(Grey0TemplateParameters.edgeBlur) * e * e,
  };
}

/** Fill for Orb Marquee. */
export function orbMarqueeFill(Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { m: number; count: number } {
  return stripFill(E, E.vx, E.w * (1 + num(Grey0TemplateParameters.gap)));
}

/** CoverFlow - classic album wall. */
export function coverflowLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const u = stepU(E.p, E.n, E.hold, E.ez);
  const r = rel(i, u, E.m);
  const a = Math.min(1, ab(r));
  const b2 = Math.max(0, ab(r) - 1);
  const tw = Math.sin(Math.PI * (u - Math.floor(u)));
  
  return {
    x: sgn(r) * (E.w * num(Grey0TemplateParameters.sideOffset, 0.66) * a + E.w * num(Grey0TemplateParameters.gap) * b2),
    y: num(Grey0TemplateParameters.hop) * tw * (1 - a) * E.h * 0.2,
    z: -a * num(Grey0TemplateParameters.sideDepth, 0.9) - b2 * num(Grey0TemplateParameters.stackDepth, 0.05),
    ry: -sgn(r) * a * num(Grey0TemplateParameters.angle, 0.95) + num(Grey0TemplateParameters.lean) * tw * 0.4,
    s: lerp(1, num(Grey0TemplateParameters.sideScale, 1), a),
    o: wrapFade(r, E.m),
    b: 1 - num(Grey0TemplateParameters.sideShade) * a,
    blur: num(Grey0TemplateParameters.sideBlur) * a,
  };
}

/** CoverFlow fill. */
export function coverflowFill(Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { m: number; count: number } {
  return stripFill(E, E.vx, E.w * Math.max(0.05, num(Grey0TemplateParameters.gap)));
}

/** Feed - vertical glass feed. */
export function feedLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const r = rel(i, E.p * E.n, E.m);
  const y = -r * E.h * (1 + num(Grey0TemplateParameters.gap));
  const c = 0.15 * num(Grey0TemplateParameters.drum);
  const e = clamp01(ab(y) / E.vy);
  const g = Math.max(0, 1 - ab(y) / (E.h * (1 + num(Grey0TemplateParameters.gap)) * 1.5));
  
  return {
    m: M(
      RX(-num(Grey0TemplateParameters.lieBack)),
      T(
        num(Grey0TemplateParameters.snake) * E.w * 0.4 * Math.sin(r * TAU / 4),
        y,
        -c * y * y - num(Grey0TemplateParameters.scatterZ) * E.rnd(i % E.n, 6)
      ),
      RX(Math.atan(-2 * c * y))
    ),
    s: 1 + num(Grey0TemplateParameters.pop) * g * g,
    o: wrapFade(r, E.m),
    b: 1 - num(Grey0TemplateParameters.edgeShade) * e,
    blur: num(Grey0TemplateParameters.edgeBlur) * e * e,
  };
}

/** Feed fill. */
export function feedFill(Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { m: number; count: number } {
  return stripFill(E, E.vy / Math.max(0.3, Math.cos(num(Grey0TemplateParameters.lieBack))), E.h * (1 + num(Grey0TemplateParameters.gap)));
}

/** Liquid Lens - glass sweep over a row. */
export function liquidLensLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const r = rel(i, E.p * E.n, E.m);
  const x = r * E.w * (1 + num(Grey0TemplateParameters.gap));
  const k = i % E.n;
  const e = clamp01(ab(x) / E.vx);
  const g = Math.max(0, 1 - ab(x) / (E.w * (1 + num(Grey0TemplateParameters.gap)) * 1.5));
  
  return {
    x,
    y: -num(Grey0TemplateParameters.arc) * 0.15 * x * x + num(Grey0TemplateParameters.wave) * E.h * 0.4 * Math.sin(r * TAU / 4),
    rz: Math.atan(-0.3 * num(Grey0TemplateParameters.arc) * x),
    ry: -num(Grey0TemplateParameters.edgeTurn) * 0.8 * Math.max(-1, Math.min(1, x / E.asp)),
    s: (1 - num(Grey0TemplateParameters.sizeVar) * E.rnd(k, 5)) * (1 + num(Grey0TemplateParameters.pop) * g * g) * (1 + num(Grey0TemplateParameters.breathe) * 0.12 * Math.sin(TAU * (2 * E.p + k * 0.37))),
    o: wrapFade(r, E.m),
    b: 1 - num(Grey0TemplateParameters.edgeShade) * e,
    blur: num(Grey0TemplateParameters.edgeBlur) * e * e,
  };
}

/** Liquid Lens fill. */
export function liquidLensFill(Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { m: number; count: number } {
  return stripFill(E, E.vx, E.w * (1 + num(Grey0TemplateParameters.gap)));
}

/** Spiral Collection - twisting ring. */
export function spiralLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const R = 0.9 * num(Grey0TemplateParameters.radius, 1);
  const ph = E.p * TAU;
  const a = (i / E.n) * TAU + ph * Math.round(num(Grey0TemplateParameters.ringTurns, 1));
  
  const pitch = (i / E.n) * TAU * num(Grey0TemplateParameters.twist, 1.5) + ph * Math.round(num(Grey0TemplateParameters.curlRate, 2));
  
  const m = M(
    RX(num(Grey0TemplateParameters.lean, 0.32) + Math.sin(ph) * 0.12 * num(Grey0TemplateParameters.tumble, 1)),
    RY(Math.cos(ph) * 0.3 * num(Grey0TemplateParameters.tumble, 1)),
    T(R * Math.cos(a), R * num(Grey0TemplateParameters.ellipse, 1) * Math.sin(a), 0),
    RZ(a),
    RX(pitch)
  );
  
  return {
    m,
    bend: num(Grey0TemplateParameters.curve, 1.6) * 1.4,
    b: 1 - num(Grey0TemplateParameters.backShade) * clamp01(0.5 - m[14] / (2 * R)),
    o: 1 - num(Grey0TemplateParameters.edgeFade) * (1 - ab(m[10])),
  };
}

/** Cylinder - turning wall of curved panels. */
export function cylinderLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const R = ringR(Grey0TemplateParameters, E);
  const a = (i / E.n) * TAU - E.p * TAU + num(Grey0TemplateParameters.surge) * 0.6 * Math.sin(E.p * TAU);
  const c = Math.cos(a);
  const cam = str(Grey0TemplateParameters.facing) === 'cam';
  
  return {
    x: R * Math.sin(a) * num(Grey0TemplateParameters.ellipse, 1),
    y: num(Grey0TemplateParameters.rimWave) * E.h * 0.25 * Math.sin(2 * a),
    z: R * c,
    ry: cam ? 0 : a,
    bend: cam ? 0 : 1 / R,
    s: 1 + num(Grey0TemplateParameters.pop) * Math.max(0, c) ** 4,
    b: 1 - num(Grey0TemplateParameters.backShade, 0.45) + num(Grey0TemplateParameters.backShade, 0.45) * Math.max(0, c),
    o: 1 - num(Grey0TemplateParameters.backFade) * Math.max(0, -c),
  };
}

/** Cylinder camera. */
export function cylinderCamera(Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { eye: [number, number, number]; target: [number, number, number] } {
  const R = ringR(Grey0TemplateParameters, E);
  return { eye: [0, R * num(Grey0TemplateParameters.tilt) * 2, R + E.D * 1.05], target: [0, 0, 0] };
}

/** Orbit - images orbit in depth. */
export function orbitLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const a0 = (i / E.n) * TAU + E.p * TAU;
  const a = a0 + num(Grey0TemplateParameters.surge) * Math.sin(a0);
  const c = Math.cos(a);
  
  return {
    x: num(Grey0TemplateParameters.rx, 1.9) * Math.sin(a),
    y: num(Grey0TemplateParameters.incline) * num(Grey0TemplateParameters.rz, 1.5) * 0.4 * c + num(Grey0TemplateParameters.bob) * 0.25 * Math.sin(3 * a),
    z: num(Grey0TemplateParameters.rz, 1.5) * c - 0.4,
    ry: str(Grey0TemplateParameters.facing) === 'out' ? a : 0,
    s: 1 + num(Grey0TemplateParameters.pop) * Math.max(0, c) ** 3,
    b: 1 - num(Grey0TemplateParameters.backShade) * (1 - c) * 0.5,
    o: 1 - num(Grey0TemplateParameters.backFade) * Math.max(0, -c),
  };
}

/** Orbit camera. */
export function orbitCamera(_P: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { eye: [number, number, number]; target: [number, number, number] } {
  return { eye: [0, 0, E.D + 0.6], target: [0, 0, 0] };
}

/** Fan - hand of cards. */
export function fanLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const c = (E.n - 1) / 2;
  const d = i - c;
  const e = c ? ab(d) / c : 0;
  const open = 0.5 - 0.5 * Math.cos(TAU * (Math.round(num(Grey0TemplateParameters.beats, 1)) * E.p - num(Grey0TemplateParameters.cascade) * 0.5 * i / E.n));
  const a = d * 0.24 * num(Grey0TemplateParameters.spread, 1) * (num(Grey0TemplateParameters.minOpen, 0.2) + (1 - num(Grey0TemplateParameters.minOpen, 0.2)) * open) + num(Grey0TemplateParameters.fanLean);
  const R = num(Grey0TemplateParameters.pivot, 1.9);
  
  return {
    x: Math.sin(a) * R,
    y: Math.cos(a) * R - R - 0.1,
    rz: -a,
    ry: d * num(Grey0TemplateParameters.cardTurn) * 0.15 * open,
    z: i * num(Grey0TemplateParameters.layering, 0.012),
    b: 1 - num(Grey0TemplateParameters.outerShade) * e,
    blur: num(Grey0TemplateParameters.outerBlur) * e,
  };
}

/** Masonry - columns drifting. */
export function masonryLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const cols = Math.round(num(Grey0TemplateParameters.cols, 3));
  const m = E.m;
  const mb = num(E.mb);
  const col = i % cols;
  const row = Math.floor(i / cols);
  const odd = col % 2;
  
  const asp = [0.8, 1.25, 0.7, 1][(row % mb + col) % 4];
  const h = E.w / asp;
  
  let cum = 0, total0 = 0;
  for (let k = 0; k < mb; k++) {
    const hh = E.w / [0.8, 1.25, 0.7, 1][(k + col) % 4] * (1 + num(Grey0TemplateParameters.gap));
    if (k < row % mb) cum += hh;
    total0 += hh;
  }
  const total = total0 * m / mb;
  cum += Math.floor(row / mb) * total0;
  
  const dir = (odd && str(Grey0TemplateParameters.flow) !== 'same' ? -1 : 1) * (odd ? Math.round(num(Grey0TemplateParameters.oddSpeed, 1)) : 1);
  const y = wrap(cum + h / 2 + E.p * total0 * dir + col * num(Grey0TemplateParameters.colOffset) * E.w * 1.2, total) - total / 2;
  const x = (col - (cols - 1) / 2) * E.w * (1 + num(Grey0TemplateParameters.gap) * 1.5 + num(Grey0TemplateParameters.colSpace));
  const e = clamp01(ab(y) / E.vy);
  
  return {
    x,
    y,
    z: -num(Grey0TemplateParameters.barrel) * 0.25 * x * x - (odd ? num(Grey0TemplateParameters.colDepth) : 0),
    ry: Math.atan(0.5 * num(Grey0TemplateParameters.barrel) * x),
    w: E.w,
    h,
    aspect: asp,
    o: clamp01((total / 2 - ab(y)) / (h * num(Grey0TemplateParameters.edgeFade, 0.8))),
    blur: num(Grey0TemplateParameters.edgeBlur) * e * e,
    img: (row % mb) * cols + col,
  };
}

/** Masonry fill. */
export function masonryFill(Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { m: number; mb: number; count: number } {
  const cols = Math.round(num(Grey0TemplateParameters.cols, 3));
  return laneFill(E, E.vy * (1 + num(Grey0TemplateParameters.colDepth) / E.D), E.w * 1.12 * (1 + num(Grey0TemplateParameters.gap)), cols);
}

/** Tilt Grid - endless tilted wall. */
export function tiltGridLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const cols = Math.round(num(Grey0TemplateParameters.cols, 6));
  const rows = E.m;
  const c = i % cols;
  const r = Math.floor(i / cols);
  const dir = str(Grey0TemplateParameters.flow) === 'alt' && c % 2 ? -1 : 1;
  
  const gx = E.w * (1 + num(Grey0TemplateParameters.gap));
  const gy = E.h * (1 + num(Grey0TemplateParameters.gap));
  const ur = wrap(r + E.p * num(E.mb) * dir, rows);
  
  const x = (c - (cols - 1) / 2) * gx + (r % 2) * num(Grey0TemplateParameters.brick) * gx * 0.5;
  const y = (ur - (rows - 1) / 2) * gy;
  const f = clamp01(0.5 + y / (E.vy * 3));
  
  const lift = num(Grey0TemplateParameters.centreLift) * 0.5 * Math.max(0, 1 - Math.hypot(x, y) / (gx * 2.5));
  
  return {
    m: M(RX(-num(Grey0TemplateParameters.tilt, 0.85)), RZ(num(Grey0TemplateParameters.gridTurn, 0.18)), T(x, y, lift), RX(num(Grey0TemplateParameters.faceCam) * num(Grey0TemplateParameters.tilt, 0.85))),
    o: clamp01(ur * 1.2) * clamp01((rows - ur) * 1.2 - 0.2),
    b: 1 - num(Grey0TemplateParameters.farShade) * f,
    blur: num(Grey0TemplateParameters.farBlur) * f * f,
    img: (r % num(E.mb)) * cols + c,
  };
}

/** Tilt Grid fill. */
export function tiltGridFill(Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { m: number; count: number } {
  const cols = Math.round(num(Grey0TemplateParameters.cols, 6));
  return laneFill(E, E.vy / Math.max(0.25, Math.cos(num(Grey0TemplateParameters.tilt, 0.85))) + E.vx * Math.max(0.2, ab(Math.sin(num(Grey0TemplateParameters.gridTurn, 0.18)))), E.h * (1 + num(Grey0TemplateParameters.gap)), cols);
}

/** Slide Push - stepped with motion blur. */
export function slidePushLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const u = stepU(E.p, E.n, E.hold, E.ez);
  const r = rel(i, u, E.m);
  const v = stepSpeed(E.p, E.n, E.hold, E.ez);
  const k = Math.min(1, ab(r));
  const tw = Math.sin(Math.PI * (u - Math.floor(u)));
  
  const L: any = {
    x: r * E.w * (1 + num(Grey0TemplateParameters.gap)),
    y: num(Grey0TemplateParameters.hop) * tw * E.h * 0.15,
    z: -num(Grey0TemplateParameters.sideZ) * k,
    ry: -sgn(r) * num(Grey0TemplateParameters.sideTurn) * k,
    rz: num(Grey0TemplateParameters.pushTilt) * tw * 0.15,
    s: 1 - num(Grey0TemplateParameters.shrink) * k,
    o: wrapFade(r, E.m),
    blur: Math.min(1, v * 0.08) * num(Grey0TemplateParameters.sideBlur, 0.6) + num(Grey0TemplateParameters.restBlur) * k,
    b: 1 - num(Grey0TemplateParameters.sideShade) * k,
  };
  
  if (num(Grey0TemplateParameters.stretch)) {
    L.w = E.w * (1 + num(Grey0TemplateParameters.stretch) * tw * 0.3);
    L.h = E.h * (1 - num(Grey0TemplateParameters.stretch) * tw * 0.08);
  }
  
  return L;
}

/** Slide Push fill. */
export function slidePushFill(Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { m: number; count: number } {
  return stripFill(E, E.vx, E.w * (1 + num(Grey0TemplateParameters.gap, 0.08)));
}

/** Cube Turn - 4 faces. */
export function cubeTurnLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const u = stepU(E.p, 4, E.hold, E.ez);
  const a = (i - u) * TAU / 4;
  const vx = str(Grey0TemplateParameters.axis) === 'x';
  const hw = (vx ? E.h : E.w) / 2 * num(Grey0TemplateParameters.pivot, 1);
  const c = Math.cos(a);
  const tw = Math.sin(Math.PI * (u - Math.floor(u)));
  
  return {
    m: M(
      T(0, 0, -hw - num(Grey0TemplateParameters.push) * tw * 0.6),
      vx ? RY(num(Grey0TemplateParameters.tumble) * tw * 0.4) : RX(num(Grey0TemplateParameters.tumble) * tw * 0.4),
      vx ? RX(-a) : RY(a),
      T(0, 0, hw)
    ),
    o: c > -0.05 ? 1 : 0,
    b: 1 - num(Grey0TemplateParameters.sideShade, 0.45) + num(Grey0TemplateParameters.sideShade, 0.45) * Math.max(0, c),
    blur: num(Grey0TemplateParameters.sideBlur) * (1 - c) * 0.5,
  };
}

/** Cube Turn camera. */
export function cubeTurnCamera(Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { eye: [number, number, number]; target: [number, number, number] } {
  return { eye: [0, num(Grey0TemplateParameters.camH, 0.55), E.D * num(Grey0TemplateParameters.camDist, 1.05)], target: [0, 0, 0] };
}

/** Card Flip - fold flip. */
export function cardFlipLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const u = stepU(E.p, E.n, E.hold, E.ez);
  const k = Math.floor(u);
  const t = u - k;
  // Card INDICES, not relative offsets: `rel()` returns a distance like -0.6, which
  // never equals an integer card index, so the flip showed one card at best.
  const cur = ((k % E.n) + E.n) % E.n;
  const nxt = (((k + 1) % E.n) + E.n) % E.n;
  const sp = 1 + 2 * Math.round(num(Grey0TemplateParameters.extraSpins));
  
  let ang = 0, o = 0;
  if (i === cur) { ang = t * Math.PI * sp; o = t < 0.5 ? 1 : 0; }
  else if (i === nxt) { ang = t * Math.PI * sp - Math.PI; o = t >= 0.5 ? 1 : 0; }
  
  const w = Math.sin(t * Math.PI);
  
  return {
    m: M(
      T(num(Grey0TemplateParameters.sway) * w * E.w * 0.4, num(Grey0TemplateParameters.toss) * w * E.h * 0.3, w * num(Grey0TemplateParameters.lift, 0.45)),
      RZ(num(Grey0TemplateParameters.axisAngle)),
      str(Grey0TemplateParameters.axis) === 'x' ? RX(-ang) : RY(ang),
      RZ(-num(Grey0TemplateParameters.axisAngle))
    ),
    o,
    s: 1 - num(Grey0TemplateParameters.shrink) * w * 0.35,
    b: 1 - num(Grey0TemplateParameters.turnShade) * ab(Math.sin(ang)) * 0.6,
    blur: num(Grey0TemplateParameters.turnBlur) * w,
  };
}

/** Rise Up - next image rises. */
export function riseUpLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const u = stepU(E.p, E.n, E.hold, E.ez);
  const r = wrap(i - u + 1, E.n) - 1;
  const d: any = { above: [0, 1], left: [-1, 0], right: [1, 0] }[str(Grey0TemplateParameters.from, 'below')] || [0, -1];
  const dx = d[0], dy = d[1];
  
  if (r > 0) {
    return {
      x: dx * r * num(Grey0TemplateParameters.entryDist, 2.4),
      y: dy * r * num(Grey0TemplateParameters.entryDist, 2.4),
      rx: -dy * r * num(Grey0TemplateParameters.entryTilt, 0.9),
      ry: dx * r * num(Grey0TemplateParameters.entryTilt, 0.9),
      z: -r * 0.4,
      s: 1 - num(Grey0TemplateParameters.entryShrink, 0.1) * r,
      o: r < 1 ? 1 : 0,
      blur: r * num(Grey0TemplateParameters.entryBlur, 0.5),
    };
  }
  
  return {
    x: dx * r * num(Grey0TemplateParameters.exitDrift, 0.6),
    y: dy * r * num(Grey0TemplateParameters.exitDrift, 0.6),
    z: r * num(Grey0TemplateParameters.exitDepth, 1.1),
    rx: -dy * r * num(Grey0TemplateParameters.exitTilt, 0.25),
    ry: dx * r * num(Grey0TemplateParameters.exitTilt, 0.25),
    o: clamp01(1 + r * 1.3),
    blur: -r * num(Grey0TemplateParameters.exitBlur, 0.6),
    b: 1 + r * num(Grey0TemplateParameters.exitDim, 0.3),
  };
}

/** Swap - front card swings out. */
export function swapLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const n = E.n;
  const u = stepU(E.p, n, E.hold, E.ez);
  const r = wrap(i - u, n);
  
  const slot = (rr: number) => ({
    x: rr * E.w * 0.09 * num(Grey0TemplateParameters.spread, 1),
    y: rr * E.h * 0.035 * num(Grey0TemplateParameters.spread, 1),
    z: -rr * num(Grey0TemplateParameters.deckDepth, 0.22),
    s: 1 - rr * num(Grey0TemplateParameters.shrink, 0.05),
    b: 1 - rr * num(Grey0TemplateParameters.deckShade, 0.1),
    rz: rr * num(Grey0TemplateParameters.fanAngle) * 0.06,
    blur: rr * num(Grey0TemplateParameters.deckBlur) * 0.15,
  });
  
  if (r > n - 1) {
    const q = n - r;
    const s0 = slot(0);
    const s1 = slot(n - 1);
    const w = Math.sin(q * Math.PI);
    return {
      x: lerp(s0.x, s1.x, q) - w * E.w * num(Grey0TemplateParameters.swingX, 0.95),
      y: lerp(s0.y, s1.y, q) + w * E.h * 0.5 * num(Grey0TemplateParameters.swingLift),
      z: lerp(s0.z, s1.z, q),
      s: lerp(s0.s, s1.s, q),
      rz: lerp(s0.rz, s1.rz, q) - w * num(Grey0TemplateParameters.swingTurn, 0.18),
      ry: w * num(Grey0TemplateParameters.swingYaw),
      b: lerp(1, s1.b, q),
      blur: lerp(s0.blur, s1.blur, q),
      zBias: q < 0.5 ? 2 : 0,
    };
  }
  
  return { ...slot(r), o: r < 4.5 ? 1 : clamp01(5.5 - r) };
}

/** Zoom Blur - rush toward camera. */
export function zoomBlurLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const u = stepU(E.p, E.n, E.hold, E.ez);
  const r = wrap(i - u + 1, E.n) - 1;
  
  if (r <= 0) {
    return {
      s: 1 - r * num(Grey0TemplateParameters.exitZoom, 0.7),
      z: -r * num(Grey0TemplateParameters.exitPush),
      rz: -r * num(Grey0TemplateParameters.exitTwist),
      o: clamp01(1 + r * num(Grey0TemplateParameters.exitFade, 1.4)),
      blur: clamp01(-r * num(Grey0TemplateParameters.exitBlur, 1.2)),
      zBias: 1,
    };
  }
  
  return {
    s: 1 - r * num(Grey0TemplateParameters.entryZoom, 0.3),
    rz: r * num(Grey0TemplateParameters.entryTwist),
    o: clamp01(1 - r * num(Grey0TemplateParameters.entryFade, 1.2)),
    blur: clamp01(r * num(Grey0TemplateParameters.entryBlur, 1)),
  };
}

/** Slider - classic stepped. */
export function sliderLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const u = stepU(E.p, E.n, E.hold, E.ez);
  const r = rel(i, u, E.m);
  const k = Math.min(1, ab(r));
  const ac = Math.min(ab(r), 3);
  
  return {
    x: r * E.w * (1 + num(Grey0TemplateParameters.gap)) * (1 - (1 - num(Grey0TemplateParameters.sideScale, 0.82)) * 0.5),
    y: num(Grey0TemplateParameters.lift) * E.h * 0.12 * (1 - k) - num(Grey0TemplateParameters.slideArc) * E.h * 0.12 * ac * ac,
    z: -num(Grey0TemplateParameters.sideZ) * k,
    ry: -sgn(r) * num(Grey0TemplateParameters.sideTurn) * k,
    rz: -sgn(r) * num(Grey0TemplateParameters.sideRoll) * 0.15 * k + Math.atan(-num(Grey0TemplateParameters.slideArc) * 0.25 * Math.max(-3, Math.min(3, r))),
    s: lerp(1, num(Grey0TemplateParameters.sideScale, 0.82), k) * (1 + num(Grey0TemplateParameters.pop) * (1 - k)),
    o: wrapFade(r, E.m),
    blur: k * num(Grey0TemplateParameters.sideBlur, 0.25),
    b: 1 - num(Grey0TemplateParameters.sideShade, 0.15) * k,
  };
}

/** Slider fill. */
export function sliderFill(Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { m: number; count: number } {
  return stripFill(E, E.vx, E.w * (1 + num(Grey0TemplateParameters.gap)) * (1 - (1 - num(Grey0TemplateParameters.sideScale, 0.82)) * 0.5));
}

/** Arc Wheel - rolling along rim. */
export function arcWheelLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const R = 3.2 * num(Grey0TemplateParameters.radius, 1.2);
  const step = E.w * (1 + num(Grey0TemplateParameters.gap)) / R;
  const r = rel(i, E.p * E.n, E.n);
  const a = r * step;
  const f = Math.min(1, ab(a) / 1.2);
  
  const y = R * Math.cos(a) - R + num(Grey0TemplateParameters.rimY, 0.35) + num(Grey0TemplateParameters.bob) * E.h * 0.12 * Math.sin(TAU * (2 * E.p + i * 0.37));
  
  return {
    m: M(RX(-num(Grey0TemplateParameters.tiltBack)), T(R * Math.sin(a), y, 0), RZ(-a * (1 - num(Grey0TemplateParameters.upright)))),
    s: 1 + num(Grey0TemplateParameters.crest) * Math.max(0, 1 - ab(a) / step),
    o: clamp01((num(Grey0TemplateParameters.visArc, 1.9) - ab(a)) * 3) * wrapFade(r, E.n),
    b: 1 - num(Grey0TemplateParameters.sideShade) * f,
    blur: num(Grey0TemplateParameters.sideBlur) * f,
  };
}

/** Sidestack - deck fanned in depth. */
export function sidestackLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const n = E.n;
  const u = stepU(E.p, n, E.hold, E.ez);
  const r = rel(i, u, n);
  
  if (r > n - 1) {
    const q = n - r;
    return {
      x: -E.w * num(Grey0TemplateParameters.deckX, 0.5) - q * E.w * num(Grey0TemplateParameters.exitDist, 1.1),
      z: q * num(Grey0TemplateParameters.exitNear, 0.6),
      ry: -num(Grey0TemplateParameters.deckAngle, 0.55) - q * num(Grey0TemplateParameters.exitTurn, 0.4),
      o: 1 - q,
      zBias: 3,
    };
  }
  
  const o = r > n - 2 ? clamp01((n - 1 - r) * 2) : 1;
  
  return {
    x: -E.w * num(Grey0TemplateParameters.deckX, 0.5) + r * E.w * 0.34 * num(Grey0TemplateParameters.spread, 1),
    y: r * E.h * 0.1 * num(Grey0TemplateParameters.deckRise),
    z: -r * num(Grey0TemplateParameters.deckDepth, 0.45),
    ry: -num(Grey0TemplateParameters.deckAngle, 0.55),
    o: o * clamp01(5.5 - r),
    b: 1 - r * num(Grey0TemplateParameters.deckShade, 0.1),
    blur: r * num(Grey0TemplateParameters.deckBlur) * 0.15,
  };
}

/** Elevator - slanted columns. */
export function elevatorLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const cols = Math.max(1, Math.round(num(Grey0TemplateParameters.cols, 3)));
  const m = E.m;
  const col = i % cols;
  const row = Math.floor(i / cols);
  const odd = col % 2;
  
  const dir = (odd && str(Grey0TemplateParameters.flow) !== 'same' ? -1 : 1) * (odd ? Math.round(num(Grey0TemplateParameters.oddSpeed, 1)) : 1);
  const r = rel(row, E.p * num(E.mb) * dir, m);
  
  const x = (col - (cols - 1) / 2) * E.w * (1 + num(Grey0TemplateParameters.gap) + num(Grey0TemplateParameters.colSpace));
  const y = (r + odd * num(Grey0TemplateParameters.colOffset)) * E.h * (1 + num(Grey0TemplateParameters.gap));
  const c = Math.cos(num(Grey0TemplateParameters.slant, -0.14));
  const s = Math.sin(num(Grey0TemplateParameters.slant, -0.14));
  const e = clamp01(ab(y) / E.vy);
  
  return {
    x: x * c - y * s,
    y: x * s + y * c,
    z: odd ? -num(Grey0TemplateParameters.colDepth) : 0,
    rz: num(Grey0TemplateParameters.slant, -0.14),
    o: wrapFade(r, m),
    b: 1 - num(Grey0TemplateParameters.edgeShade) * e,
    blur: num(Grey0TemplateParameters.edgeBlur) * e * e,
    img: (row % num(E.mb)) * cols + col,
  };
}

/** Elevator fill. */
export function elevatorFill(Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { m: number; count: number } {
  const cols = Math.max(1, Math.round(num(Grey0TemplateParameters.cols, 3)));
  return laneFill(E, (E.vy + E.vx * ab(Math.sin(num(Grey0TemplateParameters.slant, -0.14)))) * (1 + num(Grey0TemplateParameters.colDepth) / E.D), E.h * (1 + num(Grey0TemplateParameters.gap)), cols);
}

/** Image Repeater - rows of scrolling images. */
export function imageRepeaterLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const rows = Math.max(1, Math.round(num(Grey0TemplateParameters.rows, 3)));
  const m = E.m;
  const row = i % rows;
  const col = Math.floor(i / rows);
  const odd = row % 2;
  const mid = (rows - 1) / 2;
  
  const r = rel(col, E.p * num(E.mb) * (odd && str(Grey0TemplateParameters.flow) !== 'same' ? -1 : 1) * (odd ? Math.round(num(Grey0TemplateParameters.altSpeed, 1)) : 1), m);
  
  const x = (r + odd * num(Grey0TemplateParameters.rowOffset)) * E.w * (1 + num(Grey0TemplateParameters.gap));
  const y = (row - mid) * E.h * (1 + num(Grey0TemplateParameters.gap) * 1.2 + num(Grey0TemplateParameters.rowSpace));
  const c = Math.cos(num(Grey0TemplateParameters.slant));
  const s = Math.sin(num(Grey0TemplateParameters.slant));
  const e = clamp01(ab(x) / E.vx);
  
  return {
    x: x * c - y * s,
    y: x * s + y * c,
    z: -num(Grey0TemplateParameters.rowDepth) * ab(row - mid),
    rz: num(Grey0TemplateParameters.slant),
    o: wrapFade(r, m),
    b: 1 - num(Grey0TemplateParameters.edgeShade) * e,
    blur: num(Grey0TemplateParameters.edgeBlur) * e * e,
    img: (col % num(E.mb)) * rows + row,
  };
}

/** Image Repeater fill. */
export function imageRepeaterFill(Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { m: number; count: number } {
  const rows = Math.max(1, Math.round(num(Grey0TemplateParameters.rows, 3)));
  return laneFill(E, (E.vx + E.vy * ab(Math.sin(num(Grey0TemplateParameters.slant)))) * (1 + num(Grey0TemplateParameters.rowDepth) * 2 / E.D), E.w * (1 + num(Grey0TemplateParameters.gap)), rows);
}

/** Melt Row - one row melting into glass. */
export function meltRowLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const r = rel(i, E.p * E.n, E.m);
  const x = r * E.w * (1 + num(Grey0TemplateParameters.gap));
  const k = i % E.n;
  const e = clamp01(ab(x) / E.vx);
  const g = Math.max(0, 1 - ab(x) / (E.w * (1 + num(Grey0TemplateParameters.gap)) * 1.5));
  
  return {
    x,
    y: -num(Grey0TemplateParameters.arc) * 0.15 * x * x + num(Grey0TemplateParameters.wave) * E.h * 0.4 * Math.sin(r * TAU / 4) + num(Grey0TemplateParameters.bob) * E.h * 0.1 * Math.sin(TAU * (2 * E.p + k * 0.37)),
    z: -num(Grey0TemplateParameters.dish) * 0.15 * x * x,
    ry: Math.atan(0.3 * num(Grey0TemplateParameters.dish) * x),
    rz: Math.atan(-0.3 * num(Grey0TemplateParameters.arc) * x),
    s: (1 - num(Grey0TemplateParameters.sizeVar) * E.rnd(k, 5)) * (1 + num(Grey0TemplateParameters.pop) * g * g),
    o: wrapFade(r, E.m),
    b: 1 - num(Grey0TemplateParameters.edgeShade) * e,
    blur: num(Grey0TemplateParameters.edgeBlur) * e * e,
  };
}

/** Melt Row fill. */
export function meltRowFill(Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { m: number; count: number } {
  return stripFill(E, E.vx, E.w * (1 + num(Grey0TemplateParameters.gap)));
}

/** Glass Stream - three columns streaming. */
export function glassStreamLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const cols = Math.round(num(Grey0TemplateParameters.cols, 3));
  const m = E.m;
  const col = i % cols;
  const row = Math.floor(i / cols);
  const odd = col % 2;
  const centre = (cols - 1) / 2;
  const r = rel(row, E.p * E.mb * (odd && str(Grey0TemplateParameters.flow) !== 'same' ? -1 : 1) * (odd ? Math.round(num(Grey0TemplateParameters.oddSpeed, 1)) : 1), m);
  const y = (r + odd * num(Grey0TemplateParameters.colOffset)) * E.h * (1 + num(Grey0TemplateParameters.gap));
  const edge = clamp01(ab(y) / E.vy);
  const centreScale = Math.max(0, 1 - ab(y) / (E.h * (1 + num(Grey0TemplateParameters.gap)) * 1.5));

  return {
    x: (col - centre) * E.w * (1 + num(Grey0TemplateParameters.gap) + num(Grey0TemplateParameters.colSpace)),
    y,
    ry: centre ? -num(Grey0TemplateParameters.colTurn) * 0.6 * (col - centre) / centre : 0,
    s: 1 + num(Grey0TemplateParameters.pop) * centreScale * centreScale,
    o: wrapFade(r, m),
    b: 1 - num(Grey0TemplateParameters.edgeShade) * edge,
    blur: num(Grey0TemplateParameters.edgeBlur) * edge * edge,
    img: (row % num(E.mb)) * cols + col,
  };
}

/** Glass Stream fill. */
export function glassStreamFill(Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { m: number; mb: number; count: number } {
  const cols = Math.round(num(Grey0TemplateParameters.cols, 3));
  return laneFill(E, E.vy, E.h * (1 + num(Grey0TemplateParameters.gap)), cols);
}

/** Prism Slider - cards sit on faces of a turning prism. */
export function prismSliderLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const n = E.n;
  const a0 = TAU / n;
  const apo = E.w * (1 + num(Grey0TemplateParameters.gap)) / (2 * Math.tan(Math.PI / n)) * num(Grey0TemplateParameters.prismDepth, 1);
  const u = stepU(E.p, n, E.hold, E.ez);
  const r = rel(i, u, n);
  const a = r * a0;
  const k = Math.min(1, Math.abs(r));
  const tw = Math.sin(Math.PI * (u - Math.floor(u)));
  
  return {
    m: M(
      T(r * E.w * num(Grey0TemplateParameters.sideSpread), tw * num(Grey0TemplateParameters.turnLift) * E.h * 0.25, 0),
      RX(num(Grey0TemplateParameters.axisTilt) + tw * num(Grey0TemplateParameters.lean) * 0.35),
      T(0, 0, -apo),
      RY(a),
      T(0, 0, apo)
    ),
    o: Math.max(0, Math.min(1, (Math.cos(a) + num(Grey0TemplateParameters.reach, 0.05)) * 6)),
    s: 1 + num(Grey0TemplateParameters.pop) * (1 - k),
    b: 1 - num(Grey0TemplateParameters.sideShade) * k * 0.6,
    blur: num(Grey0TemplateParameters.sideBlur) * k,
  };
}

/** Portal - fly through images one after another. */
export function portalLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const u = stepU(E.p, E.n, E.hold, E.ez);
  const r = wrap(i - u + 1, E.n) - 1;
  const c = r * num(Grey0TemplateParameters.curl);
  
  const o = r < 0 
    ? Math.max(0, Math.min(1, 1 + r * num(Grey0TemplateParameters.exitFade, 1.6)))
    : Math.max(0, Math.min(1, 1 - (r - num(Grey0TemplateParameters.queue, 2.2)) / 1.2));
  
  return {
    x: r * num(Grey0TemplateParameters.drift) * E.w * 0.5 + Math.sin(c) * r * 0.35,
    y: (1 - Math.cos(c)) * r * 0.35,
    z: -r * num(Grey0TemplateParameters.depth, 1.8),
    rz: r * num(Grey0TemplateParameters.twist),
    ry: r < 0 ? -r * num(Grey0TemplateParameters.exitTurn) : 0,
    s: r < 0 ? 1 - r * num(Grey0TemplateParameters.exitGrow) : 1,
    o,
    blur: Math.max(0, Math.min(1, Math.abs(r) * 0.45 * num(Grey0TemplateParameters.depthBlur, 1))),
    b: r < 0 ? 1 : 1 - Math.min(0.5, r * 0.15) * num(Grey0TemplateParameters.depthDim, 1),
  };
}

/** Ring - tilted ring of curved cards. */
export function ringLayout2(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const R = Math.max(0.8, E.n * E.w * (1 + (num(Grey0TemplateParameters.gap, 0.1))) / TAU) * num(Grey0TemplateParameters.radius, 1);
  const a = i / E.n * TAU + E.p * TAU * Math.round(num(Grey0TemplateParameters.laps, 1));
  const c = Math.cos(a);
  const face = String(Grey0TemplateParameters.face || 'out');
  const wob = num(Grey0TemplateParameters.wob) * Math.sin(a * 2) * E.h;
  
  return {
    x: R * Math.sin(a),
    z: R * c * num(Grey0TemplateParameters.squash, 1),
    y: wob,
    ry: face === 'cam' ? 0 : face === 'in' ? a + Math.PI : a,
    bend: face === 'cam' ? 0 : (face === 'in' ? -num(Grey0TemplateParameters.curl, 1) : num(Grey0TemplateParameters.curl, 1)) / R,
    b: 1 - num(Grey0TemplateParameters.dim) * (1 - c) / 2,
    o: 1 - num(Grey0TemplateParameters.fadeBack) * (1 - c) / 2,
    s: 1 + num(Grey0TemplateParameters.pop) * Math.pow(Math.max(0, c), 4),
  };
}

/** Double Ring - two rings turning against each other. */
export function doubleRingLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const half = Math.ceil(E.n / 2);
  const ring = i % 2;
  const k = Math.floor(i / 2);
  const R = 1.5 * num(Grey0TemplateParameters.radius, 1);
  const sg = ring ? -1 : 1;
  const face = String(Grey0TemplateParameters.face || 'out');
  
  const a = (k + ring * num(Grey0TemplateParameters.offs, 0)) / half * TAU + Math.round(ring ? num(Grey0TemplateParameters.botTurns, -1) : num(Grey0TemplateParameters.topTurns, 1)) * E.p * TAU;
  const c = Math.cos(a);
  const [x, y, z] = tiltPt(R * Math.sin(a), 0, R * c * num(Grey0TemplateParameters.squash, 1), sg * num(Grey0TemplateParameters.lean, 0), 0);
  
  return {
    x, z,
    y: y + sg * E.h * num(Grey0TemplateParameters.sep, 0.62),
    rx: sg * num(Grey0TemplateParameters.lean, 0),
    ry: face === 'cam' ? 0 : face === 'in' ? a + Math.PI : a,
    bend: face === 'cam' ? 0 : (face === 'in' ? -num(Grey0TemplateParameters.curl, 1) : num(Grey0TemplateParameters.curl, 1)) / R,
    b: 1 - num(Grey0TemplateParameters.dim) * (1 - c) / 2,
  };
}

/** Helix - spiral staircase of images. */
export function helixLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const n = E.n;
  const cl = Math.round(num(Grey0TemplateParameters.climb, 0));
  const j = cl ? wrap(i + E.p * n * cl, n) : i;
  const f = (j - (n - 1) / 2) / Math.max(1, n - 1);
  const R = 1.25 * num(Grey0TemplateParameters.radius, 1) * (1 + num(Grey0TemplateParameters.taper, 0) * f * 1.5);
  const a = j * num(Grey0TemplateParameters.turns, 0.55) + E.p * TAU * Math.round(num(Grey0TemplateParameters.laps, 1));
  const y = (j - (n - 1) / 2) * num(Grey0TemplateParameters.pitch, 0.16);
  const c = Math.cos(a);
  
  return {
    x: R * Math.sin(a),
    z: R * c * num(Grey0TemplateParameters.squash, 1),
    y,
    ry: a,
    bend: num(Grey0TemplateParameters.curl, 1) / R,
    b: 1 - num(Grey0TemplateParameters.dim, 0.5) + num(Grey0TemplateParameters.dim, 0.5) * Math.max(0, c),
    o: (cl ? wrapFade(j - n / 2, n) : 1) * (1 - num(Grey0TemplateParameters.fadeBack) * Math.max(0, Math.min(1, -c))),
    s: 1 + num(Grey0TemplateParameters.pop) * Math.pow(Math.max(0, c), 4),
  };
}

/** Sphere - images tiled over a turning globe. */
export function sphereLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const R = 1.35 * num(Grey0TemplateParameters.radius, 1) * (1 + num(Grey0TemplateParameters.breathe, 0) * Math.sin(E.p * TAU * 2));
  const y = 1 - 2 * (i + 0.5) / E.n;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const ph = i * 2.39996 + E.p * TAU * Math.round(num(Grey0TemplateParameters.laps, 1)) * (num(Grey0TemplateParameters.counter, 0) && y < 0 ? -1 : 1);
  const [X, Y, Z] = tiltPt(Math.sin(ph) * r * R, y * R * num(Grey0TemplateParameters.flat, 1), Math.cos(ph) * r * R, num(Grey0TemplateParameters.axis, 0.25), 0);
  const cam = String(Grey0TemplateParameters.face || 'out') === 'cam';
  const k = Math.max(0, Math.min(1, Z / R * 0.5 + 0.6));
  
  return {
    x: X,
    y: Y,
    z: Z - 0.4,
    ry: cam ? 0 : ph,
    rx: cam ? 0 : -Math.asin(Math.max(-1, Math.min(1, y))) + num(Grey0TemplateParameters.axis, 0.25) * Math.cos(ph),
    b: 1 - 0.6 * num(Grey0TemplateParameters.dim, 1) * (1 - k),
    o: 1 - num(Grey0TemplateParameters.fadeBack) * (1 - k),
    s: 1 + num(Grey0TemplateParameters.pop) * Math.pow(k, 4),
  };
}

/** Ribbon Loop - twisted loop of cards. */
export function ribbonLoopLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const R = 0.62 * num(Grey0TemplateParameters.radius, 1);
  const th = (i / E.n + E.p * Math.round(num(Grey0TemplateParameters.laps, 1))) * TAU;
  const L = Math.round(num(Grey0TemplateParameters.lobes, 2));
  const sn = Math.sin(th);
  
  return {
    x: R * Math.cos(th) * num(Grey0TemplateParameters.wide, 0.95),
    y: Math.sin(th * L) * 0.32 * num(Grey0TemplateParameters.twist, 0.7),
    z: R * sn * num(Grey0TemplateParameters.deep, 0.7),
    ry: -th + Math.PI / 2,
    rz: sn * num(Grey0TemplateParameters.bank, 0.55) * num(Grey0TemplateParameters.twist, 0.7),
    rx: Math.cos(th * L) * 0.25 * num(Grey0TemplateParameters.twist, 0.7),
    bend: num(Grey0TemplateParameters.curl, 0),
    b: 1 - num(Grey0TemplateParameters.dim) * (1 - sn) / 2,
    s: 1 + num(Grey0TemplateParameters.pop) * Math.pow(Math.max(0, sn), 4),
  };
}

/** Tunnel - fly down a tunnel lined with images. */
export function tunnelLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const per = Math.round(num(Grey0TemplateParameters.per, 8));
  const rings = Math.max(1, Math.floor(E.n / per));
  const ring = Math.floor(i / per) % rings;
  const k = i % per;
  const t = wrap(ring / rings + E.p, 1);
  const a = k / per * TAU + ring * num(Grey0TemplateParameters.twistT, 0.4) + E.p * TAU * Math.round(num(Grey0TemplateParameters.roll, 0));
  const R = 1.35 * num(Grey0TemplateParameters.radius, 1);
  const q = 1 - t;
  const x = Math.cos(a) * R * E.asp * 0.85 * num(Grey0TemplateParameters.oval, 1) + num(Grey0TemplateParameters.snake, 0) * q * q * 3 * Math.sin(E.p * TAU);
  const y = Math.sin(a) * R;
  const z = -num(Grey0TemplateParameters.len, 12) + t * (num(Grey0TemplateParameters.len, 12) + 2.2);
  const o = Math.max(0, Math.min(1, t * 4)) * Math.max(0, Math.min(1, (1 - t) * 6)) * (1 - num(Grey0TemplateParameters.fog) * q);
  const b = 1 - num(Grey0TemplateParameters.dim) * q;
  
  if (String(Grey0TemplateParameters.face || 'cam') === 'wall') {
    return { m: M(T(x, y, z), RZ(a + Math.PI / 2), RX(-Math.PI / 2)), o, b };
  }
  return { x, y, z, rz: a + Math.PI / 2, o, b };
}

/** Wheel - images arranged like clock hours. */
export function wheelLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const R = 0.7 * num(Grey0TemplateParameters.radius, 1) * (1 + num(Grey0TemplateParameters.pulse) * Math.sin(E.p * TAU * 2));
  const a = i / E.n * TAU + E.p * TAU * Math.round(num(Grey0TemplateParameters.laps, 1));
  const c = Math.cos(a);
  const upright = str(Grey0TemplateParameters.upright, 'radial') === 'upright';

  return {
    m: M(RX(num(Grey0TemplateParameters.tilt, 0.35)), RY(num(Grey0TemplateParameters.yaw)), RZ(a), T(0, R, 0), RZ((upright ? -a : 0) + num(Grey0TemplateParameters.fan)), RX(num(Grey0TemplateParameters.lean))),
    s: 1 + num(Grey0TemplateParameters.pop) * Math.pow(Math.max(0, c), 4),
    b: 1 - num(Grey0TemplateParameters.dim) * (1 - c) / 2,
  };
}

/** Saturn - hero with orbiting ring. */
export function saturnLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  if (i === 0) {
    return { s: num(Grey0TemplateParameters.hero, 2.6), ry: Math.sin(E.p * TAU) * 0.15 * num(Grey0TemplateParameters.sway, 1), zBias: 0 };
  }
  const a = (i - 1) / (E.n - 1) * TAU + E.p * TAU * Math.round(num(Grey0TemplateParameters.laps, 1));
  const R = 1.7 * num(Grey0TemplateParameters.radius, 1);
  const [x, y, z] = tiltPt(Math.sin(a) * R * num(Grey0TemplateParameters.oval, 1), 0, Math.cos(a) * R, num(Grey0TemplateParameters.tilt, 0.42), 0);
  const face = String(Grey0TemplateParameters.face || 'cam') === 'out';
  
  return {
    x, y: y + num(Grey0TemplateParameters.rise, 0), z,
    ry: face ? a : 0,
    s: num(Grey0TemplateParameters.moon, 1),
    b: 1 - num(Grey0TemplateParameters.dim, 0.3) + num(Grey0TemplateParameters.dim, 0.3) * Math.max(0, Math.cos(a)),
  };
}

/** Elastic Scroll - row that stretches and bows. */
export function elasticLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const n = E.n;
  const r0 = rel(i, stepU(E.p, n, E.hold, E.ez), E.m);
  const pd = E.p - Math.max(-3, Math.min(3, r0)) * num(Grey0TemplateParameters.lag, 0.0035) * num(Grey0TemplateParameters.elastic, 1);
  const r = rel(i, stepU(pd, n, E.hold, E.ez), E.m);
  const v = Math.max(0, Math.min(1, stepSpeed(pd, n, E.hold, E.ez) * (1 - E.hold) / 5 * num(Grey0TemplateParameters.elastic, 1)));
  
  return {
    x: r * E.w * (1 + num(Grey0TemplateParameters.gap, 0.12)),
    y: -v * num(Grey0TemplateParameters.dip, 0),
    z: -v * num(Grey0TemplateParameters.sink, 0.7),
    ry: -v * num(Grey0TemplateParameters.swing, 0.25),
    bend: v * num(Grey0TemplateParameters.bow, 2.4),
    s: 1 - v * num(Grey0TemplateParameters.squeeze, 0.1),
    blur: v * num(Grey0TemplateParameters.soft, 0),
    b: 1 - Math.min(1, v) * num(Grey0TemplateParameters.dim, 0),
    o: wrapFade(r, E.m),
  };
}

/** Paper Roll - columns running like paper over rollers. */
export function paperRollLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const cols = Math.round(num(Grey0TemplateParameters.cols, 3));
  const m = Math.ceil(E.n / cols);
  const col = i % cols;
  const row = Math.floor(i / cols);
  const dr = String(Grey0TemplateParameters.colDir || 'same') === 'alt' && col % 2 ? -1 : 1;
  const L = m * E.h * (1 + num(Grey0TemplateParameters.gap, 0.08));
  const R = Math.max(0.001, Math.min(num(Grey0TemplateParameters.roll, 0.3), L / TAU));
  const Y = (L - TAU * R) / 4;
  let s = wrap(row / m + col * num(Grey0TemplateParameters.offR, 0) / m + E.p * Math.round(num(Grey0TemplateParameters.laps, 1)) * dr, 1) * L;
  let y, z, th, rl = 0;
  
  if (s < 2 * Y) { y = -Y + s; z = 0; th = 0; }
  else if ((s -= 2 * Y) < Math.PI * R) { th = s / R; y = Y + R * Math.sin(th); z = -R + R * Math.cos(th); rl = 1; }
  else if ((s -= Math.PI * R) < 2 * Y) { y = Y - s; z = -2 * R; th = Math.PI; }
  else { s -= 2 * Y; th = Math.PI + s / R; y = -Y + R * Math.sin(th); z = -R + R * Math.cos(th); rl = 1; }
  
  const c = Math.cos(th);
  return {
    x: (col - (cols - 1) / 2) * E.w * (1 + num(Grey0TemplateParameters.gap, 0.08) * num(Grey0TemplateParameters.colSp, 2.5)),
    y, z,
    rx: -th,
    bendY: rl * num(Grey0TemplateParameters.curl, 0) / R,
    b: 1 - num(Grey0TemplateParameters.dim, 0.4) + num(Grey0TemplateParameters.dim, 0.4) * Math.max(0, c),
    o: 1 - num(Grey0TemplateParameters.fadeBack) * Math.max(0, Math.min(1, -c)),
  };
}

/** Hero Strip - filmstrip of thumbnails growing into hero. */
export function heroStripLayout(i: number, Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): Grey0CardPose {
  const n = E.n;
  const u = stepU(E.p, n, E.hold, E.ez);
  const k = Math.floor(u);
  const f = u - k;
  const cur = wrap(k, n);
  const nxt = wrap(k + 1, n);
  const e = i === cur ? 1 - f : i === nxt ? f : 0;
  const ts = num(Grey0TemplateParameters.thumb, 0.21);
  const top = String(Grey0TemplateParameters.stripPos || 'bottom') === 'top';
  const se = Math.sin(e * Math.PI);
  
  const tx = (i - (n - 1) / 2) * E.w * ts * (1 + num(Grey0TemplateParameters.gap, 0.15));
  const ty = top ? 0.96 - E.h * ts / 2 : -0.96 + E.h * ts / 2;
  
  return {
    x: lerp(tx, 0, e),
    y: lerp(ty, top ? -num(Grey0TemplateParameters.heroY, 0.14) : num(Grey0TemplateParameters.heroY, 0.14), e) + se * num(Grey0TemplateParameters.hop, 0),
    s: lerp(ts, num(Grey0TemplateParameters.heroSz, 1), e),
    z: se * num(Grey0TemplateParameters.arc, 0.2),
    ry: se * num(Grey0TemplateParameters.turn, 0),
    b: lerp(num(Grey0TemplateParameters.thumbB, 1), 1, e),
    zBias: i === nxt ? 6 : e * 5,
  };
}

/** Ring fill. */
export function ringFill(_P: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { m: number; count: number } {
  return { m: 1, count: E.n };
}

/** Double Ring fill. */
export function doubleRingFill(_P: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { m: number; count: number } {
  return { m: 1, count: E.n };
}

/** Helix fill. */
export function helixFill(_P: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { m: number; count: number } {
  return { m: 1, count: E.n };
}

/** Sphere fill. */
export function sphereFill(_P: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { m: number; count: number } {
  return { m: 1, count: E.n };
}

/** Ribbon Loop fill. */
export function ribbonLoopFill(_P: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { m: number; count: number } {
  return { m: 1, count: E.n };
}

/** Tunnel fill. */
export function tunnelFill(_P: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { m: number; count: number } {
  return { m: 1, count: E.n };
}

/** Wheel fill. */
export function wheelFill(_P: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { m: number; count: number } {
  return { m: 1, count: E.n };
}

/** Saturn fill. */
export function saturnFill(_P: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { m: number; count: number } {
  return { m: 1, count: E.n };
}

/** Elastic fill. */
export function elasticFill(Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { m: number; count: number } {
  return stripFill(E, E.vx, E.w * (1 + num(Grey0TemplateParameters.gap)));
}

/** Paper Roll fill. */
export function paperRollFill(Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { m: number; count: number } {
  const cols = Math.round(num(Grey0TemplateParameters.cols, 3));
  const m = Math.ceil(E.n / cols);
  return { m, count: m * cols };
}

/** Hero Strip fill. */
export function heroStripFill(Grey0TemplateParameters: Grey0TemplateParameters, E: Grey0TemplateEnvironment): { m: number; count: number } {
  return stripFill(E, E.vx, E.w * num(Grey0TemplateParameters.thumb, 0.21) * (1 + num(Grey0TemplateParameters.gap, 0.15)));
}

// Helper function
function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}



