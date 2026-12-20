import type { ProjectState, FrameDescriptor, PostDesc } from '../state/types';
import { byId } from '../templates/registry';
import { defaults } from '../templates/params';
import type { Env } from '../templates/types';
import { clipInfo, durationRef, numOr } from './timing';
import { faceFor, mediaPicker } from '../media/mediaSource';
import { buildCamera, computeViewExtents } from './camera';
import { deterministicRnd } from './random';
import { mat4, TAU, D2R, wrap, clamp01, ease, hexToRgb } from './math';
import { animationCardOrder, animationCardPhase, animationEase, animationPhaseAt } from './animation';
import { composeDistributionPose, distributionCardCount } from './composition';
import {
  groupMatrix,
  bendFor,
  animOrder,
  applyAnimIn,
  applyTilt,
  applyShape,
  applySpin,
  applyWave,
  applyDisplacement,
} from './layout';
import { bgDesc } from './media';
import { buildFlare } from './flare';

export type { FrameDescriptor };

/** Texture sizes we snap to, so a card does not rebuild its textures on every tiny size change. */
const RES_STEPS = [256, 384, 512, 768, 1024, 1536, 2048];
function quantRes(px: number): number {
  for (const r of RES_STEPS) if (px <= r) return r;
  return RES_STEPS[RES_STEPS.length - 1];
}

/**
 * The template's own defaults underneath the project's values, with the template's
 * fixed `mods` on top. A new project starts with `params: {}`, so without this every
 * param a template reads was undefined. The card count is left to `template.n`.
 */
function resolveParams(
  template: ReturnType<typeof byId>,
  params: ProjectState['params'],
): ProjectState['params'] {
  const base = defaults(template);
  delete base.count;
  return { ...base, ...params, ...(template.mods ?? {}) };
}

