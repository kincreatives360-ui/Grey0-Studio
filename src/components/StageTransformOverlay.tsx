'use client';

import { useEffect, useRef, useState } from 'react';
import { useSceneStore } from '@/store/useSceneStore';
import { useUIStore } from '@/store/useUIStore';
import { getRendererInstance } from '@/lib/rendererInstance';

/**
 * Direct canvas manipulation & right-click context menu for the active track.
 * Dragging moves `track.transform.x / y` with center snap guides; right-click
 * opens quick layer & frame actions.
 */
export default function StageTransformOverlay() {
  const maskActive = useUIStore((s) => s.maskTool.active);
  const width = useSceneStore((s) => s.width);
  const height = useSceneStore((s) => s.height);
  const tracks = useSceneStore((s) => s.tracks);
  const activeTrackId = useSceneStore((s) => s.activeTrackId);
  const patchTrack = useSceneStore((s) => s.patchTrack);
  const duplicateTrack = useSceneStore((s) => s.duplicateTrack);
  const splitTrackAtFrame = useSceneStore((s) => s.splitTrackAtFrame);
  const reorderTracks = useSceneStore((s) => s.reorderTracks);
  const removeTrack = useSceneStore((s) => s.removeTrack);

  const track = tracks.find((t) => t.id === activeTrackId);
  const customCam = track?.values?.cameraCustom === 'on' || track?.values?.cameraCustom === true;
  const pickFocus = track?.values?.pickFocus === 'on' || track?.values?.pickFocus === true;

  const [snapX, setSnapX] = useState(false);
  const [snapY, setSnapY] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origScale: number;
    mode: 'move' | 'scale';
  } | null>(null);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(null);
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  if (maskActive || customCam || pickFocus || !track) return null;

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('.stage-ctx-menu')) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    dragRef.current = {
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: track.transform?.x ?? 0,
      origY: track.transform?.y ?? 0,
      origScale: track.transform?.scale ?? 1,
      mode: e.altKey ? 'scale' : 'move',
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleFactor = width / Math.max(1, rect.width);
    const dx = (e.clientX - d.startClientX) * scaleFactor;
    const dy = (e.clientY - d.startClientY) * scaleFactor;

    if (d.mode === 'scale') {
      const nextScale = Math.max(0.1, Math.min(4, Number((d.origScale + dx / 250).toFixed(2))));
      patchTrack(track.id, { transform: { ...track.transform, scale: nextScale } });
      return;
    }

    let nx = Math.round(d.origX + dx);
    let ny = Math.round(d.origY + dy);
    const sx = Math.abs(nx) <= 12;
    const sy = Math.abs(ny) <= 12;
    if (sx) nx = 0;
    if (sy) ny = 0;
    setSnapX(sx);
    setSnapY(sy);
    patchTrack(track.id, { transform: { ...track.transform, x: nx, y: ny } });
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setSnapX(false);
    setSnapY(false);
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
  };

  const trackIndex = tracks.findIndex((t) => t.id === track.id);

  const copyPng = async () => {
    const r = getRendererInstance();
    if (!r) return;
    try {
      const blob = await new Promise<Blob | null>((res) => r.extractCanvas().toBlob(res, 'image/png'));
      if (blob && navigator.clipboard && 'ClipboardItem' in window) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      }
    } catch {}
  };

  return (
    <div
      className="stage-transform-overlay"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onContextMenu={(e) => {
        e.preventDefault();
        const menuW = 200;
        const menuH = 260;
        const x = Math.max(8, Math.min(window.innerWidth - menuW - 8, e.clientX));
        const y = Math.max(8, Math.min(window.innerHeight - menuH - 8, e.clientY));
        setMenu({ x, y });
      }}
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 15,
        pointerEvents: 'auto',
      }}
      title="Drag to move active layer · Alt+Drag to scale · Right-click for actions"
    >
      {/* Center Snap Guides */}
      {snapX && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: '50%',
            top: 0,
            bottom: 0,
            width: 1,
            background: '#22d3ee',
            pointerEvents: 'none',
          }}
        />
      )}
      {snapY && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: '50%',
            left: 0,
            right: 0,
            height: 1,
            background: '#22d3ee',
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Right-click Context Menu */}
      {menu && (
        <div
          className="stage-ctx-menu"
          role="menu"
          aria-label="Layer actions"
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            position: 'fixed',
            left: menu.x,
            top: menu.y,
            zIndex: 120,
            minWidth: 184,
            padding: 4,
            background: 'var(--card)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--r-panel, 8px)',
            boxShadow: '0 10px 28px rgba(0, 0, 0, 0.22)',
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => { duplicateTrack(track.id); setMenu(null); }}>
            Duplicate Layer
          </button>
          <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => { splitTrackAtFrame(track.id, useSceneStore.getState().frame); setMenu(null); }}>
            Split at Playhead (⌘B)
          </button>
          <button
            type="button"
            role="menuitem"
            className="ctx-menu-item"
            disabled={trackIndex >= tracks.length - 1}
            onClick={() => { reorderTracks(trackIndex, tracks.length - 1); setMenu(null); }}
          >
            Bring to Front
          </button>
          <button
            type="button"
            role="menuitem"
            className="ctx-menu-item"
            disabled={trackIndex <= 0}
            onClick={() => { reorderTracks(trackIndex, 0); setMenu(null); }}
          >
            Send to Back
          </button>
          <button
            type="button"
            role="menuitem"
            className="ctx-menu-item"
            onClick={() => { patchTrack(track.id, { transform: { x: 0, y: 0, scale: 1, rotation: 0 } }); setMenu(null); }}
          >
            Reset Transform
          </button>
          <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => { void copyPng(); setMenu(null); }}>
            Copy Frame as PNG
          </button>
          <button
            type="button"
            role="menuitem"
            className="ctx-menu-item danger"
            onClick={() => { removeTrack(track.id); setMenu(null); }}
          >
            Delete Layer
          </button>
        </div>
      )}
    </div>
  );
}
