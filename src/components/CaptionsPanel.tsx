'use client';

import { useSceneStore } from '@/store/useSceneStore';
import { BLEND_MODES, BLEND_MODE_GROUPS, TEXT_FONT_OPTIONS, type BlendMode } from '@/lib/tracks';
import { ControlRow } from './Controls';
import CollapsibleSection from './CollapsibleSection';
import { ColorPickerTrigger } from './color-picker';

const FONT_OPTIONS = [...TEXT_FONT_OPTIONS];
const STYLE_OPTIONS = ['Light', 'Regular', 'Medium', 'Bold'] as const;
const ALIGN_OPTIONS = ['left', 'center', 'right'] as const;

export default function CaptionsPanel() {
  const captions = useSceneStore((s) => s.captions);
  const setCaptions = useSceneStore((s) => s.setCaptions);

  return (
    <CollapsibleSection
      title="Captions"
      defaultOpen={captions.enabled}
      badge={captions.enabled ? <span className="badge active">On</span> : undefined}
    >
            {/* 1. enabled toggle */}
            <ControlRow
              def={{
                key: '_enabled',
                label: 'Captions',
                type: 'toggle',
                options: ['on', 'off'],
                default: 'off',
              }}
              value={captions.enabled ? 'on' : 'off'}
              onChange={(v) => setCaptions({ enabled: v === 'on' })}
            />

            {/* 2. Size (slider) */}
            <ControlRow
              def={{
                key: '_size',
                label: 'Size',
                type: 'slider',
                min: 8,
                max: 72,
                step: 1,
                default: 24,
                noKeyframe: true,
              }}
              value={captions.size ?? 24}
              onChange={(v) => setCaptions({ size: Number(v) })}
            />

            {/* 3. Opacity (slider) */}
            <ControlRow
              def={{
                key: '_opacity',
                label: 'Opacity',
                type: 'slider',
                min: 0,
                max: 100,
                step: 1,
                default: 100,
              }}
              value={captions.opacity}
              onChange={(v) => setCaptions({ opacity: Number(v) })}
            />

            {/* 4. Padding (slider) */}
            <ControlRow
              def={{
                key: '_padding',
                label: 'Padding',
                type: 'slider',
                min: 0,
                max: 100,
                step: 1,
                default: 12,
              }}
              value={captions.padding}
              onChange={(v) => setCaptions({ padding: Number(v) })}
            />

            {/* 5. Text Color (color input, hex without '#' prefix) */}
            <div className="ctl-row">
              <label className="ctl-label">Text Color</label>
              <div className="ctl-input">
                <div className="color">
                  <ColorPickerTrigger
                    value={`#${(captions.color || 'ffffff').replace(/^#/, '')}`}
                    onChangeSolid={(hex) => setCaptions({ color: hex.replace(/^#/, '') })}
                  />
                  <input
                    className="field"
                    type="text"
                    aria-label="Caption color hex"
                    value={(captions.color ?? 'ffffff').replace(/^#/, '')}
                    onChange={(e) => setCaptions({ color: e.target.value.replace(/^#/, '') })}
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
                options: FONT_OPTIONS,
                default: 'Inter',
              }}
              value={captions.font}
              onChange={(v) => setCaptions({ font: String(v) })}
            />

            {/* 7. Style (select) */}
            <ControlRow
              def={{
                key: '_style',
                label: 'Style',
                type: 'select',
                options: [...STYLE_OPTIONS],
                default: 'Regular',
              }}
              value={captions.style}
              onChange={(v) => setCaptions({ style: v as (typeof STYLE_OPTIONS)[number] })}
            />

            {/* 8. Blend Mode (select, reuse BLEND_MODES) */}
            <ControlRow
              def={{
                key: '_blend',
                label: 'Blend Mode',
                type: 'select',
                options: [...BLEND_MODES],
                optionGroups: BLEND_MODE_GROUPS,
                default: 'normal',
              }}
              value={captions.blend}
              onChange={(v) => setCaptions({ blend: v as BlendMode })}
            />

            {/* 9. Alignment (pill group: left/center/right) */}
            <ControlRow
              def={{
                key: '_align',
                label: 'Alignment',
                type: 'pills',
                options: [...ALIGN_OPTIONS],
                default: 'center',
              }}
              value={captions.align}
              onChange={(v) => setCaptions({ align: v as (typeof ALIGN_OPTIONS)[number] })}
            />
    </CollapsibleSection>
  );
}
