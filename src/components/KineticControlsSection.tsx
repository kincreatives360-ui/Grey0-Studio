'use client';

import {
  DEFAULT_KINETIC_SETTINGS,
  KINETIC_PRESETS,
  type KineticMode,
  type KineticOrder,
  type KineticPreset,
  type KineticSettings,
} from '@/lib/tracks';
import { EASING_PRESETS } from '@/lib/easing';
import { ControlRow } from './Controls';
import AppDropdown from './AppDropdown';
import { ColorPickerTrigger } from './color-picker';

interface KineticControlsSectionProps {
  kinetic: KineticSettings;
  onChange: (patch: Partial<KineticSettings>) => void;
}

const ACCENT_PRESETS = new Set([
  'colorSweep',
  'proofread',
  'loupe',
  'multiCursor',
  'swipe',
  't9',
  'findAll',
  'collaborators',
]);

export default function KineticControlsSection({ kinetic, onChange }: KineticControlsSectionProps) {
  const merged = { ...DEFAULT_KINETIC_SETTINGS, ...kinetic };

  return (
    <>
      <div className="ctl-row">
        <label className="ctl-label">Mode</label>
        <div className="ctl-input">
          <AppDropdown
            ariaLabel="Kinetic text mode"
            value={merged.mode}
            options={[
              { value: 'none', label: 'None' },
              { value: 'char', label: 'Characters' },
              { value: 'word', label: 'Words' },
              { value: 'line', label: 'Lines' },
            ]}
            onChange={(val) => onChange({ mode: val as KineticMode })}
          />
        </div>
      </div>

      {merged.mode !== 'none' && (
        <>
          <div className="ctl-row">
            <label className="ctl-label">Order</label>
            <div className="ctl-input">
              <AppDropdown
                ariaLabel="Kinetic animation order"
                value={merged.order ?? 'ltr'}
                options={[
                  { value: 'ltr', label: 'Left to right' },
                  { value: 'rtl', label: 'Right to left' },
                  { value: 'outwards', label: 'Outwards (center out)' },
                  { value: 'inwards', label: 'Inwards (edges in)' },
                  { value: 'random', label: 'Random' },
                ]}
                onChange={(val) => onChange({ order: val as KineticOrder })}
              />
            </div>
          </div>

          <ControlRow
            def={{
              key: '_preset',
              label: 'Preset',
              type: 'select',
              options: [...KINETIC_PRESETS],
              default: 'fadeUp',
            }}
            value={merged.preset}
            onChange={(v) => onChange({ preset: v as KineticPreset })}
          />

          <ControlRow
            def={{
              key: '_stagger',
              label: 'Stagger',
              type: 'slider',
              min: 0,
              max: 0.3,
              step: 0.01,
              default: 0.04,
              unit: 's',
              noKeyframe: true,
            }}
            value={merged.stagger}
            onChange={(v) => onChange({ stagger: Number(v) })}
          />

          <ControlRow
            def={{
              key: '_duration',
              label: 'Duration',
              type: 'slider',
              min: 0.1,
              max: 3,
              step: 0.05,
              default: 0.5,
              unit: 's',
              noKeyframe: true,
            }}
            value={merged.duration}
            onChange={(v) => onChange({ duration: Number(v) })}
          />

          <ControlRow
            def={{
              key: '_kDelay',
              label: 'Delay',
              type: 'slider',
              min: 0,
              max: 3,
              step: 0.05,
              default: 0,
              unit: 's',
              noKeyframe: true,
            }}
            value={merged.delay ?? 0}
            onChange={(v) => onChange({ delay: Number(v) })}
          />

          <ControlRow
            def={{
              key: '_kDistance',
              label: 'Distance',
              type: 'slider',
              min: 0,
              max: 160,
              step: 2,
              default: 36,
              unit: 'px',
              noKeyframe: true,
            }}
            value={merged.distance ?? 36}
            onChange={(v) => onChange({ distance: Number(v) })}
          />

          <ControlRow
            def={{
              key: '_kFade',
              label: 'Fade',
              type: 'slider',
              min: 0,
              max: 1,
              step: 0.05,
              default: 1,
              noKeyframe: true,
            }}
            value={merged.fade ?? 1}
            onChange={(v) => onChange({ fade: Number(v) })}
          />

          <ControlRow
            def={{
              key: '_kTracking',
              label: 'Tracking',
              type: 'slider',
              min: -20,
              max: 60,
              step: 1,
              default: 0,
              unit: 'px',
              noKeyframe: true,
            }}
            value={merged.tracking ?? 0}
            onChange={(v) => onChange({ tracking: Number(v) })}
          />

          <ControlRow
            def={{
              key: '_kSkew',
              label: 'Skew',
              type: 'slider',
              min: -0.6,
              max: 0.6,
              step: 0.02,
              default: 0,
              noKeyframe: true,
            }}
            value={merged.skew ?? 0}
            onChange={(v) => onChange({ skew: Number(v) })}
          />

          <ControlRow
            def={{
              key: '_kWaveAmp',
              label: 'Wave Amp',
              type: 'slider',
              min: 0,
              max: 40,
              step: 1,
              default: 0,
              unit: 'px',
              noKeyframe: true,
            }}
            value={merged.waveAmp ?? 0}
            onChange={(v) => onChange({ waveAmp: Number(v) })}
          />

          {(merged.waveAmp ?? 0) > 0 && (
            <ControlRow
              def={{
                key: '_kWaveSpeed',
                label: 'Wave Speed',
                type: 'slider',
                min: 0.2,
                max: 5,
                step: 0.1,
                default: 1.6,
                noKeyframe: true,
              }}
              value={merged.waveSpeed ?? 1.6}
              onChange={(v) => onChange({ waveSpeed: Number(v) })}
            />
          )}

          <ControlRow
            def={{
              key: '_kLoop',
              label: 'Continuous Loop',
              type: 'toggle',
              options: ['Off', 'On'],
              default: 'Off',
              noKeyframe: true,
            }}
            value={merged.loopMotion ? 'On' : 'Off'}
            onChange={(v) => onChange({ loopMotion: v === 'On' || v === true })}
          />

          <ControlRow
            def={{
              key: '_easing',
              label: 'Easing',
              type: 'select',
              options: EASING_PRESETS.map((p) => p.id),
              default: 'cubicOut',
            }}
            value={merged.easing?.id ?? 'cubicOut'}
            onChange={(v) => onChange({ easing: { id: String(v) } })}
          />

          {ACCENT_PRESETS.has(merged.preset) && (
            <div className="ctl-row">
              <label className="ctl-label">Accent Color</label>
              <div className="ctl-input">
                <div className="color">
                  <ColorPickerTrigger
                    value={`#${(merged.sweepColor || '00e5ff').replace(/^#/, '')}`}
                    onChangeSolid={(hex) => onChange({ sweepColor: hex.replace(/^#/, '') })}
                  />
                  <input
                    className="field"
                    type="text"
                    aria-label="Accent color hex"
                    value={(merged.sweepColor ?? '00e5ff').replace(/^#/, '')}
                    onChange={(e) => onChange({ sweepColor: e.target.value.replace(/^#/, '') })}
                  />
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}
