'use client';

import { Camera, Eye, EyeOff, Lock, Plus, Unlock } from 'lucide-react';
import type { StudioShot } from '@/lib/studio';
import { useStudioStore } from '@/store/useStudioStore';

interface Props {
  shot: StudioShot | undefined;
  totalFrames: number;
  currentFrame: number;
  onSeek: (frame: number) => void;
}

export function StudioTimelineLanes({ shot, totalFrames, currentFrame, onSeek }: Props) {
  const selectedLayerId = useStudioStore((s) => s.selectedLayerId);
  const selectLayer = useStudioStore((s) => s.selectLayer);
  const updateLayer = useStudioStore((s) => s.updateLayer);
  const addLayer = useStudioStore((s) => s.addLayer);
  const removeShotCameraKeyframe = useStudioStore((s) => s.removeShotCameraKeyframe);
  const removeLayerKeyframe = useStudioStore((s) => s.removeLayerKeyframe);

  if (!shot) return null;

  const safeTotal = Math.max(1, totalFrames);
  const camFrames = Array.from(
    new Set(Object.values(shot.cameraKeyframes ?? {}).flatMap((list) => list.map((k) => k.frame)))
  ).sort((a, b) => a - b);

  if (shot.layers.length === 0 && camFrames.length === 0) {
    return (
      <div className="tl-empty-keyframes">
        <span>No objects in this shot yet — add a Card Array, Media, Text, or Shape.</span>
        <button
          type="button"
          className="fullwidth-tl-empty-add-btn"
          onClick={() => addLayer('card-array')}
        >
          <Plus size={13} />
          <span>Add Card Layer</span>
        </button>
      </div>
    );
  }

  return (
    <div className="st-tl-lanes">
      {/* Camera Keyframe Lane */}
      <div
        className={`st-tl-lane ${selectedLayerId === null ? 'is-active' : ''}`}
        onClick={() => selectLayer(null)}
      >
        <div className="st-tl-lane-head">
          <span className="st-tl-lane-ico" aria-hidden="true">
            <Camera size={12} />
          </span>
          <span className="st-tl-lane-name">Camera ({shot.name})</span>
        </div>
        <div className="st-tl-lane-axis">
          <div className="st-tl-cam-bar" />
          {camFrames.map((f) => {
            const pct = Math.max(0, Math.min(100, (f / safeTotal) * 100));
            const isAtPlayhead = Math.round(currentFrame) === Math.round(f);
            return (
              <button
                key={`cam-${f}`}
                type="button"
                className={`st-tl-kf ${isAtPlayhead ? 'is-current' : ''}`}
                style={{ left: `${pct}%` }}
                title={`Camera keyframe @ frame ${f} (Alt+click to delete)`}
                onClick={(e) => {
                  e.stopPropagation();
                  if (e.altKey) {
                    for (const [prop, list] of Object.entries(shot.cameraKeyframes ?? {})) {
                      for (const kf of list) {
                        if (Math.round(kf.frame) === Math.round(f)) {
                          removeShotCameraKeyframe(shot.id, prop, kf.id);
                        }
                      }
                    }
                  } else {
                    onSeek(f);
                  }
                }}
              />
            );
          })}
        </div>
      </div>

      {/* Studio Object / Layer Lanes */}
      {[...shot.layers].reverse().map((layer) => {
        const isSelected = layer.id === selectedLayerId;
        const inF = Math.max(0, layer.inFrame ?? 0);
        const outF = Math.min(safeTotal, layer.outFrame ?? safeTotal);
        const leftPct = Math.max(0, Math.min(100, (inF / safeTotal) * 100));
        const widthPct = Math.max(1.5, Math.min(100 - leftPct, ((outF - inF) / safeTotal) * 100));

        const kfFrames = Array.from(
          new Set(Object.values(layer.keyframes ?? {}).flatMap((list) => list.map((k) => k.frame)))
        ).sort((a, b) => a - b);

        return (
          <div
            key={layer.id}
            className={`st-tl-lane ${isSelected ? 'is-active' : ''} ${!layer.visible ? 'is-hidden' : ''}`}
            onClick={() => selectLayer(layer.id)}
          >
            <div className="st-tl-lane-head">
              <button
                type="button"
                className="st-tree-act"
                title={layer.visible ? 'Hide layer' : 'Show layer'}
                aria-label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  updateLayer(layer.id, { visible: !layer.visible });
                }}
              >
                {layer.visible ? <Eye size={11} /> : <EyeOff size={11} />}
              </button>
              <button
                type="button"
                className="st-tree-act"
                title={layer.locked ? 'Unlock layer' : 'Lock layer'}
                aria-label={layer.locked ? `Unlock ${layer.name}` : `Lock ${layer.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  updateLayer(layer.id, { locked: !layer.locked });
                }}
              >
                {layer.locked ? <Lock size={10} /> : <Unlock size={10} />}
              </button>
              <span className="st-tl-lane-name">{layer.name}</span>
              <span className="st-tl-lane-kind">{layer.kind === 'card-array' ? '3D' : layer.kind}</span>
            </div>

            <div className="st-tl-lane-axis">
              <div
                className={`st-tl-layer-bar ${isSelected ? 'is-selected' : ''}`}
                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                title={`${layer.name}: ${inF}f – ${outF}f`}
              />
              {kfFrames.map((f) => {
                const pct = Math.max(0, Math.min(100, (f / safeTotal) * 100));
                const isAtPlayhead = Math.round(currentFrame) === Math.round(f);
                return (
                  <button
                    key={`${layer.id}-kf-${f}`}
                    type="button"
                    className={`st-tl-kf ${isAtPlayhead ? 'is-current' : ''}`}
                    style={{ left: `${pct}%` }}
                    title={`${layer.name} keyframe @ frame ${f} (Alt+click to delete)`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (e.altKey) {
                        for (const [prop, list] of Object.entries(layer.keyframes ?? {})) {
                          for (const kf of list) {
                            if (Math.round(kf.frame) === Math.round(f)) {
                              removeLayerKeyframe(layer.id, prop, kf.id);
                            }
                          }
                        }
                      } else {
                        onSeek(f);
                      }
                    }}
                  />
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