/** Build a frame descriptor from project state and time. */
export function buildFrame(
  state: ProjectState,
  clipTime: number,
  width: number,
  height: number,
  opts: { rate?: number; thumb?: boolean; resBoost?: number } = {}
): FrameDescriptor {
  const template = byId(state.templateId);
  const P = resolveParams(template, state.params);
  const style = state.style;

  const desc: FrameDescriptor = {
    W: width,
    H: height,
    bg: null,
    camera: null as any,
    cards: [],
    shadow: null,
    flare: null,
    post: null as any,
  };

  // Get clip info for seamless looping
  const clip = clipInfo(state);
  const rate = opts.rate ?? clip.rate;

  // T is clip time; motion runs at seamless-loop rate on top of template speed
  const Tc = clipTime;
  const T = clipTime * rate;
  const T2 = T * numOr(P.speed, 1);

  // Handle flare templates with the proper glass hand-off effect
  if (template.kind === 'flare') {
    return buildFlare(state, template, P, clipTime, width, height, style, rate);
  }

  // Card count
  const n = template.fixedN ? template.n : Math.max(1, Math.round(numOr(P.count, template.n) || template.n));

  // Loop phase
  const animation = state.animation;
  const direction = (animation.direction === 'reverse') !== (String(P.dir) === '-1') ? 'reverse' : 'forward';
  let p = animationPhaseAt(T2, durationRef(template, P), { ...animation, direction }, n);
  if (animation.movement === 'random') P.animOrder = 'random';

  // Easing > Stepped: continuous templates can hold on each step
  if (!template.step && P.motion === 'stepped') {
    const k = Math.round(numOr(P.steps, n)) || n;
    const hold = numOr(P.hold, 0.5);
    const ez = ease[(P.ease as keyof typeof ease) || 'inOutQuint'] || ease.inOutQuint;
    const c = p * k;
    const f = c - Math.floor(c);
    p = wrap((Math.floor(c) + ez(clamp01((f - hold) / Math.max(1e-3, 1 - hold)))) / k, 1);
  }

  // Background
  desc.bg = bgDesc(style, p);

  // Camera
  const aspect = width / height;
  const layoutAspect = frameAspect(template.frame, aspect);
  const cameraState = { ...state, params: P };
  const baseCamera = buildCamera(cameraState, template, aspect, p);
  const baseExtents = computeViewExtents(baseCamera, P, layoutAspect, template);

  // Deterministic RNG
  const seed = state.media.seed || 1;
  const rnd = deterministicRnd(seed);

  // Shared environment for template camera and layout functions.
  const cardAspect = cardAspectForState(state, template);
  const h = (template.cardH || 0.8) * (numOr(P.size, 1) || 1);
  const w = h * cardAspect;
  const E: Env = {
    p,
    n,
    asp: layoutAspect,
    w,
    h,
    D: 1 / Math.tan(baseCamera.fov / 2),
    vx: baseExtents.vx,
    vy: baseExtents.vy,
    rnd,
    ez: (value: number) => animationEase(
      value,
      animation,
      ease[(P.ease as keyof typeof ease) || 'inOutQuint'] || ease.inOutQuint,
    ),
    hold: numOr(P.hold, 0.5),
    mb: n,
    m: n,
  };

  desc.camera = buildCamera(cameraState, template, aspect, p, E);
  const { vx, vy } = computeViewExtents(desc.camera, P, layoutAspect, template);
  E.D = 1 / Math.tan(desc.camera.fov / 2);
  E.vx = vx;
  E.vy = vy;

  // Group matrix (pose/transform/pan)
  const group = groupMatrix(P, p);
  const paddingScale = Math.max(0.3, 1 - Math.max(0, Math.min(0.35, state.composition.padding)) * 2);
  const padMatrix = mat4.scaling(paddingScale, paddingScale, 1);
  const G = group ? mat4.mul(padMatrix, group) : padMatrix;

  // Animation in order
  const anim = P.animIn ? animOrder(P, n, E) : null;

  // Which uploaded image or video each card shows
  const pick = mediaPicker(state.media);

  // Style shortcuts
  const sc = style.card;
  const sh = style.shade;
  const sd = style.shadow;
  const cg = style.cardGlass;

  // Focus distance for depth of field
  const focusDist = Math.hypot(
    desc.camera.eye[0] - desc.camera.target[0],
    desc.camera.eye[1] - desc.camera.target[1],
    desc.camera.eye[2] - desc.camera.target[2]
  ) + (style.blur.focus || 0);

  // Template may add extra cards via fill
  let N = n;
  if (template.fill) {
    const F = template.fill(P, E);
    Object.assign(E, F);
    N = Number(F.count) || n;
  }
  N = distributionCardCount(N, state.composition.distribution);
  E.m = N;

  // Build each card
  const randomOrder = animation.movement === 'random' ? animationCardOrder(n, 'random', state.media.seed || 1) : null;
  for (let i = 0; i < N; i++) {
    const layoutIndex = randomOrder ? randomOrder[i % n] : i;
    const cardEnv = animation.movement === 'cycle' || animation.movement === 'random'
      ? { ...E, p: animationCardPhase(p, layoutIndex, n, animation, state.media.seed || 1) }
      : E;
    const templatePose = template.layout(layoutIndex, P, cardEnv) || {};
    const L = composeDistributionPose(
      templatePose,
      i,
      N,
      state.composition.distribution,
      w,
      h,
    );
    const ai = L.aspect || cardAspect;
    const hi = L.h || h;
    const wi = L.w || hi * ai;

    // Card identity for media assignment
    const k = L.img ?? i % n;

    // Base transform from layout
    let M0 = L.m || mat4.model(
      L.x || 0, L.y || 0, L.z || 0,
      L.rx || 0, L.ry || 0, L.rz || 0,
      1, 1
    );

    let sc0 = L.s ?? 1;
    let o0 = (L.o ?? 1) * numOr(P.fade, 1);
    let blur0 = L.blur || 0;

    const px = M0[12];
    const py = M0[13];
    const pz = M0[14];

    // Displacement
    const disp = applyDisplacement(P, p, k, state.composition.displacement);

    // Wave
    const waveResult = applyWave(P, px, py, p);

    // Animation in
    let local: Float32Array | null = null;
    let ay = 0;
    let dz = 0;
    if (anim) {
      const animResult = applyAnimIn(P, k, Tc, n, E, o0, blur0, sc0);
      o0 = animResult.o0;
      blur0 = animResult.blur0;
      ay += animResult.ay;
      dz += animResult.dz;
      local = animResult.local;
      sc0 = animResult.sc0;
    }

    // Tilt
    const tilt = applyTilt(P, k, E, p);
    if (animation.tilt) {
      tilt.tx += Math.sin(TAU * (p + k / Math.max(1, n))) * 3;
      tilt.ty += Math.cos(TAU * (p + k / Math.max(1, n))) * 5;
    }

    // Shape
    const shape = applyShape(P, k, n, h);
    if (shape.sY || shape.sZ) {
      M0 = mat4.mul(M0, mat4.translation(0, shape.sY, shape.sZ));
    }

    // Spin
    const spin = applySpin(P, k, p);
    const tx = tilt.tx;
    const ty = tilt.ty + spin;
    const tz = tilt.tz;
    if (tx || ty || tz) {
      M0 = mat4.mul(M0, mat4.model(0, 0, 0, tx * D2R, ty * D2R, tz * D2R, 1, 1));
    }

    // Local transform (from animIn spin)
    if (local) M0 = mat4.mul(M0, local);

    // Scale
    if (sc0 !== 1) M0 = mat4.mul(M0, mat4.scaling(sc0, sc0, 1));

    // Wave tilt (pivots each card about its own centre)
    if (waveResult.wave) {
      M0 = mat4.mul(
        mat4.translation(px, py, pz),
        mat4.mul(waveResult.wave, mat4.mul(mat4.translation(-px, -py, -pz), M0))
      );
    }

    // Displacement offset
    dz += disp.dz + waveResult.dz;
    ay += disp.ay + waveResult.ay;
    if (dz || ay) M0 = mat4.mul(mat4.translation(0, ay, dz), M0);

    // Apply group matrix
    const m = G ? mat4.mul(G, M0) : M0;

    const cx = m[12];
    const cy = m[13];
    const cz = m[14];

    // Depth of field blur
    const dist = Math.hypot(
      desc.camera.eye[0] - cx,
      desc.camera.eye[1] - cy,
      desc.camera.eye[2] - cz
    );
    const dBlur = style.blur.on ? style.blur.depth * Math.abs(dist - focusDist) * 0.45 : 0;

    // Bend
    const bend = bendFor(P, L, p, k);

    // Glare phase
    const glareP = L.glareP ?? (wrap(p, 1) * 2.8 - 0.8);

    // Card descriptor - match CardDesc type from state/types.ts
    desc.cards.push({
      m,
      x: cx,
      y: cy,
      z: cz,
      rx: 0,
      ry: 0,
      rz: 0,
      sx: 1,
      sy: 1,
      w: wi,
      h: hi,
      bend: bend.bend,
      bendY: bend.bendY,
      zBias: L.zBias || 0,
      thick: numOr(P.thick, 0) * Math.min(wi, hi),
      edgeCol: hexToRgb(typeof P.edgeCol === 'string' && P.edgeCol ? P.edgeCol : '#ffffff'),
      face: faceFor(
        pick(k),
        k,
        ai,
        opts.thumb
          ? 192
          : quantRes((Math.max(wi, hi) * height) / 2 * (template.resBoost || 1.3) * (opts.resBoost || 1)),
      ),
      radius: sc.radius * Math.min(wi, hi),
      opacity: o0 * sc.opacity,
      blur: clamp01(blur0 + dBlur),
      shade: sh.on ? sh.amount : 0,
      border: sc.border,
      glare: ((L.glare || 0) + (sh.on && sh.sweep ? 0.35 : 0)) * (sh.on ? sh.glare : 0),
      glareP,
      backMix: sc.back === 'solid' ? 0 : 1,
      backCol: hexToRgb(sc.backColor),
      bright: (L.b ?? 1) * sc.brightness,
      tint: hexToRgb(sc.tint),
      tintA: sc.tintA,
      glassW: cg.on ? cg.width : 0,
      glassR: cg.refraction,
      glassD: cg.dispersion,
      crumple: L.crumple || 0,
      crSeed: L.crSeed ?? (k * 0.6180339 % 1),
      cloth: template.kind === 'cloth' ? numOr(P.cloth, 0.7) : 0,
      flutter: template.kind === 'cloth' ? numOr(P.flutter, 0.35) + numOr(P.breeze, 0.3) : 0,
      fabricPhase: p * Math.PI * 2 + k * 0.41,
      weave: template.kind === 'cloth' ? numOr(P.weave, 0.65) : 0,
      fabricSheen: template.kind === 'cloth' ? numOr(P.sheen, 0.55) : 0,
    });
  }

  // Shadow
  desc.shadow = {
    on: sd.on,
    alpha: sd.alpha,
    soft: sd.soft,
    offset: sd.offset,
    color: hexToRgb(sd.color),
  };

  // Post-processing
  desc.post = postDesc(style, p, Tc, opts.thumb ?? false);

  return desc;
}

