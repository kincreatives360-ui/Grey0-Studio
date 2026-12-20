'use client';

import { useEffect, useRef, useState } from 'react';
import { SceneRenderer } from '@/lib/renderer';
import type { CardSlotBounds, IRenderer } from '@/lib/rendererTypes';
import { setRendererInstance } from '@/lib/rendererInstance';
import { useSceneStore } from '@/store/useSceneStore';
import { useUIStore } from '@/store/useUIStore';
import { getTemplate } from '@/templates';
import type { MotionTrack } from '@/lib/tracks';
import SafeZoneOverlay from './SafeZoneOverlay';

function cardSelectionId(hit: CardSlotBounds): string {
  if (hit.assetId?.startsWith('text_') || hit.assetId?.startsWith('image_')) return hit.assetId;
  return `slot_${hit.trackId}_${hit.slotIndex}`;
}

/**
 * Resolves which rendering engine mounts into the stage:
 * If any visible track uses a WebGL 3D template (meta.engine === 'webgl'), the stage
 * mounts Three.js (SceneRenderer3D). It maintains full 3D fidelity across multiple layers
 * and compositing, and also renders 2D presets and text layers using its orthographic pipeline.
 * Otherwise, PixiJS (SceneRenderer) is used.
 */
export function resolveStageEngine(tracks: MotionTrack[]): 'align' | 'webgl' | 'pixi' {
  const visible = tracks.filter((track) => track.visible);
  const hasAlign = visible.some(
    (track) =>
      track.kind !== 'text' &&
      track.templateId &&
      getTemplate(track.templateId).meta.engine === 'align',
  );
  if (hasAlign) {
    return 'align';
  }
  const hasWebgl = visible.some(
    (track) =>
      track.kind !== 'text' &&
      track.templateId &&
      getTemplate(track.templateId).meta.engine === 'webgl',
  );
  if (hasWebgl) {
    return 'webgl';
  }
  return 'pixi';
}

let lastTracksRef: MotionTrack[] | null = null;
let cachedLosingResult: string[] = [];

/**
 * Returns track IDs whose template is declared as WebGL 3D, but which are currently
 * rendering in Pixi 2D fallback mode because the stage is in multi-layer mode.
 *
 * Result is referentially stabilized against `tracks` to prevent unnecessary re-renders.
 */
export function selectTracksLosingWebglFidelity(tracks: MotionTrack[]): string[] {
  if (tracks === lastTracksRef) return cachedLosingResult;
  lastTracksRef = tracks;
  const engine = resolveStageEngine(tracks);
  if (engine === 'webgl' || engine === 'align') {
    cachedLosingResult = [];
    return cachedLosingResult;
  }
  const next = tracks
    .filter(
      (track) =>
        track.visible &&
        track.kind !== 'text' &&
        track.templateId &&
        getTemplate(track.templateId).meta.engine === 'webgl',
    )
    .map((track) => track.id);
  if (
    next.length === cachedLosingResult.length &&
    next.every((id, i) => id === cachedLosingResult[i])
  ) {
    return cachedLosingResult;
  }
  cachedLosingResult = next;
  return cachedLosingResult;
}

export function useTracksLosingWebglFidelity(): string[] {
  return useSceneStore((s) => selectTracksLosingWebglFidelity(s.tracks));
}

