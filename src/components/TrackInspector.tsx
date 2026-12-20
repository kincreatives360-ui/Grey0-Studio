'use client';

import { useSceneStore } from '@/store/useSceneStore';
import {
  BLEND_MODES,
  BLEND_MODE_GROUPS,
  DEFAULT_MORPH_SPEC,
  DEFAULT_TRACK_DYNAMICS,
  trackWindow,
  type BlendMode,
  type MorphEasing,
} from '@/lib/tracks';
import { ControlRow } from './Controls';
import { selectTracksLosingWebglFidelity } from './PreviewStage';
import HeadingInspector from './HeadingInspector';
import CollapsibleSection from './CollapsibleSection';

// The active track's own properties — everything that is about the LAYER rather
// than about the motion template inside it. The template's own controls stay in
// the Scene block above; this block is what makes two layers read as a
// composition instead of two things drawn on top of each other.
export default function TrackInspector() {
  const tracks = useSceneStore((s) => s.tracks);
  const activeTrackId = useSceneStore((s) => s.activeTrackId);
  const patchTrack = useSceneStore((s) => s.patchTrack);
  const renameTrack = useSceneStore((s) => s.renameTrack);
  const removeTrack = useSceneStore((s) => s.removeTrack);
  const toggleTrackAsset = useSceneStore((s) => s.toggleTrackAsset);
  const addSideBySideTrack = useSceneStore((s) => s.addSideBySideTrack);
  const assets = useSceneStore((s) => s.assets);
  const duration = useSceneStore((s) => s.duration);
  const fps = useSceneStore((s) => s.fps);

  const losingWebglFidelityIds = selectTracksLosingWebglFidelity(tracks);
  const track = tracks.find((t) => t.id === activeTrackId);
  if (!track) return null;
  if (track.kind === 'text') {
    return <HeadingInspector track={track} />;
  }
  const totalFrames = Math.max(1, Math.round(duration * fps));
  const { inFrame, outFrame, length } = trackWindow(track, totalFrames);
  const patch = (p: Parameters<typeof patchTrack>[1]) => patchTrack(track.id, p);
  // Which assets this layer draws. An empty list means "all of them".
  const usesAll = track.assetIds.length === 0;
  const realAssets = assets.filter((asset) => asset.origin !== 'demo');
  const selectedRealCount = realAssets.filter((asset) => track.assetIds.includes(asset.id)).length;

  const losesFidelity = losingWebglFidelityIds.includes(track.id);

  return (
    <>
      {losesFidelity && (
        <div className="trk-fidelity-notice" role="note">
          <span className="trk-fidelity-badge">3D → 2D</span>
          <div className="trk-fidelity-text">
            <strong>3D effects simplify to 2D</strong> while multiple layers are active. Hide other layers to preview full 3D depth.
          </div>
        </div>
      )}

      <CollapsibleSection
        title="Layer"
        defaultOpen={tracks.length > 1}
        headerAction={
          <input
            className="badge trk-name"
            value={track.name}
            onChange={(e) => renameTrack(track.id, e.target.value)}
            aria-label="Layer name"
            onClick={(e) => e.stopPropagation()}
          />
        }
      >
        <ControlRow
          def={{ key: '_op', label: 'Opacity', type: 'slider', min: 0, max: 100, step: 1, default: 100 }}
          propertyKey="opacity"
          value={Math.round(track.opacity * 100)}
          onChange={(v) => patch({ opacity: Math.max(0, Math.min(100, Number(v))) / 100 })}
        />
        <ControlRow
          def={{
            key: '_blend',
            label: 'Blend',
            type: 'select',
            options: [...BLEND_MODES],
            optionGroups: BLEND_MODE_GROUPS,
            default: 'normal',
          }}
          value={track.blend}
          onChange={(v) => patch({ blend: v as BlendMode })}
        />
        <ControlRow
          def={{ key: '_ts', label: 'Speed', type: 'slider', min: 0.25, max: 4, step: 0.05, default: 1, noKeyframe: true }}
          value={track.timeScale}
          onChange={(v) => patch({ timeScale: Number(v) })}
        />
        {/* Phase slip: the same template twice at different offsets reads as an
            echo instead of a duplicate. */}
        <ControlRow
          def={{ key: '_off', label: 'Offset %', type: 'slider', min: 0, max: 100, step: 1, default: 0, noKeyframe: true }}
          value={track.offset}
          onChange={(v) => patch({ offset: Number(v) })}
        />
        {/* Fade in frames, capped at half the window by resolveTrackTime. */}
        <ControlRow
          def={{ key: '_fade', label: 'Fade (frames)', type: 'slider', min: 0, max: Math.max(1, Math.floor(length / 2)), step: 1, default: 0, noKeyframe: true }}
          value={Math.min(track.fade, Math.floor(length / 2))}
          onChange={(v) => patch({ fade: Number(v) })}
        />
        <div className="ctl-hint">
          Window {(inFrame / fps).toFixed(1)}s → {(outFrame / fps).toFixed(1)}s ({length} frames)
        </div>
        <button
          type="button"
          className="btn full"
          style={{ color: '#ef4444', marginTop: 4 }}
          onClick={() => removeTrack(track.id)}
        >
          Remove Layer
        </button>
      </CollapsibleSection>

      <div className="hairline" />

      <CollapsibleSection title="Layer transform" defaultOpen={track.kind === 'image'}>
        <ControlRow
          def={{ key: '_posX', label: 'Position X', type: 'slider', min: -800, max: 800, step: 1, default: 0, unit: 'px' }}
          propertyKey="transform.x"
          value={track.transform.x}
          onChange={(v) => patch({ transform: { ...track.transform, x: Number(v) } })}
        />
        <ControlRow
          def={{ key: '_posY', label: 'Position Y', type: 'slider', min: -800, max: 800, step: 1, default: 0, unit: 'px' }}
          propertyKey="transform.y"
          value={track.transform.y}
          onChange={(v) => patch({ transform: { ...track.transform, y: Number(v) } })}
        />
        <ControlRow
          def={{ key: '_sc', label: 'Scale', type: 'slider', min: 0.1, max: 3, step: 0.05, default: 1 }}
          propertyKey="transform.scale"
          value={track.transform.scale}
          onChange={(v) => patch({ transform: { ...track.transform, scale: Number(v) } })}
        />
        <ControlRow
          def={{ key: '_rot', label: 'Rotation', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°' }}
          propertyKey="transform.rotation"
          value={track.transform.rotation}
          onChange={(v) => patch({ transform: { ...track.transform, rotation: Number(v) } })}
        />
      </CollapsibleSection>

      <div className="hairline" />

      <CollapsibleSection
        title="Morph & Sequence"
        defaultOpen={Boolean(track.morphTo?.targetTrackId)}
        headerAction={
          track.kind !== 'adjustment' ? (
            <button
              type="button"
              className="badge"
              onClick={(e) => {
                e.stopPropagation();
                addSideBySideTrack(track.id);
              }}
              title="Add a side-by-side clip after this one and morph into it"
            >
              + Next Clip
            </button>
          ) : undefined
        }
      >
        <ControlRow
          def={{
            key: '_morphTarget',
            label: 'Morph To',
            type: 'select',
            options: [
              '',
              ...tracks
                .filter((t) => t.id !== track.id && t.kind !== 'text' && t.kind !== 'adjustment')
                .map((t) => t.id),
            ],
            optionLabels: Object.fromEntries([
              ['', 'None'],
              ...tracks
                .filter((t) => t.id !== track.id && t.kind !== 'text' && t.kind !== 'adjustment')
                .map((t) => [t.id, t.name]),
            ]),
            default: '',
          }}
          value={track.morphTo?.targetTrackId ?? ''}
          onChange={(v) => {
            const targetId = String(v);
            if (!targetId) {
              patch({ morphTo: undefined });
            } else {
              patch({
                morphTo: {
                  ...DEFAULT_MORPH_SPEC,
                  ...(track.morphTo ?? {}),
                  targetTrackId: targetId,
                },
              });
            }
          }}
        />
        {track.morphTo?.targetTrackId && (
          <>
            <ControlRow
              def={{ key: '_morphDur', label: 'Duration (f)', type: 'slider', min: 4, max: 90, step: 1, default: DEFAULT_MORPH_SPEC.durationFrames }}
              value={track.morphTo.durationFrames}
              onChange={(v) => patch({ morphTo: { ...track.morphTo!, durationFrames: Number(v) } })}
            />
            <ControlRow
              def={{ key: '_morphStag', label: 'Stagger', type: 'slider', min: 0, max: 0.7, step: 0.02, default: DEFAULT_MORPH_SPEC.stagger }}
              value={track.morphTo.stagger}
              onChange={(v) => patch({ morphTo: { ...track.morphTo!, stagger: Number(v) } })}
            />
            <ControlRow
              def={{ key: '_morphArc', label: 'Arc Lift', type: 'slider', min: -250, max: 250, step: 5, default: DEFAULT_MORPH_SPEC.arc, unit: 'px' }}
              value={track.morphTo.arc}
              onChange={(v) => patch({ morphTo: { ...track.morphTo!, arc: Number(v) } })}
            />
            <ControlRow
              def={{ key: '_morphEase', label: 'Curve', type: 'select', options: ['quint', 'cubic', 'expo', 'spring'], default: DEFAULT_MORPH_SPEC.easing }}
              value={track.morphTo.easing}
              onChange={(v) => patch({ morphTo: { ...track.morphTo!, easing: v as MorphEasing } })}
            />
          </>
        )}
      </CollapsibleSection>

      <div className="hairline" />

      <CollapsibleSection title="Dynamics & Wave" defaultOpen={false}>
        {(() => {
          const dyn = { ...DEFAULT_TRACK_DYNAMICS, ...(track.dynamics ?? {}) };
          const setDyn = (k: keyof typeof DEFAULT_TRACK_DYNAMICS, val: number) =>
            patch({ dynamics: { ...dyn, [k]: val } });
          return (
            <>
              <ControlRow def={{ key: '_dVelBend', label: 'Velocity Bend', type: 'slider', min: 0, max: 2, step: 0.05, default: 0 }} value={dyn.velocityBend} onChange={(v) => setDyn('velocityBend', Number(v))} />
              <ControlRow def={{ key: '_dWaveD', label: 'Wave Depth', type: 'slider', min: 0, max: 1.5, step: 0.05, default: 0 }} value={dyn.waveDepth} onChange={(v) => setDyn('waveDepth', Number(v))} />
              <ControlRow def={{ key: '_dWaveF', label: 'Wave Freq', type: 'slider', min: 0.2, max: 4, step: 0.1, default: 1.2 }} value={dyn.waveFreq} onChange={(v) => setDyn('waveFreq', Number(v))} />
              <ControlRow def={{ key: '_dWaveS', label: 'Wave Speed', type: 'slider', min: 0, max: 4, step: 0.1, default: 1.2 }} value={dyn.waveSpeed} onChange={(v) => setDyn('waveSpeed', Number(v))} />
              <ControlRow def={{ key: '_dDispY', label: 'Float Y', type: 'slider', min: 0, max: 120, step: 2, default: 0, unit: 'px' }} value={dyn.dispY} onChange={(v) => setDyn('dispY', Number(v))} />
              <ControlRow def={{ key: '_dDispZ', label: 'Float Z', type: 'slider', min: 0, max: 240, step: 4, default: 0, unit: 'px' }} value={dyn.dispZ} onChange={(v) => setDyn('dispZ', Number(v))} />
              <ControlRow def={{ key: '_dDispS', label: 'Float Speed', type: 'slider', min: 0, max: 4, step: 0.1, default: 1.2 }} value={dyn.dispSpeed} onChange={(v) => setDyn('dispSpeed', Number(v))} />
              <ControlRow def={{ key: '_dDispO', label: 'Float Stagger', type: 'slider', min: 0, max: 2, step: 0.05, default: 0.55 }} value={dyn.dispOffset} onChange={(v) => setDyn('dispOffset', Number(v))} />
              <ControlRow def={{ key: '_dOrbX', label: 'Orbit X', type: 'slider', min: -2, max: 2, step: 0.05, default: 0 }} value={dyn.orbitX} onChange={(v) => setDyn('orbitX', Number(v))} />
              <ControlRow def={{ key: '_dOrbY', label: 'Orbit Y', type: 'slider', min: -2, max: 2, step: 0.05, default: 0 }} value={dyn.orbitY} onChange={(v) => setDyn('orbitY', Number(v))} />
              <ControlRow def={{ key: '_dOrbZ', label: 'Orbit Z', type: 'slider', min: -2, max: 2, step: 0.05, default: 0 }} value={dyn.orbitZ} onChange={(v) => setDyn('orbitZ', Number(v))} />
            </>
          );
        })()}
      </CollapsibleSection>

      <div className="hairline" />

      <CollapsibleSection title="Layer transform" defaultOpen={false}>
        <ControlRow
          def={{ key: '_xy', label: 'Position', type: 'xypad', max: 400, default: { x: 0, y: 0 } }}
          value={{ x: track.transform.x, y: track.transform.y }}
          onChange={(v) => patch({ transform: { ...track.transform, x: v.x, y: v.y } })}
        />
        <ControlRow
          def={{ key: '_sc', label: 'Scale', type: 'slider', min: 0.1, max: 3, step: 0.05, default: 1 }}
          propertyKey="transform.scale"
          value={track.transform.scale}
          onChange={(v) => patch({ transform: { ...track.transform, scale: Number(v) } })}
        />
        <ControlRow
          def={{ key: '_rot', label: 'Rotation', type: 'slider', min: -180, max: 180, step: 1, default: 0 }}
          propertyKey="transform.rotation"
          value={track.transform.rotation}
          onChange={(v) => patch({ transform: { ...track.transform, rotation: Number(v) } })}
        />
      </CollapsibleSection>

      {realAssets.length > 0 && (
        <>
          <div className="hairline" />
          <CollapsibleSection
            title="Layer images"
            defaultOpen={false}
            headerAction={
              !usesAll ? (
                <button className="badge" onClick={(e) => { e.stopPropagation(); patch({ assetIds: [] }); }}>All</button>
              ) : undefined
            }
          >
            <div className="trk-assets">
              {realAssets.map((a, i) => {
                const on = usesAll || track.assetIds.includes(a.id);
                return (
                  <button
                    key={a.id}
                    className={`trk-asset ${on ? 'on' : ''}`}
                    onClick={() => toggleTrackAsset(track.id, a.id)}
                    title={a.name}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
            <div className="ctl-hint">
              {usesAll ? 'Using every added image.' : `${selectedRealCount} of ${realAssets.length} selected.`}
            </div>
          </CollapsibleSection>
        </>
      )}
    </>
  );
}
