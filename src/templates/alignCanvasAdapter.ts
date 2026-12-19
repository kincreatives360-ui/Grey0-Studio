import {
  AlignCanvasContext,
  AlignCanvasLayoutResult,
  AlignCanvasParams,
  beat,
  transit,
  stepU,
  rel,
  wrap,
  clamp01,
  lerp,
  sstep,
  smoother,
  sin2,
  launch,
  land,
  windowed,
  eyeZ,
  fitS,
  dU,
  sgn,
  ab,
  wrapFade,
  stripFill,
  laneFill,
  fillSlots,
  FILL_X,
  FILL_Y,
  M,
  S,
  T,
  RX,
  RY,
  RZ,
  applyMatrix4,
  decomposeMatrix,
  matrixToQuaternion,
  mat4Model,
  ALIGN_EASING,
  frame3,
  bezier3,
  TAU,
  ease,
  expoIn,
  expoOut,
  expoInOut,
  spring,
  speedRamp,
  E0
} from './alignCanvasMath';

export type { AlignCanvasContext, AlignCanvasLayoutResult, AlignCanvasParams };

import { cardAspectFor, type CropFocus } from '@/lib/crop';
import { assetIndexForSlot } from '@/lib/motion';
import { SPRITE_BASE } from '@/lib/renderer3d/helpers';
import type { TransformCtx, LayerTransform3D, CameraPose } from '@/lib/types';
import { getTemplate } from '@/templates';

export interface AlignCanvasTemplateDef {
  id: string;
  name: string;
  cat: string;
  kind?: string;
  n: number;
  set?: string;
  aspect: number;
  cardH?: number;
  dur?: number;
  frame?: string;
  fov?: number;
  resBoost?: number;
  step?: boolean;
  perCard?: number;
  fixedN?: boolean;
  desc?: string;
  style?: any;
  params?: any[];
  fill?: (P: AlignCanvasParams, E: AlignCanvasContext) => number[] | { m: number; mb?: number; count: number };
  layout: (i: number, P: AlignCanvasParams, E: AlignCanvasContext) => AlignCanvasLayoutResult | null;
  camera?: (P: AlignCanvasParams, E: AlignCanvasContext) => { eye: number[]; target: number[] };
  mods?: { hold?: number };
  isNew?: boolean;
  pro?: boolean;
}

export interface KinMorionContext {
  width: number;
  height: number;
  fps: number;
  duration: number;
  frame: number;
  totalFrames: number;
  cardAspect: number;
  ease: (t: number) => number;
  easedPhase: (phase: number) => number;
  lifecycle?: {
    phase: 'entrance' | 'sustain' | 'exit' | 'loop';
    progress: number;
    entranceT: number;
    exitT: number;
    sustainT: number;
    isEntrance: boolean;
    isExit: boolean;
    isSustain: boolean;
    cardProgress: (cardIndex: number, totalCards: number, staggerSec?: number, durationSec?: number) => number;
  };
  // Camera controls from reference
  cameraParams?: {
    perspective?: number;
    zoom?: number;
    orbit?: number;
    tilt?: number;
    drift?: number;
  };
}

function hash2(a: number, b: number): number {
  let h = a * 374761393 + b * 668265263;
  h = (h ^ (h >>> 13)) * 1199540897;
  h = (h ^ (h >>> 16)) * 1199540897;
  return (h >>> 0) / 4294967296;
}

function rnd(i: number, k: number): number {
  return hash2(i, k);
}

const FRAME_ASPECTS: Record<string, number> = {
  '16:9': 16 / 9,
  '5:4': 5 / 4,
  '4:3': 4 / 3,
  '3:2': 3 / 2,
  '1:1': 1,
  '4:5': 4 / 5,
  '3:4': 3 / 4,
  '9:16': 9 / 16,
  '2:3': 2 / 3,
  '8:5': 8 / 5,
};

