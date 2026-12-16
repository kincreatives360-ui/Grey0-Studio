'use client';

import { useSceneStore } from '@/store/useSceneStore';
import { useStudioStore } from '@/store/useStudioStore';
import { useUIStore } from '@/store/useUIStore';
import { resolveCompositionTimeline } from '@/lib/studio';
import { PauseIcon, PlayIcon } from './EditorIcons';

function fmt(seconds: number) {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const remainder = Math.floor(safe % 60).toString().padStart(2, '0');
  return `${minutes}:${remainder}`;
}

export default function MobileTransport() {
  const isStudio = useUIStore((s) => s.nav === 'studio');
  const frame = useSceneStore((s) => s.frame);
  const fps = useSceneStore((s) => s.fps);
  const sceneDuration = useSceneStore((s) => s.duration);
  const playing = useSceneStore((s) => s.playing);
  const setPlaying = useSceneStore((s) => s.setPlaying);
  const setFrame = useSceneStore((s) => s.setFrame);
  const composition = useStudioStore((s) => s.composition);
  const playbackScope = useStudioStore((s) => s.playbackScope);

  const studioTimeline = isStudio && playbackScope === 'sequence'
    ? resolveCompositionTimeline({ ...composition, fps: fps || composition.fps })
    : null;
  const totalFrames = studioTimeline
    ? Math.max(1, studioTimeline.totalFrames)
    : Math.max(1, Math.round(sceneDuration * Math.max(1, fps)));
  const duration = studioTimeline ? totalFrames / Math.max(1, fps) : sceneDuration;
  const clampedFrame = Math.max(0, Math.min(totalFrames - 1, frame));

  return (
    <div className="mobile-transport" aria-label="Playback controls">
      <button
        className="mobile-play"
        onClick={() => setPlaying(!playing)}
        aria-label={playing ? 'Pause' : 'Play'}
      >
        {playing ? (
          <PauseIcon size={18} />
        ) : (
          <PlayIcon size={18} />
        )}
      </button>
      <span className="mobile-time">{fmt(clampedFrame / Math.max(1, fps))}</span>
      <input
        className="mobile-scrubber"
        type="range"
        min={0}
        max={totalFrames - 1}
        step={1}
        value={clampedFrame}
        aria-label="Timeline"
        onChange={(event) => {
          setPlaying(false);
          setFrame(Number(event.target.value));
        }}
      />
      <span className="mobile-time mobile-time-total">{fmt(duration)}</span>
    </div>
  );
}
