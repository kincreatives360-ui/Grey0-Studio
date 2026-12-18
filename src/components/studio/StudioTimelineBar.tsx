'use client';

import { useState } from 'react';
import { Play, Pause, SkipBack, Diamond, Activity, List } from 'lucide-react';
import {
  resolveCompositionTimeline,
  STUDIO_KEYFRAME_PROPS,
  type StudioKeyframeProp,
} from '@/lib/studio';
import { useStudioStore } from '@/store/useStudioStore';
import AppDropdown from '@/components/AppDropdown';
import StudioCurveEditor from './StudioCurveEditor';

interface StudioTimelineBarProps {
  frame: number;
  playing: boolean;
  onTogglePlay: () => void;
  onScrub: (frame: number) => void;
}

export default function StudioTimelineBar({
  frame,
  playing,
  onTogglePlay,
  onScrub,
}: StudioTimelineBarProps) {
  const composition = useStudioStore((s) => s.composition);
  const selectedLayerId = useStudioStore((s) => s.selectedLayerId);
  const playbackScope = useStudioStore((s) => s.playbackScope);
  const setPlaybackScope = useStudioStore((s) => s.setPlaybackScope);
  const selectLayer = useStudioStore((s) => s.selectLayer);
  const setLayerKeyframe = useStudioStore((s) => s.setLayerKeyframe);
  const updateLayerKeyframeCurve = useStudioStore((s) => s.updateLayerKeyframeCurve);

  const [tlView, setTlView] = useState<'dope' | 'curve'>('dope');
  const [kfProp, setKfProp] = useState<StudioKeyframeProp>('x');
  const [selectedKfId, setSelectedKfId] = useState<string | null>(null);

  const shot = composition.shots.find((s) => s.id === composition.activeShotId) ?? composition.shots[0];
  const fps = Math.max(1, composition.fps);
  const seqTimeline = resolveCompositionTimeline(composition);

  const totalFrames =
    playbackScope === 'sequence'
      ? seqTimeline.totalFrames
      : Math.max(1, Math.round((shot?.durationSec ?? 6) * fps));
  const totalSec = totalFrames / fps;
  const clampedFrame = Math.floor(((frame % totalFrames) + totalFrames) % totalFrames);
  const curSec = clampedFrame / fps;

  const selectedLayer = shot?.layers.find((l) => l.id === selectedLayerId) ?? null;
  const activePropKfs = selectedLayer?.keyframes?.[kfProp] ?? [];
  const selectedKf =
    activePropKfs.find((k) => k.id === selectedKfId) ?? activePropKfs[0] ?? null;

  const handleAddKeyframe = () => {
    if (!selectedLayer) return;
    const val = Number(selectedLayer.transform[kfProp] ?? 0);
    setLayerKeyframe(selectedLayer.id, kfProp, clampedFrame, val);
  };

  // In sequence scope, show all shots' layers with their local frame positions
  const getLayersForTimeline = () => {
    if (playbackScope === 'sequence') {
      const layers: Array<{ layer: typeof selectedLayer; shotId: string; shotName: string; offset: number }> = [];
      for (const seg of seqTimeline.segments) {
        if (seg.kind === 'shot' && seg.shotId) {
          const s = composition.shots.find((sh) => sh.id === seg.shotId);
          if (s) {
            for (const layer of s.layers) {
              layers.push({ layer, shotId: s.id, shotName: s.name, offset: seg.startFrame });
            }
          }
        }
      }
      return layers;
    }
    // Shot scope - only active shot's layers
    if (shot) {
      return shot.layers.map((layer) => ({ layer, shotId: shot.id, shotName: shot.name, offset: 0 }));
    }
    return [];
  };

  const timelineLayers = getLayersForTimeline();

  return (
    <footer className="st-timeline" aria-label="Shot Timeline">
      <div className="st-tl-transport">
        <button
          type="button"
          className="st-icon-btn"
          onClick={() => onScrub(0)}
          title="Rewind to start"
          aria-label="Rewind"
        >
          <SkipBack size={13} />
        </button>
        <button
          type="button"
          className="st-play-btn"
          onClick={onTogglePlay}
          aria-label={playing ? 'Pause' : 'Play'}
        >
          {playing ? <Pause size={13} /> : <Play size={13} />}
        </button>
        <span className="st-timecode">
          {curSec.toFixed(2)}s / {totalSec.toFixed(1)}s
        </span>

        <div className="st-seg-group" role="group" aria-label="Playback scope">
          <button
            type="button"
            className={playbackScope === 'shot' ? 'is-active' : ''}
            style={{ width: 'auto', padding: '0 8px', fontSize: 10.5 }}
            onClick={() => setPlaybackScope('shot')}
            title="Play active Shot only"
          >
            Shot
          </button>
          <button
            type="button"
            className={playbackScope === 'sequence' ? 'is-active' : ''}
            style={{ width: 'auto', padding: '0 8px', fontSize: 10.5 }}
            onClick={() => setPlaybackScope('sequence')}
            title="Play full multi-shot Sequence with live Morph transitions"
          >
            Sequence
          </button>
        </div>

        <input
          type="range"
          className="st-scrubber"
          aria-label="Timeline playhead"
          min={0}
          max={Math.max(1, totalFrames - 1)}
          step={1}
          value={clampedFrame}
          onChange={(e) => onScrub(Number(e.target.value))}
        />

        {selectedLayer && (
          <div className="st-tl-kf-tools">
            <AppDropdown
              compact
              align="right"
              ariaLabel="Keyframe property"
              value={kfProp}
              options={STUDIO_KEYFRAME_PROPS.map((p) => ({ value: p.key, label: p.label }))}
              onChange={(val) => setKfProp(val as StudioKeyframeProp)}
            />
            <button
              type="button"
              className="st-action-btn"
              onClick={handleAddKeyframe}
              title={`Add keyframe for ${kfProp} at frame ${clampedFrame}`}
            >
              <Diamond size={11} />
              <span>Key</span>
            </button>
          </div>
        )}

        <div className="st-seg-group" role="group" aria-label="Timeline view">
          <button
            type="button"
            className={tlView === 'dope' ? 'is-active' : ''}
            onClick={() => setTlView('dope')}
            title="Dope Sheet"
          >
            <List size={12} />
          </button>
          <button
            type="button"
            className={tlView === 'curve' ? 'is-active' : ''}
            onClick={() => setTlView('curve')}
            title="Bezier Curve Editor"
          >
            <Activity size={12} />
          </button>
        </div>
      </div>

      {playbackScope === 'sequence' && seqTimeline.segments.length > 1 && (
        <div className="st-seq-bar">
          {seqTimeline.segments.map((seg) => {
            const pct = ((seg.endFrame - seg.startFrame) / seqTimeline.totalFrames) * 100;
            return (
              <div
                key={seg.id}
                className={`st-seq-seg is-${seg.kind}`}
                style={{ width: `${pct}%` }}
                title={`${seg.label} (${((seg.endFrame - seg.startFrame) / fps).toFixed(1)}s)`}
              >
                <span>{seg.label}</span>
              </div>
            );
          })}
        </div>
      )}

      {tlView === 'curve' ? (
        <StudioCurveEditor
          keyframe={selectedKf}
          onChangeCurve={(easing, bezier) => {
            if (selectedLayer && selectedKf) {
              updateLayerKeyframeCurve(selectedLayer.id, kfProp, selectedKf.id, easing, bezier);
            }
          }}
        />
      ) : (
        timelineLayers.length > 0 && (
          <div className="st-tl-lanes">
            {timelineLayers.map(({ layer, shotId, shotName, offset }) => {
              const allKfs = Object.entries(layer.keyframes ?? {}).flatMap(([prop, list]) =>
                (list ?? []).map((k) => ({ ...k, prop: prop as StudioKeyframeProp })),
              );
              return (
                <div
                  key={`${shotId}-${layer.id}`}
                  className={`st-tl-lane ${selectedLayerId === layer.id ? 'is-selected' : ''}`}
                  onClick={() => selectLayer(layer.id, null)}
                >
                  <span className="st-tl-lane-name">
                    {playbackScope === 'sequence' && shotName !== composition.shots[0]?.name ? `${shotName} › ` : ''}
                    {layer.name}
                  </span>
                  <div className="st-tl-lane-track">
                    <span className="st-tl-lane-bar" />
                    {allKfs.map((kf) => {
                      const globalFrame = kf.frame + offset;
                      const leftPct = (globalFrame / Math.max(1, totalFrames - 1)) * 100;
                      return (
                        <button
                          key={`${shotId}-${kf.id}`}
                          type="button"
                          className={`st-kf-diamond ${selectedKfId === kf.id ? 'is-active' : ''}`}
                          style={{ left: `${leftPct}%` }}
                          title={`${shotName} › ${layer.name} › ${kf.prop} @ frame ${kf.frame} (global ${globalFrame}) = ${kf.value}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            selectLayer(layer.id, null);
                            setKfProp(kf.prop);
                            setSelectedKfId(kf.id);
                            onScrub(globalFrame);
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}
    </footer>
  );
}
