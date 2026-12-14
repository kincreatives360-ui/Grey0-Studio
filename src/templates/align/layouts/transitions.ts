import type { CardPose, Env, P } from '../types';
import {
  rel, stepU, stepSpeed, wrapFade, stripFill, laneFill,
  M, T, RX, RY, RZ, ab, sgn, lerp, num, str, TAU, wrap, tiltPt,
} from '../kit';
import { clamp01 } from './shared';
export function slidePushLayout(i: number, P: P, E: Env): CardPose {
  const u = stepU(E.p, E.n, E.hold, E.ez);
  const r = rel(i, u, E.m);
  const v = stepSpeed(E.p, E.n, E.hold, E.ez);
  const k = Math.min(1, ab(r));
  const tw = Math.sin(Math.PI * (u - Math.floor(u)));
  
  const L: CardPose = {
    x: r * E.w * (1 + num(P.gap)),
    y: num(P.hop) * tw * E.h * 0.15,
    z: -num(P.sideZ) * k,
    ry: -sgn(r) * num(P.sideTurn) * k,
    rz: num(P.pushTilt) * tw * 0.15,
    s: 1 - num(P.shrink) * k,
    o: wrapFade(r, E.m),
    blur: Math.min(1, v * 0.08) * num(P.sideBlur, 0.6) + num(P.restBlur) * k,
    b: 1 - num(P.sideShade) * k,
  };
  
  if (num(P.stretch)) {
    L.w = E.w * (1 + num(P.stretch) * tw * 0.3);
    L.h = E.h * (1 - num(P.stretch) * tw * 0.08);
  }
  
  return L;
}

/** Slide Push fill. */
export function slidePushFill(P: P, E: Env): { m: number; count: number } {
  return stripFill(E, E.vx, E.w * (1 + num(P.gap, 0.08)));
}

/** Cube Turn - 4 faces. */
export function cubeTurnLayout(i: number, P: P, E: Env): CardPose {
  const u = stepU(E.p, 4, E.hold, E.ez);
  const a = (i - u) * TAU / 4;
  const vx = str(P.axis) === 'x';
  const hw = (vx ? E.h : E.w) / 2 * num(P.pivot, 1);
  const c = Math.cos(a);
  const tw = Math.sin(Math.PI * (u - Math.floor(u)));
  
  return {
    m: M(
      T(0, 0, -hw - num(P.push) * tw * 0.6),
      vx ? RY(num(P.tumble) * tw * 0.4) : RX(num(P.tumble) * tw * 0.4),
      vx ? RX(-a) : RY(a),
      T(0, 0, hw)
    ),
    o: c > -0.05 ? 1 : 0,
    b: 1 - num(P.sideShade, 0.45) + num(P.sideShade, 0.45) * Math.max(0, c),
    blur: num(P.sideBlur) * (1 - c) * 0.5,
  };
}

/** Cube Turn camera. */
export function cubeTurnCamera(P: P, E: Env): { eye: [number, number, number]; target: [number, number, number] } {
  return { eye: [0, num(P.camH, 0.55), E.D * num(P.camDist, 1.05)], target: [0, 0, 0] };
}

/** Card Flip - fold flip. */
export function cardFlipLayout(i: number, P: P, E: Env): CardPose {
  const u = stepU(E.p, E.n, E.hold, E.ez);
  const k = Math.floor(u);
  const t = u - k;
  // Card INDICES, not relative offsets: `rel()` returns a distance like -0.6, which
  // never equals an integer card index, so the flip showed one card at best.
  const cur = ((k % E.n) + E.n) % E.n;
  const nxt = (((k + 1) % E.n) + E.n) % E.n;
  const sp = 1 + 2 * Math.round(num(P.extraSpins));
  
  let ang = 0, o = 0;
  if (i === cur) { ang = t * Math.PI * sp; o = t < 0.5 ? 1 : 0; }
  else if (i === nxt) { ang = t * Math.PI * sp - Math.PI; o = t >= 0.5 ? 1 : 0; }
  
  const w = Math.sin(t * Math.PI);
  
  return {
    m: M(
      T(num(P.sway) * w * E.w * 0.4, num(P.toss) * w * E.h * 0.3, w * num(P.lift, 0.45)),
      RZ(num(P.axisAngle)),
      str(P.axis) === 'x' ? RX(-ang) : RY(ang),
      RZ(-num(P.axisAngle))
    ),
    o,
    s: 1 - num(P.shrink) * w * 0.35,
    b: 1 - num(P.turnShade) * ab(Math.sin(ang)) * 0.6,
    blur: num(P.turnBlur) * w,
  };
}

