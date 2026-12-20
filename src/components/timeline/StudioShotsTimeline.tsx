'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Blend,
  Copy,
  Layers,
  MoveRight,
  Plus,
  Scissors,
  Sparkles,
  X,
} from 'lucide-react';
import {
  effectiveShotDuration,
  resolveCompositionTimeline,
  type StudioMorphBridge,
  type StudioMorphStyle,
} from '@/lib/studio';
import { useStudioStore } from '@/store/useStudioStore';
import { useSceneStore } from '@/store/useSceneStore';

const TRANSITION_KINDS: { value: StudioMorphStyle; label: string }[] = [
  { value: 'cut', label: 'Cut' },
  { value: 'crossfade', label: 'Crossfade' },
  { value: 'dip', label: 'Dip' },
  { value: 'slide', label: 'Slide' },
  { value: 'push', label: 'Push' },
  { value: 'wipe', label: 'Wipe' },
  { value: 'zoom', label: 'Zoom' },
  { value: 'blur', label: 'Blur' },
  { value: 'iris', label: 'Iris' },
  { value: 'whip', label: 'Whip' },
];

interface StudioShotsTimelineProps {
  totalFrames: number;
  currentFrame: number;
  showLayers: boolean;
  onToggleLayers: () => void;
  onOpenLayers: () => void;
  onSeek: (frame: number) => void;
}

