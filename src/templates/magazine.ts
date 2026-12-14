import type { Template } from '@/lib/types';
import { clamp, lerp } from '@/lib/motion';
import { variant } from './variant';

const BASE = 340;
const DEG = Math.PI / 180;

// ============================================================
//  WEBGL MAGAZINE — Interactive 3D Magazine & Book Animation
//  Faithful implementation of J0SUKE / Chakib Mazouni WebGL Magazine
//
//  · Precision spine hinging at center (x=0) with realistic paper
//    thickness Z-stacking offsets.
//  · Aerodynamic page curling and bowing during the turn arc:
//    sag = restCurve + curveAmount * sin(turn) * cos(turn).
//  · 3D spatial camera angles: isometric pitch/yaw, perspective depth,
//    and dynamic camera tracking.
//  · Double-sided sheets (recto & verso) with realistic paper shading
//    and backface occlusion.
// ============================================================

/** The stage reference width. Perspective constants live in this space. */
const REF_W = 1080;
/** Per-sheet z separation in stage px for stacking thickness. */
const SHEET_Z = 0.5;
/** Normalized light direction vector for realistic paper sheen. */
const LIGHT: [number, number, number] = [0.25 / 1.0, -0.4 / 1.0, 0.88 / 1.0];

type Schedule = { flip: number; stagger: number; closeStagger: number; closeAt: number; sheets: number };

/** Turn timings squeezed to fit whichever clip duration is active. */
function schedule(v: Record<string, any>, n: number, clip: number): Schedule {
  const isSpread = v.style === 'spread';
  const isFull = v.style === 'full' || v.style === 'unfold';
  const pause = !isSpread ? clamp(v.coverPause ?? 0.5, 0, clip * 0.9) : 0;
  const span = Math.max(0.5, clip - pause);
  const sheets = isFull ? n : (!isSpread ? Math.max(0, n - 1) : Math.max(0, n - 2));
  const rest = isFull ? Math.min(0.5, span * 0.07) : (!isSpread ? Math.min(1, span * 0.15) : 0);

  if (isFull) {
    const closeStagger = 0.14;
    const others = Math.max(0, sheets - 1);
    const flip = Math.max(0.1, Math.min(v.flipDuration ?? 2, (span - rest - others * closeStagger) / 2));
    const openEnd = Math.max(flip, span - rest - (others * closeStagger + flip));
    return {
      flip,
      stagger: others > 0 ? (openEnd - flip) / others : 0,
      closeStagger,
      closeAt: openEnd + rest,
      sheets,
    };
  }

  const usable = span - rest;
  const wanted = (Math.max(0, sheets - 1) * (v.stagger ?? 0.72) + (v.flipDuration ?? 2)) * 2;
  const squeeze = wanted > usable * 0.95 ? (usable * 0.95) / wanted : 1;
  const flip = (v.flipDuration ?? 2) * squeeze;
  const stagger = (v.stagger ?? 0.72) * squeeze;
  const openEnd = Math.max(0, sheets - 1) * stagger + flip;
  const dwell = Math.max(0.05 * span, span - openEnd * 2);
  return {
    flip,
    stagger,
    closeStagger: !isSpread ? 0.14 : stagger,
    closeAt: !isSpread ? openEnd + rest : openEnd + dwell * 0.4,
    sheets,
  };
}

/** How far sheet `i` has turned at clip time `t`, in degrees, 0 = shut right, 180 = open left. */
function sheetTurn(
  i: number, n: number, t: number, s: Schedule,
  v: Record<string, any>, ease: (x: number) => number,
): number {
  const isSpread = v.style === 'spread';
  const isFull = v.style === 'full' || v.style === 'unfold';

  let slot: number;
  if (!isSpread) {
    if (!isFull && i === n - 1) return 0;
    slot = i;
  } else {
    if (i === 0) return 180;        // already turned, resting left
    if (i === n - 1) return 0;      // never turns, resting right
    slot = i - 1;
  }

  const openAt = slot * s.stagger;
  const openEnd = openAt + s.flip;
  const shutAt = s.closeAt + (s.sheets - 1 - slot) * s.closeStagger;
  const shutEnd = shutAt + s.flip;

  if (t < openAt) return 0;
  if (t < openEnd) return ease(clamp((t - openAt) / Math.max(1e-4, s.flip), 0, 1)) * 180;
  if (t < shutAt) return 180;
  if (t < shutEnd) return 180 - ease(clamp((t - shutAt) / Math.max(1e-4, s.flip), 0, 1)) * 180;
  return 0;
}