/** Keep template composition in its design coordinate system as the output frame changes. */
function frameAspect(frame: string, fallback: number): number {
  const [width, height] = frame.split(':').map(Number);
  return width > 0 && height > 0 ? width / height : fallback;
}

/** Card aspect from state or template. */
function cardAspectForState(state: ProjectState, template: { aspect: number }): number {
  const a = state.style.card.aspect;
  if (!a || a === 'auto') return template.aspect;
  const [x, y] = a.split(':').map(Number);
  return x > 0 && y > 0 ? x / y : template.aspect;
}

/** Post-processing descriptor. */
export function postDesc(style: any, phase: number, T: number, thumb: boolean): PostDesc {
  const g = style.glass;
  const L = style.lens;
  const fx = style.fx;

  const edges = !g.on
    ? [0, 0, 0, 0]
    : g.mode === 'all'
      ? [g.amount, g.amount, g.amount, g.amount]
      : [g.top, g.bottom, g.left, g.right];

  const shape = L.shape === 'circle'
    ? [L.w, L.w, 1]
    : L.shape === 'square'
      ? [L.w, L.h, 0.35]
      : [L.w, L.h, 1];

  // Lens center with motion
  let lx = L.x;
  let ly = L.y;
  if (L.motion === 'drift') {
    lx += Math.sin(phase * TAU) * 0.12;
    ly += Math.cos(phase * TAU) * 0.06;
  }
  if (L.motion === 'sweep') lx = 0.5 + Math.sin(phase * TAU) * 0.3;
  if (L.motion === 'orbit') {
    lx = 0.5 + Math.cos(phase * TAU) * 0.22;
    ly = 0.5 + Math.sin(phase * TAU) * 0.18;
  }

  const bgC0 = style.bg.c[0];
  const bgTransparent = style.bg.transparent;

  return {
    labels: !thumb && (style.labels.on || style.title?.on || style.logo?.on),
    seed: Math.floor(T * 60) % 997,
    u: {
      uEdge: edges,
      uEW: g.width,
      uER: g.refraction,
      uED: g.dispersion,
      uES: g.soften,
      uEF: g.feather,
      uEH: g.highlight,
      uEB: g.bulge ?? 0.35,
      uEX: g.stretch ?? 0,
      uEdgeTint: bgTransparent ? [1, 1, 1] : hexToRgb(bgC0),
      uECurve: { i: ({ panel: 0, lens: 1, wave: 2 } as Record<string, number>)[g.curve] ?? 0 },
      uLensOn: L.on ? 1 : 0,
      uLensMode: L.mode === 'hole' ? 1 : 0,
      uLensC: [lx, 1 - ly],
      uLensS: [shape[0] / 2, shape[1] / 2],
      uLensR: shape[2],
      uLensRef: L.refraction,
      uLensFrost: L.frost,
      uLensDisp: L.dispersion,
      uLensBevel: L.bevel,
      uLensHi: L.highlight,
      uLensMag: L.magnify,
      uLensShadow: L.shadow,
      uLensTint: hexToRgb(L.tint),
      uLensTintA: L.tintA,
      uGrain: fx.grain,
      uVig: fx.vignette,
      uBloom: fx.bloom,
      uChroma: fx.chroma,
      uContrast: fx.contrast,
      uSat: fx.saturation,
      uExposure: fx.exposure,
      uEdgeBlur: style.blur.on ? style.blur.edge : 0,
    },
  };
}