export function StudioShotsTimeline({
  totalFrames,
  currentFrame,
  showLayers,
  onToggleLayers,
  onOpenLayers,
  onSeek,
}: StudioShotsTimelineProps) {
  const composition = useStudioStore((s) => s.composition);
  const playbackScope = useStudioStore((s) => s.playbackScope);
  const setPlaybackScope = useStudioStore((s) => s.setPlaybackScope);
  const selectShot = useStudioStore((s) => s.selectShot);
  const addShot = useStudioStore((s) => s.addShot);
  const removeShot = useStudioStore((s) => s.removeShot);
  const duplicateShot = useStudioStore((s) => s.duplicateShot);
  const reorderShots = useStudioStore((s) => s.reorderShots);
  const trimShot = useStudioStore((s) => s.trimShot);
  const resetShotTrim = useStudioStore((s) => s.resetShotTrim);
  const setShotDuration = useStudioStore((s) => s.setShotDuration);
  const upsertMorphBridge = useStudioStore((s) => s.upsertMorphBridge);
  const applyBridgeToAll = useStudioStore((s) => s.applyBridgeToAll);
  const setPlaying = useSceneStore((s) => s.setPlaying);

  const shots = composition.shots;
  const activeShot = shots.find((s) => s.id === composition.activeShotId) ?? shots[0];
  const fps = Math.max(1, composition.fps);

  const [trimMode, setTrimMode] = useState(false);
  const [draftIn, setDraftIn] = useState(0);
  const [draftOut, setDraftOut] = useState(activeShot?.durationSec ?? 6);
  const [dragShotIdx, setDragShotIdx] = useState<number | null>(null);
  const [openJoin, setOpenJoin] = useState<{ fromId: string; toId: string; isLoop: boolean } | null>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const trimRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openJoin) return;
    const onDown = (e: PointerEvent) => {
      if (popoverRef.current?.contains(e.target as Node)) return;
      if ((e.target as HTMLElement).closest('.st-join-btn')) return;
      setOpenJoin(null);
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [openJoin]);

  const enterTrimMode = () => {
    if (!activeShot) return;
    setDraftIn(activeShot.inSec ?? 0);
    setDraftOut(activeShot.outSec ?? activeShot.durationSec);
    setOpenJoin(null);
    setTrimMode(true);
  };

  const seqTimeline = resolveCompositionTimeline(composition);
  const totalSeqFrames = Math.max(1, seqTimeline.totalFrames);
  const playheadPct =
    playbackScope === 'sequence'
      ? Math.max(0, Math.min(100, (currentFrame / Math.max(1, totalSeqFrames)) * 100))
      : Math.max(0, Math.min(100, (currentFrame / Math.max(1, totalFrames)) * 100));

  const totalEffSec = shots.reduce((acc, s) => acc + effectiveShotDuration(s), 0) || 1;

  const dragCleanupRef = useRef<(() => void) | null>(null);
  useEffect(() => () => { dragCleanupRef.current?.(); }, []);

  const startTrimDrag = (edge: 'in' | 'out', e: React.PointerEvent) => {
    e.stopPropagation();
    if (!activeShot || !trimRef.current) return;
    dragCleanupRef.current?.();
    const rect = trimRef.current.getBoundingClientRect();
    const dur = Math.max(0.5, activeShot.durationSec);
    const outBound = draftOut;
    const inBound = draftIn;
    const onMove = (mv: PointerEvent) => {
      const ratio = Math.max(0, Math.min(1, (mv.clientX - rect.left) / Math.max(1, rect.width)));
      const sec = Math.round(ratio * dur * 20) / 20;
      if (edge === 'in') {
        const clamped = Math.max(0, Math.min(outBound - 0.25, sec));
        setDraftIn(clamped);
        onSeek(Math.max(0, Math.round(clamped * fps)));
      } else {
        const clamped = Math.min(dur, Math.max(inBound + 0.25, sec));
        setDraftOut(clamped);
        onSeek(Math.max(0, Math.round(clamped * fps)));
      }
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);
      dragCleanupRef.current = null;
    };
    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
  };

  const startResizeShot = (shotId: string, initDur: number, e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (!stripRef.current) return;
    dragCleanupRef.current?.();
    const stripW = Math.max(120, stripRef.current.getBoundingClientRect().width);
    const startX = e.clientX;
    const pxPerSec = stripW / Math.max(1, totalEffSec);
    const onMove = (mv: PointerEvent) => {
      const dx = mv.clientX - startX;
      const next = Math.max(0.5, Math.min(30, Math.round((initDur + dx / pxPerSec) * 10) / 10));
      setShotDuration(shotId, next);
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);
      dragCleanupRef.current = null;
    };
    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
  };

  const activeBridge: StudioMorphBridge | undefined = openJoin
    ? composition.morphs.find((m) => m.fromShotId === openJoin.fromId && m.toShotId === openJoin.toId)
    : undefined;
  const activeStyle: StudioMorphStyle = activeBridge?.style ?? 'cut';
  const activeBridgeDur = activeStyle === 'cut' ? 0 : (activeBridge?.durationSec ?? 0.6);

  const loopBridge =
    shots.length >= 2
      ? composition.morphs.find((m) => m.fromShotId === shots[shots.length - 1].id && m.toShotId === shots[0].id)
      : undefined;
  const hasLoopSeam = Boolean(loopBridge && loopBridge.style !== 'cut' && loopBridge.durationSec > 0.02);

  return (
    <div className="st-shots-tl-wrap">
      {/* Top Icons Bar (Trim, Duplicate, + Shot) */}
      <div className="st-shots-tl-bar">
        {trimMode && activeShot ? (
          <>
            <div className="st-shots-tl-left">
              <span className="st-trim-badge">
                <Scissors size={12} />
                <span>Trim · {activeShot.name}</span>
              </span>
              <span className="st-trim-vals">
                {draftIn.toFixed(2)}s – {draftOut.toFixed(2)}s ({(draftOut - draftIn).toFixed(2)}s)
              </span>
            </div>
            <div className="st-shots-tl-right">
              <button
                type="button"
                className="btn compact"
                onClick={() => {
                  resetShotTrim(activeShot.id);
                  setDraftIn(0);
                  setDraftOut(activeShot.durationSec);
                }}
              >
                Reset
              </button>
              <button type="button" className="btn compact" onClick={() => setTrimMode(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn primary compact"
                onClick={() => {
                  trimShot(activeShot.id, draftIn, draftOut);
                  setTrimMode(false);
                }}
              >
                Done
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="st-shots-tl-left">
              <span className="st-trim-vals">{shots.length} {shots.length === 1 ? 'shot' : 'shots'}</span>
            </div>
            <div className="st-shots-tl-right">
              <button
                type="button"
                className="st-icon-btn"
                onClick={enterTrimMode}
                title="Trim active shot"
                aria-label="Trim shot"
                disabled={!activeShot}
              >
                <Scissors size={12} />
              </button>
              <button
                type="button"
                className="st-icon-btn"
                onClick={() => activeShot && duplicateShot(activeShot.id)}
                title="Duplicate active shot"
                aria-label="Duplicate shot"
                disabled={!activeShot}
              >
                <Copy size={12} />
              </button>
              <button
                type="button"
                className="btn compact"
                onClick={() => addShot()}
                title="Add new shot"
              >
                <Plus size={12} />
                <span>Shot</span>
              </button>
            </div>
          </>
        )}
      </div>

      {/* Inline Trim Strip OR Proportional Shots Sequence Strip */}
      {trimMode && activeShot ? (
        <div
          ref={trimRef}
          className="st-trim-strip"
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('.st-trim-handle')) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
            onSeek(Math.round(ratio * activeShot.durationSec * fps));
          }}
        >
          <div className="st-trim-bg">
            <span>{activeShot.name} · {activeShot.durationSec.toFixed(2)}s</span>
          </div>
          <div
            className="st-trim-cut is-left"
            style={{ width: `${(draftIn / Math.max(0.1, activeShot.durationSec)) * 100}%` }}
          />
          <div
            className="st-trim-cut is-right"
            style={{ width: `${((activeShot.durationSec - draftOut) / Math.max(0.1, activeShot.durationSec)) * 100}%` }}
          />
          <div
            className="st-trim-range"
            style={{
              left: `${(draftIn / Math.max(0.1, activeShot.durationSec)) * 100}%`,
              width: `${((draftOut - draftIn) / Math.max(0.1, activeShot.durationSec)) * 100}%`,
            }}
          >
            <span
              role="slider"
              aria-label="Trim start"
              aria-valuemin={0}
              aria-valuemax={activeShot.durationSec}
              aria-valuenow={draftIn}
              tabIndex={0}
              className="st-trim-handle is-in"
              onPointerDown={(e) => startTrimDrag('in', e)}
            >
              <span className="st-trim-grip" />
            </span>
            <span
              role="slider"
              aria-label="Trim end"
              aria-valuemin={0}
              aria-valuemax={activeShot.durationSec}
              aria-valuenow={draftOut}
              tabIndex={0}
              className="st-trim-handle is-out"
              onPointerDown={(e) => startTrimDrag('out', e)}
            >
              <span className="st-trim-grip" />
            </span>
          </div>
        </div>
      ) : (
        <div
          ref={stripRef}
          className="st-shots-strip"
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('.st-join-btn, .st-shot-remove, .st-shot-resize-edge')) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
            const targetTotal = playbackScope === 'sequence' ? totalSeqFrames : totalFrames;
            onSeek(Math.round(ratio * Math.max(1, targetTotal - 1)));
          }}
        >
          {shots.map((s, idx) => {
            const effDur = effectiveShotDuration(s);
            const widthPct = (effDur / totalEffSec) * 100;
            const isActive = s.id === activeShot?.id;
            const isTrimmed = (s.inSec ?? 0) > 0.01 || (s.outSec !== undefined && s.outSec < s.durationSec - 0.01);
            const prevShot = idx > 0 ? shots[idx - 1] : null;
            const incomingBridge = prevShot
              ? composition.morphs.find((m) => m.fromShotId === prevShot.id && m.toShotId === s.id)
              : undefined;
            const hasFade = Boolean(incomingBridge && incomingBridge.style !== 'cut' && incomingBridge.durationSec > 0.02);
            const fadeWidthPct = hasFade && incomingBridge
              ? Math.min(40, (incomingBridge.durationSec / Math.max(0.25, effDur)) * 100)
              : 0;

            return (
              <div
                key={s.id}
                draggable
                onDragStart={() => setDragShotIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragShotIdx !== null && dragShotIdx !== idx) {
                    reorderShots(dragShotIdx, idx);
                  }
                  setDragShotIdx(null);
                }}
                onDragEnd={() => setDragShotIdx(null)}
                onClick={() => selectShot(s.id)}
                onDoubleClick={() => {
                  selectShot(s.id);
                  onOpenLayers();
                }}
                className={`st-shot-clip ${isActive ? 'is-active' : ''} ${idx > 0 ? 'is-joined' : ''}`}
                style={{ width: `${widthPct}%` }}
                title={`${s.name} · ${effDur.toFixed(2)}s (Double-click to show layers · Drag to reorder)`}
              >
                {hasFade && (
                  <span className="st-shot-fade" style={{ width: `${fadeWidthPct}%` }} />
                )}

                <span className="st-shot-pill is-name">{s.name}</span>
                <span className="st-shot-pill is-dur">
                  {isTrimmed && <Scissors size={9} aria-label="Trimmed" />}
                  {effDur.toFixed(2)}s
                </span>

                {shots.length > 1 && (
                  <button
                    type="button"
                    className="st-shot-remove"
                    aria-label={`Remove ${s.name}`}
                    title={`Remove ${s.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      removeShot(s.id);
                    }}
                  >
                    <X size={11} />
                  </button>
                )}

                <span
                  className="st-shot-resize-edge"
                  title="Drag edge to resize shot duration"
                  aria-label={`Resize ${s.name} duration`}
                  onPointerDown={(e) => startResizeShot(s.id, s.durationSec, e)}
                />

                {/* Inter-shot Transition Junction */}
                {idx > 0 && prevShot && (
                  <button
                    type="button"
                    className={`st-join-btn ${openJoin?.fromId === prevShot.id && openJoin?.toId === s.id ? 'is-selected' : ''}`}
                    style={{ left: 0 }}
                    aria-label={`Transition into ${s.name}`}
                    title={`Transition: ${incomingBridge?.style ?? 'cut'}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenJoin((cur) =>
                        cur?.fromId === prevShot.id && cur?.toId === s.id
                          ? null
                          : { fromId: prevShot.id, toId: s.id, isLoop: false },
                      );
                    }}
                  >
                    {incomingBridge && incomingBridge.style !== 'cut' ? (
                      <Blend size={11} />
                    ) : (
                      <span className="st-join-cut" />
                    )}
                  </button>
                )}
              </div>
            );
          })}

          {/* Loop Seam Junction + Overlap Hatch when 2+ shots exist */}
          {shots.length >= 2 && (
            <>
              <button
                type="button"
                className={`st-join-btn is-loop ${openJoin?.isLoop ? 'is-selected' : ''}`}
                style={{ right: 0, left: 'auto', transform: 'translate(50%, -50%)' }}
                aria-label={`Loop seam transition into ${shots[0].name}`}
                title={`Loop seam: ${loopBridge?.style ?? 'cut'}`}
                onClick={(e) => {
                  e.stopPropagation();
                  const last = shots[shots.length - 1];
                  setOpenJoin((cur) =>
                    cur?.isLoop
                      ? null
                      : { fromId: last.id, toId: shots[0].id, isLoop: true },
                  );
                }}
              >
                {hasLoopSeam ? <MoveRight size={11} /> : <span className="st-join-cut" />}
              </button>
              {hasLoopSeam && <span className="st-shot-seam" title="Loop seam overlap" />}
            </>
          )}

          {/* Scrub Playhead */}
          <div className="st-shots-playhead" style={{ left: `${playheadPct}%` }} />
        </div>
      )}

      {/* Shot / Sequence & Layers controls placed cleanly under the shot bar */}
      <div className="st-shots-tl-bottom">
        <div className="st-seg-group st-shots-scope-group" role="group" aria-label="Playback scope">
          <button
            type="button"
            className={playbackScope === 'shot' ? 'is-active' : ''}
            onClick={() => setPlaybackScope('shot')}
            title="Play active shot only"
          >
            Shot
          </button>
          <button
            type="button"
            className={playbackScope === 'sequence' ? 'is-active' : ''}
            onClick={() => setPlaybackScope('sequence')}
            title="Play full sequence with transitions"
          >
            Sequence
          </button>
        </div>
        <button
          type="button"
          className={`st-tl-layers-btn ${showLayers ? 'is-active' : ''}`}
          onClick={onToggleLayers}
          title="Show or hide layers inside the active shot"
          aria-expanded={showLayers}
        >
          <Layers size={12} />
          <span>Layers</span>
        </button>
      </div>

      {/* Transition Inspector Popover */}
      {openJoin && (
        <div ref={popoverRef} className="st-join-popover" role="dialog" aria-label="Shot Transition">
          <div className="st-join-pop-head">
            <span>
              <Sparkles size={12} />
              {openJoin.isLoop ? 'Loop Seam Transition' : 'Shot Transition'}
            </span>
            <button type="button" className="st-icon-btn" onClick={() => setOpenJoin(null)} aria-label="Close">
              <X size={12} />
            </button>
          </div>
          <div className="st-join-kind-grid">
            {TRANSITION_KINDS.map((k) => (
              <button
                key={k.value}
                type="button"
                className={`st-join-kind-btn ${activeStyle === k.value ? 'is-active' : ''}`}
                onClick={() => {
                  upsertMorphBridge(openJoin.fromId, openJoin.toId, {
                    style: k.value,
                    durationSec: k.value === 'cut' ? 0 : Math.max(0.4, activeBridge?.durationSec ?? 0.6),
                  });
                }}
              >
                {k.label}
              </button>
            ))}
          </div>
          {activeStyle !== 'cut' && (
            <div className="st-join-pop-params">
              <label className="st-join-slider-row">
                <span>Duration</span>
                <input
                  type="range"
                  min={0.15}
                  max={2.5}
                  step={0.05}
                  value={activeBridgeDur}
                  onChange={(e) =>
                    upsertMorphBridge(openJoin.fromId, openJoin.toId, { durationSec: Number(e.target.value) })
                  }
                />
                <span>{activeBridgeDur.toFixed(2)}s</span>
              </label>
              {(activeStyle === 'slide' || activeStyle === 'push' || activeStyle === 'wipe' || activeStyle === 'whip') && (
                <div className="st-join-dir-row">
                  <span>Direction</span>
                  <div className="st-seg-group">
                    {(['left', 'right', 'up', 'down'] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        className={(activeBridge?.direction ?? 'left') === d ? 'is-active' : ''}
                        onClick={() => upsertMorphBridge(openJoin.fromId, openJoin.toId, { direction: d })}
                      >
                        {d === 'left' ? '←' : d === 'right' ? '→' : d === 'up' ? '↑' : '↓'}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="st-join-pop-actions">
                <button
                  type="button"
                  className="btn compact"
                  onClick={() =>
                    applyBridgeToAll({
                      style: activeStyle,
                      durationSec: activeBridgeDur,
                      direction: activeBridge?.direction,
                      easing: activeBridge?.easing ?? 'quint',
                    })
                  }
                >
                  Apply to all
                </button>
                <button
                  type="button"
                  className="btn primary compact"
                  onClick={() => {
                    setPlaybackScope('sequence');
                    const seg = seqTimeline.segments.find((s) => s.fromShotId === openJoin.fromId && s.toShotId === openJoin.toId);
                    if (seg) onSeek(Math.max(0, seg.startFrame - Math.round(fps * 0.4)));
                    setPlaying(true);
                  }}
                >
                  Preview
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
