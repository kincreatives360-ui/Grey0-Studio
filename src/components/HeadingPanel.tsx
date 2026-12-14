'use client';

import { Plus, Trash2, Copy, Eye, EyeOff } from 'lucide-react';
import { useSceneStore } from '@/store/useSceneStore';
import {
  BLEND_MODES,
  BLEND_MODE_GROUPS,
  DEFAULT_KINETIC_SETTINGS,
  TEXT_FONT_OPTIONS,
  TEXT_STYLE_OPTIONS,
  TEXT_ALIGN_OPTIONS,
  type BlendMode,
  type KineticSettings,
  type MotionTrack,
} from '@/lib/tracks';
import { ControlRow } from './Controls';
import KineticControlsSection from './KineticControlsSection';
import CollapsibleSection from './CollapsibleSection';

export default function HeadingPanel() {
  const tracks = useSceneStore((s) => s.tracks);
  const activeTrackId = useSceneStore((s) => s.activeTrackId);
  const setActiveTrack = useSceneStore((s) => s.setActiveTrack);
  const setSelectedCardId = useSceneStore((s) => s.setSelectedCardId);
  const patchTrack = useSceneStore((s) => s.patchTrack);
  const removeTrack = useSceneStore((s) => s.removeTrack);
  const duplicateTrack = useSceneStore((s) => s.duplicateTrack);
  const addHeadingTrack = useSceneStore((s) => s.addHeadingTrack);
  const reorderTracks = useSceneStore((s) => s.reorderTracks);

  const textTracks = tracks.filter((t) => t.kind === 'text');
  const activeIsText = tracks.some((t) => t.id === activeTrackId && t.kind === 'text');
  const currentTrack = (activeIsText
    ? tracks.find((t) => t.id === activeTrackId)
    : textTracks[0]) as MotionTrack | undefined;

  const visibleCount = textTracks.filter((t) => t.visible !== false).length;
  const isEnabled = Boolean(currentTrack && currentTrack.visible !== false);
  const trackIndex = currentTrack ? tracks.findIndex((t) => t.id === currentTrack.id) : -1;

  const patch = (p: Partial<MotionTrack>) => {
    if (!currentTrack) return;
    patchTrack(currentTrack.id, p);
  };

  const kinetic = currentTrack?.kinetic ?? DEFAULT_KINETIC_SETTINGS;
  const patchKinetic = (p: Partial<KineticSettings>) => {
    if (!currentTrack) return;
    patch({ kinetic: { ...kinetic, ...p } });
  };

  const handleAddNewHeading = () => {
    addHeadingTrack();
  };

  return (
    <CollapsibleSection
      title="Heading"
      defaultOpen={false}
      badge={
        textTracks.length > 0 ? (
          <span className="badge active">
            {textTracks.length === 1
              ? (isEnabled ? 'On' : 'Off')
              : `${visibleCount}/${textTracks.length} On`}
          </span>
        ) : undefined
      }
    >
            {/* If no heading tracks at all */}
            {textTracks.length === 0 ? (
              <div style={{ padding: '10px 4px', textAlign: 'center' }}>
                <p style={{ fontSize: 11, color: 'var(--muted, #888)', marginBottom: 8 }}>
                  No heading layers in this project.
                </p>
                <button
                  type="button"
                  className="btn solid"
                  style={{ fontSize: 11, padding: '5px 12px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  onClick={handleAddNewHeading}
                >
                  <Plus size={13} />
                  <span>Add Heading</span>
                </button>
              </div>
            ) : (
              <>
                {/* Heading layers selector / manager */}
                <div style={{ marginBottom: 10, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div className="flex items-center justify-between" style={{ marginBottom: 2 }}>
                    <span className="ctl-label" style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      Heading Layers ({textTracks.length})
                    </span>
                    <button
                      type="button"
                      className="btn-sec"
                      style={{ fontSize: 10, padding: '1px 6px', display: 'inline-flex', alignItems: 'center', gap: 2 }}
                      onClick={handleAddNewHeading}
                    >
                      <Plus size={10} />
                      <span>New</span>
                    </button>
                  </div>

                  {/* List of heading layers */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    {textTracks.map((t, idx) => {
                      const isSelected = currentTrack?.id === t.id;
                      const isTrackVisible = t.visible !== false;
                      const displayName = t.text ? `"${t.text.slice(0, 16)}${t.text.length > 16 ? '…' : ''}"` : (t.name || `Heading ${idx + 1}`);

                      return (
                        <div
                          key={t.id}
                          className={`flex items-center justify-between p-1 rounded transition-colors ${
                            isSelected
                              ? 'bg-[var(--surface-active,#2a2a2a)] border border-[var(--accent,#00e5ff)]'
                              : 'bg-[var(--surface-dim,#1c1c1c)] hover:bg-[var(--surface-hover,#242424)] border border-transparent'
                          }`}
                          style={{ cursor: 'pointer', padding: '3px 6px', borderRadius: 4 }}
                          onClick={() => { setActiveTrack(t.id); setSelectedCardId(`text_${t.id}`); }}
                        >
                          <div className="flex items-center gap-2 overflow-hidden" style={{ flex: 1 }}>
                            <span
                              style={{
                                fontSize: 9,
                                fontWeight: 600,
                                opacity: 0.6,
                                minWidth: 14,
                              }}
                            >
                              #{idx + 1}
                            </span>
                            <span
                              className="truncate"
                              style={{
                                fontSize: 11,
                                fontWeight: isSelected ? 600 : 400,
                                color: isTrackVisible ? 'inherit' : 'var(--muted, #777)',
                                textDecoration: isTrackVisible ? 'none' : 'line-through',
                              }}
                            >
                              {displayName}
                            </span>
                          </div>

                          <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                            {/* Toggle visibility */}
                            <button
                              type="button"
                              className="btn-icon"
                              style={{
                                padding: 3,
                                background: 'transparent',
                                border: 'none',
                                cursor: 'pointer',
                                opacity: isTrackVisible ? 0.85 : 0.35,
                              }}
                              onClick={() => patchTrack(t.id, { visible: !isTrackVisible })}
                              title={isTrackVisible ? 'Hide heading' : 'Show heading'}
                            >
                              {isTrackVisible ? <Eye size={12} /> : <EyeOff size={12} />}
                            </button>

                            {/* Duplicate */}
                            <button
                              type="button"
                              className="btn-icon"
                              style={{ padding: 3, background: 'transparent', border: 'none', cursor: 'pointer', opacity: 0.7 }}
                              onClick={() => duplicateTrack(t.id)}
                              title="Duplicate heading"
                            >
                              <Copy size={11} />
                            </button>

                            {/* Delete (allowed if more than 1 total track in scene) */}
                            {tracks.length > 1 && (
                              <button
                                type="button"
                                className="btn-icon text-red-400 hover:text-red-300"
                                style={{ padding: 3, background: 'transparent', border: 'none', cursor: 'pointer', opacity: 0.7 }}
                                onClick={() => removeTrack(t.id)}
                                title="Delete heading"
                              >
                                <Trash2 size={11} />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {currentTrack && (
                  <>
                    <div className="hairline" style={{ marginTop: 6, marginBottom: 8 }} />

                    {/* Active Heading Controls */}
                    {/* 1. Visible toggle */}
                    <ControlRow
                      def={{
                        key: '_enabled',
                        label: 'Visibility',
                        type: 'toggle',
                        options: ['on', 'off'],
                        default: 'on',
                      }}
                      value={currentTrack.visible !== false ? 'on' : 'off'}
                      onChange={(v) => patchTrack(currentTrack.id, { visible: v === 'on' })}
                    />

                    {/* 2. Text input */}
                    <div className="ctl-row" style={{ alignItems: 'flex-start' }}>
                      <label className="ctl-label" style={{ paddingTop: '6px' }}>Text</label>
                      <div className="ctl-input">
                        <textarea
                          className="field"
                          value={currentTrack.text ?? 'Heading'}
                          onChange={(e) => patch({ text: e.target.value })}
                          placeholder="Heading text... (Press Enter for new line)"
                          rows={3}
                          style={{ width: '100%', resize: 'vertical', minHeight: '64px', lineHeight: '1.4', fontFamily: 'inherit' }}
                        />
                      </div>
                    </div>

                    {/* 3. Layer stacking */}
                    {trackIndex >= 0 && (
                      <div className="ctl-row">
                        <label className="ctl-label">Stacking</label>
                        <div className="ctl-input">
                          <div className="segmented" style={{ width: '100%' }}>
                            <button
                              type="button"
                              className={`seg ${trackIndex === 0 ? 'active' : ''}`}
                              onClick={() => reorderTracks(trackIndex, 0)}
                              title="Send to back"
                            >
                              Back
                            </button>
                            {trackIndex > 0 && (
                              <button
                                type="button"
                                className="seg"
                                onClick={() => reorderTracks(trackIndex, trackIndex - 1)}
                                title="Move backward"
                              >
                                Down
                              </button>
                            )}
                            {trackIndex < tracks.length - 1 && (
                              <button
                                type="button"
                                className="seg"
                                onClick={() => reorderTracks(trackIndex, trackIndex + 1)}
                                title="Move forward"
                              >
                                Up
                              </button>
                            )}
                            <button
                              type="button"
                              className={`seg ${trackIndex === tracks.length - 1 ? 'active' : ''}`}
                              onClick={() => reorderTracks(trackIndex, tracks.length - 1)}
                              title="Bring to front"
                            >
                              Front
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 4. Font Family */}
                    <ControlRow
                      def={{
                        key: '_font',
                        label: 'Font',
                        type: 'select',
                        options: [...TEXT_FONT_OPTIONS],
                        default: 'Inter',
                      }}
                      value={currentTrack.font ?? 'Inter'}
                      onChange={(v) => patch({ font: String(v) })}
                    />

                    {/* 5. Style */}
                    <ControlRow
                      def={{
                        key: '_style',
                        label: 'Style',
                        type: 'select',
                        options: [...TEXT_STYLE_OPTIONS],
                        default: 'Bold',
                      }}
                      value={currentTrack.style ?? 'Bold'}
                      onChange={(v) => patch({ style: v as (typeof TEXT_STYLE_OPTIONS)[number] })}
                    />

                    {/* 6. Font Size */}
                    <ControlRow
                      def={{
                        key: '_size',
                        label: 'Size',
                        type: 'slider',
                        min: 12,
                        max: 200,
                        step: 1,
                        default: 48,
                        unit: 'px',
                      }}
                      value={currentTrack.fontSize ?? 48}
                      onChange={(v) => patch({ fontSize: Number(v) })}
                    />

                    {/* 7. Line Height */}
                    <ControlRow
                      def={{
                        key: '_lineHeight',
                        label: 'Line Height',
                        type: 'slider',
                        min: 80,
                        max: 200,
                        step: 5,
                        default: 120,
                        unit: '%',
                      }}
                      value={currentTrack.lineHeight ?? 120}
                      onChange={(v) => patch({ lineHeight: Number(v) })}
                    />

                    {/* 8. Opacity */}
                    <ControlRow
                      def={{
                        key: '_opacity',
                        label: 'Opacity',
                        type: 'slider',
                        min: 0,
                        max: 100,
                        step: 1,
                        default: 100,
                        unit: '%',
                      }}
                      value={Math.round((currentTrack.opacity ?? 1) * 100)}
                      onChange={(v) => patch({ opacity: Number(v) / 100 })}
                    />

                    {/* 9. Text Color */}
                    <div className="ctl-row">
                      <label className="ctl-label">Color</label>
                      <div className="ctl-input">
                        <div className="color">
                          <input
                            type="color"
                            value={`#${(currentTrack.color || 'ffffff').replace(/^#/, '')}`}
                            onChange={(e) => patch({ color: e.target.value.replace(/^#/, '') })}
                          />
                          <input
                            className="field"
                            type="text"
                            value={(currentTrack.color || 'ffffff').replace(/^#/, '')}
                            onChange={(e) => patch({ color: e.target.value.replace(/^#/, '') })}
                          />
                        </div>
                      </div>
                    </div>

                    {/* 10. Blend Mode (Full Photoshop list categorized) */}
                    <ControlRow
                      def={{
                        key: '_blend',
                        label: 'Blend Mode',
                        type: 'select',
                        options: [...BLEND_MODES],
                        optionGroups: BLEND_MODE_GROUPS,
                        default: 'normal',
                      }}
                      value={currentTrack.blend ?? 'normal'}
                      onChange={(v) => patch({ blend: v as BlendMode })}
                    />

                    {/* 11. Alignment */}
                    <ControlRow
                      def={{
                        key: '_align',
                        label: 'Alignment',
                        type: 'pills',
                        options: [...TEXT_ALIGN_OPTIONS],
                        default: 'center',
                      }}
                      value={currentTrack.align ?? 'center'}
                      onChange={(v) => patch({ align: v as (typeof TEXT_ALIGN_OPTIONS)[number] })}
                    />

                    {/* 12. Kinetic Text Animations */}
                    <div className="hairline" style={{ marginTop: 8, marginBottom: 8 }} />
                    <div className="section-head" style={{ paddingLeft: 0, paddingRight: 0 }}>
                      <span className="eyebrow">Kinetic Text</span>
                    </div>

                    <KineticControlsSection kinetic={kinetic} onChange={patchKinetic} />

                    {/* 13. Layer Transform */}
                    <div className="hairline" style={{ marginTop: 8, marginBottom: 8 }} />
                    <div className="section-head" style={{ paddingLeft: 0, paddingRight: 0 }}>
                      <span className="eyebrow">Transform</span>
                    </div>

                    <ControlRow
                      def={{
                        key: '_posX',
                        label: 'Offset X',
                        type: 'slider',
                        min: -600,
                        max: 600,
                        step: 5,
                        default: 0,
                        unit: 'px',
                      }}
                      value={currentTrack.transform?.x ?? 0}
                      onChange={(v) => patch({ transform: { ...currentTrack.transform, x: Number(v) } })}
                    />

                    <ControlRow
                      def={{
                        key: '_posY',
                        label: 'Offset Y',
                        type: 'slider',
                        min: -600,
                        max: 600,
                        step: 5,
                        default: 0,
                        unit: 'px',
                      }}
                      value={currentTrack.transform?.y ?? 0}
                      onChange={(v) => patch({ transform: { ...currentTrack.transform, y: Number(v) } })}
                    />

                    <ControlRow
                      def={{
                        key: '_scale',
                        label: 'Scale',
                        type: 'slider',
                        min: 0.2,
                        max: 3,
                        step: 0.05,
                        default: 1,
                      }}
                      value={currentTrack.transform?.scale ?? 1}
                      onChange={(v) => patch({ transform: { ...currentTrack.transform, scale: Number(v) } })}
                    />

                    <ControlRow
                      def={{
                        key: '_rot',
                        label: 'Rotation',
                        type: 'slider',
                        min: -180,
                        max: 180,
                        step: 1,
                        default: 0,
                        unit: '°',
                      }}
                      value={currentTrack.transform?.rotation ?? 0}
                      onChange={(v) => patch({ transform: { ...currentTrack.transform, rotation: Number(v) } })}
                    />

                    {/* Bottom actions */}
                    <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <button
                        type="button"
                        className="btn-sec"
                        style={{ width: '100%', fontSize: 11, padding: '5px 8px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}
                        onClick={handleAddNewHeading}
                      >
                        <Plus size={12} />
                        <span>Add another heading</span>
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          className="btn-sec"
                          style={{ flex: 1, fontSize: 10, padding: '4px 6px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}
                          onClick={() => duplicateTrack(currentTrack.id)}
                        >
                          <Copy size={11} />
                          <span>Duplicate</span>
                        </button>

                        {tracks.length > 1 && (
                          <button
                            type="button"
                            className="btn-sec text-red-400 hover:text-red-300"
                            style={{ flex: 1, fontSize: 10, padding: '4px 6px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}
                            onClick={() => removeTrack(currentTrack.id)}
                          >
                            <Trash2 size={11} />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </>
            )}
    </CollapsibleSection>
  );
}
