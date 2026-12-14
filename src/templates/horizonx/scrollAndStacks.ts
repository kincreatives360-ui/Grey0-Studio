import type { Template, LayerTransform, TransformCtx } from '@/lib/types';
import { clamp, frac, loopCycles, smooth } from '@/lib/motion';
import type { EasingSpec } from '@/lib/easing';

const EASE_FLOW: EasingSpec = { id: 'flow', bezier: [0.22, 1, 0.36, 1] };

function cardBox(w: number, ratio: number) {
  return { w, h: w / Math.max(0.25, ratio) };
}

function wrapOffset(raw: number, span: number): number {
  if (span <= 0) return raw;
  return ((raw % span) + span * 1.5) % span - span * 0.5;
}

// ---------------------------------------------------------------------------
// 1. Scroll Veil
// ---------------------------------------------------------------------------
export const hxScrollVeil: Template = {
  meta: {
    id: 'hx-scroll-veil',
    name: 'Scroll Veil',
    group: 'HorizonX · Scroll & Stack',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Cards', type: 'slider', min: 4, max: 12, step: 1, default: 6, section: 'Layout' },
    { key: 'cardWidth', label: 'Card width', type: 'slider', min: 140, max: 420, step: 5, default: 300, unit: 'px', section: 'Layout' },
    { key: 'cardRatio', label: 'Card ratio', type: 'slider', min: 0.5, max: 1.6, step: 0.02, default: 0.8, section: 'Layout' },
    { key: 'gap', label: 'Gap', type: 'slider', min: -220, max: 180, step: 4, default: -160, unit: 'px', section: 'Layout' },
    { key: 'sway', label: 'Sway', type: 'slider', min: 0, max: 240, step: 4, default: 120, unit: 'px', section: 'Motion' },
    { key: 'turn', label: 'Turn', type: 'slider', min: 0, max: 360, step: 5, default: 245, unit: '°', section: 'Depth' },
    { key: 'depth', label: 'Depth', type: 'slider', min: 0, max: 400, step: 5, default: 150, unit: 'px', section: 'Depth' },
    { key: 'blur', label: 'Veil fade', type: 'slider', min: 0, max: 40, step: 1, default: 15, unit: 'px', section: 'Finish' },
    { key: 'driftSpeed', label: 'Drift speed', type: 'slider', min: 0, max: 200, step: 2, default: 70, unit: 'px', section: 'Motion' },
    { key: 'autoScroll', label: 'Auto scroll', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const { h } = cardBox(v.cardWidth, v.cardRatio);
    const pitch = Math.max(40, h + v.gap);
    const span = pitch * count;
    const dir = v.autoScroll === 'on' ? 1 : 0;
    const travel = dir * t * loopCycles(v.driftSpeed / 70, ctx.duration, count) * pitch;
    const y = wrapOffset(index * pitch - travel, span);
    const norm = clamp(y / Math.max(1, ctx.height * 0.55), -1.5, 1.5);
    const absN = Math.abs(norm);
    const turnRad = (norm * v.turn * Math.PI) / 180;
    const scaleY = Math.max(0.14, Math.abs(Math.cos(turnRad * 0.45)));
    const swayX = Math.sin(norm * Math.PI * 0.85) * v.sway * 0.65;
    const scale = (v.cardWidth / 340) * (1 - absN * (v.depth / 900));
    const dim = clamp(absN * (v.blur / 32), 0, 0.72);
    const alpha = clamp(1 - Math.max(0, absN - 0.95) * 1.4, 0, 1);
    return {
      x: swayX,
      y,
      scale: Math.max(0.15, scale),
      scaleY,
      rotation: norm * 0.08,
      skewX: norm * 0.14,
      alpha,
      dim,
      taper: { edge: norm >= 0 ? 'bottom' : 'top', ratio: clamp(1 - absN * 0.25, 0.55, 1) },
      depth: 100 - absN * 50,
    };
  },
};

// ---------------------------------------------------------------------------
// 2. Scroll Snap
// ---------------------------------------------------------------------------
export const hxScrollSnap: Template = {
  meta: {
    id: 'hx-scroll-snap',
    name: 'Scroll Snap',
    group: 'HorizonX · Scroll & Stack',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Cards', type: 'slider', min: 4, max: 12, step: 1, default: 6, section: 'Layout' },
    { key: 'cardWidth', label: 'Card width', type: 'slider', min: 140, max: 420, step: 5, default: 300, unit: 'px', section: 'Layout' },
    { key: 'cardRatio', label: 'Card ratio', type: 'slider', min: 0.5, max: 1.6, step: 0.02, default: 0.8, section: 'Layout' },
    { key: 'gap', label: 'Gap', type: 'slider', min: -200, max: 180, step: 4, default: -112, unit: 'px', section: 'Layout' },
    { key: 'hinge', label: 'Hinge', type: 'slider', min: 0, max: 360, step: 5, default: 180, unit: '°', section: 'Depth' },
    { key: 'snapSharpness', label: 'Snap curve', type: 'slider', min: 1, max: 6, step: 0.2, default: 3.2, section: 'Motion' },
    { key: 'depth', label: 'Depth', type: 'slider', min: 0, max: 500, step: 10, default: 220, unit: 'px', section: 'Depth' },
    { key: 'driftSpeed', label: 'Drift speed', type: 'slider', min: 0, max: 200, step: 2, default: 46, unit: 'px', section: 'Motion' },
    { key: 'autoScroll', label: 'Auto scroll', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const { h } = cardBox(v.cardWidth, v.cardRatio);
    const pitch = Math.max(48, h + v.gap);
    const span = pitch * count;
    const travel = (v.autoScroll === 'on' ? 1 : 0) * t * loopCycles(v.driftSpeed / 46, ctx.duration, count) * pitch;
    const y = wrapOffset(index * pitch - travel, span);
    const norm = clamp(y / Math.max(1, ctx.height * 0.5), -1.5, 1.5);
    const absN = Math.abs(norm);
    // Hard hinge: holds flat near center, snaps rapidly past threshold
    const hingeProgress = Math.pow(clamp(absN, 0, 1), v.snapSharpness);
    const hingeRad = (hingeProgress * v.hinge * Math.PI) / 180;
    const scaleY = Math.max(0.12, Math.abs(Math.cos(hingeRad * 0.5)));
    const scale = (v.cardWidth / 340) * (1 - hingeProgress * (v.depth / 1100));
    return {
      x: 0,
      y,
      scale: Math.max(0.15, scale),
      scaleY,
      rotation: 0,
      alpha: clamp(1 - Math.max(0, absN - 1) * 1.6, 0, 1),
      dim: clamp(hingeProgress * 0.55, 0, 0.7),
      taper: { edge: norm >= 0 ? 'bottom' : 'top', ratio: clamp(1 - hingeProgress * 0.35, 0.5, 1) },
      depth: 100 - absN * 40,
    };
  },
};

// ---------------------------------------------------------------------------
// 3. Scroll Flare
// ---------------------------------------------------------------------------
export const hxScrollFlare: Template = {
  meta: {
    id: 'hx-scroll-flare',
    name: 'Scroll Flare',
    group: 'HorizonX · Scroll & Stack',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Cards', type: 'slider', min: 3, max: 10, step: 1, default: 6, section: 'Layout' },
    { key: 'cardWidth', label: 'Card width', type: 'slider', min: 120, max: 420, step: 5, default: 200, unit: 'px', section: 'Layout' },
    { key: 'cardRatio', label: 'Card ratio', type: 'slider', min: 0.5, max: 1.6, step: 0.02, default: 1, section: 'Layout' },
    { key: 'gap', label: 'Gap', type: 'slider', min: -100, max: 160, step: 2, default: 63, unit: 'px', section: 'Layout' },
    { key: 'perspective', label: 'Perspective', type: 'slider', min: 300, max: 2000, step: 20, default: 900, unit: 'px', section: 'Depth' },
    { key: 'hinge', label: 'Hinge', type: 'slider', min: 0, max: 360, step: 2, default: 62, unit: '°', section: 'Depth' },
    { key: 'depth', label: 'Depth', type: 'slider', min: 0, max: 900, step: 10, default: 420, unit: 'px', section: 'Depth' },
    { key: 'driftSpeed', label: 'Drift speed', type: 'slider', min: 0, max: 200, step: 2, default: 54, unit: 'px', section: 'Motion' },
    { key: 'autoScroll', label: 'Auto scroll', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const { h } = cardBox(v.cardWidth, v.cardRatio);
    const pitch = Math.max(40, h + v.gap);
    const span = pitch * count;
    const travel = (v.autoScroll === 'on' ? 1 : 0) * t * loopCycles(v.driftSpeed / 54, ctx.duration, count) * pitch;
    const y = wrapOffset(index * pitch - travel, span);
    const norm = clamp(y / Math.max(1, pitch * 1.4), -1.6, 1.6);
    const absN = Math.abs(norm);
    const hingeRad = (absN * v.hinge * Math.PI) / 180;
    const perspScale = v.perspective / (v.perspective + absN * v.depth);
    return {
      x: 0,
      y,
      scale: (v.cardWidth / 340) * perspScale,
      scaleY: Math.max(0.25, Math.cos(clamp(hingeRad, 0, Math.PI * 0.42))),
      rotation: 0,
      alpha: clamp(1 - Math.max(0, absN - 1.15) * 1.5, 0, 1),
      dim: clamp(absN * 0.28, 0, 0.52), // brightness floor keeps neighbors readable
      taper: { edge: norm >= 0 ? 'bottom' : 'top', ratio: clamp(1 - absN * 0.22, 0.6, 1) },
      depth: 100 - absN * 45,
    };
  },
};

// ---------------------------------------------------------------------------
// 4. Scroll Stack
// ---------------------------------------------------------------------------
export const hxScrollStack: Template = {
  meta: {
    id: 'hx-scroll-stack',
    name: 'Scroll Stack',
    group: 'HorizonX · Scroll & Stack',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Cards', type: 'slider', min: 3, max: 10, step: 1, default: 5, section: 'Layout' },
    { key: 'cardWidth', label: 'Card width', type: 'slider', min: 220, max: 520, step: 10, default: 380, unit: 'px', section: 'Layout' },
    { key: 'peek', label: 'Peek', type: 'slider', min: 8, max: 60, step: 1, default: 26, unit: 'px', section: 'Layout' },
    { key: 'depth', label: 'Stack depth', type: 'slider', min: 1, max: 5, step: 1, default: 3, section: 'Depth' },
    { key: 'scaleStep', label: 'Scale step', type: 'slider', min: 0, max: 0.16, step: 0.01, default: 0.07, section: 'Depth' },
    { key: 'dim', label: 'Dim', type: 'slider', min: 0, max: 0.7, step: 0.02, default: 0.28, section: 'Finish' },
    { key: 'speed', label: 'Scroll speed', type: 'slider', min: 0.2, max: 2.5, step: 0.1, default: 1, unit: '×', section: 'Motion' },
    { key: 'autoScroll', label: 'Auto scroll', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const laps = v.autoScroll === 'on' ? Math.max(1, Math.abs(loopCycles(v.speed, ctx.duration, count))) : 0;
    const progress = t * laps;
    const slot = ((index - progress) % count + count) % count; // 0 = front card
    const exitFrac = slot > count - 1 ? slot - (count - 1) : 0;
    const stackPos = slot < count - 1 ? slot : 0;
    const visible = stackPos <= v.depth;
    const y = exitFrac > 0 ? -exitFrac * ctx.height * 0.78 : stackPos * -v.peek;
    const scale = (v.cardWidth / 340) * Math.max(0.4, 1 - stackPos * v.scaleStep) * (1 + exitFrac * 0.06);
    const alpha = exitFrac > 0 ? clamp(1 - exitFrac * 1.4, 0, 1) : visible ? 1 : 0;
    return {
      x: 0,
      y,
      scale,
      rotation: exitFrac * -0.08,
      alpha,
      dim: clamp(stackPos * v.dim * 0.55, 0, 0.85),
      depth: 100 - stackPos * 10 + exitFrac * 20,
    };
  },
};

// ---------------------------------------------------------------------------
// 5. Scroll Card Cascade
// ---------------------------------------------------------------------------
export const hxScrollCardCascade: Template = {
  meta: {
    id: 'hx-scroll-card-cascade',
    name: 'Scroll Card Cascade',
    group: 'HorizonX · Scroll & Stack',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Pictures', type: 'slider', min: 4, max: 10, step: 1, default: 7, section: 'Layout' },
    { key: 'cardSize', label: 'Card size', type: 'slider', min: 160, max: 380, step: 10, default: 260, unit: 'px', section: 'Layout' },
    { key: 'fanAngle', label: 'Fan angle', type: 'slider', min: 0, max: 36, step: 1, default: 16, unit: '°', section: 'Depth' },
    { key: 'scrollSpeed', label: 'Scroll speed', type: 'slider', min: 0.25, max: 2.5, step: 0.05, default: 1, unit: '×', section: 'Motion' },
    { key: 'follow', label: 'Follow lag', type: 'slider', min: 0, max: 0.6, step: 0.02, default: 0.125, unit: 's', section: 'Motion' },
    { key: 'autoScroll', label: 'Auto scroll', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const phase = v.autoScroll === 'on' ? frac(t * Math.max(1, Math.round(v.scrollSpeed))) : 0;
    const mid = (count - 1) / 2;
    const rel = index - mid;
    // 0..0.35 drop into fan, 0.35..0.75 step along diagonal, 0.75..1 fold back
    const spread = phase < 0.35
      ? smooth(phase / 0.35)
      : phase < 0.75
        ? 1
        : 1 - smooth((phase - 0.75) / 0.25);
    const activeFloat = phase * count;
    const focusDist = Math.abs(index - (activeFloat % count));
    const isHero = focusDist < 0.7 ? 1 - focusDist / 0.7 : 0;
    const diag = rel * 44 * spread;
    const lagY = Math.sin(phase * Math.PI * 2 - index * v.follow * 2.5) * 14 * spread;
    return {
      x: diag * 1.15,
      y: diag * 0.65 + lagY - isHero * 18,
      scale: (v.cardSize / 340) * (1 + isHero * 0.14),
      rotation: (rel * v.fanAngle * spread * Math.PI) / 180 * 0.35,
      alpha: 1,
      dim: clamp((1 - isHero) * 0.22 * spread, 0, 0.4),
      depth: 50 + isHero * 50 - Math.abs(rel) * 3,
    };
  },
};

// ---------------------------------------------------------------------------
// 6. Scattered Stack
// ---------------------------------------------------------------------------
export const hxScatteredStack: Template = {
  meta: {
    id: 'hx-scattered-stack',
    name: 'Scattered Stack',
    group: 'HorizonX · Scroll & Stack',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Sheets', type: 'slider', min: 4, max: 12, step: 1, default: 12, section: 'Layout' },
    { key: 'sheetSize', label: 'Sheet size', type: 'slider', min: 60, max: 140, step: 2, default: 100, unit: '%', section: 'Layout' },
    { key: 'swell', label: 'Swell', type: 'slider', min: 0, max: 200, step: 5, default: 100, unit: '%', section: 'Motion' },
    { key: 'depthOfField', label: 'Depth of field', type: 'slider', min: 0, max: 200, step: 5, default: 100, unit: '%', section: 'Depth' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0.25, max: 2, step: 0.05, default: 1, unit: '×', section: 'Motion' },
    { key: 'autoScroll', label: 'Loop', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const p = v.autoScroll === 'on' ? frac(t * Math.max(1, Math.round(v.speed))) : 0.45;
    // Gather (0..0.3), hold stacked with slow swell (0.3..0.75), release (0.75..1)
    const gather = p < 0.3
      ? smooth(p / 0.3)
      : p < 0.75
        ? 1
        : 1 - smooth((p - 0.75) / 0.25);
    const scatterAmt = 1 - gather;
    const angle = (index / Math.max(1, count)) * Math.PI * 2 + 0.4;
    const ringR = (0.34 + ((index * 37) % 10) * 0.025) * Math.min(ctx.width, ctx.height);
    const scatterX = Math.cos(angle) * ringR;
    const scatterY = Math.sin(angle) * ringR * 0.75;
    const pileAngle = (((index * 7) % 11) - 5) * 0.032;
    const swellWave = Math.sin(p * Math.PI * 4 + index * 0.55) * (v.swell / 100) * 8 * gather;
    const dofDim = scatterAmt * ((index % 3) * 0.12) * (v.depthOfField / 100);
    return {
      x: scatterX * scatterAmt + swellWave * 0.6,
      y: scatterY * scatterAmt + swellWave,
      scale: (v.sheetSize / 100) * 0.72 * (1 - scatterAmt * 0.14),
      rotation: pileAngle + scatterAmt * Math.sin(angle) * 0.25,
      alpha: 1,
      dim: clamp(dofDim, 0, 0.55),
      depth: 20 + index,
    };
  },
};

// ---------------------------------------------------------------------------
// 7. Stacked Cards Spread
// ---------------------------------------------------------------------------
export const hxStackedCardsSpread: Template = {
  meta: {
    id: 'hx-stacked-cards-spread',
    name: 'Stacked Cards Spread',
    group: 'HorizonX · Scroll & Stack',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Cards in row', type: 'slider', min: 3, max: 7, step: 1, default: 5, section: 'Layout' },
    { key: 'cardSize', label: 'Card size', type: 'slider', min: 60, max: 140, step: 2, default: 100, unit: '%', section: 'Layout' },
    { key: 'gap', label: 'Gap in row', type: 'slider', min: 0, max: 80, step: 2, default: 28, unit: 'px', section: 'Layout' },
    { key: 'hoverLift', label: 'Hover lift', type: 'slider', min: 0, max: 300, step: 10, default: 100, unit: '%', section: 'Motion' },
    { key: 'leanInMotion', label: 'Lean in motion', type: 'slider', min: 0, max: 200, step: 10, default: 100, unit: '%', section: 'Motion' },
    { key: 'springSpeed', label: 'Spring speed', type: 'slider', min: 50, max: 200, step: 5, default: 100, unit: '%', section: 'Motion' },
    { key: 'autoScroll', label: 'Auto loop', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const p = v.autoScroll === 'on' ? t : 0.5;
    // Open into row, highlight across, fold back into stack
    const open = p < 0.25 ? smooth(p / 0.25) : p < 0.8 ? 1 : 1 - smooth((p - 0.8) / 0.2);
    const vel = p < 0.25 ? Math.sin((p / 0.25) * Math.PI) : p >= 0.8 ? -Math.sin(((p - 0.8) / 0.2) * Math.PI) : 0;
    const mid = (count - 1) / 2;
    const rel = index - mid;
    const cardW = 140 * (v.cardSize / 100);
    const rowX = rel * (cardW + v.gap) * open;
    const activeIdx = ((p - 0.25) / 0.55) * (count - 1);
    const lift = p >= 0.25 && p <= 0.8 ? Math.max(0, 1 - Math.abs(index - activeIdx)) * 24 * (v.hoverLift / 100) : 0;
    const lean = vel * rel * 0.06 * (v.leanInMotion / 100);
    return {
      x: rowX,
      y: -lift + Math.abs(rel) * 4 * (1 - open),
      scale: (v.cardSize / 100) * 0.55 * (1 + (lift > 0 ? lift / 220 : 0)),
      rotation: lean + (1 - open) * rel * 0.04,
      alpha: 1,
      dim: clamp((1 - open) * (count - 1 - index) * 0.08, 0, 0.4),
      depth: 50 + (lift > 0 ? 30 : 0) - Math.abs(rel),
    };
  },
};

// ---------------------------------------------------------------------------
// 8. Glass Stack
// ---------------------------------------------------------------------------
export const hxGlassStack: Template = {
  meta: {
    id: 'hx-glass-stack',
    name: 'Glass Stack',
    group: 'HorizonX · Scroll & Stack',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Plates', type: 'slider', min: 3, max: 9, step: 1, default: 7, section: 'Layout' },
    { key: 'plateSize', label: 'Plate size', type: 'slider', min: 60, max: 140, step: 5, default: 100, unit: '%', section: 'Layout' },
    { key: 'plateSpacing', label: 'Plate spacing', type: 'slider', min: 40, max: 160, step: 5, default: 100, unit: '%', section: 'Layout' },
    { key: 'openSize', label: 'Open size', type: 'slider', min: 100, max: 180, step: 2, default: 142, unit: '%', section: 'Layout' },
    { key: 'pointerTilt', label: 'Tilt angle', type: 'slider', min: 0, max: 20, step: 1, default: 7, unit: '°', section: 'Depth' },
    { key: 'speed', label: 'Cycle speed', type: 'slider', min: 0.25, max: 2, step: 0.05, default: 1, unit: '×', section: 'Motion' },
    { key: 'autoScroll', label: 'Auto cycle', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const activeF = v.autoScroll === 'on' ? t * count * Math.max(1, Math.round(v.speed)) : Math.floor(count / 2);
    const dist = Math.abs(((index - activeF + count * 1.5) % count) - count * 0.5);
    const open = clamp(1 - dist / 0.85, 0, 1);
    const mid = (count - 1) / 2;
    const rel = index - mid;
    const stepY = 44 * (v.plateSpacing / 100);
    const y = rel * stepY * (1 - open * 0.65);
    const scaleY = 0.28 + open * 0.72;
    const scale = (v.plateSize / 100) * 0.72 * (1 + open * ((v.openSize - 100) / 100));
    return {
      x: 0,
      y,
      scale,
      scaleY,
      rotation: ((1 - open) * rel * v.pointerTilt * Math.PI) / 180 * 0.4,
      alpha: clamp(0.65 + open * 0.35, 0, 1),
      dim: clamp((1 - open) * 0.35, 0, 0.6),
      taper: { edge: rel >= 0 ? 'top' : 'bottom', ratio: 0.86 + open * 0.14 },
      depth: 40 + open * 60 - Math.abs(rel),
    };
  },
};

// ---------------------------------------------------------------------------
// 9. Glass Slab Crystal
// ---------------------------------------------------------------------------
export const hxGlassSlabCrystal: Template = {
  meta: {
    id: 'hx-glass-slab-crystal',
    name: 'Glass Slab Crystal',
    group: 'HorizonX · Scroll & Stack',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Pictures', type: 'slider', min: 2, max: 12, step: 1, default: 6, section: 'Layout' },
    { key: 'panelSize', label: 'Panel size', type: 'slider', min: 60, max: 130, step: 5, default: 100, unit: '%', section: 'Layout' },
    { key: 'restingAngle', label: 'Resting angle', type: 'slider', min: -40, max: 40, step: 1, default: 21, unit: '°', section: 'Depth' },
    { key: 'pointerTilt', label: 'Pointer tilt', type: 'slider', min: 0, max: 20, step: 1, default: 10, unit: '°', section: 'Depth' },
    { key: 'speed', label: 'Turn speed', type: 'slider', min: 0.25, max: 2.5, step: 0.05, default: 1, unit: '×', section: 'Motion' },
    { key: 'autoScroll', label: 'Auto turn', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const laps = v.autoScroll === 'on' ? Math.max(1, Math.round(v.speed)) : 0;
    const slotF = t * count * laps;
    const active = Math.floor(slotF) % count;
    const localT = frac(slotF);
    // Rest for 60%, turn across 40%
    const turn = localT > 0.6 ? smooth((localT - 0.6) / 0.4) : 0;
    const next = (active + 1) % count;
    const isCurrent = index === active;
    const isNext = index === next;
    if (!isCurrent && !isNext) {
      return { x: 0, y: 0, scale: 0.8, alpha: 0, rotation: 0, depth: 0 };
    }
    const angleDeg = isCurrent
      ? v.restingAngle + turn * 90
      : v.restingAngle - 90 + turn * 90;
    const rad = (angleDeg * Math.PI) / 180;
    const scaleX = Math.max(0.04, Math.abs(Math.cos(rad)));
    const alpha = isCurrent ? (turn < 0.5 ? 1 - turn * 0.4 : 0) : (turn >= 0.5 ? (turn - 0.5) * 2 : 0);
    return {
      x: 0,
      y: Math.sin(t * Math.PI * 2) * 4,
      scale: (v.panelSize / 100) * 0.92,
      scaleX,
      rotation: (Math.sin(t * Math.PI * 2) * v.pointerTilt * 0.25 * Math.PI) / 180,
      alpha: clamp(alpha, 0, 1),
      taper: { edge: angleDeg >= 0 ? 'right' : 'left', ratio: clamp(0.84 + scaleX * 0.16, 0.75, 1) },
      depth: isCurrent ? 90 : 80,
    };
  },
};

// ---------------------------------------------------------------------------
// 10. Grid Bloom  |  11. Grid Dive  |  12. Grid Tunnel
// ---------------------------------------------------------------------------
function makeHorizonGridTemplate(
  id: string,
  name: string,
  mode: 'bloom' | 'dive' | 'tunnel',
  defaults: { items: number; columns: number; gap: number; depth: number; spread: number; tilt: number; spin: number },
): Template {
  return {
    meta: {
      id,
      name,
      group: 'HorizonX · Scroll & Stack',
      defaultEasing: EASE_FLOW,
    },
    controls: [
      { key: 'count', label: 'Items', type: 'slider', min: 9, max: 48, step: 1, default: defaults.items, section: 'Layout' },
      { key: 'columns', label: 'Columns', type: 'slider', min: 2, max: 10, step: 1, default: defaults.columns, section: 'Layout' },
      { key: 'gap', label: 'Gap', type: 'slider', min: 0, max: 40, step: 1, default: defaults.gap, unit: 'px', section: 'Layout' },
      { key: 'depth', label: 'Depth', type: 'slider', min: 0, max: 6000, step: 100, default: defaults.depth, unit: 'px', section: 'Depth' },
      { key: 'spread', label: 'Spread', type: 'slider', min: 200, max: 2200, step: 50, default: defaults.spread, unit: 'px', section: 'Motion' },
      { key: 'tilt', label: 'Tilt', type: 'slider', min: 0, max: 70, step: 1, default: defaults.tilt, unit: '°', section: 'Depth' },
      { key: 'spin', label: 'Spin', type: 'slider', min: 0, max: 360, step: 5, default: defaults.spin, unit: '°', section: 'Motion' },
      { key: 'speed', label: 'Loop speed', type: 'slider', min: 0.25, max: 2.5, step: 0.05, default: 1, unit: '×', section: 'Motion' },
      { key: 'autoScroll', label: 'Auto scroll', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
    ],
    layerCount: (v) => Math.max(4, Math.round(v.count ?? defaults.items)),
    transform: (frame, index, count, v, ctx): LayerTransform => {
      const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
      const p = v.autoScroll === 'on' ? frac(t * Math.max(1, Math.round(v.speed))) : 0.25;
      const wave = Math.sin(p * Math.PI); // 0 -> 1 -> 0 seamless loop
      const cols = Math.max(2, Math.round(v.columns));
      const rows = Math.ceil(count / cols);
      const col = index % cols;
      const row = Math.floor(index / cols);
      const cx = col - (cols - 1) / 2;
      const cy = row - (rows - 1) / 2;
      const cellW = (ctx.width * 0.68) / cols;
      const baseX = cx * (cellW + v.gap);
      const baseY = cy * (cellW + v.gap);
      const dist = Math.hypot(cx, cy) + 0.2;
      const angle = Math.atan2(cy, cx) + (wave * v.spin * Math.PI) / 180;
      const spreadFrac = (v.spread / 1000) * wave;

      if (mode === 'bloom') {
        const push = dist * 85 * spreadFrac;
        return {
          x: baseX + Math.cos(angle) * push,
          y: baseY + Math.sin(angle) * push,
          scale: (cellW / 340) * (1 + wave * 0.25),
          rotation: (wave * v.spin * Math.PI) / 180 * 0.25,
          alpha: clamp(1 - wave * 0.25, 0.35, 1),
          dim: clamp(wave * 0.15, 0, 0.5),
          depth: 50 + dist * 4,
        };
      }

      if (mode === 'dive') {
        const zFactor = 1 / (1 + wave * (v.depth / 2200) * (0.4 + dist * 0.25));
        return {
          x: baseX * (1 + spreadFrac * 0.45) * zFactor,
          y: baseY * (1 + spreadFrac * 0.45) * zFactor,
          scale: (cellW / 340) * zFactor,
          rotation: (wave * v.spin * Math.PI) / 180 * 0.2,
          skewX: ((v.tilt * wave) / 70) * 0.18 * cx,
          alpha: clamp(zFactor * 1.1, 0.2, 1),
          dim: clamp((1 - zFactor) * 0.65, 0, 0.75),
          depth: Math.round(zFactor * 100),
        };
      }

      // tunnel: endless Z runway
      const zSlot = frac(p + index / Math.max(1, count));
      const persp = 0.22 + Math.pow(zSlot, 1.5) * 1.35;
      return {
        x: Math.cos(angle) * (120 + dist * 65) * persp * (v.spread / 1000),
        y: Math.sin(angle) * (90 + dist * 55) * persp * (v.spread / 1000),
        scale: (cellW / 340) * persp * 1.15,
        rotation: (zSlot * v.tilt * 0.3 * Math.PI) / 180,
        alpha: clamp(zSlot < 0.15 ? zSlot / 0.15 : zSlot > 0.85 ? (1 - zSlot) / 0.15 : 1, 0, 1),
        dim: clamp((1 - zSlot) * 0.65, 0, 0.75),
        depth: Math.round(zSlot * 100),
      };
    },
  };
}

export const hxGridBloom = makeHorizonGridTemplate('hx-grid-bloom', 'Grid Bloom', 'bloom', {
  items: 21, columns: 3, gap: 0, depth: 0, spread: 1000, tilt: 0, spin: 360,
});

export const hxGridDive = makeHorizonGridTemplate('hx-grid-dive', 'Grid Dive', 'dive', {
  items: 24, columns: 6, gap: 4, depth: 5000, spread: 1000, tilt: 25, spin: 65,
});

export const hxGridTunnel = makeHorizonGridTemplate('hx-grid-tunnel', 'Grid Tunnel', 'tunnel', {
  items: 24, columns: 6, gap: 14, depth: 3000, spread: 1000, tilt: 20, spin: 45,
});

// ---------------------------------------------------------------------------
// 13. Immersive Motion
// ---------------------------------------------------------------------------
export const hxImmersiveMotion: Template = {
  meta: {
    id: 'hx-immersive-motion',
    name: 'Immersive Motion',
    group: 'HorizonX · Scroll & Stack',
    defaultEasing: EASE_FLOW,
  },
  controls: [
    { key: 'count', label: 'Pieces', type: 'slider', min: 8, max: 30, step: 1, default: 16, section: 'Layout' },
    { key: 'pieceSize', label: 'Piece size', type: 'slider', min: 60, max: 160, step: 2, default: 100, unit: '%', section: 'Layout' },
    { key: 'clearance', label: 'Center clearance', type: 'slider', min: 40, max: 160, step: 5, default: 100, unit: '%', section: 'Layout' },
    { key: 'distanceFade', label: 'Distance fade', type: 'slider', min: 0, max: 100, step: 2, default: 70, unit: '%', section: 'Finish' },
    { key: 'speed', label: 'Speed', type: 'slider', min: 0, max: 3, step: 0.05, default: 1, unit: '×', section: 'Motion' },
    { key: 'speedSwell', label: 'Speed swell', type: 'slider', min: 0, max: 40, step: 1, default: 15, unit: '%', section: 'Motion' },
    { key: 'cameraDrift', label: 'Camera drift', type: 'slider', min: 0, max: 200, step: 5, default: 100, unit: '%', section: 'Motion' },
    { key: 'autoScroll', label: 'Auto fly', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Motion' },
  ],
  transform: (frame, index, count, v, ctx): LayerTransform => {
    const t = ctx.totalFrames > 0 ? frac(frame / ctx.totalFrames) : 0;
    const z = v.autoScroll === 'on'
      ? frac(t * Math.max(1, Math.round(v.speed)) + index / Math.max(1, count))
      : (index / Math.max(1, count));
    const angle = index * 2.39996 + Math.floor(index / count) * 1.1;
    const minR = 0.16 * (v.clearance / 100) * Math.min(ctx.width, ctx.height);
    const maxR = 0.72 * Math.max(ctx.width, ctx.height);
    const radial = minR + Math.pow(z, 1.45) * maxR;
    const driftX = Math.sin(t * Math.PI * 2) * 28 * (v.cameraDrift / 100);
    const driftY = Math.cos(t * Math.PI * 2) * 20 * (v.cameraDrift / 100);
    const fadeIn = smooth(clamp(z / 0.25, 0, 1));
    const fadeOut = z > 0.85 ? 1 - smooth((z - 0.85) / 0.15) : 1;
    return {
      x: Math.cos(angle) * radial + driftX,
      y: Math.sin(angle) * radial * 0.72 + driftY,
      scale: (v.pieceSize / 100) * (0.18 + Math.pow(z, 1.6) * 1.15),
      rotation: Math.sin(angle + z * 0.6) * 0.1,
      alpha: clamp(fadeIn * fadeOut, 0, 1),
      dim: clamp((1 - z) * (v.distanceFade / 100) * 0.8, 0, 0.85),
      depth: Math.round(z * 100),
    };
  },
};

export const scrollAndStacksTemplates: Template[] = [
  hxScrollVeil,
  hxScrollSnap,
  hxScrollFlare,
  hxScrollStack,
  hxScrollCardCascade,
  hxScatteredStack,
  hxStackedCardsSpread,
  hxGlassStack,
  hxGlassSlabCrystal,
  hxGridBloom,
  hxGridDive,
  hxGridTunnel,
  hxImmersiveMotion,
];