export default function PreviewStage() {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const [activeCanvas, setActiveCanvas] = useState<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<IRenderer | null>(null);
  const rafRef = useRef<number>(0);
  const anchorTimeRef = useRef<number>(0);   // wall-clock at playback start
  const anchorFrameRef = useRef<number>(0);  // frame at playback start
  const lastRenderedFrameRef = useRef<number | null>(null);
  const dirtyRef = useRef<boolean>(true);    // a paused preview redraws only when this is set
  const lastPlayingRef = useRef<boolean>(true);
  // React Strict Mode deliberately starts, cleans up and starts effects again
  // in development. The renderer import is asynchronous, so an obsolete start
  // must not claim (and later force-loss) the canvas owned by the newer one.
  const initGenerationRef = useRef(0);

  const width = useSceneStore((s) => s.width);
  const height = useSceneStore((s) => s.height);
  // Engine flag drives a full canvas remount — a canvas can never be reused
  // across GL libraries (context attributes and loss behaviour differ).
  const engine = useSceneStore((s) => resolveStageEngine(s.tracks));

  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  const [rendererError, setRendererError] = useState<string | null>(null);

  useEffect(() => {
    const initGeneration = ++initGenerationRef.current;
    let mounted = true;
    let renderer: IRenderer | null = null;
    setIsInitializing(true);
    setRendererError(null);
    const canvas = document.createElement('canvas');
    canvas.className = 'stage-canvas';
    canvas.setAttribute('aria-label', 'Motion preview canvas');
    // The canvas belongs to this exact renderer generation. Keeping it in a
    // local variable prevents an obsolete async Pixi init/cleanup from ever
    // claiming the canvas created for Three (or vice versa).
    // Mount into a dedicated empty container so React siblings (SafeZoneOverlay,
    // Empty Scene card) are never wiped by replaceChildren().
    canvasMountRef.current?.replaceChildren(canvas);
    setActiveCanvas(canvas);

    // Render only when there's something new to show: while playing (frame
    // advancing), or once after any state/texture change while paused. An idle
    // paused preview draws nothing — no wasted GPU/CPU at 60fps on a still image.
    let scheduled = false;
    const scheduleLoop = () => {
      if (!mounted || scheduled) return;
      scheduled = true;
      rafRef.current = requestAnimationFrame(loop);
    };

    const loop = () => {
      scheduled = false;
      const st = useSceneStore.getState();

      // freeze/resume card video decoding together with the timeline
      if (st.playing !== lastPlayingRef.current) {
        lastPlayingRef.current = st.playing;
        if (st.playing) rendererRef.current?.resumeVideos?.();
        else rendererRef.current?.pauseVideos?.();
        dirtyRef.current = true;
      }

      if (st.playing) {
        const now = performance.now();
        if (anchorTimeRef.current === 0) {
          anchorTimeRef.current = now;
          anchorFrameRef.current = st.frame;
        }
        const elapsed = (now - anchorTimeRef.current) / 1000;
        const total = Math.max(1, Math.round(st.duration * st.fps));
        const floatFrame = (anchorFrameRef.current + elapsed * st.fps) % total;
        const frame = Math.floor(floatFrame) % total;
        if (lastRenderedFrameRef.current !== null && frame < lastRenderedFrameRef.current) {
          rendererRef.current?.restartVideos?.();
        }
        lastRenderedFrameRef.current = frame;
        if (frame !== st.frame) st.setFrame(frame);
        rendererRef.current?.renderFrame(floatFrame);
        scheduleLoop();
      } else {
        anchorTimeRef.current = 0;
        lastRenderedFrameRef.current = null;
        if (dirtyRef.current) {
          dirtyRef.current = false;
          rendererRef.current?.renderFrame(st.frame);
        }
      }
    };

    // Respect OS prefers-reduced-motion on initial mount (user can still press Play manually)
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      if (useSceneStore.getState().playing) {
        useSceneStore.getState().setPlaying(false);
      }
    }

    // Only redraw paused preview when a render-relevant slice actually changed
    const unsub = useSceneStore.subscribe((state, prev) => {
      if (
        state.playing !== prev.playing ||
        state.frame !== prev.frame ||
        state.tracks !== prev.tracks ||
        state.activeTrackId !== prev.activeTrackId ||
        state.activeTemplateId !== prev.activeTemplateId ||
        state.values !== prev.values ||
        state.easing !== prev.easing ||
        state.assets !== prev.assets ||
        state.background !== prev.background ||
        state.logo !== prev.logo ||
        state.effects !== prev.effects ||
        state.captions !== prev.captions ||
        state.cardShape !== prev.cardShape ||
        state.safeArea !== prev.safeArea ||
        state.safeZoneMode !== prev.safeZoneMode ||
        state.studioLighting !== prev.studioLighting ||
        state.width !== prev.width ||
        state.height !== prev.height ||
        state.fps !== prev.fps ||
        state.duration !== prev.duration ||
        state.selectedCardId !== prev.selectedCardId ||
        state.videoEnd !== prev.videoEnd
      ) {
        dirtyRef.current = true;
        scheduleLoop();
      }
    });

    (async () => {
      let localRenderer: IRenderer | null = null;
      try {
        if (engine === 'align') {
          const { AlignStageRenderer } = await import('@/align/AlignStageRenderer');
          localRenderer = new AlignStageRenderer();
        } else if (engine === 'webgl') {
          // three stays out of the bundle for 2D-only sessions
          const { SceneRenderer3D } = await import('@/lib/renderer3d');
          localRenderer = new SceneRenderer3D();
        } else {
          localRenderer = new SceneRenderer();
        }
        if (!mounted || initGeneration !== initGenerationRef.current) {
          localRenderer.destroy();
          return;
        }
        // async texture loads (images/videos) also need a redraw when they arrive
        localRenderer.onDirty = () => {
          dirtyRef.current = true;
          scheduleLoop();
        };
        await localRenderer.init(canvas);
        if (!mounted || initGeneration !== initGenerationRef.current) {
          localRenderer.destroy();
          return;
        }
        renderer = localRenderer;
        rendererRef.current = renderer;
        setRendererInstance(renderer);
        setIsInitializing(false);
        dirtyRef.current = true;
        lastPlayingRef.current = useSceneStore.getState().playing;
        scheduleLoop();
      } catch (err) {
        try { localRenderer?.destroy(); } catch {}
        console.error('Failed to initialize stage renderer:', err);
        if (mounted) {
          setIsInitializing(false);
          setRendererError(engine === 'webgl' 
            ? 'WebGL context unavailable — your browser/device cannot run 3D content. Switching to 2D mode.' 
            : 'Failed to initialize 2D renderer.');
        }
      }
    })();

    return () => {
      mounted = false;
      unsub();
      cancelAnimationFrame(rafRef.current);
      setRendererInstance(null);
      rendererRef.current = null;
      renderer?.destroy();
      if (canvas.parentNode) canvas.remove();
    };
  }, [engine]);

  type DragMode = 'camera_orbit' | 'camera_dolly' | 'offset' | 'transform' | 'transform_scale';

  const dragRef = useRef<{
    mode: DragMode;
    trackId: string;
    startClientX: number;
    startClientY: number;
    startCanvasX: number;
    startCanvasY: number;
    initPan: number;
    initTilt: number;
    initDollyX: number;
    initDollyY: number;
    initOffsetX: number;
    initOffsetY: number;
    initTransformX: number;
    initTransformY: number;
    initTransformScale: number;
    moved: boolean;
  } | null>(null);
  const wasDraggingRef = useRef<boolean>(false);
  const [focusReticle, setFocusReticle] = useState<{ x: number; y: number; dist: number; id: number } | null>(null);

  const activeTrack = useSceneStore((s) => s.tracks.find((t) => t.id === s.activeTrackId) || s.tracks[0]);
  const trackCount = useSceneStore((s) => s.tracks.length);
  const isControlTruthy = (val: any) => val === true || val === 'on' || val === 'yes';
  const customCamEnabled = isControlTruthy(activeTrack?.values?.cameraCustom);
  const isDoFActive = customCamEnabled && isControlTruthy(activeTrack?.values?.enableDoF);
  const isPickFocusActive = isDoFActive && isControlTruthy(activeTrack?.values?.pickFocus);

  useEffect(() => {
    if (!focusReticle) return;
    const timer = setTimeout(() => setFocusReticle(null), 1200);
    return () => clearTimeout(timer);
  }, [focusReticle]);

  // live resize on aspect/fps-driven dimension changes
  useEffect(() => {
    rendererRef.current?.resize(width, height);
    dirtyRef.current = true; // canvas resized — redraw even if paused
  }, [width, height]);

  // Handle wheel for zoom / dolly / FOV
  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return;

    const handleWheelNative = (e: WheelEvent) => {
      // Only prevent default when the stage is being actively used
      // (pointer is over stage, or modifier key pressed) to avoid blocking
      // page scroll on iOS Safari when stage is just in view.
      const target = e.target as HTMLElement;
      const isOverStage = stageEl.contains(target);
      const hasModifier = e.shiftKey || e.ctrlKey || e.metaKey || e.altKey;
      
      if (!isOverStage && !hasModifier) return; // Let page scroll normally
      
      e.preventDefault();

      const st = useSceneStore.getState();
      const currentTrack = st.tracks.find((t) => t.id === st.activeTrackId) || st.tracks[0];
      if (!currentTrack) return;

      const isAlign = getTemplate(currentTrack.templateId).meta.engine === 'align';
      const isCustomCam = isControlTruthy(currentTrack.values?.cameraCustom);

      if (isAlign) {
        if (e.shiftKey || e.ctrlKey || e.metaKey) {
          const curFov = Number(currentTrack.values?.camFov ?? 30);
          const nextFov = Math.max(12, Math.min(90, Math.round(curFov + e.deltaY * 0.04)));
          st.setValue('camFov', nextFov);
        } else {
          const curZoom = Number(currentTrack.values?.camZoom ?? 1);
          const nextZoom = Math.max(0.3, Math.min(3, Number((curZoom - e.deltaY * 0.0012).toFixed(2))));
          st.setValue('camZoom', nextZoom);
        }
      } else if (isCustomCam) {
        if (e.shiftKey || e.ctrlKey || e.metaKey) {
          // Adjust FOV (zoom angle)
          const curFov = Number(currentTrack.values?.fov ?? 50);
          const nextFov = Math.max(15, Math.min(120, Math.round(curFov + e.deltaY * 0.05)));
          st.setValue('fov', nextFov);
        } else {
          // Adjust Dolly Z (push in / out)
          const curDollyZ = Number(currentTrack.values?.dollyZ ?? 0);
          const nextDollyZ = Math.max(-2000, Math.min(2000, Math.round(curDollyZ - e.deltaY * 1.5)));
          st.setValue('dollyZ', nextDollyZ);
        }
      } else {
        // Custom camera OFF: only regular zoom/offset
        const template = getTemplate(currentTrack.templateId);
        const zoomDef = template?.controls?.find((c) => c.key === 'zoom' || c.key === 'scale' || c.key === 'size' || c.key === 'displayScale');
        if (zoomDef) {
          const curZoom = Number(currentTrack.values?.[zoomDef.key] ?? zoomDef.default ?? 100);
          const step = zoomDef.step ?? 1;
          const min = zoomDef.min ?? 10;
          const max = zoomDef.max ?? 300;
          const delta = e.deltaY * (step < 1 ? 0.05 : 0.25);
          const nextZoom = Math.max(min, Math.min(max, curZoom - delta));
          const precision = zoomDef.precision ?? (step < 1 ? 1 : 0);
          st.setValue(zoomDef.key, Number(nextZoom.toFixed(precision)));
        } else {
          const curScale = currentTrack.transform?.scale ?? 1;
          const nextScale = Math.max(0.1, Math.min(5, curScale - e.deltaY * 0.001));
          st.patchTrack(currentTrack.id, {
            transform: { ...currentTrack.transform, scale: Number(nextScale.toFixed(3)) },
          });
        }
      }
    };

    stageEl.addEventListener('wheel', handleWheelNative, { passive: false });
    return () => stageEl.removeEventListener('wheel', handleWheelNative);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    wasDraggingRef.current = false;
    if (isPickFocusActive || (isDoFActive && e.altKey)) {
      return;
    }
    if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;

    const renderer = rendererRef.current;
    if (!renderer || !stageRef.current) return;
    const canvas = stageRef.current.querySelector('canvas');
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const st = useSceneStore.getState();
    const scaleX = st.width / rect.width;
    const scaleY = st.height / rect.height;

    const canvasX = (e.clientX - rect.left) * scaleX;
    const canvasY = (e.clientY - rect.top) * scaleY;

    const hit = renderer.hitTestCard?.(canvasX, canvasY);
    const currentTrack = st.tracks.find((t) => t.id === st.activeTrackId) || st.tracks[0];
    const interactionTrack = hit
      ? st.tracks.find((track) => track.id === hit.trackId) ?? currentTrack
      : currentTrack;
    if (!interactionTrack) return;

    if (hit) {
      st.setSelectedCardId(cardSelectionId(hit));
      if (hit.trackId) {
        st.setActiveTrack(hit.trackId);
      }
    } else {
      st.setSelectedCardId(null);
    }

    const isAlignTrack = getTemplate(interactionTrack.templateId).meta.engine === 'align';
    const isCustomCam = isControlTruthy(interactionTrack.values?.cameraCustom);
    if (!isCustomCam && !isAlignTrack && e.button === 2) return;
    let mode: DragMode = 'transform';
    if (isAlignTrack) {
      mode = e.altKey ? 'transform_scale' : 'camera_orbit';
    } else if (isCustomCam) {
      if (e.shiftKey || e.button === 1 || e.button === 2) {
        mode = 'camera_dolly';
      } else {
        mode = 'camera_orbit';
      }
    } else if (e.altKey) {
      mode = 'transform_scale';
    } else {
      // When custom camera is off: regular offset or transform
      const template = getTemplate(interactionTrack.templateId);
      const hasOffset = template?.controls?.some((c) => c.key === 'offset') || interactionTrack.values?.offset !== undefined;
      if (hasOffset) {
        mode = 'offset';
      } else {
        mode = 'transform';
      }
    }

    const curOffset = interactionTrack.values?.offset ?? { x: 0, y: 0 };
    dragRef.current = {
      mode,
      trackId: interactionTrack.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCanvasX: canvasX,
      startCanvasY: canvasY,
      initPan: isAlignTrack ? Number(interactionTrack.values?.camOrbit ?? 0) : Number(interactionTrack.values?.cameraPan ?? 0),
      initTilt: isAlignTrack ? Number(interactionTrack.values?.camTilt ?? 0) : Number(interactionTrack.values?.cameraTilt ?? 0),
      initDollyX: Number(interactionTrack.values?.dollyX ?? 0),
      initDollyY: Number(interactionTrack.values?.dollyY ?? 0),
      initOffsetX: Number(curOffset.x ?? 0),
      initOffsetY: Number(curOffset.y ?? 0),
      initTransformX: interactionTrack.transform.x,
      initTransformY: interactionTrack.transform.y,
      initTransformScale: interactionTrack.transform.scale ?? 1,
      moved: false,
    };

    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ignore */ }
    canvas.style.cursor = 'grabbing';
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const renderer = rendererRef.current;
    if (!renderer || !stageRef.current) return;
    const canvas = stageRef.current.querySelector('canvas');
    if (!canvas) return;

    if (isPickFocusActive || (isDoFActive && e.altKey)) {
      canvas.style.cursor = 'crosshair';
      return;
    }

    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const st = useSceneStore.getState();
    const scaleX = st.width / rect.width;
    const scaleY = st.height / rect.height;

    const canvasX = (e.clientX - rect.left) * scaleX;
    const canvasY = (e.clientY - rect.top) * scaleY;

    if (dragRef.current) {
      const d = dragRef.current;
      const dx = e.clientX - d.startClientX;
      const dy = e.clientY - d.startClientY;

      if (Math.hypot(dx, dy) > 5) {
        d.moved = true;
        wasDraggingRef.current = true;
      }

      const trk = st.tracks.find((t) => t.id === d.trackId) || st.tracks[0];
      if (trk) {
        if (d.mode === 'camera_orbit') {
          if (getTemplate(trk.templateId).meta.engine === 'align') {
            const nextOrbit = Math.max(-180, Math.min(180, Math.round((d.initPan + dx * 0.35) * 10) / 10));
            const nextTilt = Math.max(-85, Math.min(85, Math.round((d.initTilt - dy * 0.35) * 10) / 10));
            st.setValue('camOrbit', nextOrbit);
            st.setValue('camTilt', nextTilt);
          } else {
            // Orbit: Left/Right changes cameraPan, Up/Down changes cameraTilt
            const nextPan = Math.max(-90, Math.min(90, Math.round((d.initPan + dx * 0.35) * 10) / 10));
            const nextTilt = Math.max(-90, Math.min(90, Math.round((d.initTilt - dy * 0.35) * 10) / 10));
            st.setValue('cameraPan', nextPan);
            st.setValue('cameraTilt', nextTilt);
            if (trk.values?.viewPreset && trk.values.viewPreset !== 'custom') {
              st.setValue('viewPreset', 'custom');
            }
          }
        } else if (d.mode === 'camera_dolly') {
          // Dolly / Pan in 3D: Shift+Drag changes dollyX and dollyY
          const nextDollyX = Math.max(-1000, Math.min(1000, Math.round(d.initDollyX + dx * 1.5)));
          const nextDollyY = Math.max(-1000, Math.min(1000, Math.round(d.initDollyY - dy * 1.5)));
          st.setValue('dollyX', nextDollyX);
          st.setValue('dollyY', nextDollyY);
        } else if (d.mode === 'offset') {
          // Regular 2D/3D offset: connects directly to Offset control in panels
          const canvasDx = canvasX - d.startCanvasX;
          const canvasDy = canvasY - d.startCanvasY;
          st.setValue('offset', {
            x: Math.round(d.initOffsetX + canvasDx),
            y: Math.round(d.initOffsetY + canvasDy),
          });
        } else if (d.mode === 'transform_scale') {
          const nextScale = Math.max(0.1, Math.min(4, Number((d.initTransformScale + dx / 250).toFixed(2))));
          st.patchTrack(d.trackId, {
            transform: { ...trk.transform, scale: nextScale },
          });
        } else {
          // Track transform with center snap guides
          const canvasDx = canvasX - d.startCanvasX;
          const canvasDy = canvasY - d.startCanvasY;
          let nx = Math.round(d.initTransformX + canvasDx);
          let ny = Math.round(d.initTransformY + canvasDy);
          const sx = Math.abs(nx) <= 12;
          const sy = Math.abs(ny) <= 12;
          if (sx) nx = 0;
          if (sy) ny = 0;
          window.dispatchEvent(new CustomEvent('stage:snap', { detail: { x: sx, y: sy } }));
          st.patchTrack(d.trackId, {
            transform: {
              ...trk.transform,
              x: nx,
              y: ny,
            },
          });
        }
      }
      canvas.style.cursor = 'grabbing';
      return;
    }

    const hit = renderer.hitTestCard?.(canvasX, canvasY);
    if (hit) {
      st.setHoveredCardId(cardSelectionId(hit));
      canvas.style.cursor = (hit.assetId?.startsWith('text_') || hit.assetId?.startsWith('image_')) ? 'grab' : 'pointer';
    } else {
      st.setHoveredCardId(null);
      canvas.style.cursor = customCamEnabled ? 'grab' : 'default';
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = null;
    window.dispatchEvent(new CustomEvent('stage:snap', { detail: { x: false, y: false } }));
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch { /* ignore if not captured */ }
    if (stageRef.current) {
      const canvas = stageRef.current.querySelector('canvas');
      if (canvas) canvas.style.cursor = isPickFocusActive ? 'crosshair' : customCamEnabled ? 'grab' : 'default';
    }
  };

  const handlePointerLeave = () => {
    if (dragRef.current) return;
    const st = useSceneStore.getState();
    st.setHoveredCardId(null);
    if (stageRef.current) {
      const canvas = stageRef.current.querySelector('canvas');
      if (canvas) canvas.style.cursor = isPickFocusActive ? 'crosshair' : customCamEnabled ? 'grab' : 'default';
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (wasDraggingRef.current) {
      wasDraggingRef.current = false;
      return;
    }
    const renderer = rendererRef.current;
    if (!renderer || !stageRef.current) return;
    const canvas = stageRef.current.querySelector('canvas');
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const st = useSceneStore.getState();
    const scaleX = st.width / rect.width;
    const scaleY = st.height / rect.height;

    const canvasX = (e.clientX - rect.left) * scaleX;
    const canvasY = (e.clientY - rect.top) * scaleY;

    if (isDoFActive && (isPickFocusActive || e.altKey)) {
      const pick = renderer.pickFocusDistance?.(canvasX, canvasY);
      if (pick && Number.isFinite(pick.distance)) {
        const rounded = Math.round(pick.distance);
        if (pick.trackId && pick.trackId !== st.activeTrackId) {
          st.setActiveTrack(pick.trackId);
        }
        st.setValue('focusDist', rounded);
        if (isPickFocusActive) {
          st.setValue('pickFocus', 'off');
        }
        setFocusReticle({
          x: e.clientX,
          y: e.clientY,
          dist: rounded,
          id: Date.now(),
        });
        return;
      }
    }

    const hit = renderer.hitTestCard?.(canvasX, canvasY);
    if (hit) {
      st.setSelectedCardId(cardSelectionId(hit));
      if (hit.trackId) {
        st.setActiveTrack(hit.trackId);
      }
    } else {
      st.setSelectedCardId(null);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== stageRef.current && (e.target as HTMLElement)?.tagName !== 'CANVAS') return;
    const st = useSceneStore.getState();
    if (e.key === 'Escape') {
      if (st.selectedCardId) {
        e.preventDefault();
        st.setSelectedCardId(null);
      }
      return;
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const ids = st.assets.filter((a) => a.visible !== false).map((a) => a.id);
      if (ids.length === 0) return;
      e.preventDefault();
      const idx = st.selectedCardId ? ids.indexOf(st.selectedCardId) : -1;
      const next =
        idx === -1
          ? e.key === 'ArrowRight'
            ? ids[0]
            : ids[ids.length - 1]
          : ids[(idx + (e.key === 'ArrowRight' ? 1 : -1) + ids.length) % ids.length];
      if (next) st.setSelectedCardId(next);
    }
  };

  return (
    <div
      ref={stageRef}
      className="stage-wrap"
      role="region"
      tabIndex={0}
      aria-label="Motion preview stage — use Left/Right arrows to select media cards, Escape to clear selection"
      style={{ touchAction: 'none' }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={handlePointerLeave}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
    >
      <div ref={canvasHostRef} className="stage-canvas-host" style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
        <div ref={canvasMountRef} className="stage-canvas-mount" style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }} />
        <SafeZoneOverlay canvasElement={activeCanvas} containerElement={canvasHostRef.current} />
        {trackCount > 1 && (() => {
          const tracks = useSceneStore.getState().tracks;
          const activeTrackId = useSceneStore.getState().activeTrackId;
          const activeIdx = tracks.findIndex((t) => t.id === activeTrackId);
          const activeTr = activeIdx >= 0 ? tracks[activeIdx] : null;
          if (!activeTr) return null;
          return (
            <div
              className="pointer-events-auto absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-lg border border-white/15 bg-black/70 px-2 py-1 text-[11px] text-white backdrop-blur-md shadow-md"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              role="toolbar"
              aria-label="Canvas layer order"
            >
              <span className="max-w-[120px] truncate opacity-80 pr-1">{activeTr.name}</span>
              <button
                type="button"
                className="px-1.5 py-0.5 rounded hover:bg-white/15 disabled:opacity-30"
                disabled={activeIdx <= 0}
                onClick={() => useSceneStore.getState().reorderTracks(activeIdx, activeIdx - 1)}
                title="Send Backward"
              >
                ↓
              </button>
              <button
                type="button"
                className="px-1.5 py-0.5 rounded hover:bg-white/15 disabled:opacity-30"
                disabled={activeIdx >= tracks.length - 1}
                onClick={() => useSceneStore.getState().reorderTracks(activeIdx, activeIdx + 1)}
                title="Bring Forward"
              >
                ↑
              </button>
              <button
                type="button"
                className="px-1.5 py-0.5 rounded hover:bg-white/15 disabled:opacity-30"
                disabled={activeIdx <= 0}
                onClick={() => useSceneStore.getState().reorderTracks(activeIdx, 0)}
                title="Send to Back"
              >
                Back
              </button>
              <button
                type="button"
                className="px-1.5 py-0.5 rounded hover:bg-white/15 disabled:opacity-30"
                disabled={activeIdx >= tracks.length - 1}
                onClick={() => useSceneStore.getState().reorderTracks(activeIdx, tracks.length - 1)}
                title="Bring to Front"
              >
                Front
              </button>
            </div>
          );
        })()}
        {rendererError && (
          <div className="pointer-events-auto absolute inset-0 flex items-center justify-center p-6">
            <div className="rounded-xl border border-red-500/30 dark:border-red-500/30 bg-red-500/10 dark:bg-red-500/10 backdrop-blur-md px-5 py-4 text-center shadow-sm max-w-[320px]">
              <div className="text-[12px] font-medium text-red-500 dark:text-red-400">Renderer Unavailable</div>
              <div className="mt-1 text-[11px] leading-relaxed text-red-400 dark:text-red-300">
                {rendererError}
              </div>
              {engine === 'webgl' && (
                <button
                  type="button"
                  className="btn primary mt-3"
                  onClick={() => {
                    useUIStore.getState().setNav('library');
                    if (typeof window !== 'undefined') {
                      window.history.pushState(null, '', '/library');
                    }
                  }}
                >
                  Switch to 2D Mode
                </button>
              )}
            </div>
          </div>
        )}
        {trackCount === 0 && !isInitializing && !rendererError && (
          <div className="pointer-events-auto absolute inset-0 flex items-center justify-center p-6">
            <div className="rounded-xl border border-black/10 dark:border-white/10 bg-white/85 dark:bg-zinc-900/85 backdrop-blur-md px-5 py-4 text-center shadow-sm max-w-[260px]">
              <div className="text-[12px] font-medium text-zinc-900 dark:text-zinc-100">Empty Scene</div>
              <div className="mt-1 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                Choose a template from Library or add a layer to start animating.
              </div>
              <button
                type="button"
                className="btn primary mt-3"
                onClick={() => useSceneStore.getState().addTrack(useSceneStore.getState().activeTemplateId)}
              >
                + Add Motion Layer
              </button>
            </div>
          </div>
        )}
      </div>

      {isPickFocusActive && (
        <div
          id="focus-target-banner"
          className="absolute top-4 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-full bg-neutral-900/90 backdrop-blur-md border border-cyan-500/50 text-xs font-medium text-cyan-200 flex items-center gap-2.5 shadow-xl select-none pointer-events-auto"
        >
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyan-500" />
          </span>
          <span>Click any card or point in scene to focus</span>
          <button
            type="button"
            className="ml-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-neutral-300 text-[11px] font-normal transition-colors"
            onClick={(ev) => {
              ev.stopPropagation();
              useSceneStore.getState().setValue('pickFocus', 'off');
            }}
          >
            Cancel
          </button>
        </div>
      )}
      {focusReticle && (
        <div
          id={`focus-reticle-${focusReticle.id}`}
          className="fixed pointer-events-none z-50 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center animate-out fade-out duration-1000"
          style={{ left: focusReticle.x, top: focusReticle.y }}
        >
          <div className="w-10 h-10 rounded-full border-2 border-cyan-400/90 bg-cyan-500/20 animate-ping" />
          <span className="mt-1 text-[11px] font-mono font-medium px-2 py-0.5 rounded bg-neutral-950/90 text-cyan-300 border border-cyan-500/40 whitespace-nowrap shadow-lg">
            Focus: {focusReticle.dist}px
          </span>
        </div>
      )}
      {isInitializing && (
        <div className="stage-loading-overlay">
          <div className="skeleton-spinner" />
          <span className="stage-loading-text">Initializing Motion Stage...</span>
        </div>
      )}
    </div>
  );
}
