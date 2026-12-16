'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { MousePointer, Move, RotateCw, Maximize2, Crosshair, LayoutGrid, Layers } from 'lucide-react';
import { StudioRenderer3D, type GizmoMode } from '@/lib/studio/studioRenderer';
import { AOV_PASS_OPTIONS, type AOVPassMode } from '@/lib/studio/aovPasses';
import { resolveCompositionFrame, resolveCompositionTimeline } from '@/lib/studio';
import { useStudioStore } from '@/store/useStudioStore';
import { useSceneStore } from '@/store/useSceneStore';

interface StudioViewportProps {
  frame: number;
  playing: boolean;
  onTickFrame: (nextFrame: number) => void;
}

export default function StudioViewport({ frame, playing, onTickFrame }: StudioViewportProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<StudioRenderer3D | null>(null);
  const dragRef = useRef<{ x: number; y: number; moved: boolean; pan: boolean } | null>(null);

  const composition = useStudioStore((s) => s.composition);
  const selectedLayerId = useStudioStore((s) => s.selectedLayerId);
  const selectedCardIndex = useStudioStore((s) => s.selectedCardIndex);
  const cameraView = useStudioStore((s) => s.cameraView);
  const playbackScope = useStudioStore((s) => s.playbackScope);
  const selectLayer = useStudioStore((s) => s.selectLayer);
  const updateLayerTransform = useStudioStore((s) => s.updateLayerTransform);
  const updateCardOverride = useStudioStore((s) => s.updateCardOverride);
  const updateShotCamera = useStudioStore((s) => s.updateShotCamera);
  const assets = useSceneStore((s) => s.assets);
  const bgColor = useSceneStore((s) => s.background.color || '#0c0c0f');

  const [gizmoMode, setGizmoMode] = useState<GizmoMode>('translate');
  const [pickFocus, setPickFocus] = useState(false);
  const [quadView, setQuadView] = useState(false);
  const [aovMode, setAovMode] = useState<AOVPassMode>('beauty');

  const frameRef = useRef(frame);
  frameRef.current = frame;
  const bgColorRef = useRef(bgColor);
  bgColorRef.current = bgColor;
  const gizmoSuppressedRef = useRef(false);

  const syncCurrentGizmo = useCallback((r: StudioRenderer3D) => {
    const shot = composition.shots.find((sh) => sh.id === composition.activeShotId) ?? composition.shots[0];
    if (!shot) return;
    const selLayer = shot.layers.find((l) => l.id === selectedLayerId);
    if (selLayer && gizmoMode !== 'off' && !pickFocus) {
      if (selLayer.kind === 'card-array' && selectedCardIndex !== null) {
        const ov = selLayer.cardOverrides?.[selectedCardIndex];
        r.syncGizmo(
          gizmoMode,
          {
            x: ov?.x ?? 0,
            y: ov?.y ?? 0,
            z: ov?.z ?? 0,
            rx: ov?.rx ?? 0,
            ry: ov?.ry ?? 0,
            rz: ov?.rz ?? 0,
            scale: ov?.scale ?? 1,
          },
          (next) => updateCardOverride(selLayer.id, selectedCardIndex, next),
        );
      } else {
        r.syncGizmo(
          gizmoMode,
          selLayer.transform,
          (next) => updateLayerTransform(selLayer.id, next),
        );
      }
    } else {
      r.syncGizmo('off', null, null);
    }
  }, [composition, selectedLayerId, selectedCardIndex, gizmoMode, pickFocus, updateCardOverride, updateLayerTransform]);

  // W / E / R / Q gizmo shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = e.key.toLowerCase();
      if (k === 'q') setGizmoMode('off');
      else if (k === 'w') setGizmoMode('translate');
      else if (k === 'e') setGizmoMode('rotate');
      else if (k === 'r') setGizmoMode('scale');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const r = new StudioRenderer3D();
    r.init(canvas, composition.width, composition.height);
    rendererRef.current = r;
    r.onDirty = () => {
      const s = useStudioStore.getState();
      const shot = s.composition.shots.find((sh) => sh.id === s.composition.activeShotId) ?? s.composition.shots[0];
      if (shot) r.render(s.composition, shot, frameRef.current, useSceneStore.getState().assets, s.cameraView, bgColorRef.current);
    };
    return () => {
      r.destroy();
      rendererRef.current = null;
    };
  }, []);

  // Effect 1: Sync 3D TransformControls gizmo ONLY on selection/composition/mode changes (never on frame ticks)
  useEffect(() => {
    const r = rendererRef.current;
    if (!r) return;
    if (!gizmoSuppressedRef.current) {
      syncCurrentGizmo(r);
    }
  }, [syncCurrentGizmo]);

  // Effect 2: Lightweight frame render pass
  useEffect(() => {
    const r = rendererRef.current;
    if (!r) return;
    r.quadView = quadView;
    r.aovMode = aovMode;
    const shot = composition.shots.find((sh) => sh.id === composition.activeShotId) ?? composition.shots[0];
    if (!shot) return;

    if (playbackScope === 'sequence') {
      const resolved = resolveCompositionFrame(composition, frame);
      if (resolved.kind === 'morph') {
        gizmoSuppressedRef.current = true;
        r.syncGizmo('off', null, null);
        r.renderMorph(
          composition,
          resolved.fromShot,
          resolved.toShot,
          resolved.bridge,
          resolved.progress,
          resolved.fromFrame,
          resolved.toFrame,
          assets,
          cameraView,
          bgColor,
        );
        return;
      }
      // Guard against editing activeShotId (shot A) while sequence playback is
      // displaying a different shot (shot B). Keep gizmo detached until they match.
      if (resolved.shot.id !== composition.activeShotId) {
        gizmoSuppressedRef.current = true;
        r.syncGizmo('off', null, null);
      } else if (gizmoSuppressedRef.current) {
        gizmoSuppressedRef.current = false;
        syncCurrentGizmo(r);
      }
      r.render(composition, resolved.shot, resolved.localFrame, assets, cameraView, bgColor);
      return;
    }

    if (gizmoSuppressedRef.current) {
      gizmoSuppressedRef.current = false;
      syncCurrentGizmo(r);
    }
    r.render(composition, shot, frame, assets, cameraView, bgColor);
  }, [composition, playbackScope, frame, assets, cameraView, bgColor, quadView, aovMode, syncCurrentGizmo]);

  // Playback rAF loop
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      const st = useStudioStore.getState();
      const comp = st.composition;
      const total =
        st.playbackScope === 'sequence'
          ? resolveCompositionTimeline(comp).totalFrames
          : Math.max(
              1,
              Math.round(
                ((comp.shots.find((sh) => sh.id === comp.activeShotId) ?? comp.shots[0])?.durationSec ?? 6) * comp.fps,
              ),
            );
      const next = (frameRef.current + dt * comp.fps) % total;
      onTickFrame(next);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, onTickFrame]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      x: e.clientX,
      y: e.clientY,
      moved: false,
      pan: e.shiftKey || e.button === 1,
    };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* noop */ }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    const r = rendererRef.current;
    if (!d || !r || r.isDraggingGizmo() || cameraView !== 'director') return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) d.moved = true;
    d.x = e.clientX;
    d.y = e.clientY;
    if (d.pan || e.shiftKey) {
      r.panDirector(dx, dy);
    } else {
      r.directorAzimuth -= dx * 0.008;
      r.directorElevation = Math.max(-1.2, Math.min(1.2, r.directorElevation + dy * 0.008));
    }
    const s = useStudioStore.getState();
    const shot = s.composition.shots.find((sh) => sh.id === s.composition.activeShotId) ?? s.composition.shots[0];
    if (shot) r.render(s.composition, shot, frameRef.current, assets, s.cameraView, bgColor);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    dragRef.current = null;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* noop */ }
    const r = rendererRef.current;
    if (d?.moved || r?.isDraggingGizmo()) return;

    const canvas = canvasRef.current;
    if (!canvas || !r) return;
    const rect = canvas.getBoundingClientRect();
    const ndcX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ndcY = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    const hit = r.hitTest(ndcX, ndcY);

    if (pickFocus) {
      if (hit) {
        updateShotCamera(composition.activeShotId, { dofEnabled: true, focusDistance: hit.distance });
      }
      setPickFocus(false);
      return;
    }

    if (hit) selectLayer(hit.layerId, hit.cardIndex);
    else selectLayer(null, null);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (cameraView !== 'director' || !rendererRef.current) return;
    rendererRef.current.directorZoom = Math.max(
      0.4,
      Math.min(3.0, rendererRef.current.directorZoom + e.deltaY * 0.001),
    );
    const s = useStudioStore.getState();
    const shot = s.composition.shots.find((sh) => sh.id === s.composition.activeShotId) ?? s.composition.shots[0];
    if (shot) rendererRef.current.render(s.composition, shot, frameRef.current, assets, s.cameraView, bgColor);
  };

  return (
    <div className="st-viewport">
      <div className="st-gizmo-bar" role="toolbar" aria-label="3D Viewport Tools">
        <button type="button" className={gizmoMode === 'off' && !pickFocus ? 'is-active' : ''} onClick={() => { setPickFocus(false); setGizmoMode('off'); }} title="Select (Q)">
          <MousePointer size={13} />
        </button>
        <button type="button" className={gizmoMode === 'translate' && !pickFocus ? 'is-active' : ''} onClick={() => { setPickFocus(false); setGizmoMode('translate'); }} title="Move 3D (W)">
          <Move size={13} />
        </button>
        <button type="button" className={gizmoMode === 'rotate' && !pickFocus ? 'is-active' : ''} onClick={() => { setPickFocus(false); setGizmoMode('rotate'); }} title="Rotate 3D (E)">
          <RotateCw size={13} />
        </button>
        <button type="button" className={gizmoMode === 'scale' && !pickFocus ? 'is-active' : ''} onClick={() => { setPickFocus(false); setGizmoMode('scale'); }} title="Scale 3D (R)">
          <Maximize2 size={13} />
        </button>
        <span className="st-gizmo-sep" />
        <button type="button" className={pickFocus ? 'is-active' : ''} onClick={() => setPickFocus((p) => !p)} title="Click any object to rack Depth-of-Field focus" aria-label="Pick Depth-of-Field focus">
          <Crosshair size={13} />
        </button>
        <span className="st-gizmo-sep" />
        <button
          type="button"
          className={quadView ? 'is-active' : ''}
          onClick={() => setQuadView((q) => !q)}
          title="Toggle 4-pane Quad View (Perspective / Top / Front / Right)"
          aria-label="Toggle Quad View"
          aria-pressed={quadView}
        >
          <LayoutGrid size={13} />
        </button>
        <button
          type="button"
          className={aovMode !== 'beauty' ? 'is-active' : ''}
          onClick={() => {
            const idx = AOV_PASS_OPTIONS.findIndex((o) => o.id === aovMode);
            const next = AOV_PASS_OPTIONS[(idx + 1) % AOV_PASS_OPTIONS.length];
            setAovMode(next.id);
          }}
          title={`Render Pass: ${AOV_PASS_OPTIONS.find((o) => o.id === aovMode)?.label ?? 'Beauty'} (click to cycle Beauty / Depth / Normal / ID Matte)`}
          aria-label={`Cycle AOV render pass (current: ${aovMode})`}
        >
          <Layers size={13} />
        </button>
      </div>

      {pickFocus && (
        <div className="st-viewport-badge">Click any Card, Media, or Text to lock Bokeh Focus</div>
      )}
      {!pickFocus && (quadView || aovMode !== 'beauty') && (
        <div className="st-viewport-badge">
          {quadView ? 'Quad View (Persp / Top / Front / Right)' : ''}
          {quadView && aovMode !== 'beauty' ? ' · ' : ''}
          {aovMode !== 'beauty' ? `AOV: ${AOV_PASS_OPTIONS.find((o) => o.id === aovMode)?.label}` : ''}
        </div>
      )}
      {!pickFocus && !quadView && aovMode === 'beauty' && cameraView === 'director' && (
        <div className="st-viewport-badge">Director 3D Orbit · Drag to orbit, Shift+drag to pan, scroll to zoom</div>
      )}
      <canvas
        ref={canvasRef}
        className="st-canvas"
        style={{ cursor: pickFocus ? 'crosshair' : undefined }}
        aria-label="Grey0 Studio 3D viewport"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
      />
    </div>
  );
}
