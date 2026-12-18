'use client';

import { useEffect, useRef, useState, lazy, Suspense } from 'react';
import { useSceneStore } from '@/store/useSceneStore';
import { useUIStore, type TimeFormat, type TimelineDensity } from '@/store/useUIStore';
import { useStudioStore } from '@/store/useStudioStore';
import TrackLane from './TrackLane';
import { CompactTimeline } from './timeline/CompactTimeline';
import { StudioTimelineLanes } from './timeline/StudioTimelineLanes';
import StudioShotBar from './studio/StudioShotBar';
import { ExportIcon, PauseIcon, PlayIcon } from './EditorIcons';
import { selectTracksLosingWebglFidelity } from './PreviewStage';
import {
  ChevronLeft,
  ChevronRight, ChevronDown,
  SkipBack,
  CircleDot,
  Radio,
  Plus,
  Copy,
  Clipboard,
  Scissors,
  SlidersHorizontal,
  Type,
  LayoutGrid,
  Columns2,
  GitBranch
} from 'lucide-react';

const DENSITY_HEIGHT: Record<TimelineDensity, string> = {
  tight: '26px',
  snug: '30px',
  normal: '38px',
  relaxed: '52px',
};

function formatDisplayTime(frame: number, fps: number, format: TimeFormat): string {
  const safeFps = Math.max(1, fps);
  if (format === 'frames') return `${Math.round(frame)}f`;
  const sec = Math.max(0, frame / safeFps);
  if (format === 'timecode') {
    const hrs = Math.floor(sec / 3600).toString().padStart(2, '0');
    const mins = Math.floor((sec % 3600) / 60).toString().padStart(2, '0');
    const secs = Math.floor(sec % 60).toString().padStart(2, '0');
    const remFrames = Math.floor(frame % safeFps).toString().padStart(2, '0');
    return `${hrs}:${mins}:${secs}:${remFrames}`;
  }
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(1).padStart(4, '0');
  return `${m}:${s}`;
}

const ExportDialog = lazy(() => import('./ExportDialog'));

function fmt(sec: number) {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60).toString().padStart(2, '0');
  return `${m}:${r}`;
}

function buildRuler(duration: number) {
  const labels: { t: number; pct: number }[] = [];
  const dashes: number[] = [];
  const step = duration > 30 ? 5 : duration > 15 ? 2 : 1;
  for (let t = 0; t <= duration; t += step) {
    labels.push({ t, pct: (t / duration) * 100 });
    if (t + step <= duration) {
      const w = (step / duration) * 100;
      for (let k = 1; k <= 3; k++) dashes.push(((t / duration) * 100) + (w * k) / 4);
    }
  }
  return { labels, dashes };
}