/** Rise Up - next image rises. */
export function riseUpLayout(i: number, P: P, E: Env): CardPose {
  const u = stepU(E.p, E.n, E.hold, E.ez);
  const r = wrap(i - u + 1, E.n) - 1;
  const d: any = { above: [0, 1], left: [-1, 0], right: [1, 0] }[str(P.from, 'below')] || [0, -1];
  const dx = d[0], dy = d[1];
  
  if (r > 0) {
    return {
      x: dx * r * num(P.entryDist, 2.4),
      y: dy * r * num(P.entryDist, 2.4),
      rx: -dy * r * num(P.entryTilt, 0.9),
      ry: dx * r * num(P.entryTilt, 0.9),
      z: -r * 0.4,
      s: 1 - num(P.entryShrink, 0.1) * r,
      o: r < 1 ? 1 : 0,
      blur: r * num(P.entryBlur, 0.5),
    };
  }
  
  return {
    x: dx * r * num(P.exitDrift, 0.6),
    y: dy * r * num(P.exitDrift, 0.6),
    z: r * num(P.exitDepth, 1.1),
    rx: -dy * r * num(P.exitTilt, 0.25),
    ry: dx * r * num(P.exitTilt, 0.25),
    o: clamp01(1 + r * 1.3),
    blur: -r * num(P.exitBlur, 0.6),
    b: 1 + r * num(P.exitDim, 0.3),
  };
}

/** Swap - front card swings out. */
export function swapLayout(i: number, P: P, E: Env): CardPose {
  const n = E.n;
  const u = stepU(E.p, n, E.hold, E.ez);
  const r = wrap(i - u, n);
  
  const slot = (rr: number) => ({
    x: rr * E.w * 0.09 * num(P.spread, 1),
    y: rr * E.h * 0.035 * num(P.spread, 1),
    z: -rr * num(P.deckDepth, 0.22),
    s: 1 - rr * num(P.shrink, 0.05),
    b: 1 - rr * num(P.deckShade, 0.1),
    rz: rr * num(P.fanAngle) * 0.06,
    blur: rr * num(P.deckBlur) * 0.15,
  });
  
  if (r > n - 1) {
    const q = n - r;
    const s0 = slot(0);
    const s1 = slot(n - 1);
    const w = Math.sin(q * Math.PI);
    return {
      x: lerp(s0.x, s1.x, q) - w * E.w * num(P.swingX, 0.95),
      y: lerp(s0.y, s1.y, q) + w * E.h * 0.5 * num(P.swingLift),
      z: lerp(s0.z, s1.z, q),
      s: lerp(s0.s, s1.s, q),
      rz: lerp(s0.rz, s1.rz, q) - w * num(P.swingTurn, 0.18),
      ry: w * num(P.swingYaw),
      b: lerp(1, s1.b, q),
      blur: lerp(s0.blur, s1.blur, q),
      zBias: q < 0.5 ? 2 : 0,
    };
  }
  
  return { ...slot(r), o: r < 4.5 ? 1 : clamp01(5.5 - r) };
}

/** Zoom Blur - rush toward camera. */
export function zoomBlurLayout(i: number, P: P, E: Env): CardPose {
  const u = stepU(E.p, E.n, E.hold, E.ez);
  const r = wrap(i - u + 1, E.n) - 1;
  
  if (r <= 0) {
    return {
      s: 1 - r * num(P.exitZoom, 0.7),
      z: -r * num(P.exitPush),
      rz: -r * num(P.exitTwist),
      o: clamp01(1 + r * num(P.exitFade, 1.4)),
      blur: clamp01(-r * num(P.exitBlur, 1.2)),
      zBias: 1,
    };
  }
  
  return {
    s: 1 - r * num(P.entryZoom, 0.3),
    rz: r * num(P.entryTwist),
    o: clamp01(1 - r * num(P.entryFade, 1.2)),
    blur: clamp01(r * num(P.entryBlur, 1)),
  };
}