function resolveAlignPhase(kinCtx: KinMorionContext, template: AlignCanvasTemplateDef, values: Record<string, any>, n: number): number {
  const { frame, totalFrames } = kinCtx;
  const speed = Number(values.speed ?? 1);
  const dir = String(values.dir ?? '1') === '-1' ? -1 : 1;
  let p = wrap((frame / Math.max(1, totalFrames)) * speed, 1);
  if (dir < 0) p = wrap(1 - p, 1);

  if (values.motion === 'stepped') {
    const k = Math.max(1, Math.round(Number(values.steps ?? 0)) || n);
    const hold = Math.max(0, Math.min(0.95, Number(values.hold ?? template.mods?.hold ?? 0.5)));
    const easeFn = ALIGN_EASING[String(values.easeCurve ?? 'inOutQuint')] || ALIGN_EASING.inOutQuint;
    const tr = Math.max(0.05, 1 - hold);
    const s = p * k;
    const idx = Math.floor(s);
    const frac = s - idx;
    const t = frac < tr ? easeFn(frac / tr) : 1;
    p = wrap((idx + t) / k, 1);
  }
  return p;
}

function resolveAlignFov(template: AlignCanvasTemplateDef, values: Record<string, any>): number {
  const baseFov = template.fov ?? 30;
  // Support both AlignCanvas `camFov` / `perspective` (10..75 deg or 0..1) and house `fov`
  let camFov = 30;
  if (values.camFov !== undefined) {
    camFov = Number(values.camFov);
  } else if (values.fov !== undefined && Number(values.fov) !== 50) {
    camFov = Number(values.fov);
  } else if (values.perspective !== undefined) {
    const pv = Number(values.perspective);
    // AlignCanvas 0..1 normalized or house 0..200
    camFov = pv <= 1.5 ? lerp(10, 75, clamp01(pv)) : lerp(12, 85, clamp01(pv / 200));
  }
  return Math.min(120, Math.max(5, baseFov * (camFov / 30)));
}

export function createAlignCanvasContext(
  kinCtx: KinMorionContext,
  template: AlignCanvasTemplateDef,
  values: Record<string, any> = {}
): AlignCanvasContext {
  const { width, height, cardAspect } = kinCtx;

  const n = template.fixedN ? template.n : Math.max(1, Math.round(Number(values.count ?? template.n)));
  const p = resolveAlignPhase(kinCtx, template, values, n);
  const aspect = cardAspect || template.aspect || 0.8;
  const cardScale = Number(values.size ?? 1);
  const h = (template.cardH ?? 0.8) * cardScale;
  const w = h * aspect;

  const fovDeg = resolveAlignFov(template, values);
  const D = 1 / Math.tan((fovDeg * Math.PI) / 360);
  const hold = Number(values.hold ?? template.mods?.hold ?? 0.5);
  const ezStrength = Number(values.ease ?? 1);
  const easeCurveFn = ALIGN_EASING[String(values.easeCurve ?? 'inOutQuint')] || ALIGN_EASING.inOutQuint;
  const ez = (t: number) => {
    const c = clamp01(t);
    return ezStrength === 1 ? easeCurveFn(c) : lerp(c, easeCurveFn(c), clamp01(ezStrength));
  };

  const asp = width / Math.max(1, height);
  const gs = Math.abs(Number(values.scale ?? 1)) || 1;
  const D2R = Math.PI / 180;
  const orbitRad = Number(values.orbit ?? 0);
  const tiltRad = Number(values.tilt ?? 0);
  const turn = 1 + 1.5 * Math.max(
    Math.abs(Math.sin(Number(values.poseRx ?? 0) * D2R)),
    Math.abs(Math.sin(Number(values.poseRy ?? 0) * D2R)),
    Math.abs(Math.sin(Number(values.poseRz ?? 0) * D2R)),
    Math.abs(Math.sin(orbitRad)),
    Math.abs(Math.sin(tiltRad))
  );
  const Dz = D * Number(values.zoom ?? 1);
  const far = Math.max(1, (Dz - Number(values.offZ ?? 0) + 2 * Math.abs(Number(values.panZ ?? 0))) / Math.max(0.1, Dz)) * turn * (Dz / Math.max(0.1, D));
  const vy = (far + Math.abs(Number(values.offY ?? 0))) / gs;
  const vx = (far * asp + Math.abs(Number(values.offX ?? 0)) + Math.abs(Number(values.panX ?? 0))) / gs;

  let m = n;
  let mb = template.step ? 1 : n;

  const baseCtx: AlignCanvasContext = {
    p,
    n,
    asp,
    w,
    h,
    D,
    rnd,
    ez,
    hold,
    vx,
    vy,
    m,
    mb
  };

  if (template.fill) {
    const mapped = mapParams(template, values);
    const fillRes = template.fill(mapped, baseCtx);
    if (Array.isArray(fillRes)) {
      baseCtx.m = fillRes.length;
    } else if (fillRes && typeof fillRes === 'object') {
      baseCtx.m = fillRes.m ?? n;
      baseCtx.mb = fillRes.mb ?? mb;
    }
  }

  return baseCtx;
}

