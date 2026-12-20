'use client';

import { useMemo, useRef, useState } from 'react';
import { useSceneStore } from '@/store/useSceneStore';
import { templateList, getTemplate } from '@/templates';
import { trackWindow, type MotionTrack, type Keyframe } from '@/lib/tracks';
import { selectTracksLosingWebglFidelity } from './PreviewStage';
import { ChevronRight, ChevronDown, Plus, GripVertical } from 'lucide-react';
import KeyframePopover from './KeyframePopover';
import { KeyframeChannelRow } from './timeline/KeyframeChannelRow';

type DragMode = 'move' | 'in' | 'out';

interface KeyframeDragState {
  property: string;
  keyframeId: string;
  startFrame: number;
  startX: number;
  moved: boolean;
}

export default function TrackLane({
  track,
  laneClips,
  index,
  totalFrames,
  onReorder,
}: {
  track: MotionTrack;
  laneClips?: MotionTrack[];
  index: number; // index in the store's tracks array
  totalFrames: number;
  onReorder: (from: number, to: number) => void;
}) {
  const activeTrackId = useSceneStore((s) => s.activeTrackId);
  const setActiveTrack = useSceneStore((s) => s.setActiveTrack);
  const toggleTrackVisible = useSceneStore((s) => s.toggleTrackVisible);
  const patchTrack = useSceneStore((s) => s.patchTrack);
  const duplicateTrack = useSceneStore((s) => s.duplicateTrack);
  const addSideBySideTrack = useSceneStore((s) => s.addSideBySideTrack);
  const removeTrack = useSceneStore((s) => s.removeTrack);
  const trackCount = useSceneStore((s) => s.tracks.length);
  const frame = useSceneStore((s) => s.frame);
  const setFrame = useSceneStore((s) => s.setFrame);
  const expandedTrackIds = useSceneStore((s) => s.expandedTrackIds);
  const toggleTrackExpanded = useSceneStore((s) => s.toggleTrackExpanded);
  const moveKeyframe = useSceneStore((s) => s.moveKeyframe);
  const addKeyframe = useSceneStore((s) => s.addKeyframe);
  const selectedKeyframe = useSceneStore((s) => s.selectedKeyframe);
  const setSelectedKeyframe = useSceneStore((s) => s.setSelectedKeyframe);

  const [activeKfModal, setActiveKfModal] = useState<{
    property: string;
    keyframeId: string;
  } | null>(null);

  const barsRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ clipId: string; mode: DragMode; startX: number; inF: number; outF: number; moved: boolean } | null>(null);
  const kfDragRef = useRef<KeyframeDragState | null>(null);
  const clips = laneClips && laneClips.length > 0 ? laneClips : [track];

  const active = track.id === activeTrackId;
  const isExpanded = expandedTrackIds.includes(track.id);

  const isText = track.kind === 'text';
  const isImage = track.kind === 'image';
  const templateMeta = useMemo(
    () => (!isText && !isImage && track.templateId ? templateList.find((t) => t.meta.id === track.templateId)?.meta : null),
    [track.templateId, isText, isImage],
  );
  const templateName = isText
    ? (track.text ? `"${track.text}"` : 'Heading')
    : isImage
      ? (track.name || 'Image')
      : (templateMeta?.name ?? track.templateId);
  const isWebgl = !isText && !isImage && templateMeta?.engine === 'webgl';

  const losingWebglFidelityIds = useSceneStore((s) => selectTracksLosingWebglFidelity(s.tracks));
  const losesFidelity = isWebgl && losingWebglFidelityIds.includes(track.id);

  // Collect all animatable channels for this track
  const keyframes = track.keyframes ?? {};
  const activeChannels = useMemo(() => {
    const keys = Object.keys(keyframes);
    const standard = isText
      ? ['transform.x', 'transform.y', 'transform.scale', 'transform.rotation', 'opacity', 'fontSize', 'lineHeight', 'letterSpacing', 'color']
      : isImage
        ? ['transform.x', 'transform.y', 'transform.scale', 'transform.rotation', 'opacity', 'cornerRadius']
        : ['transform.x', 'transform.y', 'transform.scale', 'transform.rotation', 'opacity'];

    const templateControls: string[] = [];
    if (!isText && !isImage && track.templateId) {
      try {
        const tpl = getTemplate(track.templateId);
        if (tpl?.controls) {
          tpl.controls.forEach((c) => {
            if (c.type === 'slider') {
              templateControls.push(`values.${c.key}`);
            }
          });
        }
      } catch {}
    }

    return Array.from(new Set([
      ...keys,
      ...standard,
      ...templateControls,
    ]));
  }, [keyframes, isText, isImage, track.templateId]);

  // Aggregate list of unique keyframe frames for summary pips on the main bar
  const summaryKeyframes = useMemo(() => {
    const map = new Map<number, { frame: number; properties: string[] }>();
    Object.entries(keyframes).forEach(([prop, list]) => {
      list.forEach((kf) => {
        const item = map.get(kf.frame) ?? { frame: kf.frame, properties: [] };
        item.properties.push(prop);
        map.set(kf.frame, item);
      });
    });
    return Array.from(map.values()).sort((a, b) => a.frame - b.frame);
  }, [keyframes]);

  // ---- window drag / trim ----
  const framesPerPx = () => {
    const el = barsRef.current;
    if (!el) return 0;
    const w = el.getBoundingClientRect().width;
    return w > 0 ? totalFrames / w : 0;
  };

  const onPointerDown = (clip: MotionTrack, mode: DragMode) => (e: React.PointerEvent) => {
    e.stopPropagation();
    setActiveTrack(clip.id);
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ignore */ }
    const win = trackWindow(clip, totalFrames);
    dragRef.current = { clipId: clip.id, mode, startX: e.clientX, inF: win.inFrame, outF: win.outFrame, moved: false };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const dFrames = Math.round((e.clientX - d.startX) * framesPerPx());
    if (dFrames === 0 && !d.moved) return;
    d.moved = true;

    if (d.mode === 'move') {
      const span = d.outF - d.inF;
      const nextIn = Math.max(0, Math.min(totalFrames - span, d.inF + dFrames));
      patchTrack(d.clipId, { inFrame: nextIn, outFrame: nextIn + span });
    } else if (d.mode === 'in') {
      const nextIn = Math.max(0, Math.min(d.outF - 2, d.inF + dFrames));
      patchTrack(d.clipId, { inFrame: nextIn, outFrame: d.outF });
    } else {
      const nextOut = Math.min(totalFrames, Math.max(d.inF + 2, d.outF + dFrames));
      patchTrack(d.clipId, { inFrame: d.inF, outFrame: nextOut });
    }
  };

  const onPointerUp = () => {
    dragRef.current = null;
  };

  // ---- Keyframe Dragging ----
  const onKfPointerDown = (property: string, kf: Keyframe) => (e: React.PointerEvent) => {
    e.stopPropagation();
    setActiveTrack(track.id);
    setSelectedKeyframe({ trackId: track.id, property, keyframeId: kf.id });
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ignore */ }
    kfDragRef.current = {
      property,
      keyframeId: kf.id,
      startFrame: kf.frame,
      startX: e.clientX,
      moved: false,
    };
  };

  const onKfPointerMove = (e: React.PointerEvent) => {
    const kd = kfDragRef.current;
    if (!kd) return;
    const fppx = framesPerPx();
    const dFrames = Math.round((e.clientX - kd.startX) * fppx);
    if (dFrames === 0 && !kd.moved) return;
    kd.moved = true;

    const newF = Math.max(0, Math.min(totalFrames - 1, kd.startFrame + dFrames));
    moveKeyframe(track.id, kd.property, kd.keyframeId, newF);
    setFrame(newF);
  };

  const onKfPointerUp = (property: string, kf: Keyframe) => (e: React.PointerEvent) => {
    const kd = kfDragRef.current;
    if (e.type !== 'pointercancel' && kd && !kd.moved) {
      // Clicked without dragging: jump to frame & open inspector popover
      setFrame(kf.frame);
      setActiveKfModal({ property, keyframeId: kf.id });
    }
    kfDragRef.current = null;
  };

  const handleSublaneTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('.tl-kf-node') || (e.target as HTMLElement).closest('.tl-sublane-gutter')) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetF = Math.round(ratio * (totalFrames - 1));
    setActiveTrack(track.id);
    setFrame(targetF);
  };

  const getPropertyValue = (prop: string) => {
    if (prop === 'opacity') return track.opacity ?? 1;
    if (prop === 'transform.x') return track.transform?.x ?? 0;
    if (prop === 'transform.y') return track.transform?.y ?? 0;
    if (prop === 'transform.scale') return track.transform?.scale ?? 1;
    if (prop === 'transform.rotation') return track.transform?.rotation ?? 0;
    if (prop === 'fontSize') return track.fontSize ?? 48;
    if (prop === 'lineHeight') return track.lineHeight ?? 120;
    if (prop === 'letterSpacing') return track.letterSpacing ?? 0;
    if (prop === 'cornerRadius') return track.cornerRadius ?? 0;
    if (prop === 'color') return track.color ?? '#ffffff';
    if (prop.startsWith('values.')) return track.values?.[prop.replace('values.', '')] ?? 0;
    return 0;
  };

  const formatPropLabel = (prop: string) => {
    if (prop === 'transform.x') return 'Pos X';
    if (prop === 'transform.y') return 'Pos Y';
    if (prop === 'transform.scale') return 'Scale';
    if (prop === 'transform.rotation') return 'Rotation';
    if (prop === 'opacity') return 'Opacity';
    if (prop === 'fontSize') return 'Font Size';
    if (prop === 'lineHeight') return 'Line Height';
    if (prop === 'letterSpacing') return 'Tracking';
    if (prop === 'cornerRadius') return 'Corner Radius';
    if (prop === 'color') return 'Color';
    if (prop.startsWith('values.')) {
      const raw = prop.replace('values.', '');
      return raw.replace(/([A-Z])/g, ' $1').replace(/^./, (s) => s.toUpperCase());
    }
    return prop;
  };

  const [draggingLane, setDraggingLane] = useState(false);
  const indexRef = useRef(index);
  indexRef.current = index;

  const startLaneReorderDrag = (e: React.PointerEvent<HTMLElement>) => {
    e.stopPropagation();
    e.preventDefault();
    setActiveTrack(track.id);
    const targetEl = e.currentTarget;
    try { targetEl.setPointerCapture(e.pointerId); } catch {}
    setDraggingLane(true);
    const onMove = (ev: PointerEvent) => {
      const rows = document.querySelectorAll<HTMLElement>('[data-track-index]');
      let targetIdx: number | null = null;
      for (const row of rows) {
        const rect = row.getBoundingClientRect();
        if (ev.clientY >= rect.top && ev.clientY <= rect.bottom) {
          const parsed = Number(row.dataset.trackIndex);
          if (Number.isInteger(parsed)) targetIdx = parsed;
          break;
        }
      }
      if (targetIdx !== null && targetIdx !== indexRef.current) {
        onReorder(indexRef.current, targetIdx);
        indexRef.current = targetIdx;
      }
    };
    const onUp = () => {
      setDraggingLane(false);
      try { targetEl.releasePointerCapture(e.pointerId); } catch {}
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  return (
    <div
      data-track-index={index}
      className={`tl-track-group ${active ? 'is-active-track' : ''} ${draggingLane ? 'opacity-60' : ''}`}
    >
      {/* Main Track Lane Header / Bar */}
      <div
        className={`tl-lane tl-lane--${track.kind === 'text' ? 'text' : track.kind === 'adjustment' ? 'adjustment' : 'media'} ${active ? 'active' : ''} ${track.visible ? '' : 'hidden'}`}
        onPointerDown={() => setActiveTrack(track.id)}
      >
        <div
          className="tl-lane-gutter"
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('button, input, select')) return;
            startLaneReorderDrag(e);
          }}
        >
          <button
            type="button"
            className="tl-lane-btn cursor-grab active:cursor-grabbing"
            title="Drag to reorder layer"
            aria-label={`Drag to reorder ${track.name}`}
            onPointerDown={startLaneReorderDrag}
          >
            <GripVertical size={12} />
          </button>
          {/* Expand / Collapse Keyframes Sub-Lanes Toggle */}
          <button
            type="button"
            className="tl-lane-expand-btn"
            title={isExpanded ? 'Collapse keyframe channels' : 'Expand keyframe channels'}
            onClick={(e) => {
              e.stopPropagation();
              toggleTrackExpanded(track.id);
            }}
          >
            {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </button>

          <button
            className="tl-lane-btn"
            title={track.visible ? 'Hide layer' : 'Show layer'}
            onClick={(e) => {
              e.stopPropagation();
              toggleTrackVisible(track.id);
            }}
          >
            {track.visible ? (
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none"><path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8S12 12.5 8 12.5 1.5 8 1.5 8z" stroke="currentColor" strokeWidth="1.3"/><circle cx="8" cy="8" r="1.8" fill="currentColor"/></svg>
            ) : (
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none"><path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8S12 12.5 8 12.5 1.5 8 1.5 8z" stroke="currentColor" strokeWidth="1.3"/><path d="M3 13L13 3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/></svg>
            )}
          </button>

          {/* Stacking order */}
          <div className="tl-lane-order">
            <button
              className="tl-lane-arrow"
              title="Bring forward"
              disabled={index === trackCount - 1}
              onClick={(e) => {
                e.stopPropagation();
                onReorder(index, index + 1);
              }}
            >
              <svg width="9" height="9" viewBox="0 0 12 12" fill="none"><path d="M2.5 7.5L6 4l3.5 3.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </button>
            <button
              className="tl-lane-arrow"
              title="Send backward"
              disabled={index === 0}
              onClick={(e) => {
                e.stopPropagation();
                onReorder(index, index - 1);
              }}
            >
              <svg width="9" height="9" viewBox="0 0 12 12" fill="none"><path d="M2.5 4.5L6 8l3.5-3.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </button>
          </div>

          {!isText && track.kind !== 'adjustment' && (
            <button
              className="tl-lane-btn"
              title="Add side-by-side morph clip"
              onClick={(e) => {
                e.stopPropagation();
                addSideBySideTrack(track.id);
              }}
            >
              <Plus size={12} />
            </button>
          )}

          <button
            className="tl-lane-btn"
            title="Duplicate layer (offset)"
            onClick={(e) => {
              e.stopPropagation();
              duplicateTrack(track.id);
            }}
          >
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none"><rect x="2.5" y="2.5" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.3"/><path d="M5.5 13.5h6a2 2 0 002-2v-6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/></svg>
          </button>

          <button
            className="tl-lane-btn danger"
            title="Remove layer"
            onClick={(e) => {
              e.stopPropagation();
              removeTrack(track.id);
            }}
          >
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none"><path d="M3 5h10M6.5 5V3.5h3V5M5 5l.6 8h4.8L11 5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </button>
        </div>

        <div className="tl-lane-bars" ref={barsRef}>
          {clips.map((clip) => {
            const win = trackWindow(clip, totalFrames);
            const cLeft = (win.inFrame / totalFrames) * 100;
            const cWidth = (win.length / totalFrames) * 100;
            const cFade = win.length > 0 ? Math.min(45, (Math.min(clip.fade, win.length / 2) / win.length) * 100) : 0;
            const cIsText = clip.kind === 'text';
            const cMeta = !cIsText && clip.templateId ? templateList.find((t) => t.meta.id === clip.templateId)?.meta : null;
            const cName = cIsText ? (clip.text ? `"${clip.text}"` : 'Heading') : (cMeta?.name ?? clip.templateId);
            const cWebgl = !cIsText && cMeta?.engine === 'webgl';
            const cLosesFidelity = cWebgl && losingWebglFidelityIds.includes(clip.id);
            const cSelected = clip.id === activeTrackId;
            return (
              <div
                key={clip.id}
                className={`tl-bar ${cSelected ? 'is-selected' : ''}`}
                style={{ left: `${cLeft}%`, width: `${cWidth}%`, outline: cSelected && clips.length > 1 ? '1.5px solid var(--accent)' : undefined }}
                onPointerDown={onPointerDown(clip, 'move')}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                title={`${clip.name} · ${cName}`}
              >
                {cFade > 0 && (
                  <div
                    className="tl-bar-fade"
                    style={{
                      background: `linear-gradient(90deg, transparent 0%, var(--tl-bar-fill) ${cFade}%, var(--tl-bar-fill) ${100 - cFade}%, transparent 100%)`,
                    }}
                  />
                )}

                <span className="tl-bar-label">
                  <b>{clip.name}</b>
                  <em>{cName}</em>
                  {clip.morphTo?.targetTrackId && (
                    <span className="tl-kf-count-badge" title={`Morphs over ${clip.morphTo.durationFrames}f`}>
                      ⇄ {clip.morphTo.durationFrames}f
                    </span>
                  )}
                  {clip.id === track.id && summaryKeyframes.length > 0 && (
                    <span className="tl-kf-count-badge" title={`${summaryKeyframes.length} keyframe events`}>
                      ◆ {summaryKeyframes.length}
                    </span>
                  )}
                  {cWebgl && (
                    <span
                      className={`tl-3d-badge ${cLosesFidelity ? 'dimmed' : 'active'}`}
                      title={
                        cLosesFidelity
                          ? '3D effects simplify to 2D while multiple layers are active (multi-layer compositing uses 2D canvas)'
                          : 'Rendering with 3D WebGL engine'
                      }
                    >
                      {cLosesFidelity ? (
                        <>
                          <span className="tl-3d-strike">3D</span>
                          <span className="tl-3d-fallback">→ 2D</span>
                        </>
                      ) : (
                        '3D'
                      )}
                    </span>
                  )}
                </span>

                <span className="tl-bar-edge in" onPointerDown={onPointerDown(clip, 'in')} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} title="Trim in" />
                <span className="tl-bar-edge out" onPointerDown={onPointerDown(clip, 'out')} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} title="Trim out" />
              </div>
            );
          })}

          {/* Keyframe Markers summary on main track lane */}
          <div className="tl-summary-kf-track pointer-events-none">
            {summaryKeyframes.map((item) => {
              const pct = (item.frame / Math.max(1, totalFrames - 1)) * 100;
              return (
                <span
                  key={`sum_kf_${item.frame}`}
                  className="tl-summary-kf-pip"
                  style={{ left: `${pct}%` }}
                  title={`Keyframe at frame ${item.frame} (${item.properties.join(', ')})`}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Expanded Keyframe Sub-Lanes */}
      {isExpanded && (
        <div className="tl-sublanes">
          {activeChannels.map((prop) => (
            <KeyframeChannelRow
              key={`sublane_${prop}`}
              trackId={track.id}
              prop={prop}
              label={formatPropLabel(prop)}
              keyframes={keyframes[prop] ?? []}
              currentValue={getPropertyValue(prop)}
              frame={frame}
              totalFrames={totalFrames}
              selectedKeyframe={selectedKeyframe}
              onAddKeyframe={(id, p, f, v) => addKeyframe(id, p, f, v, 'easeInOut')}
              onTrackClick={handleSublaneTrackClick}
              onKfPointerDown={onKfPointerDown}
              onKfPointerMove={onKfPointerMove}
              onKfPointerUp={onKfPointerUp}
            />
          ))}
        </div>
      )}

      {/* Selected Keyframe Inspector Modal */}
      {activeKfModal && (
        <KeyframePopover
          trackId={track.id}
          property={activeKfModal.property}
          keyframeId={activeKfModal.keyframeId}
          onClose={() => setActiveKfModal(null)}
        />
      )}
    </div>
  );
}
