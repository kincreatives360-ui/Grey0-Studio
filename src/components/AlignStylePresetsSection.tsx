'use client';

import { useState } from 'react';
import { useSceneStore } from '@/store/useSceneStore';
import { getTemplate } from '@/templates';
import { ALIGN_STYLE_PRESETS, type AlignStylePreset } from '@/align/alignEffectsSync';
import { byId as alignById } from '@/align/templates/registry';
import CollapsibleSection from './CollapsibleSection';

function PresetThumb({ preset }: { preset: AlignStylePreset }) {
  const k = preset.previewKind;
  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        aspectRatio: '4 / 3',
        borderRadius: 6,
        background: preset.previewBg,
        overflow: 'hidden',
        display: 'grid',
        placeItems: 'center',
        border: '1px solid rgba(255,255,255,0.08)',
      }}
    >
      {/* Mini card stack */}
      <div
        style={{
          width: '44%',
          height: '62%',
          borderRadius: 4,
          background:
            k === 'noir'
              ? 'linear-gradient(160deg, #e4e4e7, #52525b)'
              : k === 'holo'
                ? 'linear-gradient(135deg, #67e8f9, #e879f9 50%, #fde047)'
                : k === 'neon'
                  ? 'linear-gradient(155deg, #0ea5e9, #6366f1)'
                  : 'linear-gradient(155deg, rgba(255,255,255,0.88), rgba(255,255,255,0.38))',
          boxShadow:
            k === 'dreamy' || k === 'neon'
              ? `0 0 14px ${preset.previewAccent}88`
              : k === 'prism'
                ? '-2px 0 6px rgba(244,63,94,0.75), 2px 0 6px rgba(56,189,248,0.75)'
                : '0 4px 10px rgba(0,0,0,0.45)',
          filter: k === 'dreamy' ? 'blur(0.4px)' : undefined,
        }}
      />

      {/* Edge glass / lens / film / vignette overlays */}
      {(k === 'glass' || k === 'prism' || k === 'neon') && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: 6,
            boxShadow:
              k === 'prism'
                ? 'inset 2px 0 8px rgba(244,63,94,0.55), inset -2px 0 8px rgba(56,189,248,0.55)'
                : 'inset 0 0 10px rgba(255,255,255,0.28)',
            backdropFilter: 'blur(1px)',
            pointerEvents: 'none',
          }}
        />
      )}
      {k === 'lens' && (
        <div
          style={{
            position: 'absolute',
            width: '64%',
            height: '38%',
            borderRadius: 999,
            border: '1.5px solid rgba(255,255,255,0.65)',
            background: 'radial-gradient(circle at 35% 30%, rgba(255,255,255,0.38), rgba(255,255,255,0.06))',
            boxShadow: '0 4px 12px rgba(0,0,0,0.4)',
            pointerEvents: 'none',
          }}
        />
      )}
      {(k === 'noir' || k === 'film') && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'radial-gradient(circle, transparent 42%, rgba(0,0,0,0.68) 100%)',
            pointerEvents: 'none',
          }}
        />
      )}
    </div>
  );
}

export default function AlignStylePresetsSection() {
  const activeTemplateId = useSceneStore((s) => s.activeTemplateId);
  const setValue = useSceneStore((s) => s.setValue);
  const setAspect = useSceneStore((s) => s.setAspect);
  const setBackground = useSceneStore((s) => s.setBackground);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);

  const template = getTemplate(activeTemplateId);
  if (template.meta.engine !== 'align') return null;

  const rawAlignId = activeTemplateId.startsWith('align:') ? activeTemplateId.slice(6) : activeTemplateId;

  const applyPreset = (preset: AlignStylePreset) => {
    setActivePresetId(preset.id);
    for (const [k, val] of Object.entries(preset.patch)) {
      setValue(k, val);
    }
    if (preset.bgColor) {
      setBackground({ source: 'color', color: preset.bgColor, gradient: false, userSet: true });
    }
  };

  return (
    <CollapsibleSection title="Look Presets & Framing" defaultOpen>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          gap: 6,
        }}
        role="group"
        aria-label="Look presets 3x3 grid"
      >
        {ALIGN_STYLE_PRESETS.map((preset) => {
          const isActive = activePresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset)}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
                padding: 4,
                borderRadius: 8,
                border: isActive
                  ? '1px solid rgba(154, 208, 19, 0.75)'
                  : '1px solid rgba(255,255,255,0.08)',
                background: isActive ? 'rgba(154, 208, 19, 0.12)' : 'rgba(255,255,255,0.03)',
                cursor: 'pointer',
                textAlign: 'center',
              }}
              title={`Apply ${preset.label} look`}
            >
              <PresetThumb preset={preset} />
              <span
                style={{
                  fontSize: 10.5,
                  lineHeight: 1.2,
                  color: isActive ? '#ffffff' : 'rgba(255,255,255,0.78)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  width: '100%',
                }}
              >
                {preset.label}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex gap-1.5 mt-2">
        <button
          type="button"
          className="btn full"
          style={{ fontSize: 11 }}
          onClick={() => {
            const tpl = alignById(rawAlignId);
            const asp = tpl?.frame;
            if (asp === '9:16' || asp === '16:9' || asp === '1:1' || asp === '4:5' || asp === '4:3' || asp === '3:4') {
              setAspect(asp);
            } else {
              setAspect('4:5');
            }
          }}
        >
          Match Template Aspect
        </button>
        <button
          type="button"
          className="btn full"
          style={{ fontSize: 11 }}
          onClick={() => {
            setValue('camOrbit', 0);
            setValue('camTilt', 0);
            setValue('camZoom', 1);
            setValue('camFov', 30);
          }}
        >
          Fit Scene to Frame
        </button>
      </div>
    </CollapsibleSection>
  );
}