export function convertLayoutResult(
  result: AlignCanvasLayoutResult | null,
  kinCtx: KinMorionContext,
  template: AlignCanvasTemplateDef,
  index: number,
  count: number,
  values: Record<string, any> = {}
): LayerTransform3D {
  if (!result) {
    return {
      x: 0,
      y: 0,
      z: 0,
      scale: 0,
      alpha: 0,
    };
  }

  const { height, fps, frame } = kinCtx;
  const worldToPx = height / 2;
  const cardAspect = (result.aspect ?? kinCtx.cardAspect ?? template.aspect) || 0.8;
  const cardScale = Number(values.size ?? 1);
  const hWorld = (result.h ?? template.cardH ?? 0.8) * cardScale;
  const n = Math.max(1, count);
  const p = resolveAlignPhase(kinCtx, template, values, n);
  const D2R = Math.PI / 180;

  // 1. Base matrix M0 (either explicit result.m or built from x,y,z,rx,ry,rz)
  let m0 = result.m
    ? result.m.slice()
    : mat4Model(
        result.x ?? 0,
        result.y ?? 0,
        result.z ?? 0,
        result.rx ?? 0,
        result.ry ?? 0,
        result.rz ?? 0,
        1,
        1
      );

  // 2. Shape modifiers (ramp, staggerY, staggerZ)
  const uShape = n > 1 ? index / (n - 1) - 0.5 : 0;
  const sY = Number(values.staggerY ?? 0) * uShape * hWorld;
  const sZ = (Number(values.staggerZ ?? 0) + Number(values.ramp ?? 0)) * uShape * hWorld;
  if (sY !== 0 || sZ !== 0) {
    m0 = M(m0, T(0, sY, sZ));
  }

  // 3. Card tilt + cardSpin
  const swaySpeed = Number(values.swaySpeed ?? 1);
  const swayAngle = Number(values.tiltSway ?? 0) * D2R * Math.sin(TAU * (p * swaySpeed + index * 0.23));
  const randTilt = Number(values.tiltRand ?? 0) * D2R * (rnd(index, 11) - 0.5) * 2;
  const cardSpinRad = Number(values.cardSpin ?? 0) * TAU * (p + index * Number(values.spinOffset ?? 0));
  const tx = Number(values.tiltX ?? 0) * D2R + swayAngle * 0.5 + randTilt * 0.5;
  const ty = Number(values.tiltY ?? 0) * D2R + cardSpinRad + randTilt * 0.5;
  const tz = Number(values.tiltZ ?? 0) * D2R + swayAngle;
  if (tx !== 0 || ty !== 0 || tz !== 0) {
    m0 = M(m0, mat4Model(0, 0, 0, tx, ty, tz, 1, 1));
  }

  // 4. Per-card scale result.s
  const sc0 = result.s ?? 1;
  if (sc0 !== 1) {
    m0 = M(m0, S(sc0, sc0, 1));
  }

  // 5. Animation In (entrance)
  let animAlpha = 1;
  if (values.animIn === true || values.animIn === 'on') {
    const dur = Math.max(0.1, Number(values.animDur ?? 0.9));
    const stagger = Number(values.animStagger ?? 0.06);
    const order = String(values.animOrder ?? 'in');
    const ordIdx =
      order === 'center'
        ? Math.abs(index - (n - 1) / 2)
        : order === 'random'
          ? rnd(index, 31) * n
          : index;
    const tSec = frame / Math.max(1, fps);
    const qRaw = clamp01((tSec - ordIdx * stagger) / dur);
    const easeFn = ALIGN_EASING[String(values.animEase ?? 'outQuint')] || ALIGN_EASING.outQuint;
    const q = easeFn(qRaw);
    const style = String(values.animStyle ?? 'rise');
    if (style === 'fade') {
      animAlpha = q;
    } else if (style === 'rise') {
      animAlpha = q;
      m0 = M(T(0, -(1 - q) * hWorld * 0.7, 0), m0);
    } else if (style === 'fall') {
      animAlpha = q;
      m0 = M(T(0, (1 - q) * hWorld * 0.7, 0), m0);
    } else if (style === 'scale') {
      animAlpha = q;
      m0 = M(m0, S(Math.max(0.001, q), Math.max(0.001, q), 1));
    } else if (style === 'fly') {
      animAlpha = q;
      m0 = M(T(0, 0, -(1 - q) * 3), m0);
    } else if (style === 'spin') {
      animAlpha = q;
      m0 = M(m0, RY((1 - q) * Math.PI));
    }
  }

  // 6. Displacement (dispZ, dispY, waveDepth, pan)
  const dispSpeed = Number(values.dispSpeed ?? 1);
  const dispOffset = Number(values.dispOffset ?? 0.4);
  const dispZ = Number(values.dispZ ?? 0) * Math.sin(TAU * (p * dispSpeed + index * dispOffset));
  const dispY = Number(values.dispY ?? 0) * Math.cos(TAU * (p * dispSpeed + index * dispOffset));
  const waveDepth = Number(values.waveDepth ?? 0);
  const waveFreq = Number(values.waveFreq ?? 1);
  const waveSpeed = Number(values.waveSpeed ?? 1);
  const waveDz = waveDepth !== 0
    ? waveDepth * Math.sin(TAU * (p * waveSpeed + (m0[12] * 0.5 + (values.waveStyle === 'ripple' ? Math.hypot(m0[12], m0[13]) : 0)) * waveFreq))
    : 0;
  if (dispZ !== 0 || dispY !== 0 || waveDz !== 0) {
    m0 = M(T(0, dispY, dispZ + waveDz), m0);
  }

  // 7. Global group matrix G (offX/Y/Z, poseRx/Ry/Rz, spin, scale, panX/Z)
  const panSpeed = Number(values.panSpeed ?? 1);
  const panX = Number(values.panX ?? 0) * Math.sin(TAU * p * panSpeed);
  const panZ = Number(values.panZ ?? 0) * Math.cos(TAU * p * panSpeed);
  const offX = Number(values.offX ?? 0) + panX;
  const offY = Number(values.offY ?? 0);
  const offZ = Number(values.offZ ?? 0) + panZ;
  const poseRx = Number(values.poseRx ?? 0) * D2R;
  const poseRy = Number(values.poseRy ?? 0) * D2R + Number(values.spin ?? 0) * TAU * p;
  const poseRz = Number(values.poseRz ?? 0) * D2R;
  const groupScale = Number(values.scale ?? 1);

  if (offX !== 0 || offY !== 0 || offZ !== 0 || poseRx !== 0 || poseRy !== 0 || poseRz !== 0 || groupScale !== 1) {
    const G = mat4Model(offX, offY, offZ, poseRx, poseRy, poseRz, groupScale, groupScale);
    m0 = M(G, m0);
  }

  const decomp = decomposeMatrix(m0);

  const x = decomp.position.x * worldToPx;
  const y = -decomp.position.y * worldToPx;
  const z = decomp.position.z * worldToPx;

  const baseCardH = SPRITE_BASE / Math.max(1, kinCtx.cardAspect || template.aspect || 0.8);
  const targetHWorld = result.h ?? hWorld;
  const targetWWorld = result.w ?? targetHWorld * cardAspect;
  const baseCardW = baseCardH * (kinCtx.cardAspect || template.aspect || 0.8);
  const finalScale = (targetHWorld * decomp.scale.y * worldToPx) / baseCardH;
  const scaleXRatio = (targetWWorld * decomp.scale.x * worldToPx) / Math.max(1e-4, baseCardW * finalScale);

  const fadeMul = Number(values.fade ?? 1);
  const o = clamp01((result.o ?? 1) * animAlpha * fadeMul);
  const b = result.b ?? 1;
  const dim = clamp01(1 - b);

  const flexVal = Number(values.flex ?? 0) * Math.sin(TAU * (p * Number(values.flexSpeed ?? 1) + index * Number(values.flexOffset ?? 0.25)));
  const rawBend = (result.bend ?? 0) + Number(values.bend ?? 0) + flexVal;
  const wWorld = targetWWorld * decomp.scale.x;
  // AlignCanvas `bend` is curvature (1/R); convert to Kin-Morion normalized sagitta (w * curvature / 8)
  const bend = (wWorld * rawBend) / 8;
  const rawBendY = result.bendY ?? 0;
  const bendY = (targetHWorld * decomp.scale.y * rawBendY) / 8;
  const thickVal = Number(values.thick ?? 0);

  return {
    x,
    y,
    z,
    quaternion: decomp.quaternion,
    scale: Number.isFinite(finalScale) ? finalScale : 1,
    scaleX: Number.isFinite(scaleXRatio) ? scaleXRatio : 1,
    scaleY: 1,
    alpha: o,
    dim,
    blur: clamp01(result.blur ?? 0),
    glare: result.glare,
    glareP: result.glareP,
    zBias: result.zBias,
    thickness: thickVal > 0 ? thickVal * worldToPx : undefined,
    materialExposure: 1,
    bend,
    bendY,
    velocity: { x: 0, y: 0, z: 0 }
  };
}

