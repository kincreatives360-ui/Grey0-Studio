import type { Grey0BlueprintCardPose, Grey0BlueprintEvalContext } from '../types';

const TAU = Math.PI * 2;

function bpNum(ctx: Grey0BlueprintEvalContext, key: string, fallback: number): number {
  const entry = ctx.bp.params?.[key];
  const val = entry?.value ?? entry?.default;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export function evaluatePlanarBlueprint(type: string, ctx: Grey0BlueprintEvalContext): Grey0BlueprintCardPose[] {
  const { count, phase, cardWidth, cardHeight, cornerRadius, gap, direction } = ctx;
  const poses: Grey0BlueprintCardPose[] = [];
  const step = Math.max(0.25, gap * 0.35);

  if (type === 'hero') {
    const heroRot = bpNum(ctx, 'heroRot', 1) !== 0;
    const heroPush = bpNum(ctx, 'heroPush', 0) !== 0;
    const heroPushDist = bpNum(ctx, 'heroPushDist', 1.2);
    const heroScale = bpNum(ctx, 'heroScale', 0) !== 0;
    const heroScaleAmt = bpNum(ctx, 'heroScaleAmt', 0.35);
    const heroFade = bpNum(ctx, 'heroFade', 0.2);
    const heroShade = bpNum(ctx, 'heroShade', 0.35);
    const heroAngle = (bpNum(ctx, 'heroAngle', 180) * Math.PI) / 180;
    const t = ((phase * direction) % 1 + 1) % 1;
    const easeT = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    for (let i = 0; i < 2; i++) {
      const isOutgoing = i === 0;
      const localT = isOutgoing ? easeT : 1 - easeT;
      const rotY = heroRot ? localT * heroAngle * (isOutgoing ? 1 : -1) : 0;
      const pushX = heroPush ? localT * heroPushDist * (isOutgoing ? -1 : 1) : 0;
      const s = heroScale ? 1 - localT * heroScaleAmt : 1;
      const opacity = Math.max(0, Math.min(1, 1 - localT * heroFade));
      const brightness = 1 - heroShade * (1 - Math.abs(Math.cos(rotY)));
      poses.push({
        position: [pushX, 0, isOutgoing ? -localT * 0.2 : -(1 - localT) * 0.2],
        euler: [0, rotY, 0],
        scale: [s, s, 1],
        opacity,
        width: cardWidth * 1.35,
        height: cardHeight * 1.35,
        radius: cornerRadius,
        brightness,
        img: i,
      });
    }
    return poses;
  }

  if (type === 'fold') {
    const foldShade = bpNum(ctx, 'foldShade', 0.35);
    const foldOverlap = bpNum(ctx, 'foldOverlap', 0.28);
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const foldAngle = Math.sin(phase * TAU * direction) * 0.65 * side;
      const brightness = 1 - foldShade * (1 - Math.abs(Math.cos(foldAngle)));
      poses.push({
        position: [(i - (count - 1) / 2) * (cardWidth * (1 - foldOverlap)), 0, -Math.abs(foldAngle) * 0.25],
        euler: [0, foldAngle, 0],
        scale: [1, 1, 1],
        opacity: 1,
        width: cardWidth,
        height: cardHeight,
        radius: cornerRadius,
        brightness,
      });
    }
    return poses;
  }

  if (type === 'slots' || type === 'cover-shuffle') {
    for (let i = 0; i < count; i++) {
      const t = ((i / count + phase * direction) % 1 + 1) % 1;
      const x = (t - 0.5) * 2.6;
      const z = -Math.abs(t - 0.5) * 1.4;
      poses.push({
        position: [x, 0, z],
        euler: [0, -(t - 0.5) * 0.7, 0],
        scale: [1 - Math.abs(t - 0.5) * 0.35, 1 - Math.abs(t - 0.5) * 0.35, 1],
        opacity: 1,
        width: cardWidth,
        height: cardHeight,
        radius: cornerRadius,
      });
    }
    return poses;
  }

  if (type === 'feed' || type === 'slider') {
    const horizontal = type === 'slider';
    for (let i = 0; i < count; i++) {
      const offset = (((i / count + phase * direction) % 1 + 1) % 1 - 0.5) * count * (horizontal ? 1.15 : 1.35);
      poses.push({
        position: horizontal ? [offset, 0, 0] : [0, offset, 0],
        euler: [0, 0, 0],
        scale: [0.95, 0.95, 1],
        opacity: 1,
        width: cardWidth,
        height: cardHeight,
        radius: cornerRadius,
      });
    }
    return poses;
  }

  if (type === 'repeater' || type === 'image-repeater') {
    const spinX = bpNum(ctx, 'repSpinX', 0);
    const spinY = bpNum(ctx, 'repSpinY', 0);
    const spinZ = bpNum(ctx, 'repSpinZ', 0);
    if (type === 'image-repeater' && (spinX || spinY || spinZ)) {
      const stepIdx = Math.floor(phase * count);
      const localT = (phase * count) - stepIdx;
      const s = 1 + bpNum(ctx, 'repScale', 0.25) * Math.sin(localT * Math.PI);
      poses.push({
        position: [0, 0, 0],
        euler: [spinX * phase * TAU, spinY * phase * TAU, spinZ * phase * TAU],
        scale: [s, s, 1],
        opacity: 1,
        width: cardWidth * 1.4,
        height: cardHeight * 1.4,
        radius: cornerRadius,
        img: stepIdx % Math.max(1, count),
      });
      return poses;
    }
    const cols = Math.max(2, Math.ceil(Math.sqrt(count)));
    for (let i = 0; i < count; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const pulse = 1 + 0.08 * Math.sin(phase * TAU + (col + row) * 0.6);
      poses.push({
        position: [(col - (cols - 1) / 2) * 1.15, ((Math.ceil(count / cols) - 1) / 2 - row) * 1.35, 0],
        euler: [0, 0, 0],
        scale: [0.75 * pulse, 0.75 * pulse, 1],
        opacity: 1,
        width: cardWidth,
        height: cardHeight,
        radius: cornerRadius,
      });
    }
    return poses;
  }

  if (type === 'parallax' || type === 'portal') {
    for (let i = 0; i < count; i++) {
      const depth = -i * 0.45 + Math.sin(phase * TAU * direction + i * 0.5) * 0.25;
      const spread = type === 'portal' ? (i - (count - 1) / 2) * 0.45 : (i - (count - 1) / 2) * 0.65;
      poses.push({
        position: [spread, Math.cos(phase * TAU + i) * 0.15, depth],
        euler: [0, 0, 0],
        scale: [1, 1, 1],
        opacity: 1,
        width: cardWidth,
        height: cardHeight,
        radius: cornerRadius,
      });
    }
    return poses;
  }

  // card-drop & default stack
  const dropDist = bpNum(ctx, 'drop', 2.4);
  const fallSpeed = bpNum(ctx, 'fall', 1.4);
  const dropTurn = (bpNum(ctx, 'dropTurn', 12) * Math.PI) / 180;
  const dropTumble = (bpNum(ctx, 'dropTumble', 18) * Math.PI) / 180;
  const falloff = bpNum(ctx, 'falloff', 0.04);
  for (let i = 0; i < count; i++) {
    const dropT = ((phase * direction + i / count) % 1 + 1) % 1;
    const fallCurve = Math.pow(dropT, fallSpeed);
    const y = (1 - fallCurve) * (dropDist * 0.5) - 0.35;
    const s = Math.max(0.25, 1 - i * falloff);
    poses.push({
      position: [0, y, -i * step * 0.35],
      euler: [fallCurve * dropTumble, 0, fallCurve * dropTurn],
      scale: [s, s, 1],
      opacity: Math.max(0.2, 1 - fallCurve * 0.45),
      width: cardWidth,
      height: cardHeight,
      radius: cornerRadius,
    });
  }
  return poses;
}
