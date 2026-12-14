export interface CardOverrides {
  cardRatio?: string;
  scale?: number;
  offsetX?: number;
  offsetY?: number;
  rotation?: number;
}

export function resolveCardOverrides(asset: CardOverrides | undefined, currentAspect: number) {
  const ratio = asset?.cardRatio && asset.cardRatio !== 'auto'
    ? asset.cardRatio.split(':').map(Number)
    : [];
  const targetAspect = ratio.length === 2 && ratio.every((value) => Number.isFinite(value) && value > 0)
    ? ratio[0] / ratio[1]
    : currentAspect;
  const ratioScaleX = Math.sqrt(targetAspect / Math.max(0.001, currentAspect));
  const ratioScaleY = 1 / ratioScaleX;
  return {
    scale: asset?.scale ?? 100,
    scaleX: ratioScaleX,
    scaleY: ratioScaleY,
    offsetX: asset?.offsetX ?? 0,
    offsetY: asset?.offsetY ?? 0,
    rotation: asset?.rotation ?? 0,
  };
}