function eulerToQuaternion(x: number, y: number, z: number): { x: number; y: number; z: number; w: number } {
  const cx = Math.cos(x * 0.5);
  const sx = Math.sin(x * 0.5);
  const cy = Math.cos(y * 0.5);
  const sy = Math.sin(y * 0.5);
  const cz = Math.cos(z * 0.5);
  const sz = Math.sin(z * 0.5);

  return {
    x: sx * cy * cz - cx * sy * sz,
    y: cx * sy * cz + sx * cy * sz,
    z: cx * cy * sz - sx * sy * cz,
    w: cx * cy * cz + sx * sy * sz
  };
}

export function convertCamera(
  cameraResult: { eye: number[]; target: number[] } | undefined,
  kinCtx: KinMorionContext,
  template: AlignCanvasTemplateDef,
  values: Record<string, any> = {}
): CameraPose | undefined {
  const { width, height } = kinCtx;
  const worldToPx = height / 2;
  const fov = resolveAlignFov(template, values);
  const D = 1 / Math.tan((fov * Math.PI) / 360);

  const asp = width / Math.max(1, height);
  const designAsp = (template.frame && FRAME_ASPECTS[template.frame]) || 16 / 9;
  const fit = asp < designAsp ? Math.pow(designAsp / asp, 0.8) : 1;

  const eye = cameraResult?.eye ? [...cameraResult.eye] : [0, 0, D];
  const target = cameraResult?.target ? [...cameraResult.target] : [0, 0, 0];

  const n = template.fixedN ? template.n : Math.max(1, Math.round(Number(values.count ?? template.n)));
  const p = resolveAlignPhase(kinCtx, template, values, n);

  const camParams = kinCtx.cameraParams;
  const zoomRaw = Number(values.zoom ?? camParams?.zoom ?? 1);
  const zoom = zoomRaw > 0.01 ? zoomRaw : 1;
  const driftVal = Number(values.drift ?? camParams?.drift ?? 0);
  const orbitBase = Number(values.orbit ?? camParams?.orbit ?? 0);
  const tiltBase = Number(values.tilt ?? camParams?.tilt ?? 0);

  const orbit = orbitBase + Math.sin(p * TAU) * driftVal;
  const tilt = tiltBase + Math.cos(p * TAU) * driftVal * 0.4;

  let [x, y, z] = [
    (eye[0] - target[0]) * zoom * fit,
    (eye[1] - target[1]) * zoom * fit,
    (eye[2] - target[2]) * zoom * fit,
  ];

  // Tilt around X, then orbit around Y (preserves template eye when orbit=0, tilt=0)
  const cy = Math.cos(tilt), sy = Math.sin(tilt);
  [y, z] = [y * cy + z * sy, -y * sy + z * cy];
  const co = Math.cos(orbit), so = Math.sin(orbit);
  [x, z] = [x * co + z * so, -x * so + z * co];

  const finalEye = [target[0] + x, target[1] + y, target[2] + z];

  // Negate Y so renderer3d.ts's `-position.y` restores Y-up AlignCanvas coordinates
  const position = {
    x: finalEye[0] * worldToPx,
    y: -finalEye[1] * worldToPx,
    z: finalEye[2] * worldToPx,
  };
  const targetPos = {
    x: target[0] * worldToPx,
    y: -target[1] * worldToPx,
    z: target[2] * worldToPx,
  };

  return {
    fov,
    position,
    target: targetPos,
    near: Math.max(1, 0.05 * worldToPx),
    far: Math.max(20000, 200 * worldToPx),
  };
}

