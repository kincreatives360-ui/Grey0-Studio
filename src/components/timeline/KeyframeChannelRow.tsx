'use client';

import type React from 'react';
import { Plus, Diamond } from 'lucide-react';
import type { Keyframe } from '@/lib/tracks';

interface KeyframeChannelRowProps {
  trackId: string;
  prop: string;
  label: string;
  keyframes: Keyframe[];
  currentValue: number | string;
  frame: number;
  totalFrames: number;
  selectedKeyframe: { trackId: string; property: string; keyframeId: string } | null;
  onAddKeyframe: (trackId: string, prop: string, frame: number, value: number | string) => void;
  onTrackClick: (e: React.MouseEvent<HTMLDivElement>) => void;
  onKfPointerDown: (prop: string, kf: Keyframe) => (e: React.PointerEvent) => void;
  onKfPointerMove: (e: React.PointerEvent) => void;
  onKfPointerUp: (prop: string, kf: Keyframe) => (e: React.PointerEvent) => void;
}

export function KeyframeChannelRow({
  trackId,
  prop,
  label,
  keyframes,
  currentValue,
  frame,
  totalFrames,
  selectedKeyframe,
  onAddKeyframe,
  onTrackClick,
  onKfPointerDown,
  onKfPointerMove,
  onKfPointerUp,
}: KeyframeChannelRowProps) {
  const hasKfs = keyframes.length > 0;

  return (
    <div className="tl-sublane">
      <div className="tl-sublane-gutter">
        <span className="tl-sublane-label" title={prop}>
          {label}
        </span>
        <button
          type="button"
          className={`tl-sublane-add-kf ${hasKfs ? 'is-keyed' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            onAddKeyframe(trackId, prop, frame, currentValue);
          }}
          title={`Add keyframe for ${prop} at frame ${frame}`}
        >
          <Plus size={10} />
        </button>
      </div>

      <div
        className="tl-sublane-track cursor-pointer"
        onClick={onTrackClick}
        onDoubleClick={(e) => {
          if ((e.target as HTMLElement).closest('.tl-kf-node')) return;
          const rect = e.currentTarget.getBoundingClientRect();
          if (rect.width <= 0) return;
          const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
          const targetF = Math.round(ratio * Math.max(1, totalFrames - 1));
          onAddKeyframe(trackId, prop, targetF, currentValue);
        }}
        title="Click to scrub · Double-click to add keyframe"
      >
        <div className="tl-sublane-line pointer-events-none" />

        {keyframes.length > 1 && keyframes.slice(0, -1).map((kf, idx) => {
          const next = keyframes[idx + 1];
          const p1 = Math.max(0, Math.min(100, (kf.frame / Math.max(1, totalFrames - 1)) * 100));
          const p2 = Math.max(0, Math.min(100, (next.frame / Math.max(1, totalFrames - 1)) * 100));
          const span = Math.max(0, p2 - p1);
          const easeTag = (kf.easing ?? 'easeInOut') === 'easeInOut' ? 'io' : (kf.easing ?? 'easeInOut').slice(0, 3);
          return (
            <div
              key={`seg-${kf.id}-${next.id}`}
              className="pointer-events-none"
              style={{
                position: 'absolute',
                left: `${p1}%`,
                width: `${span}%`,
                top: '50%',
                height: 2,
                marginTop: -1,
                background: 'color-mix(in srgb, var(--accent) 45%, transparent)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {span > 6 && (
                <span style={{ fontSize: 8, opacity: 0.75, background: 'var(--card)', padding: '0 2px', borderRadius: 2 }}>
                  {easeTag}
                </span>
              )}
            </div>
          );
        })}

        {keyframes.map((kf) => {
          const pct = Math.max(0, Math.min(100, (kf.frame / Math.max(1, totalFrames - 1)) * 100));
          const isCurrent = Math.abs(kf.frame - frame) < 0.5;
          const isSelected =
            selectedKeyframe?.trackId === trackId &&
            selectedKeyframe?.property === prop &&
            selectedKeyframe?.keyframeId === kf.id;

          return (
            <div
              key={kf.id}
              className={`tl-kf-node ${isCurrent ? 'is-current' : ''} ${isSelected ? 'is-selected' : ''}`}
              style={{ left: `${pct}%` }}
              onPointerDown={onKfPointerDown(prop, kf)}
              onPointerMove={onKfPointerMove}
              onPointerUp={onKfPointerUp(prop, kf)}
              onPointerCancel={onKfPointerUp(prop, kf)}
              title={`Frame ${kf.frame} · Val: ${kf.value} · Ease: ${kf.easing || 'easeInOut'} · (Ctrl+C to copy, Ctrl+V to paste, Ctrl+D to duplicate, Del to delete)`}
            >
              <Diamond size={11} className="tl-kf-diamond" />
            </div>
          );
        })}
      </div>
    </div>
  );
}
