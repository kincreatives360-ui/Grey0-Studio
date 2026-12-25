'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MousePointer,
  Move,
  RotateCw,
  Maximize2,
  SplitSquareHorizontal,
  Sparkles,
  Camera,
  Compass,
  Eye,
} from 'lucide-react';
import { Grey0StudioAdapter, type Grey0GizmoMode as GizmoMode } from '@/engine/Grey0StageAdapter';
import { resolveCompositionFrame, resolveCompositionTimeline } from '@/lib/studio';
import { useStudioStore } from '@/store/useStudioStore';
import { useSceneStore } from '@/store/useSceneStore';
import SafeZoneOverlay from '@/components/SafeZoneOverlay';

const CAMERA_BOOKMARKS = [
  { id: 'hero', label: 'Hero', az: 0.46, el: 0.18, zoom: 1.15 },
  { id: 'iso', label: 'Iso', az: Math.PI / 4, el: 0.615, zoom: 1.35 },
  { id: 'top', label: 'Top', az: 0, el: 1.48, zoom: 1.45 },
  { id: 'low', label: 'Low', az: -0.32, el: -0.38, zoom: 1.12 },
  { id: 'front', label: 'Front', az: 0, el: 0, zoom: 1.05 },
] as const;

interface StudioViewportProps {
  /** Optional external frame/playing overrides; defaults to shared useSceneStore clock. */
  frame?: number;
  playing?: boolean;
  onTickFrame?: (nextFrame: number) => void;
}