export function mapParams(template: AlignCanvasTemplateDef, values: Record<string, any>): AlignCanvasParams {
  const params: AlignCanvasParams = {};
  for (const param of template.params ?? []) {
    if (param.key) {
      const val = values[param.key] ?? param.def;
      // Seg params (type 'seg' or with options): convert string value to index
      const isSeg = param.type === 'seg' || param.options;
      if (isSeg && param.options && typeof val === 'string') {
        const keys = Object.keys(param.options);
        const idx = keys.indexOf(val);
        params[param.key] = idx >= 0 ? idx : 0;
      } else {
        params[param.key] = typeof val === 'number' ? val : Number(val);
      }
    }
  }
  return params;
}

export function getAssetIndices(
  template: AlignCanvasTemplateDef,
  values: AlignCanvasParams,
  kinCtx: KinMorionContext,
  trackAssets: number,
  totalAssets: number
): number[] {
  if (template.fill) {
    const E = {
      p: 0,
      n: template.n,
      asp: kinCtx.cardAspect,
      w: kinCtx.cardAspect,
      h: 1,
      D: 1,
      rnd,
      ez: 1,
      hold: 0.5,
      vx: kinCtx.cardAspect,
      vy: 1,
      m: template.n,
      mb: template.step ? 1 : template.n
    } as AlignCanvasContext;
    const fillRes = template.fill(values, E);
    if (Array.isArray(fillRes)) return fillRes;
    if (fillRes && typeof fillRes === 'object' && 'count' in fillRes) {
      const indices: number[] = [];
      for (let i = 0; i < fillRes.count; i++) indices.push(i % Math.max(1, trackAssets));
      return indices;
    }
  }
  const count = template.fixedN ? template.n : Math.max(1, Math.round(Number(values.count) ?? template.n));
  const repeat = template.kind === 'flare' || template.kind === 'spiral' || false;
  const indices: number[] = [];
  for (let i = 0; i < count; i++) {
    indices.push(assetIndexForSlot(i, trackAssets, repeat));
  }
  return indices;
}

export const alignCanvasUtils = {
  TAU,
  clamp01,
  lerp,
  sstep,
  smoother,
  wrap,
  ease,
  expoIn,
  expoOut,
  expoInOut,
  spring,
  windowed,
  speedRamp,
  E0,
  launch,
  sin2,
  land,
  beat,
  transit,
  stepU,
  rel,
  dU,
  sgn,
  ab,
  wrapFade,
  stripFill,
  laneFill,
  fillSlots,
  FILL_X,
  FILL_Y,
  M,
  T,
  RX,
  RY,
  RZ,
  applyMatrix4,
  decomposeMatrix,
  frame3,
  bezier3,
  hash2,
  rnd,
  eyeZ,
  fitS
};