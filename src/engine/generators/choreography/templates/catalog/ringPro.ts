import { TAU, clamp01, smoother, wrap } from '../../engine/math';
import { ab, rel, lerp, M, T, RX, RY, RZ } from '../kit';
import { cine, speedRamp, expoOut, expoIn, expoInOut, spring, wobble } from '../c3fx';
import type { Grey0Template } from '../types';
import { E, G, LIT, nP, params, range, seg, whole } from './proHelpers';

const PI = Math.PI;
const MBLUR = range('mblur', 'Motion blur', 0, 2, 1);
const MBLUR_HINT = range('mblur', 'Motion blur', 0, 2, 1, 0.01, {
  hint: 'shutter blur on fast moves; holds stay sharp',
});
const GLINT = range('glint', 'Glint', 0, 1, 0.6, 0.01, {
  hint: 'a sweep of light across each photo as it lands',
});
const WHOLE = { hint: 'whole turns, so it stays seamless' };

const prog = (p: number, a: number, d: number) => clamp01((p - a) / Math.max(1e-4, d));
const bump = (q: number) => Math.sin(PI * clamp01(q));
const springTo = (q: number, z = 0.5, w = 1.4) =>
  q <= 0 ? 0 : spring(Math.min(1, q) * 1.6, z, w);
const glint = (Grey0TemplateParameters: any, q: number) =>
  q <= 0 || q >= 1 ? {} : { glare: (Grey0TemplateParameters.glint ?? 0.6) * bump(q), glareP: lerp(-0.7, 1.7, q) };
const fitZ = (e: any) => (e.asp < 1.25 ? Math.pow(1.25 / e.asp, 0.8) : 1);
const camK = (e: any, hw: number) => Math.max(1, hw / e.asp) / fitZ(e);
const AW = (e: any) => Math.max(1, e.asp / 1.25);

// ---- Infinity ----
const INF_SH = 0.15;
const infHold = (Grey0TemplateParameters: any) => 0.3 + 0.35 * Grey0TemplateParameters.linger;
const infBeat = (e: any) => {
  const c = e.p * e.n + INF_SH;
  return c - Math.floor(c);
};
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
function infJump(Grey0TemplateParameters: any, n: number) {
  let m = Math.max(1, Math.round(Grey0TemplateParameters.jump));
  while (m > 1 && gcd(m, n) !== 1) m--;
  return m;
}
function infMove(q: number) {
  if (q <= 0) return 0;
  if (q >= 1) return 1;
  const s2 = (v: number) => Math.pow(Math.sin(PI * clamp01(v)), 2);
  return (
    smoother(0, 1, speedRamp((q - 0.06) / 0.72, 0.86)) +
    0.04 * s2((q - 0.62) / 0.38) -
    0.035 * s2(q / 0.2)
  );
}

// ---- Ring Lift ----
const rlCrane = (p: number) =>
  p < 0.63
    ? expoInOut(prog(p, 0.37, 0.19)) * 0.6 + smoother(0.37, 0.56, p) * 0.4
    : 1 - (expoInOut(prog(p, 0.7, 0.2)) * 0.6 + smoother(0.7, 0.9, p) * 0.4);
const rlHoldPush = (p: number) => {
  const s = wrap(p - 0.9, 1);
  return s < 0.45 ? smoother(0, 0.2, s) * (1 - smoother(0.2, 0.45, s)) : 0;
};
const rlSlots = (n: number) => {
  const s = Math.max(1, Math.round(n / 4));
  return [s, s, 2 * n - 3 * s, s];
};
function ringR(Grey0TemplateParameters: any, e: any) {
  return Math.max(2.2, e.n * e.w * (1 + Grey0TemplateParameters.ringGap) / TAU);
}

// ---- Tilted Orbit & Orbit Lanes ----
const landOS = (q: number, os: number) => {
  const c = clamp01(q);
  return smoother(0, 1, c) + os * Math.sin(PI * smoother(0.45, 1, c)) * (1 - c) * 2.2;
};
const squash = (t: number, amt: number) =>
  t <= 0 || t >= 1 ? 1 : 1 - amt * Math.exp(-4.5 * t) * Math.sin(3 * PI * t);
