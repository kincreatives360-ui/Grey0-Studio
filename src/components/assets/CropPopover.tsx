'use client';

import { useSceneStore, type AssetItem } from '@/store/useSceneStore';
import { DEFAULT_FOCUS, type CropFocus } from '@/lib/crop';

const FOCUS_CELLS: CropFocus[] = [0, 0.5, 1].flatMap((y) => [0, 0.5, 1].map((x) => ({ x, y })));

export function CropPopover({ asset, onClose }: { asset: AssetItem; onClose: () => void }) {
  const setAssetCrop = useSceneStore((s) => s.setAssetCrop);
  const setAllAssetCrops = useSceneStore((s) => s.setAllAssetCrops);
  const focus = asset.crop ?? DEFAULT_FOCUS;
  return (
    <>
      <div className="crop-scrim" onClick={onClose} />
      <div className="crop-pop" onPointerDown={(e) => e.stopPropagation()}>
        <span className="crop-pop-title">Crop focus</span>
        <div className="crop-grid">
          {FOCUS_CELLS.map((c) => (
            <button
              key={`${c.x}-${c.y}`}
              className={`crop-cell ${focus.x === c.x && focus.y === c.y ? 'active' : ''}`}
              title={`${['Left', 'Centre', 'Right'][c.x * 2]} / ${['Top', 'Middle', 'Bottom'][c.y * 2]}`}
              onClick={() => setAssetCrop(asset.id, c)}
            />
          ))}
        </div>
        <button className="link-btn" onClick={() => { setAllAssetCrops(focus); onClose(); }}>
          Apply to all images
        </button>
      </div>
    </>
  );
}
