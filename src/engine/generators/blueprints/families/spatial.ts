import type { Grey0BlueprintCardPose, Grey0BlueprintEvalContext } from '../types';

const TAU = Math.PI * 2;

export function evaluateSpatialBlueprint(type: string, ctx: Grey0BlueprintEvalContext): Grey0BlueprintCardPose[] | null {
  const { count, phase, cardWidth, cardHeight, cornerRadius, radius, direction } = ctx;
  const poses: Grey0BlueprintCardPose[] = [];
  const dir = direction;

  if (type === 'ring' || type === 'orbital-ring' || type === 'carousel-3d') {
    const r = Math.max(1.4, radius * 0.45);
    for (let i = 0; i < count; i++) {
      const a = (i / count + phase * dir) * TAU;
      poses.push({
        position: [Math.sin(a) * r, Math.sin(a * 2) * 0.08, Math.cos(a) * r - r * 0.5],
        euler: [0, a, 0],
        scale: [1, 1, 1],
        opacity: 0.55 + 0.45 * (Math.cos(a) * 0.5 + 0.5),
        width: cardWidth,
        height: cardHeight,
        radius: cornerRadius,
      });
    }
    return poses;
  }

  if (type === 'helix' || type === 'elevator') {
    const r = Math.max(1.2, radius * 0.4);
    for (let i = 0; i < count; i++) {
      const t = (i / count + phase * dir) % 1;
      const a = t * TAU * 1.5;
      poses.push({
        position: [Math.sin(a) * r, (t - 0.5) * 2.8, Math.cos(a) * r - 0.8],
        euler: [0, a, 0],
        scale: [0.85, 0.85, 1],
        opacity: 1,
        width: cardWidth,
        height: cardHeight,
        radius: cornerRadius,
      });
    }
    return poses;
  }

  if (type === 'globe') {
    const r = Math.max(1.3, radius * 0.45);
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / Math.max(1, count - 1)) * 2;
      const rad = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = golden * i + phase * TAU * dir;
      poses.push({
        position: [Math.cos(theta) * rad * r, y * r * 0.8, Math.sin(theta) * rad * r - 0.6],
        euler: [0, -theta, 0],
        scale: [0.72, 0.72, 1],
        opacity: 1,
        width: cardWidth,
        height: cardHeight,
        radius: cornerRadius,
      });
    }
    return poses;
  }

  if (type === 'rotary') {
    const r = Math.max(1.2, radius * 0.42);
    for (let i = 0; i < count; i++) {
      const a = (i / count + phase * dir) * TAU;
      poses.push({
        position: [Math.cos(a) * r, Math.sin(a) * r, 0],
        euler: [0, 0, a - Math.PI / 2],
        scale: [0.8, 0.8, 1],
        opacity: 1,
        width: cardWidth,
        height: cardHeight,
        radius: cornerRadius,
      });
    }
    return poses;
  }

  if (type === 'spool') {
    const r = Math.max(1.1, radius * 0.38);
    for (let i = 0; i < count; i++) {
      const a = (i / count + phase * dir) * TAU;
      poses.push({
        position: [0, Math.sin(a) * r, Math.cos(a) * r - 0.5],
        euler: [-a, 0, 0],
        scale: [0.9, 0.9, 1],
        opacity: 0.5 + 0.5 * (Math.cos(a) * 0.5 + 0.5),
        width: cardWidth,
        height: cardHeight,
        radius: cornerRadius,
      });
    }
    return poses;
  }

  if (type === 'ribbon') {
    for (let i = 0; i < count; i++) {
      const u = i / Math.max(1, count - 1) - 0.5;
      const wave = Math.sin(u * Math.PI * 2 + phase * TAU * dir);
      poses.push({
        position: [u * 3.2, wave * 0.45, Math.cos(u * Math.PI * 2 + phase * TAU) * 0.4],
        euler: [wave * 0.25, u * 0.5, 0],
        scale: [0.82, 0.82, 1],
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
