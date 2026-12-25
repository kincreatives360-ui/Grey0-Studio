import type { Grey0BlueprintCardPose, Grey0BlueprintEvalContext } from '../types';

const TAU = Math.PI * 2;

export function evaluatePlanarBlueprint(type: string, ctx: Grey0BlueprintEvalContext): Grey0BlueprintCardPose[] {
  const { count, phase, cardWidth, cardHeight, cornerRadius, gap, direction } = ctx;
  const poses: Grey0BlueprintCardPose[] = [];
  const step = Math.max(0.25, gap * 0.35);

  if (type === 'fold') {
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const foldAngle = Math.sin(phase * TAU * direction) * 0.65 * side;
      poses.push({
        position: [(i - (count - 1) / 2) * (cardWidth * 0.72), 0, -Math.abs(foldAngle) * 0.25],
        euler: [0, foldAngle, 0],
        scale: [1, 1, 1],
        opacity: 1,
        width: cardWidth,
        height: cardHeight,
        radius: cornerRadius,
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

  if (type === 'repeater') {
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

  // Default: stack / card-drop
  for (let i = 0; i < count; i++) {
    const dropT = ((phase * direction + i / count) % 1 + 1) % 1;
    const y = (1 - dropT) * 1.4 - 0.35;
    poses.push({
      position: [0, y, -i * step * 0.35],
      euler: [dropT * 0.15, 0, 0],
      scale: [1 - i * 0.03, 1 - i * 0.03, 1],
      opacity: Math.max(0.25, 1 - dropT * 0.35),
      width: cardWidth,
      height: cardHeight,
      radius: cornerRadius,
    });
  }
  return poses;
}
