'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, Layers, Search, Sliders, Sparkles, Waves, X } from 'lucide-react';
import { BEHAVIOR_CATALOG } from '@/lib/behaviors';
import { effectList } from '@/effects';
import { CARD_MATERIAL_OPTIONS } from '@/lib/materials';
import type { StudioCameraMode } from '@/lib/studio';
import { useFocusTrap } from '@/hooks/useFocusTrap';

export type NodePaletteAction =
  | { kind: 'behavior'; behaviorId: string }
  | { kind: 'effect'; effectId: string }
  | { kind: 'inspector'; group: 'layout' | 'material' | 'mask' | 'lighting'; preset?: string }
  | { kind: 'camera'; mode: StudioCameraMode; label: string; dof?: boolean }
  | { kind: 'signal'; nodeType: 'oscillator' | 'audioFft' | 'time' | 'math' | 'remap'; label: string; params: Record<string, any> };

interface PaletteEntry {
  id: string;
  tab: 'inspector' | 'motion' | 'effects' | 'camera' | 'signals';
  label: string;
  subtitle: string;
  desc: string;
  action: NodePaletteAction;
}

const CAMERA_PRESET_ENTRIES: PaletteEntry[] = [
  { id: 'cam-orbit', tab: 'camera', label: 'Orbit Move', subtitle: 'Camera Rig', desc: 'Smooth orbital 3D camera sweep around scene', action: { kind: 'camera', mode: 'orbit', label: 'Camera Orbit' } },
  { id: 'cam-dolly', tab: 'camera', label: 'Push-In Dolly', subtitle: 'Camera Rig', desc: 'Cinematic forward/back dolly tracking move', action: { kind: 'camera', mode: 'dolly', label: 'Camera Dolly' } },
  { id: 'cam-sway', tab: 'camera', label: 'Gentle Sway', subtitle: 'Camera Rig', desc: 'Subtle horizontal parallax camera sway', action: { kind: 'camera', mode: 'sway', label: 'Camera Sway' } },
  { id: 'cam-handheld', tab: 'camera', label: 'Handheld Drift', subtitle: 'Camera Rig', desc: 'Organic micro-shake handheld camera motion', action: { kind: 'camera', mode: 'handheld', label: 'Camera Handheld' } },
  { id: 'cam-keyframed', tab: 'camera', label: 'Keyframed Rig', subtitle: 'Camera Rig', desc: 'Animate camera position & rotation via keyframes', action: { kind: 'camera', mode: 'keyframed', label: 'Camera Keyframed' } },
  { id: 'cam-dof', tab: 'camera', label: 'Bokeh Depth of Field', subtitle: 'Optical Lens', desc: 'Enable optical bokeh blur & focus distance', action: { kind: 'camera', mode: 'static', label: 'Camera DoF', dof: true } },
];

const SIGNAL_ENTRIES: PaletteEntry[] = [
  { id: 'sig-osc', tab: 'signals', label: 'Oscillator (LFO)', subtitle: 'Procedural Signal', desc: 'Sine / Cos / Triangle wave generator for motion', action: { kind: 'signal', nodeType: 'oscillator', label: 'Oscillator', params: { waveform: 'sine', frequency: 1, amplitude: 60, offset: 0 } } },
  { id: 'sig-fft', tab: 'signals', label: 'Audio FFT Reactive', subtitle: 'Audio Driver', desc: 'Drive X, Y, Z, Scale or Rotation from Bass / Mid', action: { kind: 'signal', nodeType: 'audioFft', label: 'Audio FFT', params: { gain: 1.5 } } },
  { id: 'sig-time', tab: 'signals', label: 'Time Source', subtitle: 'Clock Signal', desc: 'Outputs elapsed seconds, progress, and frame', action: { kind: 'signal', nodeType: 'time', label: 'Time', params: {} } },
  { id: 'sig-remap', tab: 'signals', label: 'Remap Range', subtitle: 'Signal Utility', desc: 'Map any input range to a custom min/max output', action: { kind: 'signal', nodeType: 'remap', label: 'Remap Range', params: { inMin: -1, inMax: 1, outMin: 0, outMax: 120, clamp: true } } },
  { id: 'sig-math', tab: 'signals', label: 'Math Operator', subtitle: 'Signal Utility', desc: 'Add, subtract, multiply, divide, min, or max', action: { kind: 'signal', nodeType: 'math', label: 'Math', params: { op: 'mul', a: 1, b: 1 } } },
];

