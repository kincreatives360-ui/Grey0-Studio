import type { Template, LayerTransform } from '@/lib/types';
import { clamp, frac, loopCycles, smooth } from '@/lib/motion';
import type { EasingSpec } from '@/lib/easing';

const EASE_FLOW: EasingSpec = { id: 'flow', bezier: [0.22, 1, 0.36, 1] };

function wrapOffset(raw: number, span: number): number {
  if (span <= 0) return raw;
  return ((raw % span) + span * 1.5) % span - span * 0.5;
}

// ---------------------------------------------------------------------------
// 1. Reel Flux
// ---------------------------------------------------------------------------
export const hxReelFlux: Template = {
  meta: {
    id: 'hx-reel-flux',
    name: 'Reel Flux',
    group: 'HorizonX · Sliders & Carousels',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Photos', type: 'slider', min: 4, max: 20, step: 1, default: 10, section: 'Layout' },
    { key: 'photoWidth', label: 'Photo width', type: 'slider', min: 15, max: 70, step: 1, default: 42, unit: '%', section: 'Layout' },
    { key: 'photoRatio', label: 'Photo ratio', type: 'slider', min: 0.6, max: 2.2, step: 0.05, default: 1.67, section: 'Layout' },
    { key: 'gap', label: 'Gap', type: 'slider', min: 0, max: 60, step: 1, default: 9, unit: 'px', section: 'Layout' },
    { key: 'waveStrength', label: 'Wave strength', type: 'slider', min: 0, max: 120, step: 2, default: 42, unit: 'px', section: 'Motion' },
    { key: 'waveFreq', label: 'Wave frequency', type: 'slider', min: 0.5, max: 4, step: 0.1, default: 1.6, section: 'Motion' },
    { key: 'edgeFlare', label: 'Edge flare', type: 'slider', min: 0, max: 2, step: 0.05, default: 1, section: 'Finish' },
    { key: 'edgeZone', label: 'Edge zone', type: 'slider', min: 5, max: 45, step: 1, default: 26, unit: '%', section: 'Finish' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0.25, max: 3, step: 0.05, default: 1, unit: '×', section: 'Motion' },
    { key: 'autoplay', label: 'Autoplay', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const cardW = (v.photoWidth / 100) * ctx.width;
    const pitch = cardW + v.gap;
    const span = pitch * count;
    const laps = v.autoplay === 'on' ? Math.max(1, Math.round(v.speed)) : 0;
    const travel = t * laps * span;
    const x = wrapOffset(index * pitch - travel, span);
    const normX = clamp(x / Math.max(1, ctx.width * 0.5), -1.4, 1.4);
    const waveY = Math.sin(normX * Math.PI * v.waveFreq + t * Math.PI * 2) * v.waveStrength;
    const edgeThresh = 1 - v.edgeZone / 100;
    const edgeAmt = clamp((Math.abs(normX) - edgeThresh) / Math.max(0.05, 1 - edgeThresh), 0, 1);
    return {
      x,
      y: waveY,
      scale: (cardW / 340) * (1 + edgeAmt * 0.06 * v.edgeFlare),
      scaleX: 1 + edgeAmt * 0.12 * v.edgeFlare,
      rotation: Math.cos(normX * Math.PI * v.waveFreq + t * Math.PI * 2) * 0.06,
      skewY: normX * 0.08 * v.edgeFlare,
      alpha: clamp(1 - Math.max(0, Math.abs(normX) - 1.05) * 2, 0, 1),
      depth: 50 - Math.abs(normX) * 15,
    };
  },
};

// ---------------------------------------------------------------------------
// 2. Tunnel Fold Slider
// ---------------------------------------------------------------------------
export const hxTunnelFoldSlider: Template = {
  meta: {
    id: 'hx-tunnel-fold-slider',
    name: 'Tunnel Fold Slider',
    group: 'HorizonX · Sliders & Carousels',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Photos', type: 'slider', min: 6, max: 28, step: 1, default: 12, section: 'Layout' },
    { key: 'cardSpacing', label: 'Card spacing', type: 'slider', min: 0.6, max: 1.6, step: 0.02, default: 1.06, unit: '×', section: 'Layout' },
    { key: 'doorFold', label: 'Door fold', type: 'slider', min: 0, max: 2, step: 0.05, default: 1, section: 'Depth' },
    { key: 'exitStretch', label: 'Exit stretch', type: 'slider', min: 0, max: 2, step: 0.05, default: 1, section: 'Finish' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0.25, max: 2.5, step: 0.05, default: 1, unit: '×', section: 'Motion' },
    { key: 'autoScroll', label: 'Playback', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const p = v.autoScroll === 'on'
      ? frac(t * Math.max(1, Math.round(v.speed)) + index / Math.max(1, count))
      : index / Math.max(1, count);
    // Closed ellipse tunnel from deep center out toward lens
    const theta = p * Math.PI * 2;
    const rx = ctx.width * 0.36 * v.cardSpacing;
    const ry = ctx.height * 0.22;
    const x = Math.sin(theta) * rx;
    const zNorm = (1 - Math.cos(theta)) * 0.5; // 0 = far, 1 = near lens
    const y = Math.cos(theta) * ry * 0.35;
    const fold = Math.sin(theta) * 0.55 * v.doorFold;
    const exitEdge = clamp((zNorm - 0.72) / 0.28, 0, 1);
    return {
      x,
      y,
      scale: 0.25 + Math.pow(zNorm, 1.35) * 0.92,
      scaleX: Math.max(0.18, Math.cos(fold)) * (1 + exitEdge * 0.32 * v.exitStretch),
      skewY: fold * 0.35,
      rotation: fold * 0.12,
      pivot: { x: x >= 0 ? -0.5 : 0.5, y: 0 },
      alpha: clamp(smooth(zNorm * 1.6) * (1 - Math.max(0, zNorm - 0.92) * 8), 0, 1),
      dim: clamp((1 - zNorm) * 0.65, 0, 0.75),
      depth: Math.round(zNorm * 100),
    };
  },
};

// ---------------------------------------------------------------------------
// 3. Glass Exit Carousel
// ---------------------------------------------------------------------------
export const hxGlassExitCarousel: Template = {
  meta: {
    id: 'hx-glass-exit-carousel',
    name: 'Glass Exit Carousel',
    group: 'HorizonX · Sliders & Carousels',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Cards', type: 'slider', min: 4, max: 12, step: 1, default: 9, section: 'Layout' },
    { key: 'cardSize', label: 'Card size', type: 'slider', min: 160, max: 380, step: 10, default: 260, unit: 'px', section: 'Layout' },
    { key: 'glassStrength', label: 'Glass strength', type: 'slider', min: 0, max: 2, step: 0.05, default: 1, section: 'Depth' },
    { key: 'flareLength', label: 'Flare length', type: 'slider', min: 0, max: 2, step: 0.05, default: 1, section: 'Finish' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0.25, max: 2, step: 0.05, default: 1, unit: '×', section: 'Motion' },
    { key: 'autoScroll', label: 'Playback', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const steps = v.autoScroll === 'on' ? Math.max(1, Math.abs(loopCycles(v.speed, ctx.duration, count))) : 0;
    const progress = t * steps;
    const pitch = v.cardSize * 0.92;
    const span = pitch * count;
    const d = wrapOffset(index * pitch - progress * pitch, span);
    const norm = clamp(d / Math.max(1, ctx.width * 0.45), -1.4, 1.4);
    const absN = Math.abs(norm);
    // Diagonal conveyor: lower-right to upper-left
    const x = d * 0.85;
    const y = d * 0.48 - Math.max(0, absN - 0.65) * 90 * v.glassStrength;
    const exitFlare = clamp((absN - 0.55) / 0.5, 0, 1);
    return {
      x,
      y,
      scale: (v.cardSize / 340) * (1 + exitFlare * 0.22 * v.flareLength),
      scaleX: 1 + exitFlare * 0.25 * v.flareLength,
      rotation: -0.22 - exitFlare * 0.18 * v.glassStrength,
      skewX: exitFlare * 0.28 * v.glassStrength,
      alpha: clamp(1 - Math.max(0, absN - 0.9) * 2.2, 0, 1),
      dim: clamp(exitFlare * 0.25, 0, 0.5),
      depth: 100 - absN * 30,
    };
  },
};

// ---------------------------------------------------------------------------
// 4. Paper Carousel
// ---------------------------------------------------------------------------
export const hxPaperCarousel: Template = {
  meta: {
    id: 'hx-paper-carousel',
    name: 'Paper Carousel',
    group: 'HorizonX · Sliders & Carousels',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Cards', type: 'slider', min: 3, max: 12, step: 1, default: 7, section: 'Layout' },
    { key: 'cardsInView', label: 'Cards in view', type: 'slider', min: 3, max: 9, step: 1, default: 5, section: 'Layout' },
    { key: 'gap', label: 'Gap', type: 'slider', min: 0, max: 60, step: 1, default: 15, unit: '%', section: 'Layout' },
    { key: 'tilt', label: 'Tilt', type: 'slider', min: 0, max: 25, step: 1, default: 10, unit: '°', section: 'Depth' },
    { key: 'crumple', label: 'Crumple', type: 'slider', min: 0, max: 1.5, step: 0.05, default: 1, section: 'Depth' },
    { key: 'roll', label: 'Roll', type: 'slider', min: 0, max: 1, step: 0.02, default: 0.27, section: 'Depth' },
    { key: 'direction', label: 'Direction', type: 'toggle', options: ['forward', 'backward'], default: 'forward', section: 'Motion' },
    { key: 'speed', label: 'Step speed', type: 'slider', min: 0.25, max: 2.5, step: 0.05, default: 1, unit: '×', section: 'Motion' },
    { key: 'autoplay', label: 'Autoplay', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const dir = v.direction === 'backward' ? -1 : 1;
    const laps = v.autoplay === 'on' ? Math.max(1, Math.round(v.speed)) : 0;
    const cardW = (ctx.width * 0.72) / Math.max(2, v.cardsInView - 1);
    const pitch = cardW * (1 + v.gap / 100);
    const span = pitch * count;
    const x = wrapOffset(index * pitch - dir * t * laps * span, span);
    const norm = clamp(x / Math.max(1, ctx.width * 0.45), -1.5, 1.5);
    const absN = Math.abs(norm);
    const crumpleAmt = clamp(absN * v.crumple, 0, 1.2);
    return {
      x,
      y: crumpleAmt * 18 * v.roll,
      scale: (cardW / 340) * (1.12 - crumpleAmt * 0.36),
      scaleX: clamp(1 - crumpleAmt * 0.32, 0.35, 1),
      scaleY: clamp(1 - crumpleAmt * 0.22, 0.45, 1),
      rotation: (norm * v.tilt * Math.PI) / 180 + Math.sin(index * 1.9) * crumpleAmt * 0.14,
      skewX: norm * crumpleAmt * 0.16,
      alpha: clamp(1 - Math.max(0, absN - 1.05) * 2, 0, 1),
      dim: clamp(crumpleAmt * 0.28, 0, 0.5),
      depth: 100 - absN * 35,
    };
  },
};

// ---------------------------------------------------------------------------
// 5. Glass Edge Slider  &  6. Prism Edge Slider
// ---------------------------------------------------------------------------
function makeEdgeSlider(id: string, name: string, hasPrism: boolean): Template {
  return {
    meta: {
      id,
      name,
      group: 'HorizonX · Sliders & Carousels',
      defaultEasing: EASE_FLOW,
    },
    controls: [
      { key: 'count', label: 'Photos', type: 'slider', min: 4, max: 16, step: 1, default: hasPrism ? 10 : 8, section: 'Layout' },
      { key: 'cardSize', label: 'Card size', type: 'slider', min: 0.6, max: 1.4, step: 0.02, default: 1, unit: '×', section: 'Layout' },
      { key: 'glassStrength', label: 'Glass strength', type: 'slider', min: 0, max: 2, step: 0.05, default: 1, section: 'Depth' },
      { key: 'rimDepth', label: 'Rim depth', type: 'slider', min: 0.5, max: 2, step: 0.05, default: 1, unit: '×', section: 'Depth' },
      ...(hasPrism ? [{ key: 'prismExit', label: 'Prism exit', type: 'slider' as const, min: 0, max: 3, step: 0.05, default: 2, section: 'Finish' as const }] : []),
      { key: 'speed', label: 'Speed', type: 'slider', min: 0.25, max: 2.5, step: 0.05, default: 1, unit: '×', section: 'Motion' },
      { key: 'autoScroll', label: 'Playback', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
    ],
    transform: (frame, index, count, v, ctx): LayerTransform => {
      const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
      const cardH = ctx.height * 0.58 * v.cardSize;
      const pitch = cardH * 1.08;
      const span = pitch * count;
      const laps = v.autoScroll === 'on' ? Math.max(1, Math.round(v.speed)) : 0;
      // Stepped beat motion
      const rawStep = t * laps * count;
      const whole = Math.floor(rawStep);
      const fracStep = smooth(clamp(frac(rawStep) / 0.72, 0, 1));
      const y = wrapOffset(index * pitch - (whole + fracStep) * pitch, span);
      const norm = clamp(y / Math.max(1, ctx.height * 0.5), -1.5, 1.5);
      const absN = Math.abs(norm);
      const rimAmt = clamp((absN - 0.52) / 0.48, 0, 1) * v.glassStrength;
      const prismBoost = hasPrism ? (v.prismExit ?? 2) * 0.14 : 0;
      return {
        x: 0,
        y,
        scale: (ctx.width * 0.62 * v.cardSize) / 340,
        scaleX: 1 + rimAmt * (0.18 * v.rimDepth + prismBoost),
        scaleY: Math.max(0.25, 1 - rimAmt * 0.42),
        rotation: 0,
        alpha: clamp(1 - Math.max(0, absN - 0.98) * 2.5, 0, 1),
        taper: { edge: norm >= 0 ? 'bottom' : 'top', ratio: clamp(1 + rimAmt * 0.18, 0.85, 1.25) },
        depth: 100 - absN * 30,
      };
    },
  };
}

export const hxGlassEdgeSlider = makeEdgeSlider('hx-glass-edge-slider', 'Glass Edge Slider', false);
export const hxPrismEdgeSlider = makeEdgeSlider('hx-prism-edge-slider', 'Prism Edge Slider', true);

// ---------------------------------------------------------------------------
// 7. Cinema Arc Carousel
// ---------------------------------------------------------------------------
export const hxCinemaArcCarousel: Template = {
  meta: {
    id: 'hx-cinema-arc-carousel',
    name: 'Cinema Arc Carousel',
    group: 'HorizonX · Sliders & Carousels',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Screens', type: 'slider', min: 3, max: 16, step: 1, default: 8, section: 'Layout' },
    { key: 'sideScale', label: 'Side screen size', type: 'slider', min: 0.45, max: 0.9, step: 0.02, default: 0.82, unit: '×', section: 'Layout' },
    { key: 'arcCurvature', label: 'Arc curvature', type: 'slider', min: 0.15, max: 1.45, step: 0.02, default: 1.2, section: 'Depth' },
    { key: 'screenSpacing', label: 'Screen spacing', type: 'slider', min: 0.06, max: 0.34, step: 0.01, default: 0.12, section: 'Layout' },
    { key: 'transitionBlur', label: 'Transition blur', type: 'slider', min: 0, max: 1.5, step: 0.05, default: 0.85, section: 'Finish' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0.25, max: 2, step: 0.05, default: 1, unit: '×', section: 'Motion' },
    { key: 'autoplay', label: 'Autoplay', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const laps = v.autoplay === 'on' ? Math.max(1, Math.round(v.speed)) : 0;
    const slot = wrapOffset(index - t * laps * count, count);
    const theta = slot * (0.48 + v.screenSpacing);
    const radius = ctx.width * (0.55 / Math.max(0.25, v.arcCurvature));
    const x = Math.sin(theta) * radius;
    const zPush = (Math.cos(theta) - 1) * 0.45;
    const absS = Math.abs(slot);
    const centerMix = clamp(1 - absS, 0, 1);
    const baseScale = (ctx.width * 0.46) / 340;
    const scale = baseScale * (v.sideScale + centerMix * (1 - v.sideScale) + zPush * 0.25);
    return {
      x,
      y: Math.abs(Math.sin(theta)) * 18 * v.arcCurvature,
      scale: Math.max(0.2, scale),
      scaleX: clamp(Math.cos(theta * 0.65), 0.4, 1),
      rotation: 0,
      skewY: -Math.sin(theta) * 0.18 * v.arcCurvature,
      alpha: clamp(1 - Math.max(0, absS - 1.6) * 0.9, 0, 1),
      dim: clamp((1 - centerMix) * 0.35, 0, 0.6),
      depth: 100 - absS * 25,
    };
  },
};

// ---------------------------------------------------------------------------
// 8. Curved Ribbon Carousel
// ---------------------------------------------------------------------------
export const hxCurvedRibbonCarousel: Template = {
  meta: {
    id: 'hx-curved-ribbon-carousel',
    name: 'Curved Ribbon Carousel',
    group: 'HorizonX · Sliders & Carousels',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Cards', type: 'slider', min: 4, max: 14, step: 1, default: 10, section: 'Layout' },
    { key: 'cardGap', label: 'Card gap', type: 'slider', min: 0.04, max: 0.32, step: 0.02, default: 0.14, section: 'Layout' },
    { key: 'curvature', label: 'Curvature', type: 'slider', min: 0.2, max: 1, step: 0.05, default: 0.6, section: 'Depth' },
    { key: 'tilt', label: 'Tilt', type: 'slider', min: 0, max: 22, step: 1, default: 6, unit: '°', section: 'Depth' },
    { key: 'depthFade', label: 'Depth fade', type: 'slider', min: 0, max: 0.85, step: 0.05, default: 0.55, section: 'Finish' },
    { key: 'direction', label: 'Direction', type: 'toggle', options: ['left', 'right'], default: 'left', section: 'Motion' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 2.4, step: 0.05, default: 0.65, unit: '×', section: 'Motion' },
    { key: 'autoScroll', label: 'Auto scroll', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const dir = v.direction === 'right' ? -1 : 1;
    const laps = v.autoScroll === 'on' ? Math.max(1, Math.round(v.speed * 1.5)) : 0;
    const pitch = (180 * (1 + v.cardGap));
    const span = pitch * count;
    const s = wrapOffset(index * pitch - dir * t * laps * span, span);
    const norm = clamp(s / Math.max(1, ctx.width * 0.55), -1.4, 1.4);
    const arcY = (norm * norm) * 75 * v.curvature - norm * Math.tan((v.tilt * Math.PI) / 180) * 140;
    const scale = 0.68 - Math.abs(norm) * 0.22 * v.curvature + (norm < 0 ? Math.abs(norm) * 0.14 : 0);
    return {
      x: s * 0.92,
      y: arcY,
      scale: Math.max(0.25, scale),
      skewY: norm * 0.18 * v.curvature,
      rotation: (v.tilt * Math.PI) / 180 * 0.3,
      alpha: clamp(1 - Math.max(0, Math.abs(norm) - 1.05) * 2, 0, 1),
      dim: clamp(Math.max(0, norm) * v.depthFade, 0, 0.85),
      depth: 100 - norm * 30,
    };
  },
};

// ---------------------------------------------------------------------------
// 9. Diagonal Convex Carousel
// ---------------------------------------------------------------------------
export const hxDiagonalConvexCarousel: Template = {
  meta: {
    id: 'hx-diagonal-convex-carousel',
    name: 'Diagonal Convex Carousel',
    group: 'HorizonX · Sliders & Carousels',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Cards', type: 'slider', min: 4, max: 12, step: 1, default: 7, section: 'Layout' },
    { key: 'cardGap', label: 'Card gap', type: 'slider', min: 0.06, max: 0.4, step: 0.02, default: 0.22, section: 'Layout' },
    { key: 'diagonalAngle', label: 'Diagonal angle', type: 'slider', min: -35, max: 35, step: 1, default: 18, unit: '°', section: 'Depth' },
    { key: 'convexBulge', label: 'Convex bulge', type: 'slider', min: 0.8, max: 3.4, step: 0.05, default: 2.85, section: 'Depth' },
    { key: 'direction', label: 'Direction', type: 'toggle', options: ['left', 'right'], default: 'left', section: 'Motion' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 2.4, step: 0.05, default: 1, unit: '×', section: 'Motion' },
    { key: 'autoScroll', label: 'Auto scroll', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const dir = v.direction === 'right' ? -1 : 1;
    const laps = v.autoScroll === 'on' ? Math.max(1, Math.round(v.speed)) : 0;
    const pitch = 210 * (1 + v.cardGap);
    const span = pitch * count;
    const rawS = wrapOffset(index * pitch - dir * t * laps * span, span);
    const norm = clamp(rawS / Math.max(1, ctx.width * 0.5), -1.4, 1.4);
    const bulge = Math.exp(-norm * norm * 2.2) * (v.convexBulge / 2.85);
    const rad = (v.diagonalAngle * Math.PI) / 180;
    const x = rawS * Math.cos(rad);
    const y = rawS * Math.sin(rad) - bulge * 22;
    return {
      x,
      y,
      scale: 0.54 + bulge * 0.48,
      skewY: norm * 0.14,
      rotation: rad * 0.25,
      alpha: clamp(1 - Math.max(0, Math.abs(norm) - 1.05) * 2, 0, 1),
      dim: clamp((1 - bulge) * 0.42, 0, 0.65),
      depth: Math.round(40 + bulge * 60),
    };
  },
};

// ---------------------------------------------------------------------------
// 10. Prism Wing Carousel
// ---------------------------------------------------------------------------
export const hxPrismWingCarousel: Template = {
  meta: {
    id: 'hx-prism-wing-carousel',
    name: 'Prism Wing Carousel',
    group: 'HorizonX · Sliders & Carousels',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Cards', type: 'slider', min: 5, max: 16, step: 1, default: 7, section: 'Layout' },
    { key: 'cardSize', label: 'Card size', type: 'slider', min: 0.65, max: 1.25, step: 0.02, default: 1, unit: '×', section: 'Layout' },
    { key: 'wingAngle', label: 'Wing angle', type: 'slider', min: 0.15, max: 1.5, step: 0.02, default: 1, unit: '×', section: 'Depth' },
    { key: 'wingSpread', label: 'Wing spread', type: 'slider', min: 0.5, max: 1.05, step: 0.01, default: 0.76, unit: '×', section: 'Layout' },
    { key: 'wingBlur', label: 'Wing frost', type: 'slider', min: 0, max: 1.6, step: 0.02, default: 1, section: 'Finish' },
    { key: 'speed', label: 'Slide speed', type: 'slider', min: 0.25, max: 2, step: 0.05, default: 1, unit: '×', section: 'Motion' },
    { key: 'autoScroll', label: 'Playback', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const laps = v.autoScroll === 'on' ? Math.max(1, Math.round(v.speed)) : 0;
    const slot = wrapOffset(index - t * laps * count, count);
    const absS = Math.abs(slot);
    const centerMix = clamp(1 - absS, 0, 1);
    const wingX = slot * ctx.width * 0.24 * v.wingSpread;
    const hingeScaleX = 0.52 + centerMix * 0.48;
    return {
      x: wingX,
      y: Math.pow(absS, 1.3) * 14,
      scale: 0.72 * v.cardSize * (0.78 + centerMix * 0.26),
      scaleX: clamp(1 - (1 - hingeScaleX) * v.wingAngle * 0.65, 0.35, 1),
      skewY: slot * 0.14 * v.wingAngle,
      rotation: 0,
      alpha: clamp(1 - Math.max(0, absS - 2.2) * 1.1, 0, 1),
      dim: clamp((1 - centerMix) * 0.32 * v.wingBlur, 0, 0.55),
      depth: 100 - absS * 20,
    };
  },
};

// ---------------------------------------------------------------------------
// 11. Interior Glitch Gallery
// ---------------------------------------------------------------------------
export const hxInteriorGlitchGallery: Template = {
  meta: {
    id: 'hx-interior-glitch-gallery',
    name: 'Interior Glitch Gallery',
    group: 'HorizonX · Sliders & Carousels',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Cards', type: 'slider', min: 4, max: 12, step: 1, default: 7, section: 'Layout' },
    { key: 'cardWidth', label: 'Card width', type: 'slider', min: 25, max: 80, step: 1, default: 47, unit: '%', section: 'Layout' },
    { key: 'gap', label: 'Gap', type: 'slider', min: 0, max: 20, step: 1, default: 7, unit: '%', section: 'Layout' },
    { key: 'curve', label: 'Curve', type: 'slider', min: 0, max: 0.4, step: 0.02, default: 0.12, section: 'Depth' },
    { key: 'burstStrength', label: 'Burst strength', type: 'slider', min: 0, max: 2, step: 0.05, default: 1, section: 'Finish' },
    { key: 'badSignal', label: 'Bad signal', type: 'slider', min: 0, max: 2, step: 0.05, default: 1, section: 'Finish' },
    { key: 'driftSpeed', label: 'Drift speed', type: 'slider', min: 0, max: 2, step: 0.05, default: 1, unit: '×', section: 'Motion' },
    { key: 'autoScroll', label: 'Playback', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const cardW = (v.cardWidth / 100) * ctx.width;
    const pitch = cardW * (1 + v.gap / 100);
    const span = pitch * count;
    const laps = v.autoScroll === 'on' ? Math.max(1, Math.round(v.driftSpeed)) : 0;
    const x = wrapOffset(index * pitch - t * laps * span, span);
    const norm = clamp(x / Math.max(1, ctx.width * 0.5), -1.4, 1.4);
    const absN = Math.abs(norm);
    const center = clamp(1 - absN * 1.4, 0, 1);
    const glitchGate = Math.sin(t * Math.PI * 12) > 0.72 ? 1 : 0;
    const jitterX = glitchGate * center * Math.sin(frame * 1.7 + index) * 14 * v.burstStrength;
    const jitterSkew = glitchGate * center * Math.cos(frame * 2.3) * 0.08 * v.badSignal;
    return {
      x: x + jitterX,
      y: -(norm * norm) * 120 * v.curve,
      scale: (cardW / 340) * (1 - absN * 0.12),
      skewX: jitterSkew,
      rotation: 0,
      alpha: clamp(1 - Math.max(0, absN - 1.05) * 2, 0, 1),
      dim: clamp(absN * 0.25, 0, 0.5),
      depth: 100 - absN * 25,
    };
  },
};

// ---------------------------------------------------------------------------
// 12. Drip Fall Carousel
// ---------------------------------------------------------------------------
export const hxDripFallCarousel: Template = {
  meta: {
    id: 'hx-drip-fall-carousel',
    name: 'Drip Fall Carousel',
    group: 'HorizonX · Sliders & Carousels',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Drops', type: 'slider', min: 4, max: 12, step: 1, default: 10, section: 'Layout' },
    { key: 'dropSize', label: 'Drop size', type: 'slider', min: 70, max: 130, step: 2, default: 100, unit: '%', section: 'Layout' },
    { key: 'arc', label: 'Arc', type: 'slider', min: 0, max: 30, step: 1, default: 14, section: 'Depth' },
    { key: 'fallSpeed', label: 'Fall speed', type: 'slider', min: 10, max: 100, step: 2, default: 42, unit: '%', section: 'Motion' },
    { key: 'autoplay', label: 'Autoplay', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const laps = v.autoplay === 'on' ? Math.max(1, Math.round(v.fallSpeed / 35)) : 0;
    const pitch = ctx.height * 0.34;
    const span = pitch * count;
    // Falls top -> bottom
    const y = wrapOffset(index * pitch + t * laps * span, span);
    const norm = clamp(y / Math.max(1, ctx.height * 0.5), -1.4, 1.4);
    const absN = Math.abs(norm);
    const stretch = 1 + Math.pow(absN, 1.8) * 0.65;
    const arcX = Math.sin(norm * Math.PI * 0.65) * v.arc * 2.5;
    return {
      x: arcX,
      y,
      scale: (v.dropSize / 100) * 0.65 * (1 - absN * 0.16),
      scaleX: 1 / Math.sqrt(stretch),
      scaleY: stretch,
      rotation: 0,
      alpha: clamp(1 - Math.max(0, absN - 0.92) * 2.2, 0, 1),
      dim: clamp(absN * 0.2, 0, 0.45),
      depth: 100 - absN * 20,
    };
  },
};

// ---------------------------------------------------------------------------
// 13. Bubble Trash
// ---------------------------------------------------------------------------
export const hxBubbleTrash: Template = {
  meta: {
    id: 'hx-bubble-trash',
    name: 'Bubble Trash',
    group: 'HorizonX · Sliders & Carousels',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Bubbles', type: 'slider', min: 6, max: 30, step: 1, default: 16, section: 'Layout' },
    { key: 'bubbleSize', label: 'Bubble size', type: 'slider', min: 60, max: 140, step: 2, default: 100, unit: '%', section: 'Layout' },
    { key: 'suctionSpeed', label: 'Suction speed', type: 'slider', min: 0.5, max: 2, step: 0.05, default: 1, unit: '×', section: 'Motion' },
    { key: 'autoScroll', label: 'Auto cycle', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const p = v.autoScroll === 'on' ? frac(t * Math.max(1, Math.round(v.suctionSpeed))) : 0.25;
    // Float (0..0.55), suction dive to bottom center (0.55..0.85), pop back (0.85..1)
    const angle = (index / Math.max(1, count)) * Math.PI * 2 + 0.5;
    const ring = 0.2 + ((index * 19) % 7) * 0.055;
    const floatX = Math.cos(angle + t * Math.PI * 2 * 0.5) * ctx.width * ring;
    const floatY = Math.sin(angle + t * Math.PI * 2 * 0.5) * ctx.height * ring * 0.72;
    const suction = p > 0.55 && p < 0.85 ? smooth((p - 0.55) / 0.3) : 0;
    const pop = p >= 0.85 ? smooth((p - 0.85) / 0.15) : 1;
    const x = floatX * (1 - suction) * pop;
    const y = floatY * (1 - suction) + suction * (ctx.height * 0.36) - (1 - pop) * ctx.height * 0.25;
    return {
      x,
      y,
      scale: (v.bubbleSize / 100) * 0.42 * (1 - suction * 0.72) * (0.3 + pop * 0.7),
      scaleY: 1 + suction * 0.35,
      rotation: Math.sin(t * Math.PI * 2 + index) * 0.12,
      alpha: clamp(1 - suction * 0.85, 0.1, 1),
      depth: 50 + index,
    };
  },
};

// ---------------------------------------------------------------------------
// 14. Skewed Carousel
// ---------------------------------------------------------------------------
export const hxSkewedCarousel: Template = {
  meta: {
    id: 'hx-skewed-carousel',
    name: 'Skewed Carousel',
    group: 'HorizonX · Sliders & Carousels',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Slides', type: 'slider', min: 4, max: 14, step: 1, default: 10, section: 'Layout' },
    { key: 'cardWidth', label: 'Card width', type: 'slider', min: 140, max: 280, step: 5, default: 200, unit: 'px', section: 'Layout' },
    { key: 'rotation', label: 'Rotation', type: 'slider', min: 0, max: 85, step: 1, default: 60, unit: '°', section: 'Depth' },
    { key: 'inactiveScale', label: 'Inactive scale', type: 'slider', min: 0.6, max: 1, step: 0.02, default: 0.85, section: 'Layout' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0.5, max: 2, step: 0.05, default: 1, unit: '×', section: 'Motion' },
    { key: 'autoplay', label: 'Autoplay', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const laps = v.autoplay === 'on' ? Math.max(1, Math.round(v.speed)) : 0;
    const pitch = v.cardWidth * 1.15;
    const span = pitch * count;
    const x = wrapOffset(index * pitch - t * laps * span, span);
    const norm = clamp(x / Math.max(1, ctx.width * 0.48), -1.4, 1.4);
    const absN = Math.abs(norm);
    const center = clamp(1 - absN * 1.3, 0, 1);
    const rotRad = (norm * v.rotation * Math.PI) / 180;
    const scale = (v.cardWidth / 340) * (v.inactiveScale + center * (1 - v.inactiveScale));
    return {
      x,
      y: 0,
      scale,
      scaleX: Math.max(0.28, Math.cos(clamp(rotRad * 0.75, -1.2, 1.2))),
      skewY: norm * 0.18 * v.speed,
      rotation: 0,
      alpha: clamp(1 - Math.max(0, absN - 1.05) * 2, 0, 1),
      dim: clamp((1 - center) * 0.3, 0, 0.5),
      depth: 100 - absN * 25,
    };
  },
};

// ---------------------------------------------------------------------------
// 15. Pixel Scan
// ---------------------------------------------------------------------------
export const hxPixelScan: Template = {
  meta: {
    id: 'hx-pixel-scan',
    name: 'Pixel Scan',
    group: 'HorizonX · Sliders & Carousels',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Layers', type: 'slider', min: 3, max: 12, step: 1, default: 6, section: 'Layout' },
    { key: 'direction', label: 'Direction', type: 'pills', options: ['across', 'down', 'radial'], default: 'across', section: 'Motion' },
    { key: 'bandWidth', label: 'Band width', type: 'slider', min: 0.05, max: 0.6, step: 0.01, default: 0.2, section: 'Finish' },
    { key: 'grids', label: 'Scan passes', type: 'slider', min: 1, max: 6, step: 1, default: 3, section: 'Finish' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0.2, max: 2.5, step: 0.05, default: 0.75, unit: '×', section: 'Motion' },
    { key: 'hold', label: 'Hold', type: 'slider', min: 0, max: 3, step: 0.1, default: 0.6, unit: 's', section: 'Motion' },
    { key: 'autoScroll', label: 'Auto loop', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const p = v.autoScroll === 'on' ? frac(t * Math.max(1, Math.round(v.speed))) : 0.35;
    const cols = Math.min(3, count);
    const rows = Math.ceil(count / cols);
    const col = index % cols;
    const row = Math.floor(index / cols);
    const bx = (col - (cols - 1) / 2) * (ctx.width * 0.26);
    const by = (row - (rows - 1) / 2) * (ctx.height * 0.28);
    const coord = v.direction === 'down'
      ? (row / Math.max(1, rows - 1))
      : v.direction === 'radial'
        ? Math.hypot(col - (cols - 1) / 2, row - (rows - 1) / 2) / 1.5
        : (col / Math.max(1, cols - 1));
    const scanPos = frac(p * (1 + v.grids * 0.15));
    const dist = Math.abs(coord - scanPos);
    const hit = clamp(1 - dist / Math.max(0.05, v.bandWidth), 0, 1);
    return {
      x: bx + hit * Math.sin(frame * 1.4 + index) * 14,
      y: by,
      scale: 0.56 * (1 + hit * 0.08),
      skewX: hit * 0.14,
      rotation: 0,
      alpha: clamp(0.65 + hit * 0.35, 0, 1),
      depth: 40 + hit * 30,
    };
  },
};

export const carouselsAndSlidersTemplates: Template[] = [
  hxReelFlux,
  hxTunnelFoldSlider,
  hxGlassExitCarousel,
  hxPaperCarousel,
  hxGlassEdgeSlider,
  hxPrismEdgeSlider,
  hxCinemaArcCarousel,
  hxCurvedRibbonCarousel,
  hxDiagonalConvexCarousel,
  hxPrismWingCarousel,
  hxInteriorGlitchGallery,
  hxDripFallCarousel,
  hxBubbleTrash,
  hxSkewedCarousel,
  hxPixelScan,
];
