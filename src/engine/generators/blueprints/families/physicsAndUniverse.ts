import type { Grey0BlueprintCardPose, Grey0BlueprintEvalContext } from '../types';

const TAU = Math.PI * 2;

function bpNum(ctx: Grey0BlueprintEvalContext, key: string, fallback: number): number {
  const entry = ctx.bp.params?.[key];
  const val = entry?.value ?? entry?.default;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export function evaluatePhysicsAndUniverseBlueprint(
  type: string,
  ctx: Grey0BlueprintEvalContext,
): Grey0BlueprintCardPose[] | null {
  const { count, phase, cardWidth, cardHeight, cornerRadius, direction } = ctx;
  const poses: Grey0BlueprintCardPose[] = [];

  if (type === 'physics') {
    const gravity = bpNum(ctx, 'gravity', 0.5);
    const restitution = bpNum(ctx, 'restitution', 0.75);
    const physSpin = bpNum(ctx, 'physSpin', 1) !== 0;
    const randScale = bpNum(ctx, 'randScale', 0);
    for (let i = 0; i < count; i++) {
      const localPhase = ((phase + i * 0.13) % 1 + 1) % 1;
      const bounce = Math.abs(Math.sin(localPhase * Math.PI * 2)) * (0.4 + 0.6 * restitution);
      const x = (i - (count - 1) / 2) * 0.72;
      const y = -0.8 * gravity + bounce * 1.5;
      const s = 0.85 * (1 + (((i * 37) % 10) / 10 - 0.5) * randScale);
      poses.push({
        position: [x, y, -i * 0.08],
        euler: [0, 0, physSpin ? (localPhase - 0.5) * 0.4 * direction : 0],
        scale: [s, s, 1],
        opacity: 1,
        width: cardWidth,
        height: cardHeight,
        radius: cornerRadius,
      });
    }
    return poses;
  }

  if (type === 'universe') {
    // Centered two-sided hero card turning on its own axis + orbiting peripheral cards
    const uniDepth = bpNum(ctx, 'uniDepth', 120) / 100;
    const uniSpread = bpNum(ctx, 'uniSpread', 65) / 100;
    const uniCount = Math.max(0, Math.round(bpNum(ctx, 'uniCount', Math.max(0, count - 1))));
    const heroScale = bpNum(ctx, 'cardSize', 3.4) / 3.4;

    poses.push({
      position: [0, 0, 0.2],
      euler: [0, phase * TAU * direction, 0],
      scale: [heroScale, heroScale, 1],
      opacity: 1,
      width: cardWidth * 1.25,
      height: cardHeight * 1.25,
      radius: cornerRadius,
      img: 0,
    });

    const orbitR = 1.45 + uniSpread * 0.65;
    for (let i = 0; i < uniCount; i++) {
      const a = (i / Math.max(1, uniCount) + phase * direction) * TAU;
      poses.push({
        position: [
          Math.cos(a) * orbitR,
          Math.sin(a * 0.5 + i) * 0.45 * uniSpread,
          Math.sin(a) * orbitR * uniDepth - 0.6,
        ],
        euler: [0.1, -a, 0],
        scale: [0.65, 0.65, 1],
        opacity: 1,
        width: cardWidth,
        height: cardHeight,
        radius: cornerRadius,
        img: i + 1,
      });
    }
    return poses;
  }

  return null;
}
