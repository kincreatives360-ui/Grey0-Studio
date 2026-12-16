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
  const overlayEnabled = !maskActive && !customCam && !pickFocus && !!track;

  const overlayRef = useRef<HTMLDivElement>(null);
  const [snapX, setSnapX] = useState(false);
  const [snapY, setSnapY] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const onSnap = (e: Event) => {
      const detail = (e as CustomEvent<{ x: boolean; y: boolean }>).detail;
      if (!detail) return;
      setSnapX(detail.x);
      setSnapY(detail.y);
    };
    window.addEventListener('stage:snap', onSnap);
    return () => window.removeEventListener('stage:snap', onSnap);
  }, []);

  useEffect(() => {
    if (!overlayEnabled) return;
    const parent = overlayRef.current?.parentElement;
    if (!parent) return;
    const onContextMenu = (e: MouseEvent) => {
      if (e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('.stage-ctx-menu, .stage-hover-actions')) return;
      e.preventDefault();
      const menuW = 200;
      const menuH = 260;
      const x = Math.max(8, Math.min(window.innerWidth - menuW - 8, e.clientX));
      const y = Math.max(8, Math.min(window.innerHeight - menuH - 8, e.clientY));
      setMenu({ x, y });
    };
    parent.addEventListener('contextmenu', onContextMenu);
    return () => parent.removeEventListener('contextmenu', onContextMenu);
  }, [overlayEnabled]);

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

  if (!overlayEnabled || !track) return null;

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
      ref={overlayRef}
      className="stage-transform-overlay"
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 15,
        pointerEvents: 'none',
      }}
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
            pointerEvents: 'auto',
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