/** Slider - classic stepped. */
export function sliderLayout(i: number, P: P, E: Env): CardPose {
  const u = stepU(E.p, E.n, E.hold, E.ez);
  const r = rel(i, u, E.m);
  const k = Math.min(1, ab(r));
  const ac = Math.min(ab(r), 3);
  
  return {
    x: r * E.w * (1 + num(P.gap)) * (1 - (1 - num(P.sideScale, 0.82)) * 0.5),
    y: num(P.lift) * E.h * 0.12 * (1 - k) - num(P.slideArc) * E.h * 0.12 * ac * ac,
    z: -num(P.sideZ) * k,
    ry: -sgn(r) * num(P.sideTurn) * k,
    rz: -sgn(r) * num(P.sideRoll) * 0.15 * k + Math.atan(-num(P.slideArc) * 0.25 * Math.max(-3, Math.min(3, r))),
    s: lerp(1, num(P.sideScale, 0.82), k) * (1 + num(P.pop) * (1 - k)),
    o: wrapFade(r, E.m),
    blur: k * num(P.sideBlur, 0.25),
    b: 1 - num(P.sideShade, 0.15) * k,
  };
}

/** Slider fill. */
export function sliderFill(P: P, E: Env): { m: number; count: number } {
  return stripFill(E, E.vx, E.w * (1 + num(P.gap)) * (1 - (1 - num(P.sideScale, 0.82)) * 0.5));
}

/** Arc Wheel - rolling along rim. */
export function arcWheelLayout(i: number, P: P, E: Env): CardPose {
  const R = 3.2 * num(P.radius, 1.2);
  const step = E.w * (1 + num(P.gap)) / R;
  const r = rel(i, E.p * E.n, E.n);
  const a = r * step;
  const f = Math.min(1, ab(a) / 1.2);
  
  const y = R * Math.cos(a) - R + num(P.rimY, 0.35) + num(P.bob) * E.h * 0.12 * Math.sin(TAU * (2 * E.p + i * 0.37));
  
  return {
    m: M(RX(-num(P.tiltBack)), T(R * Math.sin(a), y, 0), RZ(-a * (1 - num(P.upright)))),
    s: 1 + num(P.crest) * Math.max(0, 1 - ab(a) / step),
    o: clamp01((num(P.visArc, 1.9) - ab(a)) * 3) * wrapFade(r, E.n),
    b: 1 - num(P.sideShade) * f,
    blur: num(P.sideBlur) * f,
  };
}

/** Sidestack - deck fanned in depth. */
export function sidestackLayout(i: number, P: P, E: Env): CardPose {
  const n = E.n;
  const u = stepU(E.p, n, E.hold, E.ez);
  const r = rel(i, u, n);
  
  if (r > n - 1) {
    const q = n - r;
    return {
      x: -E.w * num(P.deckX, 0.5) - q * E.w * num(P.exitDist, 1.1),
      z: q * num(P.exitNear, 0.6),
      ry: -num(P.deckAngle, 0.55) - q * num(P.exitTurn, 0.4),
      o: 1 - q,
      zBias: 3,
    };
  }
  
  const o = r > n - 2 ? clamp01((n - 1 - r) * 2) : 1;
  
  return {
    x: -E.w * num(P.deckX, 0.5) + r * E.w * 0.34 * num(P.spread, 1),
    y: r * E.h * 0.1 * num(P.deckRise),
    z: -r * num(P.deckDepth, 0.45),
    ry: -num(P.deckAngle, 0.55),
    o: o * clamp01(5.5 - r),
    b: 1 - r * num(P.deckShade, 0.1),
    blur: r * num(P.deckBlur) * 0.15,
  };
}

/** Elevator - slanted columns. */
