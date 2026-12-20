'use client';

import { useRef, useState } from 'react';
import { DndContext, DragOverlay, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { useSceneStore, type AssetItem } from '@/store/useSceneStore';
import { useStudioStore } from '@/store/useStudioStore';
import { useUIStore } from '@/store/useUIStore';
import { getTemplate, layerCountFor } from '@/templates';
import { CARD_SHAPES, cardAspectFor } from '@/lib/crop';
import { isVideoSource } from '@/lib/videoTexture';
import { useMobileInteractions } from './MobileInteractions';
import CollapsibleSection from './CollapsibleSection';
import AppDropdown from './AppDropdown';
import { CropIcon, EyeIcon, GripIcon, XIcon } from './assets/AssetIcons';
import { CropPopover } from './assets/CropPopover';
import { MobileCropSheet } from './assets/MobileCropSheet';
import { MobileAssetRow } from './assets/MobileAssetRow';

const SHAPE_OPTIONS = ['auto', ...Object.keys(CARD_SHAPES)];

export default function AssetsPanel() {
  const { isMobile: mobile } = useMobileInteractions();
  const isStudio = useUIStore((s) => s.nav === 'studio');
  const studioCardCount = useStudioStore((s) => {
    const shot = s.composition.shots.find((sh) => sh.id === s.composition.activeShotId) ?? s.composition.shots[0];
    if (!shot) return 0;
    return shot.layers
      .filter((l) => l.visible && l.kind === 'card-array')
      .reduce((sum, l) => sum + Math.max(0, l.cardCount ?? 8), 0);
  });
  const assets = useSceneStore((s) => s.assets);
  // How many card slots the active template will actually fill — asked of the
  // template, since a lattice family derives that from the canvas rather than
  // from a control. In Studio mode, follow the exact card count on the canvas.
  const classicCount = useSceneStore((s) => layerCountFor(s.activeTemplateId, s.values, {
    width: s.width,
    height: s.height,
    cardAspect: cardAspectFor(getTemplate(s.activeTemplateId).meta, s.width, s.height, s.cardShape),
  }));
  const count = isStudio ? studioCardCount : classicCount;
  const repeat = useSceneStore((s) => !isStudio && getTemplate(s.activeTemplateId).meta.repeatAssets === true);
  const derivesCount = useSceneStore((s) => isStudio || typeof getTemplate(s.activeTemplateId).layerCount === 'function');
  const addAssets = useSceneStore((s) => s.addAssets);
  const replaceAssetAt = useSceneStore((s) => s.replaceAssetAt);
  const setSelectedCardId = useSceneStore((s) => s.setSelectedCardId);
  const removeAsset = useSceneStore((s) => s.removeAsset);
  const toggleAsset = useSceneStore((s) => s.toggleAsset);
  const reorderAssets = useSceneStore((s) => s.reorderAssets);
  const clearAssets = useSceneStore((s) => s.clearAssets);
  const cardShape = useSceneStore((s) => s.cardShape);
  const setCardShape = useSceneStore((s) => s.setCardShape);
  const videoEnd = useSceneStore((s) => s.videoEnd);
  const setVideoEnd = useSceneStore((s) => s.setVideoEnd);
  const hasVideo = useSceneStore((s) => s.assets.some((a) => a.origin !== 'demo' && isVideoSource(a.url, a.kind)));
  const fullBleed = useSceneStore((s) => getTemplate(s.activeTemplateId).meta.cardAspect === 'canvas');
  const inputRef = useRef<HTMLInputElement>(null);
  const slotInputRef = useRef<HTMLInputElement>(null);
  const slotTarget = useRef<number>(0);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const [extractingZip, setExtractingZip] = useState(false);
  const [cropOpenId, setCropOpenId] = useState<string | null>(null);
  const [swipeOpenId, setSwipeOpenId] = useState<string | null>(null);
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [assetFilter, setAssetFilter] = useState<'all' | 'image' | 'video'>('all');
  const [assetView, setAssetView] = useState<'list' | 'grid'>('list');
  const [infoAssetId, setInfoAssetId] = useState<string | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  // Pointer-based row drag (HTML5 DnD is unreliable: img elements hijack the
  // drag and re-renders can cancel it). Drag arms after a 4px move so plain
  // clicks (replace / hide / remove) keep working.
  const drag = useRef<{ idx: number; startY: number; active: boolean } | null>(null);

  const rowIndexAt = (x: number, y: number): number | null => {
    const row = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-slot-idx]');
    return row ? Number(row.dataset.slotIdx) : null;
  };

  const onRowPointerDown = (e: React.PointerEvent<HTMLLIElement>, i: number) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return; // eye / remove clicks
    e.preventDefault(); // stop native image drag + text selection
    drag.current = { idx: i, startY: e.clientY, active: false };
  };

  const onRowPointerMove = (e: React.PointerEvent<HTMLLIElement>) => {
    const d = drag.current;
    if (!d) return;
    if (!d.active) {
      if (Math.abs(e.clientY - d.startY) < 4) return;
      d.active = true;
      setDragIdx(d.idx);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
    const over = rowIndexAt(e.clientX, e.clientY);
    setOverIdx(over !== null && over !== d.idx ? over : null);
  };

  const onRowPointerUp = (e: React.PointerEvent<HTMLLIElement>) => {
    const d = drag.current;
    drag.current = null;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
    if (!d?.active) return;
    const over = rowIndexAt(e.clientX, e.clientY);
    if (over !== null && over !== d.idx) {
      // dropping past the filled range (an empty slot) moves the card to the end
      reorderAssets(d.idx, Math.min(over, assets.length - 1));
    }
    setDragIdx(null);
    setOverIdx(null);
  };

  const onRowPointerCancel = () => {
    drag.current = null;
    setDragIdx(null);
    setOverIdx(null);
  };

  const ingest = async (files: FileList | File[]) => {
    const fileList = Array.from(files);
    const regularFiles: File[] = [];
    const zipFiles = fileList.filter((f) => f.name.toLowerCase().endsWith('.zip') || f.type.includes('zip'));

    for (const f of fileList) {
      if (!f.name.toLowerCase().endsWith('.zip') && !f.type.includes('zip')) {
        if (f.type.startsWith('image/') || f.type.startsWith('video/')) {
          regularFiles.push(f);
        }
      }
    }

    if (zipFiles.length > 0) {
      setExtractingZip(true);
      try {
        const JSZip = (await import('jszip')).default;
        for (const zf of zipFiles) {
          const zip = await JSZip.loadAsync(zf);
          const entries: File[] = [];
          for (const [filename, fileData] of Object.entries(zip.files)) {
            if (fileData.dir || filename.includes('__MACOSX') || filename.startsWith('.')) continue;
            const lower = filename.toLowerCase();
            let mime = '';
            if (lower.endsWith('.png')) mime = 'image/png';
            else if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) mime = 'image/jpeg';
            else if (lower.endsWith('.webp')) mime = 'image/webp';
            else if (lower.endsWith('.gif')) mime = 'image/gif';
            else if (lower.endsWith('.mp4')) mime = 'video/mp4';
            else if (lower.endsWith('.webm')) mime = 'video/webm';

            if (mime) {
              const blob = await fileData.async('blob');
              const cleanName = filename.split('/').pop() || filename;
              entries.push(new File([blob], cleanName, { type: mime }));
            }
          }
          entries.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
          regularFiles.push(...entries);
        }
      } catch (err) {
        console.warn('Could not extract ZIP archive:', err);
      } finally {
        setExtractingZip(false);
      }
    }

    const items = regularFiles.map((f) => ({
      name: f.name,
      url: URL.createObjectURL(f),
      kind: (f.type.startsWith('video/') ? 'video' : 'image') as 'image' | 'video',
      blob: f, // stashed in IndexedDB by the store so the upload survives a refresh
    }));
    if (items.length) addAssets(items);
  };

  const openSlotPicker = (index: number) => {
    slotTarget.current = index;
    slotInputRef.current?.click();
  };

  // Keep every uploaded slot visible, even when the active template renders
  // fewer layers. The old repeat-mode cap (`min(count, ...)`) hid uploads as
  // soon as a template had a low Count (often one), which also made those
  // hidden cards impossible to remove. Empty demo entries deliberately stay
  // in the list as holes so replacement keeps each card's position.
  const realAssetCount = assets.filter((asset) => asset.url && asset.origin !== 'demo').length;
  // In Studio mode, asset slots strictly match the number of cards on the canvas.
  const rows = isStudio ? count : Math.max(count, assets.length + (realAssetCount > 0 ? 1 : 0));
  const slots = Array.from({ length: rows }, (_, i) => (assets[i] && assets[i].url) ? assets[i] : null);
  const displaySlots = isStudio ? slots : (realAssetCount > 0 ? slots : []);
  const filled = slots.filter(Boolean).length;
  const sortableEntries = slots
    .map((asset, index) => asset ? { asset, index } : null)
    .filter((entry): entry is { asset: AssetItem; index: number } => entry !== null);

  const finishMobileDrag = ({ active, over }: DragEndEvent) => {
    setActiveDragId(null);
    if (!over || active.id === over.id) return;
    const from = sortableEntries.find((entry) => entry.asset.id === active.id)?.index;
    const to = sortableEntries.find((entry) => entry.asset.id === over.id)?.index;
    if (from !== undefined && to !== undefined) reorderAssets(from, to);
  };

  return (
    <CollapsibleSection
      title="Assets"
      badge={<span className="badge">{filled}/{count}</span>}
    >
      <div
        className={`dropzone ${dropActive ? 'over' : ''}`}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDropActive(true); }}
          onDragLeave={() => setDropActive(false)}
          onDrop={(e) => { e.preventDefault(); setDropActive(false); ingest(e.dataTransfer.files); }}
        >
          {extractingZip
            ? 'Extracting ZIP archive...'
            : (repeat
              ? 'Drop images, videos, or ZIP archive to fill layers'
              : `Drop images, videos, or ZIP to fill ${count} ${count === 1 ? 'slot' : 'slots'}`)}
          <input
            ref={inputRef}
            type="file"
            accept="image/*,video/*,.zip,application/zip,application/x-zip-compressed"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files) ingest(e.target.files);
              e.target.value = '';
            }}
          />
        </div>

        {realAssetCount > 0 && <div className="asset-meta">
          <span>
            {repeat
              ? `${realAssetCount || 'your'} image${realAssetCount === 1 ? '' : 's'} repeat across ${count} layers`
              // "linked to Count" is only true while a Count control exists. The
              // lattice families derive their layer total from Plane Size, Gap
              // and the canvas instead, so the copy has to follow.
              : `${count} ${count === 1 ? 'slot' : 'slots'} · ${derivesCount ? 'set by the canvas' : 'linked to Count'}`}
          </span>
          <span className="spacer" />
          {realAssetCount > 0 && <button className="link-btn" onClick={clearAssets}>Clear all</button>}
        </div>}

        {realAssetCount > 0 && <div className="ctl-row" style={{ gap: 4 }}>
          <div className="pills" style={{ flex: 1 }}>
            {(['all', 'image', 'video'] as const).map((f) => (
              <button key={f} type="button" className={`pill ${assetFilter === f ? 'active' : ''}`} onClick={() => setAssetFilter(f)}>
                {f === 'all' ? 'All' : f === 'image' ? 'Images' : 'Videos'}
              </button>
            ))}
          </div>
          <div className="segmented" style={{ flex: '0 0 auto' }}>
            <button type="button" className={`seg ${assetView === 'list' ? 'active' : ''}`} onClick={() => setAssetView('list')} title="List view">List</button>
            <button type="button" className={`seg ${assetView === 'grid' ? 'active' : ''}`} onClick={() => setAssetView('grid')} title="Grid view">Grid</button>
          </div>
        </div>}

        {/* card shape — the cover-crop aspect every card adapts to */}
        {fullBleed ? (
          realAssetCount > 0 && <div className="asset-meta"><span className="asset-name-empty">Full-bleed template — cards match the canvas</span></div>
        ) : realAssetCount > 0 ? (
          <div className="ctl-row">
            <label className="ctl-label">Card shape</label>
            <AppDropdown
              ariaLabel="Card shape"
              value={cardShape}
              options={SHAPE_OPTIONS.map((opt) => ({
                value: opt,
                label: opt === 'auto' ? 'Auto (Template default)' : opt,
              }))}
              onChange={setCardShape}
            />
          </div>
        ) : null}

        {/* when a card video is shorter than the clip: restart or freeze at the end */}
        {hasVideo && (
          <>
            <div className="asset-meta">
              <span>Video end</span>
            </div>
            <div className="pills shape-pills">
              <button className={`pill ${videoEnd === 'loop' ? 'active' : ''}`} onClick={() => setVideoEnd('loop')} title="Restart the video when it ends">
                Loop
              </button>
              <button className={`pill ${videoEnd === 'hold' ? 'active' : ''}`} onClick={() => setVideoEnd('hold')} title="Freeze on the final frame until the clip ends">
                Hold last frame
              </button>
            </div>
          </>
        )}

        {/* hidden picker for empty-slot uploads */}
        <input
          ref={slotInputRef}
          type="file"
          accept="image/*,video/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) {
              replaceAssetAt(slotTarget.current, {
                name: f.name,
                url: URL.createObjectURL(f),
                kind: f.type.startsWith('video/') ? 'video' : 'image',
                blob: f,
              });
            }
            e.target.value = '';
          }}
        />

        {mobile ? (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={({ active }) => { setSwipeOpenId(null); setActiveDragId(String(active.id)); }}
            onDragCancel={() => setActiveDragId(null)}
            onDragEnd={finishMobileDrag}
          >
            <SortableContext items={sortableEntries.map((entry) => entry.asset.id)} strategy={verticalListSortingStrategy}>
              <ul className="mobile-asset-list" onPointerDown={(event) => {
                if (!(event.target as HTMLElement).closest('.mobile-asset-row')) setSwipeOpenId(null);
              }}>
                {displaySlots.map((asset, index) => asset ? (
                  <MobileAssetRow
                    key={asset.id}
                    asset={asset}
                    index={index}
                    open={swipeOpenId === asset.id}
                    onOpen={(open) => setSwipeOpenId(open ? asset.id : null)}
                    onReplace={() => openSlotPicker(index)}
                    onEdit={() => setSelectedCardId(asset.id)}
                    onCrop={() => setCropOpenId(asset.id)}
                    onToggle={() => toggleAsset(asset.id)}
                    onRemove={() => removeAsset(asset.id)}
                  />
                ) : (
                  <li key={`mobile-empty-${index}`} className="mobile-asset-empty" onClick={() => openSlotPicker(index)}>
                    <span className="asset-idx">{index + 1}</span>
                    <span className="asset-thumb asset-thumb-empty">+</span>
                    <span className="mobile-slot-copy"><strong>Slot {index + 1}</strong><small>Drop or click to add</small></span>
                  </li>
                ))}
              </ul>
            </SortableContext>
            <DragOverlay>
              {activeDragId && (() => {
                const asset = sortableEntries.find((entry) => entry.asset.id === activeDragId)?.asset;
                return asset ? <div className="mobile-asset-overlay"><span className="asset-thumb asset-thumb-empty" /><span>{asset.name}</span><GripIcon /></div> : null;
              })()}
            </DragOverlay>
            {cropOpenId && (() => {
              const asset = assets.find((item) => item.id === cropOpenId);
              return asset ? <MobileCropSheet asset={asset} onClose={() => setCropOpenId(null)} /> : null;
            })()}
          </DndContext>
        ) : (
        <ul className={`asset-list ${assetView === 'grid' ? 'asset-list-grid' : ''}`}>
          {displaySlots.map((a, i) =>
            a ? (
              (assetFilter !== 'all' && ((assetFilter === 'video') !== isVideoSource(a.url, a.kind))) ? null : (
              <li
                key={a.id}
                data-slot-idx={i}
                className={`asset-item ${dragIdx === i ? 'dragging' : ''} ${overIdx === i && dragIdx !== null && dragIdx !== i ? 'drop-target' : ''}`}
                onPointerDown={(e) => onRowPointerDown(e, i)}
                onPointerMove={onRowPointerMove}
                onPointerUp={onRowPointerUp}
                onPointerCancel={onRowPointerCancel}
              >
                <span className="asset-idx">{i + 1}</span>
                {!a.url ? (
                  // persisted upload still resolving from IndexedDB (or its bytes
                  // are gone) — show a clickable placeholder, never src="".
                  <span className="asset-thumb asset-thumb-empty" onClick={() => openSlotPicker(i)} title="Re-add file">
                    <svg width="12" height="12" viewBox="0 0 16 16" fill="none"><path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg>
                  </span>
                ) : isVideoSource(a.url, a.kind) ? (
                  // play only on hover — a still poster frame otherwise, so N video
                  // thumbnails don't all decode in a loop and burn CPU/GPU
                  <video
                    className="asset-thumb"
                    src={a.url}
                    muted
                    playsInline
                    loop
                    preload="metadata"
                    onLoadedMetadata={(e) => { try { e.currentTarget.currentTime = 0.05; } catch { /* noop */ } }}
                    onMouseEnter={(e) => { e.currentTarget.play().catch(() => { /* noop */ }); }}
                    onMouseLeave={(e) => { const v = e.currentTarget; v.pause(); try { v.currentTime = 0.05; } catch { /* noop */ } }}
                    onClick={() => openSlotPicker(i)}
                    title="Replace"
                  />
                ) : (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img className="asset-thumb" src={a.url} alt={a.name} onClick={() => openSlotPicker(i)} title="Replace" />
                )}
                <span className="asset-name" title={a.name}>{a.name}</span>
                <button type="button" className="icon-btn" title="Edit card" aria-label={`Edit ${a.name}`} onClick={() => setSelectedCardId(a.id)}>Edit</button>
                <span className="asset-mobile-order" aria-label={`Reorder ${a.name}`}>
                  <button
                    type="button"
                    className="icon-btn"
                    title="Move up"
                    aria-label={`Move ${a.name} up`}
                    disabled={i === 0 || assetFilter !== 'all'}
                    onClick={() => i > 0 && assetFilter === 'all' && reorderAssets(i, i - 1)}
                  >
                    <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M4 10l4-4 4 4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title="Move down"
                    aria-label={`Move ${a.name} down`}
                    disabled={i >= filled - 1 || assetFilter !== 'all'}
                    onClick={() => i < filled - 1 && assetFilter === 'all' && reorderAssets(i, i + 1)}
                  >
                    <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
                  </button>
                </span>
                <button
                  className={`icon-btn ${a.crop && (a.crop.x !== 0.5 || a.crop.y !== 0.5) ? 'crop-set' : ''}`}
                  title="Crop focus"
                  onClick={() => {
                    setInfoAssetId(null);
                    setCropOpenId(cropOpenId === a.id ? null : a.id);
                  }}
                >
                  <CropIcon />
                </button>
                <button className={`icon-btn ${a.visible ? '' : 'off'}`} title={a.visible ? 'Hide' : 'Show'} onClick={() => toggleAsset(a.id)}>
                  <EyeIcon off={!a.visible} />
                </button>
                <button
                  type="button"
                  className={`icon-btn ${infoAssetId === a.id ? 'crop-set' : ''}`}
                  title="Asset info"
                  aria-label={`Inspect ${a.name}`}
                  onClick={() => {
                    setCropOpenId(null);
                    setInfoAssetId(infoAssetId === a.id ? null : a.id);
                  }}
                >
                  i
                </button>
                <button className="icon-btn" title="Remove" onClick={() => removeAsset(a.id)}>
                  <XIcon />
                </button>
                {cropOpenId === a.id && <CropPopover asset={a} onClose={() => setCropOpenId(null)} />}
                {infoAssetId === a.id && (
                  <div
                    className="crop-pop"
                    role="dialog"
                    aria-label={`${a.name} details`}
                    style={{ minWidth: 190, padding: '8px 10px' }}
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => { if (e.key === 'Escape') setInfoAssetId(null); }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <span style={{ fontWeight: 600, fontSize: 'var(--fs-ui)' }}>{a.name}</span>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label="Close asset info"
                        onClick={() => setInfoAssetId(null)}
                        style={{ width: 20, height: 20, fontSize: 11 }}
                      >
                        ✕
                      </button>
                    </div>
                    <div style={{ fontSize: 'var(--fs-meta)', color: 'var(--fg-muted)', display: 'grid', gap: 2 }}>
                      <span>Type: {isVideoSource(a.url, a.kind) ? 'Video' : 'Image'}</span>
                      <span>Source: {a.origin === 'upload' ? 'Uploaded' : a.origin === 'demo' ? 'Demo' : 'Remote'}</span>
                      {a.crop && <span>Crop: {Math.round(a.crop.x * 100)}%, {Math.round(a.crop.y * 100)}%</span>}
                    </div>
                  </div>
                )}
              </li>
              )
            ) : assetFilter !== 'all' ? null : (
              <li
                key={`empty-${i}`}
                data-slot-idx={i}
                className={`asset-item asset-empty ${overIdx === i && dragIdx !== null ? 'drop-target' : ''}`}
                onClick={() => openSlotPicker(i)}
              >
                <span className="asset-idx">{i + 1}</span>
                <span className="asset-thumb asset-thumb-empty">
                  <svg width="12" height="12" viewBox="0 0 16 16" fill="none"><path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg>
                </span>
                <span className="asset-name asset-name-empty">Slot {i + 1}</span>
              </li>
            )
          )}
        </ul>
        )}
    </CollapsibleSection>
  );
}
