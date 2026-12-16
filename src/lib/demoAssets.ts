export const DEMO_ASSETS: { name: string; url: string }[] = [];

export function demoSourceForSlot(index: number) {
  return { name: `Slot ${index + 1}`, url: '' };
}

export function isDemoAssetSource(asset: { origin?: string; url?: string }): boolean {
  return asset.origin === 'demo' || (asset.origin !== 'upload' && !asset.url);
}

