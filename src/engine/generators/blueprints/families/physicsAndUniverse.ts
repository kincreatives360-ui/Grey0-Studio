import type { Grey0BlueprintCardPose, Grey0BlueprintEvalContext } from '../types';

const TAU = Math.PI * 2;

export function evaluatePhysicsAndUniverseBlueprint(
  type: string,
  ctx: Grey0BlueprintEvalContext,
): Grey0BlueprintCardPose[] | null {
  const { count, phase, cardWidth, cardHeight, cornerRadius, direction } = ctx;
  const poses: Grey0BlueprintCardPose[] = [];

  if (type === 'physics') {
    for (let i = 0; i < count; i++) {
      const localPhase = ((phase + i * 0.13) % 1 + 1) % 1;
      const bounce = Math.abs(Math.sin(localPhase * Math.PI * 2));
      const x = (i - (count - 1) / 2) * 0.72;
      const y = -0.8 + bounce * 1.5;
      poses.push({
        position: [x, y, -i * 0.08],
        euler: [0, 0, (localPhase - 0.5) * 0.4 * direction],
        scale: [0.85, 0.85, 1],
        opacity: 1,
        width: cardWidth,
        height: cardHeight,
        radius: cornerRadius,
      });
    }
    return poses;
  }

  if (type === 'universe') {
    const orbitR = 1.65;
    for (let i = 0; i < count; i++) {
      const a = (i / count + phase * direction) * TAU;
      poses.push({
        position: [Math.cos(a) * orbitR, Math.sin(a * 0.5) * 0.45, Math.sin(a) * orbitR - 0.7],
        euler: [0.12, -a, 0],
        scale: [0.88, 0.88, 1],
        opacity: 1,
        width: cardWidth,
        height: cardHeight,
        radius: cornerRadius,
      });
    }
    return poses;
  }

  return null;
}
