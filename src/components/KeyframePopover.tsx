'use client';

import React, { useRef } from 'react';
import { useSceneStore } from '@/store/useSceneStore';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { ColorPickerTrigger } from './color-picker';
import { EASING_OPTIONS, type KeyframeEasing, type Keyframe } from '@/lib/tracks';
import { Trash2, ChevronLeft, ChevronRight, Activity, Clock, Sliders, Copy, Files, Clipboard } from 'lucide-react';

interface KeyframePopoverProps {
  trackId: string;
  property: string;
  keyframeId: string;
  onClose: () => void;
}

export default function KeyframePopover({
  trackId,
  property,
  keyframeId,
  onClose,
}: KeyframePopoverProps) {
  const tracks = useSceneStore((s) => s.tracks);
  const totalFrames = useSceneStore((s) => s.totalFrames);
  const fps = useSceneStore((s) => s.fps);
  const frame = useSceneStore((s) => s.frame);
  const setFrame = useSceneStore((s) => s.setFrame);
  const moveKeyframe = useSceneStore((s) => s.moveKeyframe);
  const setKeyframeEasing = useSceneStore((s) => s.setKeyframeEasing);
  const setKeyframeValue = useSceneStore((s) => s.setKeyframeValue);
  const removeKeyframe = useSceneStore((s) => s.removeKeyframe);
  const setSelectedKeyframe = useSceneStore((s) => s.setSelectedKeyframe);
  const copySelectedKeyframe = useSceneStore((s) => s.copySelectedKeyframe);
  const duplicateSelectedKeyframe = useSceneStore((s) => s.duplicateSelectedKeyframe);
  const pasteKeyframe = useSceneStore((s) => s.pasteKeyframe);
  const keyframeClipboard = useSceneStore((s) => s.keyframeClipboard);

  const popRef = useRef<HTMLDivElement>(null);
  const track = tracks.find((t) => t.id === trackId);
  const channel = track?.keyframes?.[property] ?? [];
  const kf = channel.find((k) => k.id === keyframeId);

  useFocusTrap(popRef, { active: !!(track && kf), onEscape: onClose });

  if (!track || !kf) {
    return null;
  }

  const handleCopy = () => {
    setSelectedKeyframe({ trackId, property, keyframeId });
    copySelectedKeyframe();
  };

  const handleDuplicate = () => {
    setSelectedKeyframe({ trackId, property, keyframeId });
    duplicateSelectedKeyframe(5);
  };

  const handlePasteAtPlayhead = () => {
    pasteKeyframe(frame, trackId, property);
  };

  const propDisplayName = property.startsWith('values.')
    ? property.replace('values.', '')
    : property.replace('transform.', '');

  const formatSec = (f: number) => (f / fps).toFixed(2);

  // Helper for mini SVG curve visualization for each easing preset
  const renderCurvePreview = (presetId: string) => {
    switch (presetId) {
      case 'linear':
        return <path d="M 2 18 L 22 2" stroke="currentColor" strokeWidth="1.5" fill="none" />;
      case 'easeIn':
        return <path d="M 2 18 Q 14 18 22 2" stroke="currentColor" strokeWidth="1.5" fill="none" />;
      case 'easeOut':
        return <path d="M 2 18 Q 10 2 22 2" stroke="currentColor" strokeWidth="1.5" fill="none" />;
      case 'easeInOut':
        return <path d="M 2 18 C 12 18 12 2 22 2" stroke="currentColor" strokeWidth="1.5" fill="none" />;
      case 'spring':
      case 'bounce':
        return <path d="M 2 18 C 8 18 10 -4 16 4 C 18 1 20 2 22 2" stroke="currentColor" strokeWidth="1.5" fill="none" />;
      case 'overshoot':
        return <path d="M 2 18 C 12 18 14 -4 22 2" stroke="currentColor" strokeWidth="1.5" fill="none" />;
      case 'anticipate':
        return <path d="M 2 18 C 6 22 10 20 22 2" stroke="currentColor" strokeWidth="1.5" fill="none" />;
      case 'bezier': {
        const b = kf.bezier ?? [0.25, 0.1, 0.25, 1];
        const x1 = 2 + b[0] * 20;
        const y1 = 18 - b[1] * 16;
        const x2 = 2 + b[2] * 20;
        const y2 = 18 - b[3] * 16;
        return <path d={`M 2 18 C ${x1.toFixed(1)} ${y1.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)} 22 2`} stroke="currentColor" strokeWidth="1.5" fill="none" />;
      }
      case 'step':
        return <path d="M 2 18 L 12 18 L 12 2 L 22 2" stroke="currentColor" strokeWidth="1.5" fill="none" />;
      default:
        return <path d="M 2 18 L 22 2" stroke="currentColor" strokeWidth="1.5" fill="none" />;
    }
  };

  const isNumeric = typeof kf.value === 'number';

  return (
    <div className="kf-popover-scrim" onClick={onClose}>
      <div
        ref={popRef}
        tabIndex={-1}
        className="kf-popover"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Keyframe Inspector"
      >
        <div className="kf-popover-head">
          <div className="flex items-center gap-1.5">
            <span className="kf-popover-diamond">◆</span>
            <span className="kf-popover-title">
              <b>{propDisplayName}</b>
              <span className="kf-popover-track-name">· {track.name}</span>
            </span>
          </div>
          <button
            type="button"
            className="kf-popover-close"
            onClick={onClose}
            aria-label="Close keyframe inspector"
          >
            ✕
          </button>
        </div>

        {/* Quick Clipboard Actions */}
        <div className="kf-clipboard-actions">
          <button
            type="button"
            className="kf-action-btn"
            onClick={handleCopy}
            title="Copy Keyframe (Ctrl+C)"
          >
            <Copy size={11} />
            <span>Copy</span>
            <span className="kf-action-badge">^C</span>
          </button>
          <button
            type="button"
            className="kf-action-btn"
            onClick={handleDuplicate}
            title="Duplicate Keyframe (+5 frames) (Ctrl+D)"
          >
            <Files size={11} />
            <span>Duplicate</span>
            <span className="kf-action-badge">^D</span>
          </button>
          {keyframeClipboard && (
            <button
              type="button"
              className="kf-action-btn"
              onClick={handlePasteAtPlayhead}
              title={`Paste copied keyframe at Playhead (Frame ${frame}) (Ctrl+V)`}
            >
              <Clipboard size={11} />
              <span>Paste @ F{frame}</span>
              <span className="kf-action-badge">^V</span>
            </button>
          )}
        </div>

        <div className="kf-popover-body">
          {/* Time & Frame Row */}
          <div className="kf-row">
            <label className="kf-row-label">
              <Clock size={12} className="inline mr-1 opacity-70" />
              Frame
            </label>
            <div className="kf-row-input flex items-center gap-1">
              <button
                type="button"
                className="kf-step-btn"
                disabled={kf.frame <= 0}
                onClick={() => {
                  moveKeyframe(trackId, property, keyframeId, Math.max(0, kf.frame - 1));
                  setFrame(Math.max(0, kf.frame - 1));
                }}
                title="Step backward 1 frame"
              >
                <ChevronLeft size={13} />
              </button>
              <input
                type="number"
                min={0}
                max={totalFrames - 1}
                value={kf.frame}
                onChange={(e) => {
                  const val = Math.max(0, Math.min(totalFrames - 1, Number(e.target.value)));
                  moveKeyframe(trackId, property, keyframeId, val);
                  setFrame(val);
                }}
                className="kf-num-field"
              />
              <button
                type="button"
                className="kf-step-btn"
                disabled={kf.frame >= totalFrames - 1}
                onClick={() => {
                  moveKeyframe(trackId, property, keyframeId, Math.min(totalFrames - 1, kf.frame + 1));
                  setFrame(Math.min(totalFrames - 1, kf.frame + 1));
                }}
                title="Step forward 1 frame"
              >
                <ChevronRight size={13} />
              </button>
              <span className="kf-time-sub">{formatSec(kf.frame)}s</span>
            </div>
          </div>

          {/* Value Row */}
          <div className="kf-row">
            <label className="kf-row-label">
              <Sliders size={12} className="inline mr-1 opacity-70" />
              Value
            </label>
            <div className="kf-row-input">
              {isNumeric ? (
                <input
                  type="number"
                  step="any"
                  value={Number(kf.value)}
                  onChange={(e) => {
                    setKeyframeValue(trackId, property, keyframeId, Number(e.target.value));
                  }}
                  className="kf-num-field w-full text-left px-2"
                />
              ) : typeof (kf.value as unknown) === 'string' && /^#?[0-9a-fA-F]{6}$/.test(String(kf.value).trim()) ? (
                <div className="flex items-center gap-2">
                  <ColorPickerTrigger
                    value={String(kf.value).trim().startsWith('#') ? String(kf.value).trim() : `#${String(kf.value).trim()}`}
                    onChangeSolid={(hex) => {
                      const next = String(kf.value).startsWith('#') ? hex : hex.slice(1);
                      setKeyframeValue(trackId, property, keyframeId, next);
                    }}
                  />
                  <span className="text-xs font-mono">{String(kf.value)}</span>
                </div>
              ) : (
                <input
                  type="text"
                  value={String(kf.value)}
                  onChange={(e) => {
                    setKeyframeValue(trackId, property, keyframeId, e.target.value);
                  }}
                  className="kf-num-field w-full text-left px-2"
                />
              )}
            </div>
          </div>

          {/* Easing Preset Selector */}
          <div className="kf-section">
            <div className="kf-section-header">
              <Activity size={12} className="inline mr-1 opacity-70" />
              Interpolation Easing
            </div>
            <div className="kf-easing-grid">
              {EASING_OPTIONS.map((preset) => {
                const isActive = (kf.easing || 'easeInOut') === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`kf-easing-card ${isActive ? 'is-active' : ''}`}
                    onClick={() => {
                      setKeyframeEasing(
                        trackId,
                        property,
                        keyframeId,
                        preset.id as KeyframeEasing,
                        preset.id === 'bezier' ? (kf.bezier ?? [0.25, 0.1, 0.25, 1]) : undefined,
                      );
                    }}
                    title={`${preset.label}: ${preset.description}`}
                  >
                    <svg width="24" height="20" viewBox="0 0 24 20" className="kf-curve-svg">
                      {renderCurvePreview(preset.id)}
                    </svg>
                    <span className="kf-easing-name">{preset.label}</span>
                  </button>
                );
              })}
            </div>

            {(kf.easing || 'easeInOut') === 'bezier' && (() => {
              const b = kf.bezier ?? [0.25, 0.1, 0.25, 1];
              const updateB = (idx: 0 | 1 | 2 | 3, val: number) => {
                const next: [number, number, number, number] = [b[0], b[1], b[2], b[3]];
                next[idx] = Number.isFinite(val) ? val : next[idx];
                setKeyframeEasing(trackId, property, keyframeId, 'bezier', next);
              };
              return (
                <div className="mt-2 pt-2 border-t border-white/10 grid grid-cols-2 gap-1.5 text-[11px]">
                  {(['x1', 'y1', 'x2', 'y2'] as const).map((lbl, idx) => (
                    <label key={lbl} className="flex items-center justify-between gap-1">
                      <span className="opacity-70 font-mono">{lbl}</span>
                      <input
                        type="number"
                        step="0.05"
                        min={idx % 2 === 0 ? 0 : -1}
                        max={idx % 2 === 0 ? 1 : 2}
                        value={Number(b[idx].toFixed(2))}
                        onChange={(e) => updateB(idx as 0 | 1 | 2 | 3, Number(e.target.value))}
                        className="kf-num-field w-14 text-right px-1"
                      />
                    </label>
                  ))}
                </div>
              );
            })()}

            {channel.length > 1 && (
              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  className="link-btn text-[11px]"
                  onClick={() => {
                    const e = (kf.easing || 'easeInOut') as KeyframeEasing;
                    channel.forEach((item) => setKeyframeEasing(trackId, property, item.id, e, kf.bezier));
                  }}
                >
                  Apply easing to all in channel
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="kf-popover-foot">
          <button
            type="button"
            className="kf-del-btn"
            onClick={() => {
              removeKeyframe(trackId, property, keyframeId);
              onClose();
            }}
          >
            <Trash2 size={12} />
            <span>Delete Keyframe</span>
          </button>
          <button
            type="button"
            className="kf-jump-btn"
            onClick={() => {
              setFrame(kf.frame);
            }}
          >
            Jump Playhead to Keyframe
          </button>
        </div>
      </div>
    </div>
  );
}