export default function Timeline({
  showExport = true,
  extra,
}: {
  showExport?: boolean;
  extra?: React.ReactNode;
}) {
  const frame = useSceneStore((s) => s.frame);
  const splitTrackAtFrame = useSceneStore((s) => s.splitTrackAtFrame);
  const timeFormat = useUIStore((s) => s.timeFormat);
  const setTimeFormat = useUIStore((s) => s.setTimeFormat);
  const timelineDensity = useUIStore((s) => s.timelineDensity);
  const setTimelineDensity = useUIStore((s) => s.setTimelineDensity);
  const isStudio = useUIStore((s) => s.nav === 'studio');
  const studioViewMode = useStudioStore((s) => s.viewMode);
  const setStudioViewMode = useStudioStore((s) => s.setViewMode);
  const studioComposition = useStudioStore((s) => s.composition);
  const activeStudioShot =
    studioComposition.shots.find((s) => s.id === studioComposition.activeShotId) ?? studioComposition.shots[0];
  const fps = useSceneStore((s) => s.fps);
  const duration = useSceneStore((s) => s.duration);
  const playing = useSceneStore((s) => s.playing);
  const setPlaying = useSceneStore((s) => s.setPlaying);
  const setFrame = useSceneStore((s) => s.setFrame);
  const setDuration = useSceneStore((s) => s.setDuration);
  const tracks = useSceneStore((s) => s.tracks);
  const activeTrackId = useSceneStore((s) => s.activeTrackId);
  const audioUrl = useSceneStore((s) => s.audioUrl);
  const addTrack = useSceneStore((s) => s.addTrack);
  const addHeadingTrack = useSceneStore((s) => s.addHeadingTrack);
  const setSelectedCardId = useSceneStore((s) => s.setSelectedCardId);
  const addAdjustmentTrack = useSceneStore((s) => s.addAdjustmentTrack);
  const reorderTracks = useSceneStore((s) => s.reorderTracks);
  const losingWebglFidelityIds = useSceneStore((s) => selectTracksLosingWebglFidelity(s.tracks));

  const timelineMode = useSceneStore((s) => s.timelineMode);
  const setTimelineMode = useSceneStore((s) => s.setTimelineMode);
  const autoKeyframe = useSceneStore((s) => s.autoKeyframe);
  const setAutoKeyframe = useSceneStore((s) => s.setAutoKeyframe);
  const jumpToKeyframe = useSceneStore((s) => s.jumpToKeyframe);
  const keyframeClipboard = useSceneStore((s) => s.keyframeClipboard);
  const keyframeNotification = useSceneStore((s) => s.keyframeNotification);
  const setKeyframeNotification = useSceneStore((s) => s.setKeyframeNotification);
  const selectedKeyframe = useSceneStore((s) => s.selectedKeyframe);
  const setSelectedKeyframe = useSceneStore((s) => s.setSelectedKeyframe);
  const copySelectedKeyframe = useSceneStore((s) => s.copySelectedKeyframe);
  const pasteKeyframe = useSceneStore((s) => s.pasteKeyframe);
  const duplicateSelectedKeyframe = useSceneStore((s) => s.duplicateSelectedKeyframe);
  const cutSelectedKeyframe = useSceneStore((s) => s.cutSelectedKeyframe);
  const deleteSelectedKeyframe = useSceneStore((s) => s.deleteSelectedKeyframe);

  const [showExportDialog, setShowExportDialog] = useState(false);
  const [lanesOpen, setLanesOpen] = useState(true);
  const [beats, setBeats] = useState<number[]>([]);
  const [snapToBeats, setSnapToBeats] = useState(true);

  // Timeline vertical height resizing (stored in localStorage)
  const [timelineHeight, setTimelineHeight] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('kinetic_timeline_height');
      if (saved) {
        const parsed = parseInt(saved, 10);
        if (!isNaN(parsed) && parsed >= 120 && parsed <= 600) return parsed;
      }
    }
    return 240;
  });
  const [isResizingTimeline, setIsResizingTimeline] = useState(false);
  const startDragRef = useRef<{ startY: number; startHeight: number } | null>(null);

  const onTimelineResizerPointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setIsResizingTimeline(true);
    startDragRef.current = {
      startY: e.clientY,
      startHeight: timelineHeight,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onTimelineResizerPointerMove = (e: React.PointerEvent) => {
    if (!startDragRef.current) return;
    const deltaY = startDragRef.current.startY - e.clientY; // Dragging up increases height
    const newHeight = Math.max(120, Math.min(600, startDragRef.current.startHeight + deltaY));
    setTimelineHeight(newHeight);
  };

  const onTimelineResizerPointerUp = (e: React.PointerEvent) => {
    if (startDragRef.current) {
      const deltaY = startDragRef.current.startY - e.clientY;
      const finalHeight = Math.max(120, Math.min(600, startDragRef.current.startHeight + deltaY));
      if (typeof window !== 'undefined') {
        localStorage.setItem('kinetic_timeline_height', String(finalHeight));
      }
    }
    setIsResizingTimeline(false);
    startDragRef.current = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const shellRef = useRef<HTMLDivElement>(null);
  const scrubberRef = useRef<HTMLDivElement>(null);
  const isRulerDraggingRef = useRef(false);

  const isFullWidth = timelineMode === 'fullwidth';
  const isCompact = !isFullWidth;

  // Auto-dismiss keyframe toast notification after 2.5s
  useEffect(() => {
    if (!keyframeNotification) return;
    const timer = setTimeout(() => {
      setKeyframeNotification(null);
    }, 2500);
    return () => clearTimeout(timer);
  }, [keyframeNotification, setKeyframeNotification]);

  // Handle ruler scrub
  const handleRulerScrub = (clientX: number) => {
    const el = scrubberRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const totalF = Math.max(1, Math.round(duration * fps));
    const targetF = Math.round(ratio * (totalF - 1));

    setPlaying(false);
    if (snapToBeats && beats.length > 0) {
      const targetTime = targetF / fps;
      let closestBeat = -1;
      let minDist = 0.14;
      for (const b of beats) {
        const dist = Math.abs(b - targetTime);
        if (dist < minDist) {
          minDist = dist;
          closestBeat = b;
        }
      }
      if (closestBeat >= 0) {
        const snappedFrame = Math.round(closestBeat * fps);
        setFrame(Math.min(totalF - 1, Math.max(0, snappedFrame)));
        return;
      }
    }
    setFrame(targetF);
  };

  const onRulerPointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    isRulerDraggingRef.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    handleRulerScrub(e.clientX);
  };

  const onRulerPointerMove = (e: React.PointerEvent) => {
    if (!isRulerDraggingRef.current) return;
    handleRulerScrub(e.clientX);
  };

  const onRulerPointerUp = () => {
    isRulerDraggingRef.current = false;
  };

  // Sync axis variables for playhead and trackbars
  useEffect(() => {
    const shell = shellRef.current;
    const scrubber = scrubberRef.current;
    if (!shell || !scrubber) return;

    const sync = () => {
      const a = shell.getBoundingClientRect();
      const b = scrubber.getBoundingClientRect();
      const left = `${Math.round(b.left - a.left)}px`;
      const width = `${Math.round(b.width)}px`;
      if (shell.style.getPropertyValue('--tl-axis-left') !== left) {
        shell.style.setProperty('--tl-axis-left', left);
      }
      if (shell.style.getPropertyValue('--tl-axis-w') !== width) {
        shell.style.setProperty('--tl-axis-w', width);
      }
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(scrubber);
    return () => ro.disconnect();
  }, [lanesOpen, timelineMode]);

  // Global keyboard shortcuts: Space (play/pause), Ctrl+C/V/X/D (keyframes), Del/Backspace (delete keyframe)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) {
        return;
      }

      // Spacebar toggles play/pause (skip when focused on interactive buttons/links/tabs)
      if (e.code === 'Space' && !e.repeat) {
        if (
          t &&
          (t.tagName === 'BUTTON' ||
            t.tagName === 'A' ||
            t.tagName === 'SUMMARY' ||
            t.getAttribute('role') === 'button' ||
            t.getAttribute('role') === 'tab')
        ) {
          return;
        }
        e.preventDefault();
        const s = useSceneStore.getState();
        s.setPlaying(!s.playing);
        return;
      }

      const isMod = e.ctrlKey || e.metaKey;

      // Copy Keyframe: Ctrl+C / Cmd+C
      if (isMod && (e.key === 'c' || e.key === 'C')) {
        const s = useSceneStore.getState();
        const success = s.copySelectedKeyframe();
        if (success) {
          e.preventDefault();
        }
        return;
      }

      // Paste Keyframe: Ctrl+V / Cmd+V
      if (isMod && (e.key === 'v' || e.key === 'V')) {
        const s = useSceneStore.getState();
        const success = s.pasteKeyframe();
        if (success) {
          e.preventDefault();
        }
        return;
      }

      // Duplicate Keyframe: Ctrl+D / Cmd+D
      if (isMod && (e.key === 'd' || e.key === 'D')) {
        const s = useSceneStore.getState();
        const success = s.duplicateSelectedKeyframe(5);
        if (success) {
          e.preventDefault();
        }
        return;
      }

      // Cut Keyframe: Ctrl+X / Cmd+X
      if (isMod && (e.key === 'x' || e.key === 'X')) {
        const s = useSceneStore.getState();
        const success = s.cutSelectedKeyframe();
        if (success) {
          e.preventDefault();
        }
        return;
      }

      // Split Track at Playhead: Ctrl+B / Cmd+B
      if (isMod && (e.key === 'b' || e.key === 'B')) {
        const s = useSceneStore.getState();
        if (s.activeTrackId) {
          e.preventDefault();
          s.splitTrackAtFrame(s.activeTrackId, s.frame);
        }
        return;
      }

      // Delete Keyframe: Delete or Backspace
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const s = useSceneStore.getState();
        if (s.selectedKeyframe) {
          e.preventDefault();
          s.deleteSelectedKeyframe();
        }
        return;
      }

      // Deselect Keyframe: Escape
      if (e.key === 'Escape') {
        const s = useSceneStore.getState();
        if (s.selectedKeyframe) {
          s.setSelectedKeyframe(null);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const totalFrames = Math.max(1, Math.round(duration * fps));
  const curTime = frame / fps;
  const progress = (frame / (totalFrames - 1 || 1)) * 100;
  const { labels, dashes } = buildRuler(duration);

  // Count total keyframes across all tracks
  const studioKeyframeFrames = isStudio && activeStudioShot
    ? Array.from(
        new Set([
          ...Object.values(activeStudioShot.cameraKeyframes ?? {}).flatMap((ch) => ch.map((k) => k.frame)),
          ...activeStudioShot.layers.flatMap((l) =>
            Object.values(l.keyframes ?? {}).flatMap((ch) => ch.map((k) => k.frame))
          ),
        ])
      ).sort((a, b) => a - b)
    : [];

  const totalKeyframesCount = isStudio && activeStudioShot
    ? Object.values(activeStudioShot.cameraKeyframes ?? {}).reduce((s, ch) => s + ch.length, 0) +
      activeStudioShot.layers.reduce(
        (ls, l) => ls + Object.values(l.keyframes ?? {}).reduce((ks, ch) => ks + ch.length, 0),
        0
      )
    : tracks.reduce((sum, tr) => {
        if (!tr.keyframes) return sum;
        return sum + Object.values(tr.keyframes).reduce((ksum, ch) => ksum + ch.length, 0);
      }, 0);

  const handleJumpKeyframe = (dir: 'prev' | 'next') => {
    if (!isStudio) {
      jumpToKeyframe(dir);
      return;
    }
    if (studioKeyframeFrames.length === 0) return;
    setPlaying(false);
    if (dir === 'prev') {
      const prev = [...studioKeyframeFrames].reverse().find((f) => f < frame - 0.5);
      if (prev !== undefined) setFrame(prev);
    } else {
      const next = studioKeyframeFrames.find((f) => f > frame + 0.5);
      if (next !== undefined) setFrame(next);
    }
  };

  // Jump to start handler
  const handleRewind = () => {
    setPlaying(false);
    setFrame(0);
  };

  /* -------------------------------------------------------------
     1. COMPACT TIMELINE MODE (Centered between left and right panels)
     ------------------------------------------------------------- */
  if (isCompact) {
    return (
      <CompactTimeline
        shellRef={shellRef}
        scrubberRef={scrubberRef}
        keyframeNotification={keyframeNotification}
        totalKeyframesCount={totalKeyframesCount}
        playing={playing}
        frame={frame}
        totalFrames={totalFrames}
        duration={duration}
        curTime={curTime}
        progress={progress}
        audioUrl={audioUrl}
        beats={beats}
        showExport={showExport}
        extra={extra}
        onJumpKeyframe={handleJumpKeyframe}
        onExpand={() => setTimelineMode('fullwidth')}
        onRewind={handleRewind}
        onTogglePlay={() => setPlaying(!playing)}
        onScrub={(nextFrame) => {
          setPlaying(false);
          setFrame(nextFrame);
        }}
        onBeatsDetected={setBeats}
        onOpenExport={() => setShowExportDialog(true)}
        exportModal={
          showExport && showExportDialog ? (
            <Suspense fallback={null}>
              <ExportDialog onClose={() => setShowExportDialog(false)} />
            </Suspense>
          ) : null
        }
      />
    );
  }

  /* -------------------------------------------------------------
     2. FULL-WIDTH TIMELINE MODE (Full window bottom layout by default)
     ------------------------------------------------------------- */
  return (
    <div
      className={`timeline-shell fullwidth-timeline-shell ${lanesOpen ? 'lanes-open' : ''} ${
        isResizingTimeline ? 'is-resizing' : ''
      }`}
      style={{ '--tl-lane-h': DENSITY_HEIGHT[timelineDensity] } as React.CSSProperties}
      ref={shellRef}
    >
      {/* Top Vertical Resize Handle */}
      <div
        className="docked-resizer resizer-top timeline-resizer-top"
        onPointerDown={onTimelineResizerPointerDown}
        onPointerMove={onTimelineResizerPointerMove}
        onPointerUp={onTimelineResizerPointerUp}
        onPointerCancel={onTimelineResizerPointerUp}
        title="Drag up/down to resize timeline height"
      >
        <div className="docked-resizer-line timeline-resizer-line" />
      </div>

      {/* Floating Toast Notification */}
      {keyframeNotification && (
        <div className="tl-toast-notification">
          <div className="tl-toast-dot" />
          <span>{keyframeNotification}</span>
        </div>
      )}

      {/* Top Header / Bar */}
      <div className="fullwidth-tl-header">
        <div className="fullwidth-tl-left flex items-center gap-1.5">
          {isStudio && (
            <div className="workspace-studio-views" role="group" aria-label="Studio view mode">
              <button
                type="button"
                className={`floating-dock-item ${studioViewMode === 'studio' ? 'active' : ''}`}
                onClick={() => setStudioViewMode('studio')}
                title="3D Studio Viewport"
                aria-label="3D Studio Viewport"
                aria-pressed={studioViewMode === 'studio'}
              >
                <LayoutGrid size={12} />
              </button>
              <button
                type="button"
                className={`floating-dock-item ${studioViewMode === 'split' ? 'active' : ''}`}
                onClick={() => setStudioViewMode('split')}
                title="Split Viewport + Node Graph"
                aria-label="Split Viewport and Node Graph"
                aria-pressed={studioViewMode === 'split'}
              >
                <Columns2 size={12} />
              </button>
              <button
                type="button"
                className={`floating-dock-item ${studioViewMode === 'graph' ? 'active' : ''}`}
                onClick={() => setStudioViewMode('graph')}
                title="Node Graph View"
                aria-label="Node Graph View"
                aria-pressed={studioViewMode === 'graph'}
              >
                <GitBranch size={12} />
              </button>
            </div>
          )}
          <button
            type="button"
            className="tl-rewind-btn"
            onClick={handleRewind}
            title="Jump to Start (Frame 0)"
            aria-label="Jump to Start"
          >
            <SkipBack size={12} />
          </button>
          <button
            type="button"
            className="play-btn"
            onClick={() => setPlaying(!playing)}
            title={playing ? 'Pause (Space)' : 'Play (Space)'}
            aria-label={playing ? 'Pause' : 'Play'}
          >
            {playing ? <PauseIcon size={12} /> : <PlayIcon size={12} />}
          </button>

          <span className="time-readout font-mono text-[11px] px-1.5 whitespace-nowrap">
            <b>{formatDisplayTime(frame, fps, timeFormat)}</b> / {duration.toFixed(0)}s
          </span>

          <details className="tl-add-layer-menu">
            <summary className="tl-kf-action-btn" title="Add layer" aria-label="Add layer" aria-haspopup="true">
              <Plus size={12} />
            </summary>
            <div className="tl-add-layer-options" aria-label="Layer type">
              <button
                type="button"
                onClick={(event) => {
                  addTrack();
                  event.currentTarget.closest('details')?.removeAttribute('open');
                }}
              >
                <SlidersHorizontal size={13} />
                <span><b>Motion layer</b><small>Animate a template</small></span>
              </button>
              <button
                type="button"
                onClick={(event) => {
                  addHeadingTrack();
                  const activeTrackId = useSceneStore.getState().activeTrackId;
                  if (activeTrackId) setSelectedCardId(`text_${activeTrackId}`);
                  event.currentTarget.closest('details')?.removeAttribute('open');
                }}
              >
                <Type size={14} />
                <span><b>Text / heading</b><small>Add an editable text layer</small></span>
              </button>
            </div>
          </details>

          <button
            type="button"
            className="tl-kf-action-btn"
            onClick={() => addAdjustmentTrack()}
            title="Add adjustment layer"
            aria-label="Add adjustment layer"
          >
            <SlidersHorizontal size={12} />
          </button>

          <button
            type="button"
            className="tl-kf-action-btn"
            onClick={() => {
              const activeId = useSceneStore.getState().activeTrackId;
              if (activeId) splitTrackAtFrame(activeId, frame);
            }}
            title="Split active layer at playhead (Ctrl+B)"
            aria-label="Split active layer"
          >
            <Scissors size={12} />
          </button>

          <button
            type="button"
            className={`tl-kf-action-btn ${selectedKeyframe ? 'is-active' : ''}`}
            onClick={() => copySelectedKeyframe()}
            title={selectedKeyframe ? 'Copy selected keyframe (Ctrl+C)' : 'Copy keyframe at playhead (Ctrl+C)'}
            aria-label="Copy keyframe"
          >
            <Copy size={12} />
          </button>
          <button
            type="button"
            className={`tl-kf-action-btn ${keyframeClipboard ? 'is-active' : ''}`}
            disabled={!keyframeClipboard}
            onClick={() => pasteKeyframe()}
            title={
              keyframeClipboard
                ? `Paste ${keyframeClipboard.property.replace('values.', '').replace('transform.', '')} keyframe at F${frame} (Ctrl+V)`
                : 'No keyframe in clipboard (Ctrl+V)'
            }
            aria-label="Paste keyframe"
          >
            <Clipboard size={12} />
          </button>
        </div>

        {/* Center Pill Button to Collapse into Compact Mode */}
        <div className="fullwidth-tl-center">
          <button
            type="button"
            className="compact-tl-pill-btn active"
            onClick={() => setTimelineMode('compact')}
            title="Collapse to Compact Timeline"
          >
            <span>Keyframes</span>
            <ChevronDown size={13} />
          </button>
        </div>

        {/* Right Tools Bar */}
        <div className="fullwidth-tl-right flex items-center gap-1.5">
          <div className="tl-kf-nav-btns flex items-center gap-0.5" title="Jump to previous / next keyframe">
            <button
              type="button"
              className="tl-kf-jump-btn"
              onClick={() => handleJumpKeyframe('prev')}
              title="Previous keyframe"
              aria-label="Previous keyframe"
            >
              <ChevronLeft size={13} />
            </button>
            <button
              type="button"
              className="tl-kf-jump-btn"
              onClick={() => handleJumpKeyframe('next')}
              title="Next keyframe"
              aria-label="Next keyframe"
            >
              <ChevronRight size={13} />
            </button>
          </div>

          <button
            type="button"
            className={`tl-autokf-btn ${autoKeyframe ? 'is-active' : ''}`}
            onClick={() => setAutoKeyframe(!autoKeyframe)}
            title={
              autoKeyframe
                ? 'Auto-Keyframing ON: Parameter adjustments create keyframes at playhead'
                : 'Auto-Keyframing OFF: Click to enable recording'
            }
            aria-label="Toggle Auto-Keyframing"
          >
            <CircleDot size={12} className={autoKeyframe ? 'animate-pulse text-red-500' : ''} />
          </button>

          {/* Duration Field */}
          <label className="dur-field" title="Total Scene Duration (seconds)">
            <input
              type="number"
              min={1}
              max={60}
              step={1}
              value={duration}
              onChange={(e) => {
                const parsed = Number(e.target.value);
                if (Number.isFinite(parsed)) setDuration(Math.max(1, Math.min(60, parsed)));
              }}
            />
            <span>s</span>
          </label>

          {audioUrl && (
            <button
              type="button"
              className={`tl-snap-btn ${snapToBeats ? 'active' : ''}`}
              onClick={() => setSnapToBeats(!snapToBeats)}
              title={snapToBeats ? 'Beat Snapping enabled' : 'Beat Snapping disabled'}
              aria-label="Toggle Beat Snapping"
            >
              <Radio size={12} />
            </button>
          )}

          {isStudio && <StudioShotBar />}
          {extra}

          {showExport && (
            <button
              type="button"
              className="export-btn"
              onClick={() => setShowExportDialog(true)}
            >
              <ExportIcon size={14} />
              <span>Export</span>
            </button>
          )}
        </div>
      </div>

      {/* Full Width Keyframe Tracks Area & Ruler */}
      <div
        className="fullwidth-tl-body"
        style={{ height: `${timelineHeight}px`, maxHeight: `${timelineHeight}px` }}
      >
        {/* Ruler Row */}
        <div className="fullwidth-tl-ruler-row">
          <div className="fullwidth-tl-gutter-spacer" />
          <div
            className="fullwidth-tl-ruler-track cursor-ew-resize select-none"
            ref={scrubberRef}
            role="slider"
            tabIndex={0}
            aria-label="Timeline playhead"
            aria-valuemin={0}
            aria-valuemax={Math.max(0, totalFrames - 1)}
            aria-valuenow={Math.round(frame)}
            aria-valuetext={`${curTime.toFixed(1)} seconds, frame ${Math.round(frame)}`}
            onPointerDown={onRulerPointerDown}
            onPointerMove={onRulerPointerMove}
            onPointerUp={onRulerPointerUp}
            onPointerCancel={onRulerPointerUp}
            onKeyDown={(e) => {
              const step = e.shiftKey ? Math.max(1, Math.round(fps / 2)) : 1;
              if (e.key === 'ArrowRight') {
                e.preventDefault();
                setPlaying(false);
                setFrame(Math.min(totalFrames - 1, frame + step));
              } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                setPlaying(false);
                setFrame(Math.max(0, frame - step));
              } else if (e.key === 'Home') {
                e.preventDefault();
                setPlaying(false);
                setFrame(0);
              } else if (e.key === 'End') {
                e.preventDefault();
                setPlaying(false);
                setFrame(Math.max(0, totalFrames - 1));
              }
            }}
            title="Click or drag to scrub playhead"
          >
            <div className="ruler pointer-events-none">
              {dashes.map((pct, i) => (
                <span key={`d${i}`} className="ruler-dash" style={{ left: `${pct}%`, width: 8 }} />
              ))}
              {labels.map(({ t, pct }) => (
                <span key={`l${t}`} className="ruler-label" style={{ left: `${pct}%` }}>
                  {t}s
                </span>
              ))}
            </div>
            {/* Playhead indicator on ruler */}
            <div className="fullwidth-ruler-playhead pointer-events-none" style={{ left: `${progress}%` }}>
              <span className="playhead-chip">{curTime.toFixed(1)}s</span>
            </div>
          </div>
        </div>

        {/* Tracks List / Empty Keyframes State */}
        <div className="fullwidth-tl-tracks-stack">
          {isStudio ? (
            <StudioTimelineLanes
              shot={activeStudioShot}
              totalFrames={totalFrames}
              currentFrame={frame}
              onSeek={(nextF) => {
                setPlaying(false);
                setFrame(nextF);
              }}
            />
          ) : tracks.length === 0 ? (
            <div className="tl-empty-keyframes">
              <span>No keyframes yet — click the ◇ next to a slider or colour to animate it.</span>
              <button
                type="button"
                className="fullwidth-tl-empty-add-btn"
                onClick={() => addTrack()}
              >
                <Plus size={13} />
                <span>Add Layer Track</span>
              </button>
            </div>
          ) : (
            (() => {
              const seenLanes = new Set<string>();
              const rows: { laneKey: string; clips: typeof tracks; primary: (typeof tracks)[0]; maxIdx: number }[] = [];
              for (let idx = tracks.length - 1; idx >= 0; idx--) {
                const tr = tracks[idx];
                const laneKey = tr.laneId ?? tr.id;
                if (seenLanes.has(laneKey)) continue;
                seenLanes.add(laneKey);
                const clips = tracks
                  .filter((t) => (t.laneId ?? t.id) === laneKey)
                  .sort((a, b) => a.inFrame - b.inFrame);
                const primary = clips.find((c) => c.id === activeTrackId) ?? clips[0];
                rows.push({ laneKey, clips, primary, maxIdx: idx });
              }
              return rows.map((row) => (
                <TrackLane
                  key={row.laneKey}
                  track={row.primary}
                  laneClips={row.clips}
                  index={row.maxIdx}
                  totalFrames={totalFrames}
                  onReorder={reorderTracks}
                />
              ));
            })()
          )}

          {/* Shared Continuous Playhead Needle */}
          {(isStudio ? Boolean(activeStudioShot && (activeStudioShot.layers.length > 0 || studioKeyframeFrames.length > 0)) : tracks.length > 0) && (
            <div
              className="tl-lanes-playhead"
              style={{
                left: `calc(var(--tl-axis-left) + var(--tl-axis-w) * ${progress / 100})`,
              }}
            />
          )}

          {losingWebglFidelityIds.length > 0 && (
            <div className="tl-fidelity-notice" role="status">
              <svg
                width="12"
                height="12"
                viewBox="0 0 16 16"
                fill="none"
                className="tl-fidelity-icon"
                aria-hidden="true"
              >
                <path
                  d="M8 1.5L14.5 13.5H1.5L8 1.5Z"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  strokeLinejoin="round"
                />
                <path
                  d="M8 6V9M8 11.5V12"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
              <span>3D effects simplify to 2D while multiple layers are active</span>
            </div>
          )}
        </div>
      </div>

      {showExport && showExportDialog && (
        <Suspense fallback={null}>
          <ExportDialog onClose={() => setShowExportDialog(false)} />
        </Suspense>
      )}
    </div>
  );
}
