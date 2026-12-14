'use client';

import { useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { ControlDef } from '@/lib/types';
import { useSceneStore } from '@/store/useSceneStore';
import { useUIStore } from '@/store/useUIStore';
import MobileSheet from './MobileSheet';
import { useMobileInteractions } from './MobileInteractions';
import { swapBlobUrl } from '@/lib/blobUrl';
import KeyframeToggleBtn from './KeyframeToggleBtn';

interface RowProps {
  def: ControlDef & { propertyKey?: string; noKeyframe?: boolean };
  value: any;
  onChange: (val: any) => void;
  propertyKey?: string;
  noKeyframe?: boolean;
}

export function ControlRow({ def, value, onChange, propertyKey, noKeyframe }: RowProps) {
  if (def.type === 'slider') {
    return <SliderControl def={def} value={value} onChange={onChange} propertyKey={propertyKey} noKeyframe={noKeyframe} />;
  }
  if (def.key === 'cameraCustom') {
    return <CameraCustomControlRow def={def} value={value} onChange={onChange} propertyKey={propertyKey} noKeyframe={noKeyframe} />;
  }
  return (
    <div className="ctl-row" title={def.description}>
      <label className="ctl-label">{def.label}</label>
      <div className="ctl-input">{renderControl(def, value, onChange)}</div>
    </div>
  );
}

function CameraCustomControlRow({ def, value, onChange }: RowProps) {
  const isCustomOn = value === 'on' || value === true;
  const resetCamera = useSceneStore((s) => s.resetCamera);

  return (
    <div className="ctl-row ctl-row-camera-custom" title={def.description}>
      <div className="ctl-slider-header">
        <label className="ctl-label">{def.label}</label>
        {isCustomOn && (
          <button
            type="button"
            id="btn-reset-custom-camera"
            className="ctl-camera-reset-btn"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              resetCamera(undefined, true);
            }}
            title="Reset all camera parameters, angles & presets to default"
          >
            <RotateCcw size={11} />
            <span>Reset</span>
          </button>
        )}
      </div>
      <div className="ctl-input">
        <ToggleControl def={def} value={value} onChange={onChange} />
      </div>
    </div>
  );
}

function renderControl(def: ControlDef, value: any, onChange: (v: any) => void) {
  switch (def.type) {
    case 'toggle': return <ToggleControl def={def} value={value} onChange={onChange} />;
    case 'pills': return <PillsControl def={def} value={value} onChange={onChange} />;
    case 'select': return <SelectControl def={def} value={value} onChange={onChange} />;
    case 'direction': return <DirectionControl def={def} value={value} onChange={onChange} />;
    case 'color': return <ColorControl value={value} onChange={onChange} />;
    case 'xypad': return <XYPadControl def={def} value={value} onChange={onChange} />;
    case 'upload': return <UploadControl value={value} onChange={onChange} />;
    case 'text': return <TextControl value={value} onChange={onChange} />;
    default: return null;
  }
}

