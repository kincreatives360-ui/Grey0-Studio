'use client';

import type { RefObject } from 'react';
import { ChevronLeft, ChevronRight, ChevronUp, Columns2, GitBranch, LayoutGrid, SkipBack } from 'lucide-react';
import { useUIStore } from '@/store/useUIStore';
import { useStudioStore } from '@/store/useStudioStore';
import AudioWaveform from '../AudioWaveform';
import { ExportIcon, PauseIcon, PlayIcon } from '../EditorIcons';
import StudioShotBar from '../studio/StudioShotBar';

interface CompactTimelineProps {
  shellRef: RefObject<HTMLDivElement | null>;
  scrubberRef: RefObject<HTMLDivElement | null>;
  keyframeNotification: string | null;
  totalKeyframesCount: number;
  playing: boolean;
  frame: number;
  totalFrames: number;
  duration: number;
  curTime: number;
  progress: number;
  audioUrl: string | null;
  beats: number[];
  showExport: boolean;
  extra?: React.ReactNode;
  onJumpKeyframe: (dir: 'prev' | 'next') => void;
  onExpand: () => void;
  onRewind: () => void;
  onTogglePlay: () => void;
  onScrub: (frame: number) => void;
  onBeatsDetected: (beats: number[]) => void;
  onOpenExport: () => void;
  exportModal?: React.ReactNode;
}

export function CompactTimeline({
  shellRef,
  scrubberRef,
  keyframeNotification,
  totalKeyframesCount,
  playing,
  frame,
  totalFrames,
  duration,
  curTime,
  progress,
  audioUrl,
  beats,
  showExport,
  extra,
  onJumpKeyframe,
  onExpand,
  onRewind,
  onTogglePlay,
  onScrub,
  onBeatsDetected,
  onOpenExport,
  exportModal,
}: CompactTimelineProps) {
  const isStudio = useUIStore((s) => s.nav === 'studio');
  const studioViewMode = useStudioStore((s) => s.viewMode);
  const setStudioViewMode = useStudioStore((s) => s.setViewMode);

  return (
    <div className="compact-timeline-container" ref={shellRef}>
      {keyframeNotification && (
        <div className="tl-toast-notification" role="status" aria-live="polite">
          <div className="tl-toast-dot" />
          <span>{keyframeNotification}</span>
        </div>
      )}

      <div className="compact-tl-pill-row" style={{ position: 'relative' }}>
        {isStudio && (
          <div
            className="workspace-studio-views"
            role="group"
            aria-label="Studio view mode"
            style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }}
          >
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
        <div className="compact-tl-pill-group">
          <button
            type="button"
            className="compact-tl-mini-btn"
            onClick={() => onJumpKeyframe('prev')}
            title="Jump to previous keyframe (J)"
          >
            <ChevronLeft size={12} />
          </button>

          <button
            type="button"
            className="compact-tl-pill-btn"
            onClick={onExpand}
            title="Expand to Full Keyframes Timeline (Tab)"
          >
            <span>Keyframes</span>
            {totalKeyframesCount > 0 && (
              <span className="compact-tl-count-badge">◆ {totalKeyframesCount}</span>
            )}
            <ChevronUp size={12} />
          </button>

          <button
            type="button"
            className="compact-tl-mini-btn"
            onClick={() => onJumpKeyframe('next')}
            title="Jump to next keyframe (K)"
          >
            <ChevronRight size={12} />
          </button>
        </div>

        {isStudio && (
          <div style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', zIndex: 30 }}>
            <StudioShotBar />
          </div>
        )}
      </div>

      <div className="compact-tl-row">
        <button
          type="button"
          className="tl-rewind-btn"
          onClick={onRewind}
          title="Jump to Start (Frame 0 / Home)"
        >
          <SkipBack size={13} />
        </button>

        <button
          type="button"
          className="play-btn compact-play-btn"
          onClick={onTogglePlay}
          title={playing ? 'Pause (Space)' : 'Play (Space)'}
        >
          {playing ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
        </button>

        <div className="scrubber compact-scrubber" ref={scrubberRef}>
          <div className="tl-trackbar" />
          <div className="tl-played-progress" style={{ width: `${progress}%` }} />
          <AudioWaveform
            audioUrl={audioUrl}
            progress={progress}
            duration={duration}
            onBeatsDetected={onBeatsDetected}
          />
          {beats.length > 0 && (
            <div className="tl-beats-overlay pointer-events-none">
              {beats.map((b, i) => (
                <span
                  key={i}
                  className="tl-beat-tick"
                  style={{ left: `${(b / duration) * 100}%` }}
                  title={`Beat: ${b.toFixed(2)}s`}
                />
              ))}
            </div>
          )}
          <div className="playhead" style={{ left: `${progress}%` }}>
            <span className="playhead-chip">{curTime.toFixed(1)}s</span>
          </div>
          <input
            type="range"
            aria-label="Timeline playhead"
            min={0}
            max={totalFrames - 1}
            step={1}
            value={frame}
            onChange={(e) => onScrub(Number(e.target.value))}
          />
        </div>

        <span className="time-readout font-mono text-xs compact-time-readout">
          <b>{curTime.toFixed(1)}s</b>
          <span className="compact-time-total"> / {duration.toFixed(1)}s</span>
          <span className="compact-time-frame opacity-50 text-[10px] ml-1.5 font-sans">(F{frame})</span>
        </span>

        {extra}

        {showExport && (
          <button
            type="button"
            className="export-btn compact-export-btn"
            onClick={onOpenExport}
            title="Export scene"
          >
            <ExportIcon size={13} />
            <span className="hidden sm:inline ml-1 text-xs">Export</span>
          </button>
        )}

        {exportModal}
      </div>
    </div>
  );
}
