'use client';

import { useSceneStore, type AssetItem } from '@/store/useSceneStore';
import { DEFAULT_FOCUS, type CropFocus } from '@/lib/crop';
import MobileSheet from '../MobileSheet';

const FOCUS_CELLS: CropFocus[] = [0, 0.5, 1].flatMap((y) => [0, 0.5, 1].map((x) => ({ x, y })));

export function MobileCropSheet({ asset, onClose }: { asset: AssetItem; onClose: () => void }) {
  const setAssetCrop = useSceneStore((s) => s.setAssetCrop);
  const setAllAssetCrops = useSceneStore((s) => s.setAllAssetCrops);
  const focus = asset.crop ?? DEFAULT_FOCUS;
  return (
    <MobileSheet title="Crop focus" onClose={onClose}>
      <div className="mobile-crop-grid">
        {FOCUS_CELLS.map((cell) => (
          <button
            key={`${cell.x}-${cell.y}`}
            className={focus.x === cell.x && focus.y === cell.y ? 'active' : ''}
            onClick={() => setAssetCrop(asset.id, cell)}
            aria-label={`${['Left', 'Centre', 'Right'][cell.x * 2]} / ${['Top', 'Middle', 'Bottom'][cell.y * 2]}`}
          />
        ))}
      </div>
      <button className="btn full" onClick={() => { setAllAssetCrops(focus); onClose(); }}>Apply to all images</button>
    </MobileSheet>
  );
}