// 60% reduced height slider track with label & editable value header.
function SliderControl({ def, value, onChange, propertyKey, noKeyframe }: RowProps) {
  const mobile = useMobileInteractions();
  const min = def.min ?? 0, max = def.max ?? 100, step = def.step ?? 1;
  const trackRef = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [draft, setDraft] = useState(String(value));
  const [dragging, setDragging] = useState(false);
  const rawNum = Number(value);
  const num = Number.isFinite(rawNum) ? rawNum : (Number(def.default) || 0);
  const pct = Math.max(0, Math.min(100, ((num - min) / (max - min || 1)) * 100));
  // Where the fill starts. A range that spans zero anchors there; everything
  // else keeps filling from the left edge.
  const signed = min < 0 && max > 0;
  const zeroPct = signed ? (-min / (max - min || 1)) * 100 : 0;
  const fillLeft = signed ? Math.min(pct, zeroPct) : 0;
  const fillWidth = signed ? Math.abs(pct - zeroPct) : pct;
  const decimals = def.precision ?? (step < 1 ? Math.min(3, Math.ceil(-Math.log10(step))) : 0);
  const [inputVal, setInputVal] = useState(String(Number(num.toFixed(decimals))));

  const clampValue = (next: number) => {
    if (!Number.isFinite(next)) return num;
    return Number(Math.max(min, Math.min(max, next)).toFixed(4));
  };

  const setFromX = (clientX: number, fine = false) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const t = Math.max(0, Math.min(1, (clientX - rect.left) / (rect.width || 1)));
    const effectiveStep = fine ? step * 0.1 : step;
    const snapped = Math.round((min + t * (max - min)) / effectiveStep) * effectiveStep;
    onChange(clampValue(snapped));
  };

  const openExact = () => {
    setDraft(String(num));
    setSheetOpen(true);
  };
  const applyExact = () => {
    const next = Number(draft);
    if (Number.isFinite(next)) onChange(clampValue(next));
    setSheetOpen(false);
  };

  const resolvedProp = propertyKey ?? def.propertyKey ?? (
    def.key.startsWith('transform.') || def.key === 'opacity' || def.key === 'fontSize' || def.key === 'color' || def.key === 'lineHeight'
      ? def.key
      : def.key === '_op'
      ? 'opacity'
      : def.key === '_sc'
      ? 'transform.scale'
      : def.key === '_rot'
      ? 'transform.rotation'
      : def.key === '_size'
      ? 'fontSize'
      : def.key.startsWith('_')
      ? null
      : `values.${def.key}`
  );

  const showKeyframeBtn = !noKeyframe && !def.noKeyframe && resolvedProp !== null;

  return (
    <div className="ctl-row ctl-row-slider" title={def.description}>
      <div className="ctl-slider-header">
        <div className="flex items-center gap-1">
          {showKeyframeBtn && (
            <KeyframeToggleBtn
              property={resolvedProp!}
              currentValue={resolvedProp === 'opacity' ? (num > 1 ? num / 100 : num) : num}
            />
          )}
          <label className="ctl-label">{def.label}</label>
        </div>
        {editing ? (
          <input
            className="sval-input"
            type="number"
            autoFocus
            min={min}
            max={max}
            step={step}
            value={inputVal}
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => {
              setInputVal(e.target.value);
              const parsed = parseFloat(e.target.value);
              if (Number.isFinite(parsed)) {
                onChange(clampValue(parsed));
              }
            }}
            onBlur={() => {
              const parsed = parseFloat(inputVal);
              if (Number.isFinite(parsed)) {
                onChange(clampValue(parsed));
              } else {
                onChange(clampValue(num));
              }
              setEditing(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                const parsed = parseFloat(inputVal);
                if (Number.isFinite(parsed)) {
                  onChange(clampValue(parsed));
                }
                setEditing(false);
              } else if (e.key === 'Escape') {
                setEditing(false);
              }
            }}
          />
        ) : (
          <span
            className="sval"
            title="Click to type exact number, double-click slider to reset"
            onPointerDown={(e) => {
              e.stopPropagation();
              if (mobile) {
                openExact();
              } else {
                setInputVal(String(Number(num.toFixed(decimals))));
                setEditing(true);
              }
            }}
          >
            {num.toFixed(decimals)}{def.unit ?? ''}
          </span>
        )}
      </div>

      <div className="ctl-input">
        <div
          ref={trackRef}
          className={`strack ${mobile ? 'strack-mobile' : ''} ${dragging ? 'is-dragging' : ''}`}
          tabIndex={0}
          onPointerDown={(e) => {
            if (editing) return;
            (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
            setDragging(true);
            setFromX(e.clientX, e.shiftKey);
          }}
          onPointerMove={(e) => { if (!editing && e.buttons === 1) setFromX(e.clientX, e.shiftKey); }}
          onPointerUp={() => setDragging(false)}
          onPointerCancel={() => setDragging(false)}
          onKeyDown={(e) => {
            if (editing || !['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
            e.preventDefault();
            const sign = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1;
            const delta = step * (e.shiftKey ? 0.1 : 1) * sign;
            onChange(clampValue(num + delta));
          }}
          onDoubleClick={(e) => {
            if (editing) return;
            const d = Number(def.default);
            if (Number.isFinite(d)) onChange(clampValue(d));
          }}
          title="Double-click to reset"
        >
          <div className="sfill" style={{ left: `${fillLeft}%`, width: `${fillWidth}%` }} />
          {signed && <div className="szero" style={{ left: `${zeroPct}%` }} />}
          <div className="shandle" style={{ left: `${pct}%` }} />
          {mobile && dragging && <output className="slider-bubble" style={{ left: `${pct}%` }}>{num.toFixed(decimals)}{def.unit ?? ''}</output>}
        </div>
      </div>

      {mobile && sheetOpen && (
        <MobileSheet title={def.label} onClose={() => setSheetOpen(false)}>
          <div className="mobile-number-editor">
            <button onClick={() => setDraft(String(clampValue((Number(draft) || 0) - step)))} aria-label={`Decrease ${def.label}`}>−</button>
            <input
              type="number"
              min={min}
              max={max}
              step={step}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              autoFocus
            />
            <button onClick={() => setDraft(String(clampValue((Number(draft) || 0) + step)))} aria-label={`Increase ${def.label}`}>+</button>
          </div>
          <div className="mobile-sheet-actions">
            <button className="btn" onClick={() => setDraft(String(def.default))}>Reset</button>
            <button className="btn" onClick={() => setSheetOpen(false)}>Cancel</button>
            <button className="btn solid" onClick={applyExact}>Apply</button>
          </div>
        </MobileSheet>
      )}
    </div>
  );
}

export function controlVisible(
  def: ControlDef,
  values: Record<string, any>,
  allControls?: ControlDef[],
  visited = new Set<string>(),
): boolean {
  const rule = def.visibleWhen;
  if (!rule) return true;
  if (visited.has(def.key)) return false;
  visited.add(def.key);

  if (allControls) {
    const parentDef = allControls.find((c) => c.key === rule.key);
    if (parentDef && !controlVisible(parentDef, values, allControls, visited)) {
      return false;
    }
  }

  const current = values[rule.key];
  if (rule.equals !== undefined) {
    if (rule.equals === true || rule.equals === 'on' || rule.equals === 'yes') {
      if (current !== true && current !== 'on' && current !== 'yes') return false;
    } else if (rule.equals === false || rule.equals === 'off' || rule.equals === 'no') {
      if (current !== false && current !== 'off' && current !== 'no' && current !== undefined) return false;
    } else if (current !== rule.equals) {
      return false;
    }
  }
  if (rule.not !== undefined) {
    if (rule.not === true || rule.not === 'on' || rule.not === 'yes') {
      if (current === true || current === 'on' || current === 'yes') return false;
    } else if (rule.not === false || rule.not === 'off' || rule.not === 'no') {
      if (current === false || current === 'off' || current === 'no' || current === undefined) return false;
    } else if (current === rule.not) {
      return false;
    }
  }
  return true;
}

function ToggleControl({ def, value, onChange }: RowProps) {
  const options = def.options ?? ['off', 'on'];
  const current = value !== undefined ? value : def.default;
  const isBool = typeof def.default === 'boolean' || typeof value === 'boolean';

  const isOptActive = (opt: string) => {
    if (current === opt) return true;
    if (isBool) {
      if ((opt === 'on' || opt === 'yes') && (current === true || current === 'on' || current === 'yes')) return true;
      if ((opt === 'off' || opt === 'no') && (current === false || current === 'off' || current === 'no' || current === undefined)) return true;
    }
    return false;
  };

  const handleSelect = (opt: string) => {
    if (isBool && !def.options) {
      onChange(opt === 'on' || opt === 'yes');
    } else {
      onChange(opt);
    }
  };

  return (
    <div className="segmented">
      {options.map((opt) => (
        <button
          key={opt}
          type="button"
          className={`seg ${isOptActive(opt) ? 'active' : ''}`}
          onClick={() => handleSelect(opt)}
        >
          {opt}
        </button>
      ))}
    </div>
  );
}

function PillsControl({ def, value, onChange }: RowProps) {
  const options = def.options ?? [];
  const current = value !== undefined ? value : def.default;
  return (
    <div className={`pills ${options.length <= 4 ? 'pills-fit' : ''}`}>
      {options.map((opt) => (
        <button
          key={opt}
          type="button"
          className={`pill ${current === opt ? 'active' : ''}`}
          onClick={() => onChange(opt)}
        >
          {def.optionLabels?.[opt] ?? opt}
        </button>
      ))}
    </div>
  );
}

function SelectControl({ def, value, onChange }: RowProps) {
  const current = value !== undefined ? value : (def.default ?? '');
  if (def.optionGroups && def.optionGroups.length > 0) {
    return (
      <select className="field" value={current} onChange={(e) => onChange(e.target.value)}>
        {def.optionGroups.map((g) => (
          <optgroup key={g.group} label={g.group}>
            {g.options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    );
  }
  return (
    <select className="field" value={current} onChange={(e) => onChange(e.target.value)}>
      {(def.options ?? []).map((opt) => (
        <option key={opt} value={opt}>
          {def.optionLabels?.[opt] ?? opt}
        </option>
      ))}
    </select>
  );
}

function DirectionControl({ def, value, onChange }: RowProps) {
  const options = def.options ?? [
    'top left', 'top', 'top right',
    'left', 'center', 'right',
    'bottom left', 'bottom', 'bottom right',
  ];
  const current = String(value !== undefined ? value : (def.default ?? 'top'));
  const hasRandom = options.includes('random');

  const gridCells: { id: string; label: string; icon: string }[] = [
    { id: 'top left', label: 'Top Left', icon: '↖' },
    { id: 'top', label: 'Top', icon: '↑' },
    { id: 'top right', label: 'Top Right', icon: '↗' },
    { id: 'left', label: 'Left', icon: '←' },
    { id: 'center', label: 'Center', icon: '•' },
    { id: 'right', label: 'Right', icon: '→' },
    { id: 'bottom left', label: 'Bottom Left', icon: '↙' },
    { id: 'bottom', label: 'Bottom', icon: '↓' },
    { id: 'bottom right', label: 'Bottom Right', icon: '↘' },
  ];

  return (
    <div className="dir-ctl">
      <div className="dir-grid">
        {gridCells.map((c) => {
          const isAllowed = options.includes(c.id);
          const active = current === c.id;
          return (
            <button
              key={c.id}
              type="button"
              className={`dir-btn ${active ? 'active' : ''}`}
              title={c.label}
              disabled={!isAllowed}
              onClick={() => onChange(c.id)}
            >
              {c.icon}
            </button>
          );
        })}
      </div>
      {hasRandom && (
        <button
          type="button"
          className={`pill ${current === 'random' ? 'active' : ''}`}
          onClick={() => onChange('random')}
          style={{ height: '28px', fontSize: '11px', padding: '0 8px', flexShrink: 0 }}
        >
          Random
        </button>
      )}
    </div>
  );
}

function normalizeColorHex(val: any): string {
  if (typeof val !== 'string') return '#ffffff';
  let str = val.trim();
  if (str.startsWith('#')) str = str.slice(1);
  if (str.length === 3) {
    str = str.split('').map((c) => c + c).join('');
  }
  if (/^[0-9a-fA-F]{6}$/.test(str)) {
    return `#${str.toLowerCase()}`;
  }
  return '#ffffff';
}

function ColorControl({ value, onChange }: { value: any; onChange: (v: any) => void }) {
  const safeHex = normalizeColorHex(value);
  const customPalette = useUIStore((s) => s.customPalette);
  const addPaletteColor = useUIStore((s) => s.addPaletteColor);
  const removePaletteColor = useUIStore((s) => s.removePaletteColor);

  return (
    <div className="flex flex-col gap-1.5 flex-1">
      <div className="color">
        <input type="color" value={safeHex} onChange={(e) => onChange(e.target.value)} />
        <input
          className="field"
          type="text"
          value={value ?? ''}
          placeholder="#000000"
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      <div className="flex items-center gap-1 flex-wrap">
        {customPalette.map((hex) => (
          <button
            key={hex}
            type="button"
            onClick={() => onChange(hex)}
            onContextMenu={(e) => { e.preventDefault(); removePaletteColor(hex); }}
            title={`${hex} (click to apply · right-click to remove)`}
            aria-label={`Apply custom color ${hex}`}
            style={{
              width: 14,
              height: 14,
              borderRadius: 4,
              background: hex,
              border: safeHex === hex ? '1.5px solid var(--fg)' : '1px solid var(--line-soft)',
              padding: 0,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          />
        ))}
        <button
          type="button"
          onClick={() => addPaletteColor(safeHex)}
          title={`Save ${safeHex} to custom palette`}
          aria-label="Add current color to custom palette"
          style={{
            width: 14,
            height: 14,
            borderRadius: 4,
            border: '1px solid var(--line)',
            background: 'var(--card-inset)',
            color: 'var(--fg-muted)',
            fontSize: 10,
            lineHeight: '12px',
            padding: 0,
            cursor: 'pointer',
            display: 'grid',
            placeItems: 'center',
          }}
        >
          +
        </button>
      </div>
    </div>
  );
}

function XYPadControl({ def, value, onChange }: RowProps) {
  const mobile = useMobileInteractions();
  const ref = useRef<HTMLDivElement>(null);
  const range = def.max ?? 400;
  const defXY = typeof def.default === 'object' && def.default !== null && 'x' in def.default && 'y' in def.default
    ? (def.default as { x: number; y: number })
    : { x: 0, y: 0 };
  const v = {
    x: typeof value?.x === 'number' && Number.isFinite(value.x) ? value.x : (Number(defXY.x) || 0),
    y: typeof value?.y === 'number' && Number.isFinite(value.y) ? value.y : (Number(defXY.y) || 0),
  };

  const setFromEvent = (clientX: number, clientY: number) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = (clientX - rect.left) / (rect.width || 1);
    const ny = (clientY - rect.top) / (rect.height || 1);
    onChange({ x: Math.round((nx * 2 - 1) * range), y: Math.round((ny * 2 - 1) * range) });
  };

  const dotX = ((v.x / (range || 1) + 1) / 2) * 100;
  const dotY = ((v.y / (range || 1) + 1) / 2) * 100;

  return (
    <div className="xypad-wrap">
      <div
        ref={ref}
        className="xypad"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setFromEvent(e.clientX, e.clientY); }}
        onPointerMove={(e) => { if (e.buttons === 1) setFromEvent(e.clientX, e.clientY); }}
      >
        <div className="xypad-cross-h" />
        <div className="xypad-cross-v" />
        <div className="xypad-dot" style={{ left: `${dotX}%`, top: `${dotY}%` }} />
      </div>
      <div className="xypad-vals flex items-center justify-between gap-1">
        <span className="text-xs font-mono">{v.x}, {v.y}</span>
        <div className="flex items-center gap-1">
          <KeyframeToggleBtn property="transform.x" currentValue={v.x} size={11} title="Keyframe Position X" />
          <KeyframeToggleBtn property="transform.y" currentValue={v.y} size={11} title="Keyframe Position Y" />
        </div>
      </div>
      {mobile && <button type="button" className="xypad-reset" onClick={() => onChange({ x: 0, y: 0 })}>Reset to center</button>}
    </div>
  );
}

function UploadControl({ value, onChange }: { value: any; onChange: (v: any) => void }) {
  return (
    <div className="flex items-center gap-1.5 flex-1 justify-end">
      <label className="upload">
        <input
          type="file"
          accept="image/*,image/svg+xml,.svg,.png"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onChange(swapBlobUrl(typeof value === 'string' ? value : undefined, URL.createObjectURL(f)));
            e.target.value = '';
          }}
        />
        <span>{value ? 'Replace file…' : 'Choose file…'}</span>
      </label>
      {value && (
        <button
          type="button"
          className="btn-icon"
          title="Remove file"
          onClick={() => onChange(swapBlobUrl(typeof value === 'string' ? value : undefined, null) ?? '')}
          style={{ width: 26, height: 26, padding: 0 }}
        >
          ✕
        </button>
      )}
    </div>
  );
}

function TextControl({ value, onChange }: { value: any; onChange: (v: any) => void }) {
  return <input className="field" type="text" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
}
