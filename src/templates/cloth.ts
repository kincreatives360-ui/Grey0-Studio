import type { Template, LayerTransform3D } from '@/lib/types';
import { clamp, frac } from '@/lib/motion';
import type { EasingSpec } from '@/lib/easing';

const EASE: EasingSpec = { id: 'flow', bezier: [0.22, 1, 0.36, 1] };

const fabricControls = [
  { key: 'cardSize', label: 'Poster size', type: 'slider' as const, min: 180, max: 460, step: 10, default: 320, unit: 'px' as const, section: 'Layout' as const },
  { key: 'gap', label: 'Poster spacing', type: 'slider' as const, min: 0.5, max: 1.3, step: 0.01, default: 0.82, section: 'Layout' as const },
  { key: 'wind', label: 'Wind', type: 'slider' as const, min: 0, max: 2.5, step: 0.05, default: 1, section: 'Motion' as const },
  { key: 'stiffness', label: 'Stiffness', type: 'slider' as const, min: 0.4, max: 2.5, step: 0.05, default: 1, section: 'Motion' as const },
  { key: 'carryLag', label: 'Carry lag', type: 'slider' as const, min: 0, max: 2.5, step: 0.05, default: 1, section: 'Motion' as const },
  { key: 'drape', label: 'Drape', type: 'slider' as const, min: 0, max: 1.4, step: 0.02, default: 0.7, section: 'Motion' as const },
  { key: 'flutter', label: 'Flutter', type: 'slider' as const, min: 0, max: 1, step: 0.02, default: 0.35, section: 'Motion' as const },
  { key: 'fold', label: 'Fold', type: 'slider' as const, min: 0, max: 1, step: 0.02, default: 0.42, section: 'Motion' as const },
  { key: 'weave', label: 'Weave detail', type: 'slider' as const, min: 0, max: 1, step: 0.01, default: 0.65, section: 'Finish' as const },
  { key: 'sheen', label: 'Fabric sheen', type: 'slider' as const, min: 0, max: 1, step: 0.01, default: 0.55, section: 'Finish' as const },
  { key: 'gloss', label: 'Highlight gloss', type: 'slider' as const, min: 0, max: 1, step: 0.01, default: 0.42, section: 'Finish' as const },
  { key: 'cornerRadius', label: 'Corner radius', type: 'slider' as const, min: 0, max: 32, step: 1, default: 6, unit: 'px' as const, section: 'Finish' as const },
  { key: 'speed', label: 'Speed', type: 'slider' as const, min: 0.2, max: 2.5, step: 0.05, default: 0.85, unit: '×' as const, section: 'Motion' as const },
];

function clothPose(frame: number, index: number, count: number, values: Record<string, any>, ctx: Parameters<NonNullable<Template['transform3d']>>[4], slide: boolean): LayerTransform3D {
  const t = frac(frame / Math.max(1, ctx.totalFrames) * values.speed);
  const size = Number(values.cardSize ?? 320);
  const angle = (32 * Math.PI) / 180;
  let x: number;
  let y: number;
  let z: number;
  let alpha: number;
  let velocity: number;

  if (slide) {
    const phase = t * Math.PI * 2;
    x = Math.sin(phase) * ctx.width * 0.28;
    y = Math.sin(phase + 0.8) * ctx.height * 0.025;
    z = Math.cos(phase) * 24;
    alpha = clamp(0.68 + 0.32 * Math.cos(phase), 0.28, 1);
    velocity = Math.cos(phase) * ctx.width * Number(values.speed ?? 0.85) * 0.004;
  } else {
    const pitch = size * Number(values.gap ?? 0.82);
    const span = pitch * Math.max(1, count);
    const raw = index * pitch - t * span;
    const s = ((raw % span) + span * 1.5) % span - span * 0.5;
    x = s * Math.cos(angle);
    y = s * Math.sin(angle) * 0.34 + Math.sin(t * Math.PI * 4 + index * 0.7) * 16;
    z = -s * 0.12 + Math.cos(t * Math.PI * 4 + index) * 18;
    const edge = Math.abs(s) / Math.max(1, span * 0.5);
    alpha = clamp(1 - Math.max(0, edge - 0.86) / 0.14, 0, 1);
    velocity = -span * Number(values.speed ?? 0.85) / Math.max(1, ctx.duration);
  }

  const wave = t * Math.PI * 2 + index * 0.7;
  const wind = Number(values.wind ?? 1);
  const drape = Number(values.drape ?? 0.7);
  return {
    x,
    y,
    z,
    rotationX: Math.sin(wave * 0.7) * drape * 0.09,
    rotationY: slide ? Math.sin(wave) * 0.14 : -Math.atan2(x, ctx.width) * 0.4,
    rotationZ: angle * 0.12 + Math.sin(wave + 0.4) * Number(values.flutter ?? 0.35) * 0.06,
    scale: size / 340,
    alpha,
    shadowStrength: 0,
    cloth: {
      enabled: true,
      seed: index + 1,
      wind,
      stiffness: Number(values.stiffness ?? 1),
      carryLag: Number(values.carryLag ?? 1),
      drape,
      flutter: Number(values.flutter ?? 0.35),
      fold: Number(values.fold ?? 0.42),
      weave: Number(values.weave ?? 0.65),
      sheen: Number(values.sheen ?? 0.55),
      gloss: Number(values.gloss ?? 0.42),
      radius: Number(values.cornerRadius ?? 6),
      velocityX: velocity * Math.cos(angle),
      velocityY: velocity * Math.sin(angle),
    },
  };
}

const clothCarousel: Template = {
  meta: { id: 'cloth-carousel', name: 'Cloth Carousel', group: '3D & Perspective', engine: 'webgl', catalog3d: true, cardAspect: 0.72, repeatAssets: true, defaultEasing: EASE },
  controls: [
    { key: 'count', label: 'Slides', type: 'slider', min: 4, max: 14, step: 1, default: 10, section: 'Layout' },
    ...fabricControls,
  ],
  transform: (frame, index, count, values, ctx) => {
    const p = clothPose(frame, index, count, values, ctx, false);
    return { x: p.x, y: p.y, scale: p.scale, rotation: p.rotationZ ?? 0, alpha: p.alpha, depth: p.z };
  },
  transform3d: (frame, index, count, values, ctx) => clothPose(frame, index, count, values, ctx, false),
};

const clothSlide: Template = {
  meta: { id: 'cloth-slide', name: 'Cloth Slide', group: '3D & Perspective', engine: 'webgl', catalog3d: true, cardAspect: 0.72, defaultEasing: EASE, animationMode: 'loop' },
  controls: fabricControls,
  layerCount: () => 1,
  transform: (frame, index, count, values, ctx) => {
    const p = clothPose(frame, index, count, values, ctx, true);
    return { x: p.x, y: p.y, scale: p.scale, rotation: p.rotationZ ?? 0, alpha: p.alpha, depth: p.z };
  },
  transform3d: (frame, index, count, values, ctx) => clothPose(frame, index, count, values, ctx, true),
};

export const clothTemplates = [clothSlide, clothCarousel];