/** Where sheet `i` sits in the stack, in reference px along z. */
function sheetStack(i: number, n: number, turn: number, cover: boolean): number {
  const lift = Math.sin(turn * DEG) * (n + 2) * SHEET_Z;
  if (cover) {
    if (i === n - 1) return -(n - 1) * SHEET_Z;
    return turn >= 90 ? -(n - 1 - i) * SHEET_Z + lift : -i * SHEET_Z + lift;
  }
  if (i === 0 || i === n - 1) return -(n - 1) * SHEET_Z;
  return turn >= 90 ? -(n - 1 - i) * SHEET_Z + lift : -(i - 1) * SHEET_Z + lift;
}

const magazine: Template = {
  meta: {
    id: 'magazine-01',
    name: 'Magazine 01',
    group: 'Magazine',
    engine: 'webgl',
    catalog3d: true,
    isNew: true,
    defaultEasing: { id: 'custom', bezier: [0.333, 0, 0.571, 1] },
    cardAspect: 3 / 4,
    repeatAssets: true,
  },

  controls: [
    { key: 'style',          label: 'Arrangement',   type: 'pills',  options: ['spread','cover','full','isometric'], default: 'spread', section: 'Layout', description: 'spread opens mid-book; cover starts shut; full turns covers; isometric gives 3D elevated view.' },
    { key: 'count',          label: 'Sheets',        type: 'slider', min: 3, max: 20, step: 1,      default: 6, section: 'Layout' },
    { key: 'pageSize',       label: 'Page Size',     type: 'slider', min: 10, max: 200, step: 1,    default: 90, unit: '%', section: 'Layout', description: 'Sheet height as a share of the frame.' },
    { key: 'curveAmount',    label: 'Turn Curve',    type: 'slider', min: 0, max: 40, step: 1,      default: 16, unit: '%', section: 'Layout', description: 'How far a sheet bows while it is turning.' },
    { key: 'restCurve',      label: 'Rest Curve',    type: 'slider', min: 0, max: 20, step: 1,      default: 4, unit: '%', section: 'Layout', description: 'The bow a sheet keeps when it is lying flat.' },
    { key: 'flipDuration',   label: 'Turn Time',     type: 'slider', min: 0.3, max: 8, step: 0.1,   default: 2, unit: 's', precision: 1, section: 'Motion', description: 'Seconds one sheet takes to go over.' },
    { key: 'stagger',        label: 'Stagger',       type: 'slider', min: 0, max: 3, step: 0.02,    default: 0.72, unit: 's', precision: 2, section: 'Motion', description: 'Gap between one sheet starting and the next.' },
    { key: 'coverPause',     label: 'Cover Pause',   type: 'slider', min: 0, max: 15, step: 0.1,    default: 0.5, unit: 's', precision: 1, section: 'Motion', visibleWhen: { key: 'style', not: 'spread' }, description: 'Beat the shut book holds before it opens.' },
    { key: 'perspective',    label: 'Perspective',   type: 'slider', min: 10, max: 300, step: 5,    default: 70, section: 'Depth', description: 'Lens: lower is wider and bends the turn harder.' },
    { key: 'distance',       label: 'Distance',      type: 'slider', min: -3000, max: 3000, step: 50, default: 2000, section: 'Depth', description: 'Dolly the book away from the lens.' },
    { key: 'tiltAngle',      label: 'Tilt Angle',    type: 'slider', min: -45, max: 45, step: 1,    default: 0, unit: '°', section: 'Depth', description: 'Pitch angle of the 3D magazine.' },
    { key: 'rollAngle',      label: 'Roll / Yaw',    type: 'slider', min: -45, max: 45, step: 1,    default: 0, unit: '°', section: 'Depth', description: 'Isometric angle showing page spine thickness.' },
    { key: 'lightIntensity', label: 'Light',         type: 'slider', min: 0, max: 200, step: 5,     default: 100, unit: '%', section: 'Finish' },
    { key: 'lightAmbient',   label: 'Ambient',       type: 'slider', min: 0, max: 100, step: 1,     default: 51, unit: '%', section: 'Finish', description: 'Floor under the shading, so a sheet edge-on never goes black.' },
    { key: 'offset',         label: 'Offset',        type: 'xypad',                                 default: { x: 0, y: 0 }, section: 'Layout' },
  ],

  // Two layers per sheet: the page you are reading and the one on its back.
  layerCount: (v) => 2 * clamp(Math.round(v.count ?? 6), 3, 20),

  transform: (frame, index, count, v, ctx) => {
    const p = pose(frame, index, v, ctx);
    return {
      x: p.x * p.project,
      y: p.y * p.project,
      scale: p.scale * p.project,
      rotation: 0,
      alpha: p.alpha,
      scaleX: Math.abs(Math.cos(p.turn * DEG)),
      dim: p.dim,
      depth: p.depth,
    };
  },

  transform3d: (frame, index, count, v, ctx) => {
    const p = pose(frame, index, v, ctx);
    return {
      x: p.x,
      y: p.y,
      z: p.z,
      rotationX: p.rotX,
      rotationY: p.rotY,
      rotationZ: p.rotZ,
      bend: p.bend,
      curl: p.curl,
      dim: p.dim,
      scale: p.scale,
      alpha: p.alpha,
    };
  },

  camera: (v, ctx) => {
    const k = ctx.width / REF_W;
    const lens = Math.max(1e-3, (1e5 / Math.max(10, v.perspective ?? 70)) * k);
    const dolly = Math.max(lens * 0.05, lens + (v.distance ?? 2000) * k);
    return {
      fov: (2 * Math.atan((ctx.height / 2) / lens)) / DEG,
      distance: dolly / lens,
    };
  },
};

