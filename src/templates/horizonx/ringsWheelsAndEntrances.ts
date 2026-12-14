import type { Template, LayerTransform } from '@/lib/types';
import { clamp, frac, loopCycles, smooth } from '@/lib/motion';
import type { EasingSpec } from '@/lib/easing';

const EASE_FLOW: EasingSpec = { id: 'flow', bezier: [0.22, 1, 0.36, 1] };

function wrapOffset(raw: number, span: number): number {
  if (span <= 0) return raw;
  return ((raw % span) + span * 1.5) % span - span * 0.5;
}

// ---------------------------------------------------------------------------
// 1. Pulse Orbit
// ---------------------------------------------------------------------------
export const hxPulseOrbit: Template = {
  meta: {
    id: 'hx-pulse-orbit',
    name: 'Pulse Orbit',
    group: 'HorizonX · Rings & Entrances',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Cards', type: 'slider', min: 6, max: 24, step: 1, default: 12, section: 'Layout' },
    { key: 'orbitSize', label: 'Orbit size', type: 'slider', min: 50, max: 140, step: 5, default: 100, unit: '%', section: 'Layout' },
    { key: 'direction', label: 'Direction', type: 'toggle', options: ['clockwise', 'counter'], default: 'clockwise', section: 'Motion' },
    { key: 'hold', label: 'Beat hold', type: 'slider', min: 0, max: 0.7, step: 0.05, default: 0.35, section: 'Motion' },
    { key: 'bounce', label: 'Bounce', type: 'slider', min: 0, max: 0.4, step: 0.02, default: 0.14, section: 'Motion' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0.25, max: 2.5, step: 0.05, default: 1, unit: '×', section: 'Motion' },
    { key: 'autoplay', label: 'Autoplay', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const dir = v.direction === 'counter' ? -1 : 1;
    const laps = v.autoplay === 'on' ? Math.max(1, Math.round(v.speed)) : 0;
    const beat = t * laps * count;
    const whole = Math.floor(beat);
    const local = frac(beat);
    const moveSpan = Math.max(0.2, 1 - v.hold);
    const moveT = clamp(local / moveSpan, 0, 1);
    const eased = smooth(moveT) + Math.sin(moveT * Math.PI) * v.bounce;
    const theta = ((index - dir * (whole + eased)) / Math.max(1, count)) * Math.PI * 2;
    const r = Math.min(ctx.width, ctx.height) * 0.34 * (v.orbitSize / 100);
    return {
      x: Math.sin(theta) * r,
      y: -Math.cos(theta) * r,
      scale: 0.44 * (v.orbitSize / 100) * (0.85 + Math.cos(theta) * 0.15),
      rotation: theta,
      alpha: 1,
      depth: Math.round(50 + Math.cos(theta) * 40),
    };
  },
};

// ---------------------------------------------------------------------------
// 2. Helix Cards
// ---------------------------------------------------------------------------
export const hxHelixCards: Template = {
  meta: {
    id: 'hx-helix-cards',
    name: 'Helix Cards',
    group: 'HorizonX · Rings & Entrances',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Cards', type: 'slider', min: 4, max: 12, step: 1, default: 6, section: 'Layout' },
    { key: 'columnRadius', label: 'Column radius', type: 'slider', min: 160, max: 700, step: 10, default: 320, unit: 'px', section: 'Layout' },
    { key: 'risePerCard', label: 'Rise per card', type: 'slider', min: 60, max: 320, step: 10, default: 140, unit: 'px', section: 'Layout' },
    { key: 'cardWidth', label: 'Card width', type: 'slider', min: 180, max: 540, step: 10, default: 340, unit: 'px', section: 'Layout' },
    { key: 'rearBrightness', label: 'Rear brightness', type: 'slider', min: 0.1, max: 1, step: 0.05, default: 0.3, section: 'Finish' },
    { key: 'speed', label: 'Scroll speed', type: 'slider', min: 0.25, max: 2.5, step: 0.05, default: 1, unit: '×', section: 'Motion' },
    { key: 'autoScroll', label: 'Auto scroll', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const laps = v.autoScroll === 'on' ? Math.max(1, Math.round(v.speed)) : 0;
    const slot = wrapOffset(index - t * laps * count, count);
    const theta = slot * (Math.PI * 0.5); // quarter-turn per card
    const x = Math.sin(theta) * v.columnRadius * 0.72;
    const zNorm = Math.cos(theta); // +1 front, -1 rear
    const y = slot * v.risePerCard * 0.65;
    const persp = 0.72 + zNorm * 0.28;
    return {
      x,
      y,
      scale: (v.cardWidth / 340) * persp * 0.75,
      scaleX: Math.max(0.22, Math.abs(Math.cos(theta * 0.6))),
      rotation: 0,
      alpha: clamp(1 - Math.max(0, Math.abs(slot) - count * 0.42) * 1.4, 0, 1),
      dim: clamp((1 - (zNorm + 1) * 0.5) * (1 - v.rearBrightness), 0, 0.85),
      depth: Math.round(50 + zNorm * 50),
    };
  },
};

// ---------------------------------------------------------------------------
// 3. Vortex Gallery
// ---------------------------------------------------------------------------
export const hxVortexGallery: Template = {
  meta: {
    id: 'hx-vortex-gallery',
    name: 'Vortex Gallery',
    group: 'HorizonX · Rings & Entrances',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Photos', type: 'slider', min: 8, max: 30, step: 1, default: 18, section: 'Layout' },
    { key: 'photoSize', label: 'Photo size', type: 'slider', min: 60, max: 180, step: 5, default: 125, unit: '%', section: 'Layout' },
    { key: 'ringSpread', label: 'Ring spread', type: 'slider', min: 50, max: 150, step: 5, default: 100, unit: '%', section: 'Layout' },
    { key: 'tilt', label: 'Tilt', type: 'slider', min: 0, max: 70, step: 1, default: 40, unit: '°', section: 'Depth' },
    { key: 'tiltDirection', label: 'Tilt direction', type: 'slider', min: 0, max: 360, step: 2, default: 138, unit: '°', section: 'Depth' },
    { key: 'innerSpin', label: 'Inner spin', type: 'slider', min: -40, max: 40, step: 1, default: 13, section: 'Motion' },
    { key: 'outerSpin', label: 'Outer spin', type: 'slider', min: -40, max: 40, step: 1, default: -14, section: 'Motion' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0.25, max: 2.5, step: 0.05, default: 1, unit: '×', section: 'Motion' },
    { key: 'autoScroll', label: 'Auto spin', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const isInner = index % 3 === 0;
    const ringIdx = isInner ? Math.floor(index / 3) : index - Math.floor(index / 3) - 1;
    const ringTotal = isInner ? Math.max(1, Math.ceil(count / 3)) : Math.max(1, count - Math.ceil(count / 3));
    const spinDir = isInner ? (v.innerSpin >= 0 ? 1 : -1) : (v.outerSpin >= 0 ? 1 : -1);
    const laps = v.autoScroll === 'on' ? Math.max(1, Math.round(v.speed)) : 0;
    const theta = (ringIdx / ringTotal + spinDir * t * laps) * Math.PI * 2;
    const r = (isInner ? 0.22 : 0.4) * Math.min(ctx.width, ctx.height) * (v.ringSpread / 100);
    const tiltRad = (v.tilt * Math.PI) / 180;
    const dirRad = (v.tiltDirection * Math.PI) / 180;
    const rx = Math.cos(theta) * r;
    const ry = Math.sin(theta) * r * Math.cos(tiltRad);
    const rz = Math.sin(theta) * Math.sin(tiltRad);
    const x = rx * Math.cos(dirRad) - ry * Math.sin(dirRad);
    const y = rx * Math.sin(dirRad) + ry * Math.cos(dirRad);
    const persp = 0.78 + rz * 0.26;
    return {
      x,
      y,
      scale: (v.photoSize / 100) * (isInner ? 0.34 : 0.3) * persp,
      rotation: theta * 0.12,
      alpha: 1,
      dim: clamp((1 - (rz + 1) * 0.5) * 0.45, 0, 0.65),
      depth: Math.round(50 + rz * 50),
    };
  },
};

// ---------------------------------------------------------------------------
// 4. Entrance Bloom  |  5. Entrance Orbit  |  6. Entrance Sweep
// ---------------------------------------------------------------------------
function makeEntranceTemplate(
  id: string,
  name: string,
  kind: 'bloom' | 'orbit' | 'sweep',
  defaultSpread: number,
): Template {
  return {
    meta: {
      id,
      name,
      group: 'HorizonX · Rings & Entrances',
      defaultEasing: EASE_FLOW,
    },
    controls: [
      { key: 'count', label: 'Images', type: 'slider', min: 4, max: 12, step: 1, default: 8, section: 'Layout' },
      { key: 'cardSize', label: 'Card size', type: 'slider', min: 0.06, max: 0.22, step: 0.005, default: 0.115, section: 'Layout' },
      { key: 'ringSpread', label: 'Ring spread', type: 'slider', min: 0.2, max: 1, step: 0.02, default: defaultSpread, section: 'Layout' },
      { key: 'staggerMs', label: 'Stagger', type: 'slider', min: 0, max: 400, step: 10, default: kind === 'bloom' ? 150 : 100, section: 'Motion' },
      { key: 'speed', label: 'Orbit speed', type: 'slider', min: 0.25, max: 2.5, step: 0.05, default: 1, unit: '×', section: 'Motion' },
      { key: 'autoScroll', label: 'Auto loop', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
    ],
    transform: (frame, index, count, v, ctx): LayerTransform => {
      const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
      const p = v.autoScroll === 'on' ? frac(t * Math.max(1, Math.round(v.speed))) : 0.6;
      const staggerFrac = (index / Math.max(1, count)) * (v.staggerMs / 1200);
      // 0..0.35 entrance, 0.35..1 smooth orbital turn
      const enter = smooth(clamp((p - staggerFrac) / 0.28, 0, 1));
      const baseTheta = (index / Math.max(1, count)) * Math.PI * 2;
      const orbitTheta = baseTheta + p * Math.PI * 2;
      const radius = Math.min(ctx.width, ctx.height) * 0.36 * v.ringSpread;
      const ox = Math.cos(orbitTheta) * radius;
      const oy = Math.sin(orbitTheta) * radius;
      const startX = kind === 'sweep'
        ? (index % 2 === 0 ? -ctx.width * 0.55 : ctx.width * 0.55)
        : kind === 'orbit'
          ? ox * 1.65
          : 0;
      const startY = kind === 'orbit' ? oy * 1.65 : 0;
      const flip = kind === 'orbit' ? Math.max(0.15, Math.abs(Math.cos((1 - enter) * Math.PI * 0.5))) : 1;
      return {
        x: startX + (ox - startX) * enter,
        y: startY + (oy - startY) * enter,
        scale: ((v.cardSize * Math.min(ctx.width, ctx.height) * 2.8) / 340) * (0.45 + enter * 0.55),
        scaleX: flip,
        rotation: orbitTheta + Math.PI * 0.5,
        alpha: clamp(enter * 1.5, 0.15, 1),
        depth: 40 + index,
      };
    },
  };
}

export const hxEntranceBloom = makeEntranceTemplate('hx-entrance-bloom', 'Entrance Bloom', 'bloom', 0.7);
export const hxEntranceOrbit = makeEntranceTemplate('hx-entrance-orbit', 'Entrance Orbit', 'orbit', 0.72);
export const hxEntranceSweep = makeEntranceTemplate('hx-entrance-sweep', 'Entrance Sweep', 'sweep', 0.66);

// ---------------------------------------------------------------------------
// 7. Rotating Gallery
// ---------------------------------------------------------------------------
export const hxRotatingGallery: Template = {
  meta: {
    id: 'hx-rotating-gallery',
    name: 'Rotating Gallery',
    group: 'HorizonX · Rings & Entrances',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Cards', type: 'slider', min: 4, max: 12, step: 1, default: 6, section: 'Layout' },
    { key: 'cardWidth', label: 'Card width', type: 'slider', min: 120, max: 500, step: 10, default: 360, unit: 'px', section: 'Layout' },
    { key: 'spacing', label: 'Spacing', type: 'slider', min: 0, max: 120, step: 2, default: 16, unit: 'px', section: 'Layout' },
    { key: 'spin', label: 'Spin', type: 'slider', min: 0, max: 10, step: 0.2, default: 5, section: 'Depth' },
    { key: 'twist', label: 'Twist', type: 'slider', min: 0, max: 10, step: 0.2, default: 3, section: 'Depth' },
    { key: 'axis', label: 'Axis', type: 'toggle', options: ['y', 'x'], default: 'y', section: 'Depth' },
    { key: 'drift', label: 'Drift', type: 'slider', min: 0, max: 240, step: 5, default: 40, unit: 'px', section: 'Motion' },
    { key: 'autoScroll', label: 'Auto scroll', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const pitch = v.cardWidth * 0.75 + v.spacing;
    const span = pitch * count;
    const travel = (v.autoScroll === 'on' ? 1 : 0) * t * loopCycles(Math.max(0.25, v.drift / 40), ctx.duration, count) * pitch;
    const y = wrapOffset(index * pitch - travel, span);
    const norm = clamp(y / Math.max(1, ctx.height * 0.55), -1.5, 1.5);
    const angle = norm * (v.spin * 0.16);
    const twistSkew = norm * (v.twist * 0.04);
    const squash = Math.max(0.18, Math.abs(Math.cos(angle)));
    return {
      x: 0,
      y,
      scale: v.cardWidth / 340,
      scaleX: v.axis === 'y' ? squash : 1,
      scaleY: v.axis === 'x' ? squash : 1,
      skewX: v.axis === 'y' ? twistSkew : 0,
      skewY: v.axis === 'x' ? twistSkew : 0,
      rotation: norm * v.twist * 0.025,
      alpha: clamp(1 - Math.max(0, Math.abs(norm) - 1.05) * 2, 0, 1),
      depth: 100 - Math.abs(norm) * 30,
    };
  },
};

// ---------------------------------------------------------------------------
// 8. Twist Band
// ---------------------------------------------------------------------------
export const hxTwistBand: Template = {
  meta: {
    id: 'hx-twist-band',
    name: 'Twist Band',
    group: 'HorizonX · Rings & Entrances',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Cards in ring', type: 'slider', min: 5, max: 16, step: 1, default: 12, section: 'Layout' },
    { key: 'gap', label: 'Gap', type: 'slider', min: 0, max: 30, step: 1, default: 7, unit: '%', section: 'Layout' },
    { key: 'ringSize', label: 'Ring size', type: 'slider', min: 50, max: 150, step: 2, default: 100, unit: '%', section: 'Layout' },
    { key: 'tilt', label: 'Tilt', type: 'slider', min: -1, max: 1, step: 0.05, default: 0.38, section: 'Depth' },
    { key: 'lean', label: 'Lean', type: 'slider', min: -25, max: 25, step: 1, default: -10, unit: '°', section: 'Depth' },
    { key: 'backFade', label: 'Back fade', type: 'slider', min: 0, max: 0.8, step: 0.05, default: 0.3, section: 'Finish' },
    { key: 'waves', label: 'Waves', type: 'slider', min: 0, max: 4, step: 1, default: 2, section: 'Motion' },
    { key: 'waveHeight', label: 'Wave height', type: 'slider', min: 0, max: 0.6, step: 0.02, default: 0.26, section: 'Motion' },
    { key: 'twist', label: 'Twist', type: 'slider', min: 0, max: 60, step: 1, default: 22, unit: '°', section: 'Depth' },
    { key: 'speed', label: 'Autoplay speed', type: 'slider', min: 0, max: 2.5, step: 0.05, default: 1, unit: '×', section: 'Motion' },
    { key: 'autoScroll', label: 'Autoplay', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const laps = v.autoScroll === 'on' ? Math.max(1, Math.round(v.speed)) : 0;
    const theta = (index / Math.max(1, count) + t * laps) * Math.PI * 2;
    const r = ctx.width * 0.36 * (v.ringSize / 100);
    const wavePhase = theta * v.waves + t * Math.PI * 2;
    const waveY = Math.sin(wavePhase) * ctx.height * 0.26 * v.waveHeight;
    const bank = (Math.cos(wavePhase) * v.twist * Math.PI) / 180;
    const x = Math.sin(theta) * r;
    const zNorm = Math.cos(theta);
    const y = zNorm * r * v.tilt * 0.45 + waveY + (x / Math.max(1, r)) * Math.tan((v.lean * Math.PI) / 180) * 60;
    return {
      x,
      y,
      scale: (0.48 + zNorm * 0.14) * (v.ringSize / 100),
      scaleX: Math.max(0.22, Math.abs(Math.cos(theta))),
      rotation: bank,
      alpha: clamp(1 - Math.max(0, -zNorm) * v.backFade, 0.2, 1),
      dim: clamp(Math.max(0, -zNorm) * v.backFade, 0, 0.7),
      depth: Math.round(50 + zNorm * 50),
    };
  },
};

// ---------------------------------------------------------------------------
// 9. Works Wheel
// ---------------------------------------------------------------------------
export const hxWorksWheel: Template = {
  meta: {
    id: 'hx-works-wheel',
    name: 'Works Wheel',
    group: 'HorizonX · Rings & Entrances',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Works', type: 'slider', min: 4, max: 12, step: 1, default: 9, section: 'Layout' },
    { key: 'cardWidth', label: 'Card width', type: 'slider', min: 0.7, max: 1.6, step: 0.05, default: 1, unit: '×', section: 'Layout' },
    { key: 'wheelCurve', label: 'Wheel curve', type: 'slider', min: 0, max: 3, step: 0.05, default: 1.82, section: 'Depth' },
    { key: 'streakSmear', label: 'Streak smear', type: 'slider', min: 0, max: 3, step: 0.05, default: 1, section: 'Finish' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0.25, max: 2.5, step: 0.05, default: 1, unit: '×', section: 'Motion' },
    { key: 'autoScroll', label: 'Auto scroll', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const laps = v.autoScroll === 'on' ? Math.max(1, Math.round(v.speed)) : 0;
    const slot = wrapOffset(index - t * laps * count, count);
    const absS = Math.abs(slot);
    const arcX = -Math.pow(absS, 1.35) * 48 * (v.wheelCurve / 1.82);
    const y = slot * ctx.height * 0.28;
    const fold = clamp(absS * 0.45, 0, 1.25);
    return {
      x: ctx.width * 0.08 + arcX,
      y,
      scale: 0.78 * v.cardWidth * (1 - absS * 0.08),
      scaleY: Math.max(0.24, Math.cos(fold)) * (1 + Math.max(0, absS - 1) * 0.15 * v.streakSmear),
      rotation: slot * -0.06 * v.wheelCurve,
      alpha: clamp(1 - Math.max(0, absS - 1.8) * 1.2, 0, 1),
      dim: clamp(absS * 0.22, 0, 0.55),
      depth: 100 - absS * 25,
    };
  },
};

// ---------------------------------------------------------------------------
// 10. Image Wheel 3D
// ---------------------------------------------------------------------------
export const hxImageWheel3D: Template = {
  meta: {
    id: 'hx-image-wheel-3d',
    name: 'Image Wheel 3D',
    group: 'HorizonX · Rings & Entrances',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Wheel images', type: 'slider', min: 8, max: 32, step: 1, default: 16, section: 'Layout' },
    { key: 'cardSize', label: 'Card size', type: 'slider', min: 110, max: 240, step: 4, default: 180, unit: 'px', section: 'Layout' },
    { key: 'ringRadius', label: 'Ring radius', type: 'slider', min: 220, max: 520, step: 10, default: 360, unit: 'px', section: 'Layout' },
    { key: 'elevationTilt', label: 'Elevation tilt', type: 'slider', min: 6, max: 36, step: 1, default: 20, unit: '°', section: 'Depth' },
    { key: 'centerOpening', label: 'Center opening', type: 'slider', min: 0.24, max: 0.7, step: 0.02, default: 0.44, section: 'Layout' },
    { key: 'centerScale', label: 'Center scale', type: 'slider', min: 1, max: 1.45, step: 0.05, default: 1.25, unit: '×', section: 'Depth' },
    { key: 'depthShade', label: 'Depth shade', type: 'slider', min: 0, max: 0.4, step: 0.02, default: 0.16, section: 'Finish' },
    { key: 'speed', label: 'Auto-rotate', type: 'slider', min: 0, max: 2, step: 0.05, default: 0.65, unit: '×', section: 'Motion' },
    { key: 'autoScroll', label: 'Auto rotate', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const laps = v.autoScroll === 'on' ? Math.max(1, Math.round(v.speed * 1.5)) : 0;
    const rawTheta = (index / Math.max(1, count) + t * laps) * Math.PI * 2;
    const wrapped = wrapOffset(rawTheta, Math.PI * 2);
    const frontMix = clamp(1 - Math.abs(wrapped) / (v.centerOpening * 1.3), 0, 1);
    const partedTheta = wrapped + Math.sign(wrapped || 1) * v.centerOpening * (1 - frontMix) * 0.45;
    const r = v.ringRadius * (ctx.width / 1080);
    const tiltSin = Math.sin((v.elevationTilt * Math.PI) / 180);
    const x = Math.sin(partedTheta) * r;
    const zNorm = Math.cos(partedTheta);
    const y = zNorm * r * tiltSin - frontMix * 16;
    return {
      x,
      y,
      scale: (v.cardSize / 340) * (0.85 + frontMix * (v.centerScale - 0.85)),
      scaleX: frontMix + (1 - frontMix) * Math.max(0.28, Math.abs(Math.cos(partedTheta))),
      rotation: 0,
      alpha: 1,
      dim: clamp((1 - (zNorm + 1) * 0.5) * v.depthShade * 2.2, 0, 0.7),
      depth: Math.round(50 + zNorm * 50 + frontMix * 25),
    };
  },
};

// ---------------------------------------------------------------------------
// 11. Focal Ring Carousel
// ---------------------------------------------------------------------------
export const hxFocalRingCarousel: Template = {
  meta: {
    id: 'hx-focal-ring-carousel',
    name: 'Focal Ring Carousel',
    group: 'HorizonX · Rings & Entrances',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Pictures', type: 'slider', min: 4, max: 10, step: 1, default: 6, section: 'Layout' },
    { key: 'focusSize', label: 'Focus size', type: 'slider', min: 44, max: 76, step: 1, default: 52, unit: '%', section: 'Layout' },
    { key: 'ringCardSize', label: 'Ring card size', type: 'slider', min: 18, max: 36, step: 1, default: 26, unit: '%', section: 'Layout' },
    { key: 'ringSpread', label: 'Ring spread', type: 'slider', min: 45, max: 85, step: 1, default: 72, unit: '%', section: 'Layout' },
    { key: 'ringTilt', label: 'Ring tilt', type: 'slider', min: 4, max: 28, step: 1, default: 18, unit: '°', section: 'Depth' },
    { key: 'depthFade', label: 'Depth fade', type: 'slider', min: 20, max: 100, step: 2, default: 52, unit: '%', section: 'Finish' },
    { key: 'motionSpeed', label: 'Motion speed', type: 'slider', min: 0.5, max: 1.8, step: 0.05, default: 1, unit: '×', section: 'Motion' },
    { key: 'autoScroll', label: 'Auto cycle', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const laps = v.autoScroll === 'on' ? Math.max(1, Math.round(v.motionSpeed)) : 0;
    const theta = (index / Math.max(1, count) + t * laps) * Math.PI * 2;
    const zNorm = Math.cos(theta);
    const frontMix = smooth(clamp((zNorm - 0.55) / 0.45, 0, 1));
    const r = ctx.width * 0.42 * (v.ringSpread / 100);
    const tiltSin = Math.sin((v.ringTilt * Math.PI) / 180);
    const x = Math.sin(theta) * r * (1 - frontMix * 0.75);
    const y = zNorm * r * tiltSin * (1 - frontMix);
    const sizePct = v.ringCardSize + frontMix * (v.focusSize - v.ringCardSize);
    return {
      x,
      y,
      scale: ((sizePct / 100) * Math.min(ctx.width, ctx.height)) / 340,
      scaleX: frontMix + (1 - frontMix) * Math.max(0.32, Math.abs(Math.cos(theta))),
      rotation: 0,
      alpha: 1,
      dim: clamp((1 - (zNorm + 1) * 0.5) * (v.depthFade / 100) * (1 - frontMix), 0, 0.8),
      depth: Math.round(50 + zNorm * 50 + frontMix * 30),
    };
  },
};

// ---------------------------------------------------------------------------
// 12. Tumble Ring
// ---------------------------------------------------------------------------
export const hxTumbleRing: Template = {
  meta: {
    id: 'hx-tumble-ring',
    name: 'Tumble Ring',
    group: 'HorizonX · Rings & Entrances',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Cards', type: 'slider', min: 5, max: 14, step: 1, default: 7, section: 'Layout' },
    { key: 'ringSize', label: 'Ring size', type: 'slider', min: 40, max: 95, step: 1, default: 84, unit: '%', section: 'Layout' },
    { key: 'viewFromAbove', label: 'View from above', type: 'slider', min: 0, max: 30, step: 0.5, default: 8.9, unit: '°', section: 'Depth' },
    { key: 'cardHeight', label: 'Card height', type: 'slider', min: 30, max: 120, step: 2, default: 66, unit: '%', section: 'Layout' },
    { key: 'turnSpeed', label: 'Turn speed', type: 'slider', min: 0, max: 3, step: 0.05, default: 1, unit: '×', section: 'Motion' },
    { key: 'autoScroll', label: 'Playback', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const laps = v.autoScroll === 'on' ? Math.max(1, Math.round(v.turnSpeed)) : 0;
    const theta = (index / Math.max(1, count) + t * laps) * Math.PI * 2;
    const tumble = Math.sin(t * Math.PI * 2) * 0.25;
    const r = ctx.width * 0.36 * (v.ringSize / 100);
    const elev = Math.sin((v.viewFromAbove * Math.PI) / 180 + tumble);
    const x = Math.sin(theta) * r;
    const zNorm = Math.cos(theta);
    const y = zNorm * r * elev;
    return {
      x,
      y,
      scale: (v.cardHeight / 100) * 0.68 * (0.8 + zNorm * 0.22),
      scaleX: Math.max(0.22, Math.abs(Math.cos(theta))),
      rotation: Math.sin(theta) * tumble * 0.4,
      alpha: clamp(0.45 + (zNorm + 1) * 0.28, 0.35, 1),
      dim: clamp((1 - (zNorm + 1) * 0.5) * 0.35, 0, 0.6),
      depth: Math.round(50 + zNorm * 50),
    };
  },
};

// ---------------------------------------------------------------------------
// 13. Orbit Cards
// ---------------------------------------------------------------------------
export const hxOrbitCards: Template = {
  meta: {
    id: 'hx-orbit-cards',
    name: 'Orbit Cards',
    group: 'HorizonX · Rings & Entrances',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Cards', type: 'slider', min: 4, max: 14, step: 1, default: 10, section: 'Layout' },
    { key: 'radius', label: 'Orbit radius', type: 'slider', min: 140, max: 340, step: 5, default: 250, unit: 'px', section: 'Layout' },
    { key: 'cardWidth', label: 'Card width', type: 'slider', min: 90, max: 180, step: 2, default: 116, unit: 'px', section: 'Layout' },
    { key: 'direction', label: 'Direction', type: 'toggle', options: ['clockwise', 'counterclockwise'], default: 'clockwise', section: 'Motion' },
    { key: 'cards', label: 'Cards orientation', type: 'toggle', options: ['tangent', 'upright'], default: 'tangent', section: 'Depth' },
    { key: 'speed', label: 'Orbit speed', type: 'slider', min: 0.25, max: 2.5, step: 0.05, default: 1, unit: '×', section: 'Motion' },
    { key: 'autoplay', label: 'Autoplay', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const dir = v.direction === 'counterclockwise' ? -1 : 1;
    const laps = v.autoplay === 'on' ? Math.max(1, Math.round(v.speed)) : 0;
    const theta = (index / Math.max(1, count) + dir * t * laps) * Math.PI * 2;
    const r = v.radius * (Math.min(ctx.width, ctx.height) / 720);
    return {
      x: Math.cos(theta) * r,
      y: Math.sin(theta) * r,
      scale: v.cardWidth / 340,
      rotation: v.cards === 'tangent' ? theta + Math.PI * 0.5 : 0,
      alpha: 1,
      depth: 50 + index,
    };
  },
};

export const ringsWheelsAndEntrancesTemplates: Template[] = [
  hxPulseOrbit,
  hxHelixCards,
  hxVortexGallery,
  hxEntranceBloom,
  hxEntranceOrbit,
  hxEntranceSweep,
  hxRotatingGallery,
  hxTwistBand,
  hxWorksWheel,
  hxImageWheel3D,
  hxFocalRingCarousel,
  hxTumbleRing,
  hxOrbitCards,
];
