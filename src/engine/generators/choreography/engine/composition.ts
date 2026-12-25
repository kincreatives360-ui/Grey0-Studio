import type { Grey0CardPose } from '../templates/types';
import type { Grey0DistributionState } from '../state/types';

export function distributionCardCount(count: number, distribution: Grey0DistributionState): number {
  const safeCount = Math.max(0, Math.floor(count));
  const columns = Math.max(1, Math.round(distribution.columns));
  return distribution.enabled && distribution.fill ? Math.ceil(safeCount / columns) * columns : safeCount;
}

export function canvasContentBounds(width: number, height: number, padding: number) {
  const inset = Math.max(0, Math.min(0.45, padding));
  const scale = 1 - inset * 2;
  return {
    x: width * inset,
    y: height * inset,
    width: width * scale,
    height: height * scale,
    scale,
  };
}

export function composeDistributionPose(
  pose: Grey0CardPose,
  index: number,
  count: number,
  distribution: Grey0DistributionState,
  cardWidth: number,
  cardHeight: number,
): Grey0CardPose {
  if (!distribution.enabled) return pose;

  const columns = Math.max(1, Math.round(distribution.columns));
  const rows = Math.max(1, Math.ceil(count / columns));
  const row = distribution.axis === 'vertical' ? index % rows : Math.floor(index / columns);
  const col = distribution.axis === 'vertical' ? Math.floor(index / rows) : index % columns;
  const symmetry = Math.max(0, Math.min(1, distribution.symmetry));
  const gap = Math.max(0, distribution.gap) * Math.min(cardWidth, cardHeight);
  const centeredCol = col - ((columns - 1) * symmetry) / 2;
  const centeredRow = row - ((rows - 1) * symmetry) / 2;
  const x = centeredCol * (cardWidth + gap) + distribution.x;
  const y = -centeredRow * (cardHeight + gap) + distribution.y;
  const z = distribution.z;
  const maxCol = Math.max(0.5, (columns - 1) / 2);
  const maxRow = Math.max(0.5, (rows - 1) / 2);
  const distance = Math.min(1, Math.hypot(centeredCol / maxCol, centeredRow / maxRow) / Math.SQRT2);
  const opacity = Math.max(0, (pose.o ?? 1) * (1 - Math.max(0, Math.min(1, distribution.fade)) * distance));

  if (pose.m) {
    const matrix = new Float32Array(pose.m);
    matrix[12] = x;
    matrix[13] = y;
    matrix[14] = z;
    return { ...pose, m: matrix, o: opacity };
  }
  return { ...pose, x, y, z, o: opacity };
}