const FR = (e: any): [number, number] => {
  const fit = e.asp < 1.25 ? Math.pow(1.25 / e.asp, 0.8) : 1;
  return [fit * e.asp, fit];
};
const heroAsp = (e: any) => (e.asp < 0.9 ? 0.7 : 0.8);
const heroS = (e: any, A: number, k = 0.8) => {
  const [fx, fy] = FR(e);
  return Math.min(k * 2 * fy, 0.9 * 2 * fx / A) / e.h;
};

function toBeat(Grey0TemplateParameters: any, e: any) {
  const c = e.p * e.n;
  const k = Math.floor(c);
  const f = c - k;
  const h1 = 0.1 + 0.16 * Grey0TemplateParameters.heroHold;
  const q = clamp01((f - h1) / (1 - h1));
  const up = landOS((q - 0.27) / 0.15, 0.07 * Grey0TemplateParameters.settleT);
  const dn = smoother(0.7, 0.9, q);
  return { k, f, h1, q, w: up * (1 - dn) };
}

const OL = [
  { n: 3, r: 0.52, sp: 1.55, s: 0.26 },
  { n: 4, r: 0.74, sp: 1.08, s: 0.22 },
  { n: 5, r: 0.96, sp: 0.74, s: 0.19 },
];
const OL_N = OL.reduce((s, l) => s + l.n, 0);
function olBeat(Grey0TemplateParameters: any, e: any) {
  const c = e.p * e.n;
  const k = Math.floor(c);
  const f = c - k;
  const h1 = 0.1 + 0.16 * Grey0TemplateParameters.heroHold;
  return { k, f, h1, q: clamp01((f - h1) / (1 - h1)) };
}

// ---- Orbit Gallery ----
const ogTurn = (q: number, ant: number, os: number) => {
  const c = clamp01(q);
  return (
    expoInOut(clamp01((c - 0.1) / 0.62)) -
    ant * 0.05 * bump(c / 0.16) * (c < 0.16 ? 1 : 0) +
    os * 0.05 * Math.sin(PI * clamp01((c - 0.62) / 0.38)) * (c > 0.62 ? 1 : 0)
  );
};

function ogBeat(Grey0TemplateParameters: any, e: any) {
  const c = e.p * e.n;
  const k = Math.floor(c);
  const f = c - k;
  const h1 = 0.12 + 0.18 * Grey0TemplateParameters.heroHold;
  const out = 1 - expoInOut(clamp01((f - h1) / 0.16));
  const t = clamp01((f - 0.78) / 0.2);
  const outN = t <= 0 ? 0 : expoOut(t) + 0.06 * Math.sin(PI * clamp01((t - 0.35) / 0.65)) * (1 - t);
  const tier = Math.min(smoother(h1 + 0.04, h1 + 0.24, f), 1 - smoother(0.7, 0.86, f));
  return { k, f, q: clamp01((f - h1 - 0.13) / (0.73 - h1 - 0.13)), out, outN, tier };
}