export default function StudioViewport(props: StudioViewportProps = {}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<Grey0StudioAdapter | null>(null);
  const dragRef = useRef<{ x: number; y: number; moved: boolean; pan: boolean } | null>(null);
  const wipeDragRef = useRef(false);

  const composition = useStudioStore((s) => s.composition);
  const selectedLayerId = useStudioStore((s) => s.selectedLayerId);
  const selectedCardIndex = useStudioStore((s) => s.selectedCardIndex);
  const cameraView = useStudioStore((s) => s.cameraView);
  const setCameraView = useStudioStore((s) => s.setCameraView);
  const playbackScope = useStudioStore((s) => s.playbackScope);
  const pickFocus = useStudioStore((s) => s.dofPickMode);
  const setPickFocus = useStudioStore((s) => s.setDofPickMode);
  const selectLayer = useStudioStore((s) => s.selectLayer);
  const updateLayerTransform = useStudioStore((s) => s.updateLayerTransform);
  const updateCardOverride = useStudioStore((s) => s.updateCardOverride);
  const updateShotCamera = useStudioStore((s) => s.updateShotCamera);

  // Shared Classic Scene Store — single source of truth for timeline, canvas, background & post-FX
  const storeFrame = useSceneStore((s) => s.frame);
  const storePlaying = useSceneStore((s) => s.playing);
  const setStoreFrame = useSceneStore((s) => s.setFrame);
  const sceneWidth = useSceneStore((s) => s.width);
  const sceneHeight = useSceneStore((s) => s.height);
  const sceneFps = useSceneStore((s) => s.fps);
  const safeArea = useSceneStore((s) => s.safeArea);
  const assets = useSceneStore((s) => s.assets);
  const background = useSceneStore((s) => s.background);
  const effects = useSceneStore((s) => s.effects);

  const frame = props.frame ?? storeFrame;
  const playing = props.playing ?? storePlaying;
  const onTickFrame = props.onTickFrame ?? setStoreFrame;

  const activeFxCount = useMemo(() => effects.filter((e) => e.enabled).length, [effects]);

  // Keep Studio composition dimensions & fps synchronized with Classic CanvasPanel
  const effectiveComp = useMemo(
    () => ({
      ...composition,
      width: sceneWidth || composition.width,
      height: sceneHeight || composition.height,
      fps: sceneFps || composition.fps,
    }),
    [composition, sceneWidth, sceneHeight, sceneFps],
  );

  const [gizmoMode, setGizmoMode] = useState<GizmoMode>('translate');
  const [fxBypass, setFxBypass] = useState(false);
  const [fxWipeEnabled, setFxWipeEnabled] = useState(false);
  const [fxWipeX, setFxWipeX] = useState(0.5);
  const [activeBookmark, setActiveBookmark] = useState<string | null>(null);
  const [camMenuOpen, setCamMenuOpen] = useState(false);
  const camMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!camMenuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (camMenuRef.current?.contains(e.target as Node)) return;
      setCamMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCamMenuOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [camMenuOpen]);

  const frameRef = useRef(frame);
  frameRef.current = frame;
  const effectiveCompRef = useRef(effectiveComp);
  effectiveCompRef.current = effectiveComp;
  const backgroundRef = useRef(background);
  backgroundRef.current = background;
  const effectsRef = useRef(effects);
  effectsRef.current = effects;
  const gizmoSuppressedRef = useRef(false);

  const syncCurrentGizmo = useCallback(
    (r: Grey0StudioAdapter) => {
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
    },
    [composition, selectedLayerId, selectedCardIndex, gizmoMode, pickFocus, updateCardOverride, updateLayerTransform],
  );

  // W / E / R / Q gizmo shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
      const k = e.key.toLowerCase();
      if (k === 'q') setGizmoMode('off');
      else if (k === 'w') setGizmoMode('translate');
      else if (k === 'e') setGizmoMode('rotate');
      else if (k === 'r') setGizmoMode('scale');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const renderNow = useCallback((r: Grey0StudioAdapter) => {
    const s = useStudioStore.getState();
    const comp = effectiveCompRef.current;
    const shot = comp.shots.find((sh) => sh.id === comp.activeShotId) ?? comp.shots[0];
    if (!shot) return;
    r.render(
      comp,
      shot,
      frameRef.current,
      useSceneStore.getState().assets,
      s.cameraView,
      backgroundRef.current.color || '#0c0c0f',
      effectsRef.current,
      backgroundRef.current,
    );
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const r = new Grey0StudioAdapter();
    try {
      r.init(canvas, effectiveCompRef.current.width, effectiveCompRef.current.height);
    } catch (err) {
      console.warn('Grey0StudioAdapter WebGL init failed:', err);
      r.destroy();
      return;
    }
    rendererRef.current = r;
    r.onDirty = () => renderNow(r);
    return () => {
      r.destroy();
      rendererRef.current = null;
    };
  }, [renderNow]);

  useEffect(() => {
    rendererRef.current?.resize(effectiveComp.width, effectiveComp.height);
  }, [effectiveComp.width, effectiveComp.height]);

  // Effect 1: Sync 3D TransformControls gizmo ONLY on selection/composition/mode changes
  useEffect(() => {
    const r = rendererRef.current;
    if (!r) return;
    if (!gizmoSuppressedRef.current) {
      syncCurrentGizmo(r);
    }
  }, [syncCurrentGizmo]);

  // Effect 2: Lightweight frame render pass (includes Classic Background + Post-FX + A/B Wipe)
  useEffect(() => {
    const r = rendererRef.current;
    if (!r) return;
    r.fxBypass = fxBypass;
    r.fxSplitX = fxWipeEnabled && activeFxCount > 0 && !fxBypass ? fxWipeX : null;

    const shot = effectiveComp.shots.find((sh) => sh.id === effectiveComp.activeShotId) ?? effectiveComp.shots[0];
    if (!shot) return;

    if (playbackScope === 'sequence') {
      const resolved = resolveCompositionFrame(effectiveComp, frame);
      if (resolved.kind === 'morph') {
        gizmoSuppressedRef.current = true;
        r.syncGizmo('off', null, null);
        r.renderMorph(
          effectiveComp,
          resolved.fromShot,
          resolved.toShot,
          resolved.bridge,
          resolved.progress,
          resolved.fromFrame,
          resolved.toFrame,
          assets,
          cameraView,
          background.color || '#0c0c0f',
          effects,
          background,
        );
        return;
      }
      if (resolved.shot.id !== effectiveComp.activeShotId) {
        gizmoSuppressedRef.current = true;
        r.syncGizmo('off', null, null);
      } else if (gizmoSuppressedRef.current) {
        gizmoSuppressedRef.current = false;
        syncCurrentGizmo(r);
      }
      r.render(effectiveComp, resolved.shot, resolved.localFrame, assets, cameraView, background.color || '#0c0c0f', effects, background);
      return;
    }

    if (gizmoSuppressedRef.current) {
      gizmoSuppressedRef.current = false;
      syncCurrentGizmo(r);
    }
    r.render(effectiveComp, shot, frame, assets, cameraView, background.color || '#0c0c0f', effects, background);
  }, [
    effectiveComp,
    playbackScope,
    frame,
    assets,
    cameraView,
    background,
    effects,
    fxBypass,
    fxWipeEnabled,
    fxWipeX,
    activeFxCount,
    syncCurrentGizmo,
  ]);

  // Shared Timeline Playback rAF loop (drives useSceneStore.frame cleanly)
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let lastTs = 0;
    let lastTickedFrame = frameRef.current;
    let floatFrame = lastTickedFrame;
    const tick = (now: number) => {
      const dt = lastTs ? Math.max(0, Math.min(0.1, (now - lastTs) / 1000)) : 0;
      lastTs = now;
      if (frameRef.current !== lastTickedFrame) {
        floatFrame = frameRef.current;
        lastTickedFrame = frameRef.current;
      }
      const st = useStudioStore.getState();
      const sc = useSceneStore.getState();
      const comp = effectiveCompRef.current;
      const activeShot = comp.shots.find((sh) => sh.id === comp.activeShotId) ?? comp.shots[0];
      const total =
        st.playbackScope === 'sequence'
          ? resolveCompositionTimeline(comp).totalFrames
          : Math.max(1, Math.round((activeShot?.durationSec ?? 6) * Math.max(1, sc.fps)));
      floatFrame = (floatFrame + dt * Math.max(1, sc.fps)) % total;
      const intFrame = Math.floor(floatFrame);
      if (intFrame !== frameRef.current) {
        lastTickedFrame = intFrame;
        onTickFrame(intFrame);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, onTickFrame]);

  const applyCameraBookmark = (bm: (typeof CAMERA_BOOKMARKS)[number]) => {
    setCameraView('director');
    setActiveBookmark(bm.id);
    const r = rendererRef.current;
    if (!r) return;
    const center = r.getSceneFocusCenter();
    r.directorAzimuth = bm.az;
    r.directorElevation = bm.el;
    r.directorZoom = bm.zoom;
    r.directorPanX = center.x;
    r.directorPanY = center.y;
    r.directorPanZ = center.z;
    renderNow(r);
  };

  const resetToShotCam = () => {
    setCameraView('active');
    setActiveBookmark(null);
    const r = rendererRef.current;
    if (r) renderNow(r);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      x: e.clientX,
      y: e.clientY,
      moved: false,
      pan: e.shiftKey || e.button === 1,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch { /* noop */ }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    const r = rendererRef.current;
    if (!d || !r) return;
    if (r.isDraggingGizmo()) {
      d.moved = true;
      return;
    }
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
    d.x = e.clientX;
    d.y = e.clientY;
    if (cameraView !== 'director') return;
    if (activeBookmark !== null) setActiveBookmark(null);
    if (d.pan || e.shiftKey) {
      r.panDirector(dx, dy);
    } else {
      r.directorAzimuth -= dx * 0.0065;
      r.directorElevation = Math.max(-1.52, Math.min(1.52, r.directorElevation + dy * 0.0065));
    }
    renderNow(r);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch { /* noop */ }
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
        updateShotCamera(composition.activeShotId, { dofEnabled: true, focusDistance: hit.distance, focusLayerId: hit.layerId });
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
    renderNow(rendererRef.current);
  };

  const updateWipeFromClientX = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const next = Math.max(0.05, Math.min(0.95, (clientX - rect.left) / Math.max(1, rect.width)));
    setFxWipeX(next);
  };

  return (
    <div ref={viewportRef} className="st-viewport">
      {/* Side-Pinned Hover-Reveal 3D Viewport & Camera Tools */}
      <div
        ref={camMenuRef}
        className={`st-cam-bookmarks ${camMenuOpen ? 'is-open' : ''}`}
        role="toolbar"
        aria-label="3D Viewport and Camera Tools"
      >
        <div className="st-vp-tool-rail" role="toolbar" aria-label="3D Viewport Tools">
          <button
            type="button"
            className={`st-cam-bm-trigger ${camMenuOpen ? 'is-active' : ''}`}
            onClick={() => setCamMenuOpen((o) => !o)}
            aria-expanded={camMenuOpen}
            aria-label="Camera angle presets"
            title="Camera angle presets"
          >
            <Camera size={13} />
          </button>
          <button
            type="button"
            className={`st-cam-bm-trigger ${cameraView === 'director' ? 'is-active' : ''}`}
            onClick={() => setCameraView(cameraView === 'active' ? 'director' : 'active')}
            title={cameraView === 'director' ? 'Director Orbit 3D (click for Shot Camera)' : 'Shot Camera (click for Director Orbit 3D)'}
            aria-label={cameraView === 'director' ? 'Switch to Shot Camera' : 'Switch to Director Orbit 3D'}
            aria-pressed={cameraView === 'director'}
          >
            {cameraView === 'director' ? <Compass size={13} /> : <Eye size={13} />}
          </button>

          <span className="st-vp-tool-sep" />

          <button type="button" className={`st-cam-bm-trigger ${gizmoMode === 'off' && !pickFocus ? 'is-active' : ''}`} aria-label="Select tool (Q)" aria-pressed={gizmoMode === 'off' && !pickFocus} onClick={() => { setPickFocus(false); setGizmoMode('off'); }} title="Select (Q)">
            <MousePointer size={13} />
          </button>
          <button type="button" className={`st-cam-bm-trigger ${gizmoMode === 'translate' && !pickFocus ? 'is-active' : ''}`} aria-label="Move 3D gizmo (W)" aria-pressed={gizmoMode === 'translate' && !pickFocus} onClick={() => { setPickFocus(false); setGizmoMode('translate'); }} title="Move 3D (W)">
            <Move size={13} />
          </button>
          <button type="button" className={`st-cam-bm-trigger ${gizmoMode === 'rotate' && !pickFocus ? 'is-active' : ''}`} aria-label="Rotate 3D gizmo (E)" aria-pressed={gizmoMode === 'rotate' && !pickFocus} onClick={() => { setPickFocus(false); setGizmoMode('rotate'); }} title="Rotate 3D (E)">
            <RotateCw size={13} />
          </button>
          <button type="button" className={`st-cam-bm-trigger ${gizmoMode === 'scale' && !pickFocus ? 'is-active' : ''}`} aria-label="Scale 3D gizmo (R)" aria-pressed={gizmoMode === 'scale' && !pickFocus} onClick={() => { setPickFocus(false); setGizmoMode('scale'); }} title="Scale 3D (R)">
            <Maximize2 size={13} />
          </button>

          {activeFxCount > 0 && (
            <>
              <span className="st-vp-tool-sep" />
              <button
                type="button"
                className={`st-cam-bm-trigger ${fxWipeEnabled && !fxBypass ? 'is-active' : ''}`}
                onClick={() => {
                  setFxBypass(false);
                  setFxWipeEnabled((w) => !w);
                }}
                title="Interactive A/B Split-Screen FX Compare Wipe"
                aria-label="Toggle A/B FX Split Wipe"
                aria-pressed={fxWipeEnabled && !fxBypass}
              >
                <SplitSquareHorizontal size={13} />
              </button>
              <button
                type="button"
                className={`st-cam-bm-trigger ${fxBypass ? 'is-active' : ''}`}
                onClick={() => setFxBypass((b) => !b)}
                title={fxBypass ? 'Post-FX Bypassed (click to enable)' : `Bypass ${activeFxCount} Post-FX`}
                aria-label="Toggle Post-FX Bypass"
                aria-pressed={fxBypass}
              >
                <Sparkles size={13} />
              </button>
            </>
          )}
        </div>

        {camMenuOpen && (
          <div className="st-cam-bm-list">
            <button
              type="button"
              className={cameraView === 'active' ? 'is-active' : ''}
              onClick={() => { resetToShotCam(); setCamMenuOpen(false); }}
              title="Animated Shot Camera"
            >
              Shot Cam
            </button>
            {CAMERA_BOOKMARKS.map((bm) => (
              <button
                key={bm.id}
                type="button"
                className={cameraView === 'director' && activeBookmark === bm.id ? 'is-active' : ''}
                onClick={() => { applyCameraBookmark(bm); setCamMenuOpen(false); }}
                title={`Snap 3D Director Camera to ${bm.label} angle`}
              >
                {bm.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {pickFocus && (
        <div className="st-viewport-badge">
          Click any Card, Media, or Text to lock Bokeh Focus
          <button
            type="button"
            className="st-badge-cancel"
            onClick={() => setPickFocus(false)}
          >
            Cancel
          </button>
        </div>
      )}

      <div
        className="st-canvas-frame"
        style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '100%',
          height: '100%',
          minWidth: 0,
          minHeight: 0,
          overflow: 'hidden',
        }}
      >
        <canvas
          ref={canvasRef}
          className={`st-canvas ${background.source === 'transparent' ? 'is-transparent' : ''}`}
          style={{
            cursor: pickFocus ? 'crosshair' : undefined,
            aspectRatio: `${effectiveComp.width} / ${effectiveComp.height}`,
          }}
          aria-label="Grey0 Studio 3D viewport"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
        />

        {/* Classic Safe-Zone Overlay reused seamlessly in Studio */}
        {safeArea && <SafeZoneOverlay canvasElement={canvasRef.current} />}

        {/* Interactive Draggable A/B FX Split-Wipe Handle */}
        {fxWipeEnabled && !fxBypass && activeFxCount > 0 && (
          <div
            className="st-fx-wipe-line"
            style={{ left: `${fxWipeX * 100}%` }}
            role="slider"
            aria-label="A/B FX Split Wipe Position"
            aria-valuemin={5}
            aria-valuemax={95}
            aria-valuenow={Math.round(fxWipeX * 100)}
            tabIndex={0}
            onPointerDown={(e) => {
              e.stopPropagation();
              wipeDragRef.current = true;
              try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
              updateWipeFromClientX(e.clientX);
            }}
            onPointerMove={(e) => {
              if (!wipeDragRef.current) return;
              e.stopPropagation();
              updateWipeFromClientX(e.clientX);
            }}
            onPointerUp={(e) => {
              wipeDragRef.current = false;
              try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
            }}
            onPointerCancel={(e) => {
              wipeDragRef.current = false;
              try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') setFxWipeX((v) => Math.max(0.05, v - 0.05));
              else if (e.key === 'ArrowRight') setFxWipeX((v) => Math.min(0.95, v + 0.05));
            }}
          >
            <span className="st-fx-wipe-tag left">RAW</span>
            <span className="st-fx-wipe-knob" aria-hidden="true">⇄</span>
            <span className="st-fx-wipe-tag right">FX</span>
          </div>
        )}
      </div>
    </div>
  );
}
