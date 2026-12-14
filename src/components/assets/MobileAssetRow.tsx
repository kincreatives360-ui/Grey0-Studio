'use client';

import { useRef, useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { AssetItem } from '@/store/useSceneStore';
import { isVideoSource } from '@/lib/videoTexture';
import { CropIcon, EyeIcon, GripIcon, XIcon } from './AssetIcons';

export function MobileAssetRow({
  asset,
  index,
  open,
  onOpen,
  onReplace,
  onEdit,
  onCrop,
  onToggle,
  onRemove,
}: {
  asset: AssetItem;
  index: number;
  open: boolean;
  onOpen: (open: boolean) => void;
  onReplace: () => void;
  onEdit: () => void;
  onCrop: () => void;
  onToggle: () => void;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: asset.id });
  const [offset, setOffset] = useState(open ? -168 : 0);
  const offsetRef = useRef(offset);
  offsetRef.current = offset;
  const swipe = useRef<{ x: number; y: number; start: number; horizontal: boolean } | null>(null);
  const shownOffset = swipe.current ? offset : (open ? -168 : 0);

  const pointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button,[data-drag-handle]')) return;
    const init = open ? -168 : 0;
    swipe.current = { x: event.clientX, y: event.clientY, start: init, horizontal: false };
    offsetRef.current = init;
    setOffset(init);
  };
  const pointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = swipe.current;
    if (!state) return;
    const dx = event.clientX - state.x;
    const dy = event.clientY - state.y;
    if (!state.horizontal && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
      state.horizontal = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (state.horizontal) {
      const next = Math.max(-168, Math.min(0, state.start + dx));
      offsetRef.current = next;
      setOffset(next);
    }
  };
  const pointerUp = () => {
    const shouldOpen = offsetRef.current < -64;
    swipe.current = null;
    onOpen(shouldOpen);
    const next = shouldOpen ? -168 : 0;
    offsetRef.current = next;
    setOffset(next);
  };

  return (
    <li
      ref={setNodeRef}
      className={`mobile-asset-row ${isDragging ? 'is-dragging' : ''}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <div className="mobile-asset-actions" aria-hidden={!open}>
        <button onClick={() => { onCrop(); onOpen(false); }}><CropIcon /><span>Crop</span></button>
        <button onClick={() => { onToggle(); onOpen(false); }}><EyeIcon off={!asset.visible} /><span>{asset.visible ? 'Hide' : 'Show'}</span></button>
        <button className="danger" onClick={() => { onRemove(); onOpen(false); }}><XIcon /><span>Remove</span></button>
      </div>
      <div
        className="mobile-asset-face"
        style={{ transform: `translateX(${shownOffset}px)` }}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerUp}
        onPointerCancel={() => { swipe.current = null; setOffset(open ? -168 : 0); }}
      >
        <span className="asset-idx">{index + 1}</span>
        {!asset.url ? (
          <span className="asset-thumb asset-thumb-empty" onClick={onReplace}>+</span>
        ) : isVideoSource(asset.url, asset.kind) ? (
          <video className="asset-thumb" src={asset.url} muted playsInline preload="metadata" onClick={onReplace} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="asset-thumb" src={asset.url} alt={asset.name} onClick={onReplace} />
        )}
        <span className="asset-name" title={`Edit ${asset.name}`} onClick={onEdit} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') onEdit(); }}>{asset.name}</span>
        <button
          className="mobile-drag-handle"
          data-drag-handle
          aria-label={`Reorder ${asset.name}`}
          {...attributes}
          {...listeners}
        >
          <GripIcon />
        </button>
      </div>
    </li>
  );
}
