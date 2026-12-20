'use client';

import { useRef, useState, type KeyboardEvent } from 'react';
import { useMobileInteractions } from '../MobileInteractions';
import KeyframeToggleBtn from '../KeyframeToggleBtn';
import type { ControlRowProps } from './types';
import { clampControlValue } from '@/lib/controlValues';

function AxisInput({ label, value, min, max, step, onChange }: {
  label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const cancelled = useRef(false);
  const commit = () => {
    if (!cancelled.current && draft !== null && draft.trim() !== '' && Number.isFinite(Number(draft))) {
      onChange(clampControlValue(Number(draft), min, max));
    }
    setDraft(null);
  };
  return <label className="xypad-axis-input">
    <span>{label}</span>
    <input type="number" aria-label={label} min={min} max={max} step={step}
      value={draft ?? value} onFocus={() => { cancelled.current = false; setDraft(String(value)); }}
      onChange={(e) => setDraft(e.target.value)} onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelled.current = true; e.currentTarget.blur(); }
      }} />
  </label>;
}

export function XYPadControl({ def, value, onChange, noKeyframe, studioKeyframeTarget }: ControlRowProps) {
  const { isMobile: mobile } = useMobileInteractions();
  const range = Math.max(1, Math.abs(def.max ?? 400));
  const min = def.min ?? -range;
  const max = def.max ?? range;
  const step = def.step && def.step > 0 ? def.step : 1;
  const clamp = (n: number) => clampControlValue(n, min, max);
  const defaults = typeof def.default === 'object' ? def.default : { x: 0, y: 0 };
  const v = {
    x: clamp(typeof value?.x === 'number' && Number.isFinite(value.x) ? value.x : defaults.x),
    y: clamp(typeof value?.y === 'number' && Number.isFinite(value.y) ? value.y : defaults.y),
  };
  const setFromPointer = (el: HTMLDivElement, x: number, y: number) => {
    const rect = el.getBoundingClientRect();
    const nx = clampControlValue((x - rect.left) / (rect.width || 1), 0, 1);
    const ny = clampControlValue((y - rect.top) / (rect.height || 1), 0, 1);
    onChange({
      x: clamp(min + Math.round((nx * (max - min)) / step) * step),
      y: clamp(min + Math.round((ny * (max - min)) / step) * step),
    });
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const delta = step * (e.shiftKey ? 10 : 1);
    const moves: Record<string, { x: number; y: number }> = {
      ArrowLeft: { x: -delta, y: 0 }, ArrowRight: { x: delta, y: 0 },
      ArrowUp: { x: 0, y: -delta }, ArrowDown: { x: 0, y: delta },
    };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    onChange({ x: clamp(v.x + move.x), y: clamp(v.y + move.y) });
  };
  const percent = (n: number) => ((n - min) / (max - min || 1)) * 100;
  return <div className="xypad-wrap">
    <div className="xypad" tabIndex={0} role="group"
      aria-label={def.label + ' position. Use arrow keys to adjust.'}
      onKeyDown={onKey}
      onPointerDown={(e) => {
        e.currentTarget.dataset.dragging = '1';
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
        setFromPointer(e.currentTarget, e.clientX, e.clientY);
      }}
      onPointerMove={(e) => { if (e.currentTarget.dataset.dragging === '1') setFromPointer(e.currentTarget, e.clientX, e.clientY); }}
      onPointerUp={(e) => {
        delete e.currentTarget.dataset.dragging;
        try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
      }}
      onPointerCancel={(e) => {
        delete e.currentTarget.dataset.dragging;
        try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
      }}>
      <div className="xypad-cross-h" /><div className="xypad-cross-v" />
      <div className="xypad-dot" style={{ left: percent(v.x) + '%', top: percent(v.y) + '%' }} />
    </div>
    <div className="xypad-vals flex items-center gap-1">
      <AxisInput label={def.label + ' X'} value={v.x} min={min} max={max} step={step} onChange={(x) => onChange({ ...v, x })} />
      <AxisInput label={def.label + ' Y'} value={v.y} min={min} max={max} step={step} onChange={(y) => onChange({ ...v, y })} />
      {!noKeyframe && !def.noKeyframe && <div className="flex items-center gap-1">
        <KeyframeToggleBtn property="transform.x" studioTarget={studioKeyframeTarget ? { ...studioKeyframeTarget, prop: 'x' } : undefined}
          currentValue={v.x} size={11} title="Keyframe Position X" />
        <KeyframeToggleBtn property="transform.y" studioTarget={studioKeyframeTarget ? { ...studioKeyframeTarget, prop: 'y' } : undefined}
          currentValue={v.y} size={11} title="Keyframe Position Y" />
      </div>}
    </div>
    {mobile && <button type="button" className="xypad-reset" onClick={() => onChange({ x: clamp(0), y: clamp(0) })}>Reset to center</button>}
  </div>;
}