type Ctx = {
  width: number; height: number; duration: number; totalFrames: number;
  cardAspect?: number; ease: (t: number) => number;
};

/**
 * One sheet-face's pose, shared by the 2D and 3D paths. Everything below is in
 * SECONDS, matching the reference authoring units.
 */
function pose(frame: number, index: number, v: Record<string, any>, ctx: Ctx) {
  const n = clamp(Math.round(v.count ?? 6), 3, 20);
  const sheet = Math.floor(index / 2);
  const isBack = index % 2 === 1;
  const isIsometric = v.style === 'isometric';
  const cover = v.style !== 'spread' || isIsometric;
  const full = v.style === 'full' || v.style === 'unfold' || isIsometric;

  const gone = (turn: number) =>
    ({ x: 0, y: 0, z: 0, rotX: 0, rotY: 0, rotZ: 0, bend: 0, curl: 0, dim: 0, scale: 0, project: 1, alpha: 0, depth: -1, turn });
  if (sheet >= n) return gone(0);

  const clip = Math.max(0.5, ctx.duration);
  const s = schedule(v, n, clip);
  const pause = cover ? clamp(v.coverPause ?? 0.5, 0, clip * 0.9) : 0;
  const t = Math.max(0, (frame / ctx.totalFrames) % 1 * clip - pause);

  const turn = sheetTurn(sheet, n, t, s, v, ctx.ease);
  const cos = Math.cos(turn * DEG);
  const facingFront = cos >= 0;

  // Each face only exists while it is the one pointing at the camera.
  if (facingFront === isBack) return gone(turn);
  if (Math.abs(cos) < (cover ? 0.004 : 0.02)) return gone(turn);

  const aspect = Math.max(0.05, ctx.cardAspect ?? 3 / 4);
  const pageH = ctx.height * Math.max(0.01, (v.pageSize ?? 90) / 100);
  const pageW = pageH * aspect;
  const k = ctx.width / REF_W;

  // Bow: rest curve while flat plus turn curve at the swing
  const openness = cover ? Math.min(1, sheetTurn(0, n, t, s, v, ctx.ease) / 20) : 1;
  const curveAmount = (v.curveAmount ?? 16) / 100;
  const restCurve = (v.restCurve ?? 4) / 100;
  const sag = (restCurve * openness + curveAmount * Math.sin(turn * DEG)) * cos;
  
  // Dynamic page edge curl during turn
  const curlK = Math.sin(turn * DEG) * 0.08 * (isBack ? -1 : 1);

  // Where the spine sits.
  const lens = Math.max(1e-3, (1e5 / Math.max(10, v.perspective ?? 70)) * k);
  const dolly = Math.max(lens * 0.05, lens + (v.distance ?? 2000) * k);
  let spine = 0;
  if (cover) {
    const shrink = dolly > 1 ? Math.min(1.2, lens / dolly) : 1;
    const first = sheetTurn(0, n, t, s, v, ctx.ease);
    const last = full ? sheetTurn(n - 1, n, t, s, v, ctx.ease) : 0;
    const openFrac = full
      ? Math.max(0, Math.cos(first * DEG)) + Math.min(0, Math.cos(last * DEG))
      : 1 - Math.min(1, first / 90);
    spine = -(pageW * shrink / 2) * openFrac;
  }

  const sin = Math.sin(turn * DEG);
  const stackZ = sheetStack(sheet, n, turn, cover) * k;

  // Sheets are hinged AT the spine
  const cx = spine + cos * pageW / 2;
  const cz = sin * pageW / 2 + stackZ;

  // Flat-normal shading against the reference light
  const nx = -sin, nz = cos;
  const ndotl = Math.max(0, nx * LIGHT[0] + nz * LIGHT[2]);
  const ambient = clamp((v.lightAmbient ?? 51) / 100, 0, 1);
  const shade = Math.min(1, ambient + (1 - ambient) * ndotl * Math.max(0, (v.lightIntensity ?? 100) / 100));

  const tiltRad = ((v.tiltAngle ?? 0) + (isIsometric ? 28 : 0)) * DEG;
  const rollRad = ((v.rollAngle ?? 0) + (isIsometric ? -20 : 0)) * DEG;

  return {
    x: cx + (v.offset?.x ?? 0),
    y: (v.offset?.y ?? 0),
    z: cz,
    project: lens / Math.max(1, dolly - cz),
    rotX: tiltRad,
    rotY: -turn * DEG + (isBack ? Math.PI : 0) + rollRad,
    rotZ: 0,
    bend: clamp(isBack ? -sag : sag, -0.45, 0.45),
    curl: curlK,
    dim: clamp(1 - shade, 0, 1),
    scale: pageH / BASE,
    alpha: 1,
    depth: cz,
    turn,
  };
}

