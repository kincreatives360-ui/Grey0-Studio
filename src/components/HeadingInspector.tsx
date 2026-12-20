'use client';

import { useSceneStore } from '@/store/useSceneStore';
import {
  BLEND_MODES,
  BLEND_MODE_GROUPS,
  DEFAULT_KINETIC_SETTINGS,
  TEXT_FONT_OPTIONS,
  TEXT_STYLE_OPTIONS,
  TEXT_ALIGN_OPTIONS,
  trackWindow,
  type BlendMode,
  type KineticSettings,
  type MotionTrack,
} from '@/lib/tracks';
import { ControlRow } from './Controls';
import KineticControlsSection from './KineticControlsSection';
import KeyframeToggleBtn from './KeyframeToggleBtn';
import { ColorPickerTrigger } from './color-picker';
import CollapsibleSection from './CollapsibleSection';

interface HeadingInspectorProps {
  track: MotionTrack;
}

export default function HeadingInspector({ track }: HeadingInspectorProps) {
  const tracks = useSceneStore((s) => s.tracks);
  const patchTrack = useSceneStore((s) => s.patchTrack);
  const renameTrack = useSceneStore((s) => s.renameTrack);
  const removeTrack = useSceneStore((s) => s.removeTrack);
  const reorderTracks = useSceneStore((s) => s.reorderTracks);
  const duration = useSceneStore((s) => s.duration);
  const fps = useSceneStore((s) => s.fps);

  const trackIndex = tracks.findIndex((t) => t.id === track.id);
  const totalFrames = Math.max(1, Math.round(duration * fps));
  const { inFrame, outFrame, length } = trackWindow(track, totalFrames);
  const patch = (p: Parameters<typeof patchTrack>[1]) => patchTrack(track.id, p);
  const kinetic = track.kinetic ?? DEFAULT_KINETIC_SETTINGS;
  const patchKinetic = (p: Partial<KineticSettings>) =>
    patch({ kinetic: { ...kinetic, ...p } });

  return (
    <>
      <CollapsibleSection
        title="Heading Layer"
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
        {/* Text content input */}
        <div className="ctl-row" style={{ alignItems: 'flex-start' }}>
          <label className="ctl-label" style={{ paddingTop: '6px' }}>Text</label>
          <div className="ctl-input">
            <textarea
              className="field"
              value={track.text ?? 'Heading'}
              onChange={(e) => patch({ text: e.target.value })}
              placeholder="Heading text... (Press Enter for new line)"
              rows={3}
              style={{ width: '100%', resize: 'vertical', minHeight: '64px', lineHeight: '1.4', fontFamily: 'inherit' }}
            />
          </div>
        </div>

        {/* 1. Layer (Back / Front buttons) */}
        <div className="ctl-row">
          <label className="ctl-label">Layer</label>
          <div className="ctl-input">
            <div className="segmented" style={{ width: '100%' }}>
              <button
                type="button"
                className={`seg ${trackIndex === 0 ? 'active' : ''}`}
                disabled={trackIndex < 0}
                onClick={() => trackIndex >= 0 && reorderTracks(trackIndex, 0)}
                title="Send to back"
              >
                Back
              </button>
              <button
                type="button"
                className={`seg ${trackIndex === tracks.length - 1 ? 'active' : ''}`}
                disabled={trackIndex < 0}
                onClick={() => trackIndex >= 0 && reorderTracks(trackIndex, tracks.length - 1)}
                title="Bring to front"
              >
                Front
              </button>
            </div>
          </div>
        </div>

        {/* 2. Size (slider) */}
        <ControlRow
          def={{
            key: '_size',
            label: 'Size',
            type: 'slider',
            min: 12,
            max: 200,
            step: 1,
            default: 48,
          }}
          propertyKey="fontSize"
          value={track.fontSize ?? 48}
          onChange={(v) => patch({ fontSize: Number(v) })}
        />

        {/* 3. Opacity (slider) */}
        <ControlRow
          def={{
            key: '_op',
            label: 'Opacity',
            type: 'slider',
            min: 0,
            max: 100,
            step: 1,
            default: 100,
          }}
          propertyKey="opacity"
          value={Math.round(track.opacity * 100)}
          onChange={(v) => patch({ opacity: Math.max(0, Math.min(100, Number(v))) / 100 })}
        />

        <CollapsibleSection title="Typography" defaultOpen={false}>
        {/* 4. Line Height (slider) */}
        <ControlRow
          def={{
            key: '_lineHeight',
            label: 'Line Height',
            type: 'slider',
            min: 80,
            max: 250,
            step: 1,
            default: 120,
          }}
          propertyKey="lineHeight"
          value={track.lineHeight ?? 120}
          onChange={(v) => patch({ lineHeight: Number(v) })}
        />

        {/* 4b. Tracking / Kerning (slider) */}
        <ControlRow
          def={{
            key: '_letterSpacing',
            label: 'Tracking',
            type: 'slider',
            min: -300,
            max: 300,
            step: 1,
            default: 0,
            unit: 'px',
          }}
          propertyKey="letterSpacing"
          value={track.letterSpacing ?? 0}
          onChange={(v) => patch({ letterSpacing: Number(v) })}
        />

        {/* 5. Text Color (hex input without #) */}
        <div className="ctl-row">
          <div className="flex items-center gap-1">
            <KeyframeToggleBtn property="color" currentValue={`#${(track.color || 'ffffff').replace(/^#/, '')}`} />
            <label className="ctl-label">Text Color</label>
          </div>
          <div className="ctl-input">
            <div className="color">
              <ColorPickerTrigger
                value={`#${(track.color || 'ffffff').replace(/^#/, '')}`}
                onChangeSolid={(hex) => patch({ color: hex.replace(/^#/, '') })}
              />
              <input
                className="field"
                type="text"
                aria-label="Heading color hex"
                value={(track.color ?? 'ffffff').replace(/^#/, '')}
                onChange={(e) => patch({ color: e.target.value.replace(/^#/, '') })}
              />
            </div>
          </div>
        </div>

        {/* 6. Font (select) */}
        <ControlRow
          def={{
            key: '_font',
            label: 'Font',
            type: 'select',
            options: [...TEXT_FONT_OPTIONS],
            default: 'Inter',
          }}
          value={track.font ?? 'Inter'}
          onChange={(v) => patch({ font: String(v) })}
        />

        {/* 7. Style (select) */}
        <ControlRow
          def={{
            key: '_style',
            label: 'Style',
            type: 'select',
            options: [...TEXT_STYLE_OPTIONS],
            default: 'Bold',
          }}
          value={track.style ?? 'Bold'}
          onChange={(v) => patch({ style: v as (typeof TEXT_STYLE_OPTIONS)[number] })}
        />

        {/* 8. Blend Mode (select) */}
        <ControlRow
          def={{
            key: '_blend',
            label: 'Blend Mode',
            type: 'select',
            options: [...BLEND_MODES],
            optionGroups: BLEND_MODE_GROUPS,
            default: 'normal',
          }}
          value={track.blend}
          onChange={(v) => patch({ blend: v as BlendMode })}
        />

        {/* 9. Alignment (pills) */}
        <ControlRow
          def={{
            key: '_align',
            label: 'Alignment',
            type: 'pills',
            options: [...TEXT_ALIGN_OPTIONS],
            default: 'center',
          }}
          value={track.align ?? 'center'}
          onChange={(v) => patch({ align: v as (typeof TEXT_ALIGN_OPTIONS)[number] })}
        />
        </CollapsibleSection>
      </CollapsibleSection>

      <div className="hairline" />

      {/* Kinetic Text Animation */}
      <CollapsibleSection title="Kinetic Text" defaultOpen={false}>
        {/* Mode */}
        <KineticControlsSection kinetic={kinetic} onChange={patchKinetic} />
      </CollapsibleSection>

      <div className="hairline" />

      {/* Layer transform */}
      <CollapsibleSection title="Layer transform" defaultOpen={false}>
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

      <div className="hairline" />

      {/* Timing / Window */}
      <CollapsibleSection title="Timing" defaultOpen={false}>
        <ControlRow
          def={{
            key: '_fade',
            label: 'Fade (frames)',
            type: 'slider',
            min: 0,
            max: Math.max(1, Math.floor(length / 2)),
            step: 1,
            default: 0,
            noKeyframe: true,
          }}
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
          Remove Heading Layer
        </button>
      </CollapsibleSection>
    </>
  );
}