const INSPECTOR_ENTRIES: PaletteEntry[] = [
  { id: 'insp-layout', tab: 'inspector', label: 'Layout Engine', subtitle: 'Inspector', desc: 'Grid, Spiral, Orbit, Stack, Parallax & spacing', action: { kind: 'inspector', group: 'layout' } },
  { id: 'insp-mask', tab: 'inspector', label: 'Mask / 3D Portal', subtitle: 'Inspector', desc: 'Circle, Squircle, Text-as-Mask, or 3D Portal', action: { kind: 'inspector', group: 'mask' } },
  { id: 'insp-lighting', tab: 'inspector', label: 'Scene Lighting Rig', subtitle: 'Inspector', desc: 'Softbox, Twilight, Warm, Dramatic & Neon lights', action: { kind: 'inspector', group: 'lighting' } },
  ...CARD_MATERIAL_OPTIONS.filter((m) => m.value !== 'none').map((m) => ({
    id: `insp-mat-${m.value}`,
    tab: 'inspector' as const,
    label: m.label,
    subtitle: '3D Surface Material',
    desc: `Apply ${m.label} shader surface to this layer`,
    action: { kind: 'inspector' as const, group: 'material' as const, preset: m.value },
  })),
];

interface StudioNodePickerPopoverProps {
  anchorEl: HTMLElement | null;
  onSelect: (action: NodePaletteAction) => void;
  onClose: () => void;
}

export default function StudioNodePickerPopover({
  onSelect,
  onClose,
}: StudioNodePickerPopoverProps) {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'all' | 'inspector' | 'effects' | 'camera' | 'motion' | 'signals'>('all');
  const popRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useFocusTrap(popRef, { onEscape: onClose });

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const allEntries = useMemo<PaletteEntry[]>(() => {
    const behaviors: PaletteEntry[] = BEHAVIOR_CATALOG.map((b) => ({
      id: `beh-${b.id}`,
      tab: 'motion',
      label: b.label,
      subtitle: `${b.category} motion`,
      desc: b.description || `${b.category} behavior module`,
      action: { kind: 'behavior', behaviorId: b.id },
    }));
    const effects: PaletteEntry[] = effectList.map((e) => ({
      id: `fx-${e.meta.id}`,
      tab: 'effects',
      label: e.meta.name,
      subtitle: 'Post-FX Style',
      desc: 'Post-processing visual style effect',
      action: { kind: 'effect', effectId: e.meta.id },
    }));
    return [...INSPECTOR_ENTRIES, ...CAMERA_PRESET_ENTRIES, ...effects, ...behaviors, ...SIGNAL_ENTRIES];
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allEntries.filter((item) => {
      if (tab !== 'all' && item.tab !== tab) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.desc.toLowerCase().includes(q)
      );
    });
  }, [allEntries, query, tab]);

  const catIcon = (t: PaletteEntry['tab']) => {
    if (t === 'camera') return <Camera size={13} />;
    if (t === 'effects') return <Sparkles size={13} />;
    if (t === 'motion') return <Layers size={13} />;
    if (t === 'signals') return <Waves size={13} />;
    return <Sliders size={13} />;
  };

  return createPortal(
    <div
      className="st-flow-picker-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={popRef}
        className="st-flow-picker-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Add Studio Node"
      >
        <div className="st-flow-picker-top">
          <div className="st-flow-picker-search">
            <Search size={14} className="st-node-picker-ico" />
            <input
              ref={inputRef}
              type="text"
              placeholder="Search nodes, effects, camera rigs, inspector modules, signals…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <button type="button" className="st-flow-picker-close" onClick={onClose} aria-label="Close node picker">
            <X size={14} />
          </button>
        </div>

        <div className="st-flow-picker-chips" role="tablist" aria-label="Node categories">
          {([
            ['all', 'All', null],
            ['inspector', 'Inspector', <Sliders key="i" size={11} />],
            ['effects', 'FX & Style', <Sparkles key="f" size={11} />],
            ['camera', 'Camera', <Camera key="c" size={11} />],
            ['motion', 'Motion', <Layers key="m" size={11} />],
            ['signals', 'Signals', <Waves key="s" size={11} />],
          ] as const).map(([id, label, icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={tab === id ? 'is-active' : ''}
              onClick={() => setTab(id)}
            >
              {icon}
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="st-flow-picker-grid">
          {filtered.length === 0 ? (
            <div className="st-node-picker-empty">No matching nodes found.</div>
          ) : (
            filtered.slice(0, 90).map((item) => (
              <button
                key={item.id}
                type="button"
                className={`st-flow-picker-card cat-${item.tab}`}
                onClick={() => onSelect(item.action)}
              >
                <div className="st-flow-picker-card-top">
                  <span className="st-flow-picker-badge">{catIcon(item.tab)}</span>
                  <span className="st-flow-picker-sub">{item.subtitle}</span>
                </div>
                <strong className="st-flow-picker-title">{item.label}</strong>
                <span className="st-flow-picker-desc">{item.desc}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