// Complete set of WebGL Magazine presets from J0SUKE and editorial motion catalogue
export const magazineVariants: Template[] = [
  magazine, // Magazine 01 — spread, 6 sheets, 2s turns, 0.72s apart
  variant(magazine, 'magazine-02', 'Magazine 02', {
    stagger: 1, flipDuration: 4,
  }, { id: 'custom', bezier: [0.33, 0, 0, 1] }),
  variant(magazine, 'magazine-03', 'Magazine 03', {
    style: 'cover', coverPause: 0.5,
  }),
  variant(magazine, 'magazine-04', 'Magazine 04', {
    style: 'full', coverPause: 0.5,
  }),
  variant(magazine, 'magazine-unfold', 'Magazine 3D Unfold (J0SUKE Original)', {
    style: 'full', coverPause: 0.3, stagger: 0.55, flipDuration: 2.4, restCurve: 6, curveAmount: 22, perspective: 65, distance: 1800,
  }, { id: 'cubicOut' }, {
    animationMode: 'intro-outro',
  }),
  variant(magazine, 'magazine-isometric', 'Magazine 3D Isometric', {
    style: 'isometric', tiltAngle: 26, rollAngle: -22, coverPause: 0.4, stagger: 0.65, flipDuration: 2.2, curveAmount: 20, restCurve: 5,
  }, { id: 'custom', bezier: [0.333, 0, 0.571, 1] }),
  variant(magazine, 'magazine-editorial', 'Magazine Editorial', {
    style: 'full', pageSize: 95, coverPause: 0.6, stagger: 0.8, flipDuration: 2.8, curveAmount: 18, restCurve: 5, perspective: 55, distance: 1600,
  }),
  variant(magazine, 'magazine-lookbook', 'Magazine Lookbook', {
    style: 'cover', pageSize: 88, coverPause: 0.4, stagger: 0.5, flipDuration: 1.8, curveAmount: 14, restCurve: 3, perspective: 80, distance: 2200,
  }),
];