export const GREY0_RING_PRO_TEMPLATES: Grey0Template[] = [
  cine({
    id: 'infinity',
    name: 'Infinity',
    cat: 'ring',
    isNew: true,
    pro: true,
    n: 10,
    aspect: 0.8,
    frame: '5:4',
    cardH: 0.6,
    step: true,
    perCard: 2.2,
    fov: 30,
    desc: 'Photos whip round a figure-eight in 3D, banking through the turns, and set a new hero down big at the front crossing.',
    style: LIT,
    params: params([
      G('Layout'),
      range('loopW', 'Width', 0.7, 1.3, 1, 0.01, { unit: '×' }),
      range('loopH', 'Loop height', 0.3, 1.4, 0.95),
      range('depthZ', 'Depth', 0.3, 1.5, 1, 0.01, { unit: '×' }),
      range('heroGrow', 'Hero size', 0, 1.5, 1.1),
      range('openFront', 'Space at the front', 0, 0.9, 0.55, 0.01, {
        hint: 'spreads the photos apart near the hero',
      }),
      G('Motion'),
      whole('jump', 'Places per move', 1, 4, 3),
      range('linger', 'Hero hold', 0, 1, 0.35),
      range('bank', 'Bank', 0, 1, 0.6),
      range('turn', 'Face the centre', 0, 1, 0.5),
      G('Look'),
      range('creep', 'Camera push-in', 0, 1, 0.5),
      GLINT,
      MBLUR_HINT,
    ]),
    camera: (Grey0TemplateParameters, env) => {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const H = infHold(p);
      const f = infBeat(e);
      const q = clamp01((f - H) / (1 - H));
      const back = bump(Math.pow(q, 0.8));
      const push = smoother(0, H, f) * (1 - smoother(H, Math.min(1, H + 0.15), f));
      const d = e.D * camK(e, 1.25) * (1 + 0.16 * back - 0.05 * p.creep * push);
      const a = 0.1 * Math.sin(TAU * e.p);
      return {
        eye: [
          d * Math.sin(a) + 0.006 * wobble(e.p, 0.2, 3),
          0.14 + 0.06 * Math.cos(TAU * e.p) + 0.005 * wobble(e.p, 0.6, 2),
          d * Math.cos(a),
        ],
        target: [0, 0, 0],
      };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const m = infJump(p, n);
      const H = infHold(p);
      const c = e.p * n + INF_SH;
      const k = Math.floor(c);
      const f = c - k;
      const q = clamp01((f - H) / (1 - H));
      const U = (k + infMove(q)) * m;
      const tau = (TAU * (U - i)) / n;
      const t = tau + p.openFront * Math.sin(tau);
      const A = 0.98 * p.loopW * Math.pow(AW(e), 0.6);
      const B = p.loopH * Math.max(1, Math.pow(1 / e.asp, 0.7));
      const Zc = 0.85 * p.depthZ;
      const x = A * Math.sin(t);
      const y = B * Math.sin(t) * Math.cos(t);
      const z = Zc * Math.cos(t);
      const dx = A * Math.cos(t);
      const dy = B * Math.cos(2 * t);
      const front = Math.pow(Math.max(0, Math.cos(t)), 4);
      const spd = Math.abs(infMove(clamp01(q + 0.01)) - infMove(q)) / 0.01;
      const rz =
        p.bank * (0.45 + 0.25 * Math.min(1, spd)) * Math.atan((dy * dx) / (dx * dx + 0.18)) * (1 - front);
      const ry = -p.turn * 0.5 * Math.sin(t) * (1 - front);
      const hero = ab(rel(i, U, n)) < 0.5 && q === 0 ? glint(p, f / Math.max(0.1, H * 0.8)) : {};
      return { x, y, z, rz, ry, s: 1 + p.heroGrow * front, zBias: z + front, ...hero };
    },
  }),

  cine({
    id: 'ring-lift',
    name: 'Ring Lift',
    cat: 'ring',
    isNew: true,
    pro: true,
    n: 12,
    aspect: 0.8,
    frame: '5:4',
    cardH: 1.42,
    dur: 15,
    fov: 30,
    desc: 'A giant upright wheel of photos whips from hero to hero, lays down flat into a turning ring, and rises again.',
    style: LIT,
    params: params([
      G('Layout'),
      range('ringGap', 'Gap', 0, 0.5, 0.12),
      range('craneH', 'Crane height', 0.7, 1.4, 0.85),
      range('floorView', 'View of the flat ring', 0.9, 1.45, 1.25),
      G('Motion'),
      range('riseWave', 'Rise wave', 0, 1, 0.6),
      range('settle', 'Settle', 0, 1, 0.5),
      range('flatRamp', 'Slow turn', 0, 1, 0.7, 0.01, {
        hint: 'how close to a stop the flat ring comes mid-turn',
      }),
      G('Look'),
      range('creep', 'Camera push-in', 0, 1, 0.5),
      GLINT,
      MBLUR_HINT,
    ]),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const ph = e.p;
      const R = ringR(p, e);
      const fz = fitZ(e);
      const w = rlCrane(ph);
      const dH = (Math.max(e.h / (2 * 0.78), e.w / (2 * 0.86 * e.asp)) * e.D) / fz;
      const dF = (((R + e.h * 0.6) / 0.86) * Math.max(1, 1 / e.asp) * e.D) / fz * p.craneH;
      const push = 1 - 0.05 * p.creep * rlHoldPush(ph);
      const el = lerp(0.06, p.floorView, w);
      const d = lerp(dH * push, dF, Math.pow(w, 1.3));
      const ty = lerp(0, -R, smoother(0, 1, w));
      const az = 0.08 * Math.sin(TAU * ph) * (1 - w * 0.5);
      const hw = 0.006 * (1 + w);
      const wx = hw * wobble(ph, 0.3, 2);
      const wy = hw * wobble(ph, 0.7, 3);
      return {
        eye: [d * Math.cos(el) * Math.sin(az) + wx, ty + d * Math.sin(el) + wy, d * Math.cos(el) * Math.cos(az)],
        target: [wx * 0.5, ty, 0],
      };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const ph = e.p;
      const R = ringR(p, e);
      const D = TAU / n;
      const sl = rlSlots(n);
      const z = 0.35 + 0.5 * (1 - p.settle);
      const spin =
        D *
        (sl[0] * springTo(prog(ph, 0.1, 0.1), z, 1.3) +
          sl[1] * springTo(prog(ph, 0.26, 0.1), z, 1.3) +
          sl[2] * smoother(0, 1, speedRamp(prog(ph, 0.555, 0.17), lerp(0.3, 0.9, p.flatRamp))) +
          sl[3] * springTo(prog(ph, 0.75, 0.17), 0.5, 1.1));
      const a = wrap(i * D + spin + PI, TAU) - PI;
      const da = ab(a) / PI;
      const wv = p.riseWave * 0.07;
      const up =
        ph < 0.6
          ? 1 - smoother(0, 1, prog(ph, 0.37 + wv * (1 - da), 0.12))
          : springTo(prog(ph, 0.71 + wv * (1 - da), 0.15), 0.6, 1.1);
      const m = M(T(0, -R, 0), RX((-PI / 2) * (1 - up)), RZ(-a), T(0, R, 0));
      let hero: Record<string, any> = {};
      if (ab(a) < D * 0.5) {
        const g = [0.115, 0.275, 0.87].map(t0 => prog(ph, t0, 0.12)).find(val => val > 0 && val < 1);
        if (g !== undefined) hero = glint(p, g);
      }
      return { m, zBias: up > 0.5 ? -da : 0, ...hero };
    },
  }),

  cine({
    id: 'tilted-orbit',
    name: 'Tilted Orbit',
    cat: 'ring',
    isNew: true,
    pro: true,
    n: 10,
    aspect: 0.8,
    frame: '5:4',
    cardH: 1,
    step: true,
    perCard: 3.6,
    fov: 30,
    desc: 'A hero deals out into a dial of upright photos that tips back into a whipping orbit and lands the next photo as the new hero.',
    style: LIT,
    params: params([
      G('Layout'),
      range('orbitR', 'Ring size', 0.8, 1.15, 1, 0.01, { unit: '×' }),
      range('ringS', 'Photo size', 0.8, 1.2, 1, 0.01, { unit: '×' }),
      range('orbitTilt', 'Orbit tilt', 0.8, 1.4, 1.18),
      range('nearPop', 'Near scale', 0, 1, 0.5),
      seg('turnDir', 'Turn', { cw: 'Clockwise', ccw: 'Counter-clockwise' }, 'cw'),
      G('Motion'),
      whole('laps', 'Laps', 0, 2, 1, WHOLE),
      range('rampT', 'Speed ramp', 0, 1, 0.7, 0.01, {
        hint: 'how close the orbit comes to stopping halfway',
      }),
      range('settleT', 'Tip settle', 0, 1, 0.5),
      range('lean', 'Lean into turn', 0, 1, 0.5),
      range('stagger', 'Stagger', 0, 1, 0.5),
      range('heroHold', 'Hero hold', 0, 1, 0.5),
      G('Look'),
      range('creep', 'Camera push-in', 0, 1, 0.5),
      range('depthShade', 'Depth shade', 0, 1, 0.5),
      range('depthBlur', 'Depth blur', 0, 1, 0.35),
      range('glareS', 'Landing glare', 0, 1, 0.6),
      MBLUR,
    ]),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const { f, h1, q, w } = toBeat(p, e);
      const push = f < h1 ? smoother(0, 1, f / h1) : 1 - smoother(0, 0.16, q);
      const d = e.D * (1 - 0.06 * p.creep * push);
      const arc = 0.22 * w * Math.sin(PI * clamp01((q - 0.3) / 0.5) - PI / 2);
      return {
        eye: [arc + 0.006 * wobble(e.p, 0.2, 3), 0.3 * w + 0.005 * wobble(e.p, 0.6, 2), d],
        target: [0, 0.14 * w, 0],
      };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      if (n < 2) return {};
      const { k, f, h1, q, w } = toBeat(p, e);
      const [fx, fy] = FR(e);
      const A = heroAsp(e);
      const sg = p.turnDir === 'ccw' ? 1 : -1;
      const s0 = wrap(i - k, n);
      const Hs = heroS(e, A);
      const U = Math.min(fy, fx * 1.05);
      const Rc = 0.6 * U * p.orbitR;
      const Ryc = Rc * (e.asp < 1 ? Math.min(1.55, Math.pow(fy / fx, 0.75)) : 1);
      const Rxo = Math.min(0.98 * fx, 1.25 * U) * p.orbitR;
      const Rzo = 1.05 * U * p.orbitR * (e.asp < 1 ? 1.3 : 1);
      const tilt = p.orbitTilt * (e.asp < 1 ? 0.82 : 1);
      const sr = (0.46 * U) / e.h * p.ringS;
      const L = Math.round(p.laps);
      const th = (u: number) =>
        -sg * TAU * (L + 1 / n) * speedRamp(smoother(0, 1, clamp01((u - 0.2) / 0.66)), 0.85 * p.rampT);
      const Th = th(q);
      const om = (th(q + 0.005) - th(q - 0.005)) / 0.01;
      const dial = (s: number) => {
        const d = wrap(s, n);
        return d > n / 2 ? d - n : d;
      };
      const ring = (a: number, r: number): [number, number, number] => {
        const xl = lerp(Rc, Rxo, w) * r * Math.cos(a);
        const yl = lerp(Ryc, Rzo, w) * r * Math.sin(a);
        const tau = w * tilt;
        return [xl, yl * Math.cos(tau) + 0.3 * w * fy, -yl * Math.sin(tau)];
      };
      const st = 0.008 + 0.02 * p.stagger;
      const ds = dial(s0);
      const tO = clamp01((q - Math.abs(ds) * st) / 0.19);
      const rO = expoOut(tO);
      const sweep = smoother(0, 1, clamp01((tO - 0.08) / 0.8)) * 0.55 + expoOut(tO) * 0.45;
      const d1 = Math.abs(dial(s0 - 1));
      const tC = clamp01((q - 0.7 - (n / 2 - d1) * st * 0.8) / 0.17);
      const rC = 1 - smoother(0, 1, tC) * 0.3 - expoIn(tC) * 0.7;
      const r = Math.min(rO, Math.max(0, rC));
      const aR = -PI / 2 + (sg * TAU * ds) / n + Th;
      const aa = q < 0.3 ? lerp(-PI / 2 + Th, aR, sweep) : aR;
      let [x, y, z] = ring(aa, r);
      const front = Math.pow(Math.max(0, -Math.sin(aa)), 6) * w;
      const far = clamp01((1 - z / Rzo) / 2) * w;
      let s = sr * (1 + p.nearPop * front);
      let zB = z * 2;
      let glare = 0;
      let glareP = 0;
      let rz = -clamp01(Math.abs(om) / 25) * Math.sign(om) * p.lean * 0.2 * r + 0.05 * w * Math.cos(aa) * r;
      z -= (0.06 + 0.012 * Math.abs(ds)) * (1 - r);
      if (s0 === 0 && q < 0.3) {
        const ex = expoInOut(clamp01(q / 0.17));
        const sq = 1 - 0.03 * bump((f - h1 + 0.06) / 0.07) * (f < h1 + 0.01 ? 1 : 0);
        const P1 = ring(-PI / 2 + Th, 1);
        x = lerp(0, P1[0], ex);
        y = lerp(0, P1[1], ex);
        z = lerp(0, P1[2], ex);
        s = lerp(Hs, sr, ex) * sq;
        zB = 6;
        rz *= ex;
        if (f < h1) {
          const g = clamp01((f / h1) * 1.25);
          glare = p.glareS * bump(g);
          glareP = lerp(-0.6, 1.8, g);
        }
      }
      if (wrap(s0 - 1, n) === 0 && q > 0.5) {
        const ex = expoInOut(clamp01((q - 0.74) / 0.19));
        const P1 = ring(-PI / 2 + Th, Math.max(r, rO));
        const sl = squash((q - 0.93) / 0.07, 0.03);
        x = lerp(P1[0], 0, ex);
        y = lerp(P1[1], 0, ex);
        z = lerp(P1[2], 0, ex);
        s = lerp(sr * (1 + p.nearPop * front), Hs, ex) * sl;
        zB = lerp(zB, 6, ex);
        rz *= 1 - ex;
        return {
          x,
          y,
          z,
          rz,
          s,
          aspect: A,
          zBias: zB,
          b: 1 - p.depthShade * 0.5 * far * (1 - ex),
          blur: p.depthBlur * far * far * 0.5 * (1 - ex),
        };
      }
      return {
        x,
        y,
        z,
        rz,
        s,
        aspect: A,
        zBias: zB,
        b: 1 - p.depthShade * 0.5 * far,
        blur: p.depthBlur * far * far * 0.5,
        glare,
        glareP,
      };
    },
  }),

  cine({
    id: 'orbit-lanes',
    name: 'Orbit Lanes',
    cat: 'ring',
    isNew: true,
    pro: true,
    n: 10,
    aspect: 1,
    frame: '5:4',
    cardH: 1,
    step: true,
    perCard: 3.4,
    fov: 30,
    desc: 'A round glass-edged hero spins planets of photos out onto three tilted lanes, lines them up, and flips to a new photo.',
    style: {
      ...LIT,
      card: { radius: 0.5 },
      cardGlass: { on: true, width: 0.3, refraction: 0.8, dispersion: 0.9 },
    },
    params: params([
      G('Layout'),
      range('laneSpread', 'Lane spacing', 0.8, 1.15, 1, 0.01, { unit: '×' }),
      range('laneTilt', 'Lane tilt', 0.15, 0.7, 0.32),
      range('sunS', 'Sun size', 0.7, 1.2, 1, 0.01, { unit: '×' }),
      range('planetS', 'Planet size', 0.7, 1.3, 1, 0.01, { unit: '×' }),
      G('Motion'),
      range('orbitSpin', 'Orbit travel', 0.3, 1.2, 0.75),
      range('lineUp', 'Line-up slow-down', 0, 1, 0.75),
      range('spiralL', 'Spiral in/out', 0, 1, 0.6),
      range('flipOS', 'Flip overshoot', 0, 1, 0.5),
      range('stagger', 'Stagger', 0, 1, 0.5),
      range('heroHold', 'Hero hold', 0, 1, 0.5),
      G('Look'),
      range('creep', 'Camera push-in', 0, 1, 0.5),
      range('depthShade', 'Depth shade', 0, 1, 0.4),
      range('depthBlur', 'Depth blur', 0, 1, 0.3),
      range('glareS', 'Landing glare', 0, 1, 0.6),
      MBLUR,
    ]),
    fill: () => ({ count: 1 + OL_N }),
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const { f, h1, q } = olBeat(p, e);
      const open = smoother(0, 0.2, q) * (1 - smoother(0.74, 0.92, q));
      const push = f < h1 ? smoother(0, 1, f / h1) : 1 - smoother(0, 0.16, q);
      const lu = Math.pow(bump((q - 0.3) / 0.4), 2) * open;
      const d = e.D * (1 - 0.06 * p.creep * push - 0.04 * lu);
      const sway = 0.3 * open * Math.sin(PI * clamp01((q - 0.15) / 0.75) - PI / 2);
      return {
        eye: [sway + 0.006 * wobble(e.p, 0.3, 3), 0.22 * open + 0.005 * wobble(e.p, 0.8, 2), d],
        target: [0, 0, 0],
      };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const { k, f, h1, q } = olBeat(p, e);
      const [fx, fy] = FR(e);
      const n = e.n;
      const Hs = heroS(e, 1, 0.82) * Math.pow(p.sunS, 0.3);
      const Ss = (Math.min(0.44 * 2 * fy, 0.5 * 2 * fx) / e.h) * p.sunS;
      const U = Math.min(fx, fy * 1.25);
      if (i === 0) {
        const out = expoInOut(clamp01(q / 0.2));
        const back = expoInOut(clamp01((q - 0.74) / 0.18));
        const sq = 1 - 0.03 * bump((f - h1 + 0.06) / 0.07) * (f < h1 + 0.01 ? 1 : 0);
        const fl = landOS((q - 0.78) / 0.16, 0.09 * p.flipOS);
        const th = PI * fl;
        const after = th > PI / 2;
        const ry = after ? th - PI : th;
        const s =
          lerp(lerp(Hs, Ss, out), Hs, back) *
          sq *
          (1 + 0.025 * Math.sin(PI * clamp01((q - 0.9) / 0.1)) * (q < 1 ? 1 : 0));
        let glare = 0;
        let glareP = 0;
        if (f < h1) {
          const g = clamp01((f / h1) * 1.25);
          glare = p.glareS * bump(g);
          glareP = lerp(-0.6, 1.8, g);
        }
        return {
          m: M(T(0, 0, 0.02 * back * (1 - back)), RY(ry)),
          s,
          img: wrap(k + (after ? 1 : 0), n),
          zBias: 1,
          glare,
          glareP,
        };
      }
      let j = i - 1;
      let l = 0;
      while (l < OL.length - 1 && j >= OL[l].n) {
        j -= OL[l].n;
        l++;
      }
      const Ln = OL[l];
      const idx = i - 1;
      const st = ((0.004 + 0.008 * p.stagger) * 11) / Math.max(1, OL_N - 1);
      const port = e.asp < 1;
      const tl = p.laneTilt * (port ? 1.9 : 1);
      const rx = Ln.r * fx * 0.98 * p.laneSpread;
      const rz = Ln.r * U * (port ? 1.5 : 1.05) * p.laneSpread;
      const phi = TAU * p.orbitSpin * (speedRamp(smoother(0, 1, q), 0.92 * p.lineUp) - 0.5) * 2;
      const tO = clamp01((q - 0.03 - idx * st) / 0.22);
      const tC = clamp01((q - 0.64 - (OL_N - 1 - idx) * st) / 0.2);
      const r = Math.min(expoOut(tO), 1 - smoother(0, 1, tC) * 0.35 - expoIn(tC) * 0.65);
      const a = (TAU * j) / Ln.n + Ln.sp * phi - (p.spiralL * 2.2 * (1 - r) * (l + 1)) / 3;
      const zl = rz * r * Math.cos(a);
      const x = rx * r * Math.sin(a);
      const y = -zl * Math.sin(tl) + 0.1 * fy * r;
      const z = zl * Math.cos(tl) - 0.05 * (1 - r);
      const nearQ = Math.pow(Math.max(0, Math.cos(a)), 2);
      const far = clamp01((1 - Math.cos(a)) / 2) * r;
      const s = ((Ln.s * U) / e.h) * p.planetS * (1 + 0.25 * nearQ) * lerp(0.45, 1, r);
      return {
        x,
        y,
        z,
        s,
        o: smoother(0, 0.08, r),
        rz: -a * 0.5,
        img: wrap(k + 1 + (idx % Math.max(1, n - 1)), n),
        zBias: z * 2,
        b: 1 - p.depthShade * 0.5 * far,
        blur: p.depthBlur * far * far * 0.5,
      };
    },
  }),

  cine({
    id: 'orbit-gallery',
    name: 'Orbit Gallery',
    cat: 'ring',
    isNew: true,
    pro: true,
    n: 9,
    aspect: 0.8,
    frame: '5:4',
    cardH: 1.14,
    step: true,
    perCard: 3.2,
    fov: 40,
    desc: 'Inside a round gallery: three tiers of curved photos whip-pan in opposite directions and each new photo steps off the wall to face you.',
    style: LIT,
    params: params([
      G('Layout'),
      range('ringG', 'Room size', 0.85, 1.25, 1, 0.01, { unit: '×' }),
      range('curveG', 'Wall curve', 0, 1.5, 1),
      range('gapG', 'Gap', 0.04, 0.4, 0.12),
      range('tierS', 'Tier photo size', 0.4, 0.75, 0.58),
      range('tierGap', 'Tier gap', 0.02, 0.3, 0.08),
      G('Motion'),
      range('stepOut', 'Step out', 0, 1, 0.75),
      range('windUp', 'Wind-up', 0, 1, 0.6),
      range('settleG', 'Overshoot', 0, 1, 0.55),
      whole('tierTurn', 'Tier whip', 1, 3, 2, {
        hint: 'how many photos the outer tiers pass per step',
      }),
      range('heroHold', 'Hero hold', 0, 1, 0.5),
      G('Look'),
      range('pullG', 'Camera pull-back', 0, 1, 0.6),
      range('dimG', 'Dim others', 0, 0.6, 0.3),
      range('sideBlurG', 'Side blur', 0, 1, 0.25),
      range('glareS', 'Arrival glare', 0, 1, 0.55),
      MBLUR,
    ]),
    fill: (Grey0TemplateParameters, env) => {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const R = 2.3 * p.ringG;
      const wt = e.w * p.tierS * (e.asp < 0.9 ? 0.7 / 0.8 : 1);
      const m = Math.min(26, Math.floor(TAU / ((wt * (1 + p.gapG)) / R)));
      return { tierM: m, count: e.n + 2 * m };
    },
    camera(Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const { q, out, outN } = ogBeat(p, e);
      const back = p.pullG * 0.55 * (1 - Math.min(1, Math.max(out, outN)));
      const tx = 0.03 * (ogTurn(q, p.windUp, 0) - ogTurn(q - 0.12, p.windUp, 0));
      return {
        eye: [0.004 * wobble(e.p, 0.3, 3), 0.004 * wobble(e.p, 0.7, 2), back],
        target: [-tx, 0, back - 0.3],
      };
    },
    layout(i, Grey0TemplateParameters, env) {
      const p = nP(Grey0TemplateParameters);
      const e = E(env);
      const n = e.n;
      const R = 2.3 * p.ringG;
      const A = e.asp < 0.9 ? 0.7 : 0.8;
      const { k, f, q, out, outN, tier } = ogBeat(p, e);
      if (i >= n) {
        const m = e.tierM;
        const j = (i - n) % m;
        const up = i - n < m ? 1 : -1;
        const st = TAU / m;
        const turn = (up * (k + ogTurn(q, p.windUp, p.settleG)) * TAU * Math.round(p.tierTurn)) / n;
        const a = st * j + turn + (up > 0 ? st / 2 : 0);
        const ca = Math.cos(a);
        const y0 = up * (e.h / 2 + p.tierGap + (e.h * p.tierS) / 2);
        const y = y0 + up * e.h * 1.2 * (1 - expoOut(tier));
        const o = smoother(-0.05, 0.3, ca) * smoother(0, 0.25, tier);
        if (o < 0.01) return { o: 0 };
        return {
          m: M(T(R * Math.sin(a), y, -R * ca), RY(-a)),
          s: p.tierS,
          aspect: A,
          bend: -p.curveG / R,
          o,
          img: wrap(j * 2 + (up > 0 ? 0 : 5), n),
          b: 1 - p.dimG * 0.6 - 0.25 * (1 - ca),
          blur: p.sideBlurG * (1 - ca) * 0.6,
        };
      }
      const u = k + ogTurn(q, p.windUp, p.settleG);
      const stepA = Math.min(TAU / n, (e.w * (A / 0.8) * (1 + p.gapG)) / R);
      const rIdx = wrap(i - u + n / 2, n) - n / 2;
      const a = stepA * rIdx;
      const ca = Math.cos(a);
      const me = wrap(i - k, n) === 0 ? out : wrap(i - k - 1, n) === 0 ? outN : 0;
      const so = me * p.stepOut;
      const r = R - so * R * 0.3;
      let glare = 0;
      let glareP = 0;
      if (wrap(i - k, n) === 0 && f < 0.3) {
        const t = clamp01(f / 0.3);
        glare = p.glareS * bump(t);
        glareP = lerp(-0.6, 1.8, t);
      }
      return {
        m: M(T(r * Math.sin(a), 0, -r * ca), RY(-a * (1 - me))),
        aspect: A,
        bend: (-p.curveG / R) * (1 - me),
        o: smoother(-0.1, 0.25, ca),
        b: 1 - p.dimG * Math.max(0, Math.max(out, outN) - me) - 0.25 * (1 - ca),
        blur: p.sideBlurG * (1 - ca) * 0.5 * (1 - me),
        zBias: me * 0.5,
        glare,
        glareP,
      };
    },
  }),
];



