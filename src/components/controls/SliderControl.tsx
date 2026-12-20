'use client';

import { useRef, useState } from 'react';
import MobileSheet from '../MobileSheet';
import { useMobileInteractions } from '../MobileInteractions';
import KeyframeToggleBtn from '../KeyframeToggleBtn';
import type { ControlRowProps } from './types';

export function SliderControl({ def, value, onChange, propertyKey, noKeyframe, studioKeyframeTarget }: ControlRowProps) {
  const { isMobile: mobile } = useMobileInteractions();
  const min = def.min ?? 0, max = def.max ?? 100, step = def.step ?? 1;
  const trackRef = useRef<HTMLDivElement>(null);
  const exactButtonRef = useRef<HTMLButtonElement>(null);
  const [editing, setEditing] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [draft, setDraft] = useState(String(value));
  const [dragging, setDragging] = useState(false);
  const rawNum = Number(value);
  const num = Number.isFinite(rawNum) ? rawNum : (Number(def.default) || 0);
  const pct = Math.max(0, Math.min(100, ((num - min) / (max - min || 1)) * 100));
  const signed = min < 0 && max > 0;
  const zeroPct = signed ? (-min / (max - min || 1)) * 100 : 0;
  const fillLeft = signed ? Math.min(pct, zeroPct) : 0;
  const fillWidth = signed ? Math.abs(pct - zeroPct) : pct;
  const decimals = def.precision ?? (step < 1 ? Math.min(3, Math.ceil(-Math.log10(step))) : 0);
  const [inputVal, setInputVal] = useState(String(Number(num.toFixed(decimals))));
  const cancelledEdit = useRef(false);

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
    const snapped = min + Math.round((t * (max - min)) / effectiveStep) * effectiveStep;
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

  const showKeyframeBtn = !noKeyframe && !def.noKeyframe && (Boolean(studioKeyframeTarget) || resolvedProp !== null);

  return (
    <div className="ctl-row ctl-row-slider" title={def.description}>
      <div className="ctl-slider-header">
        <div className="flex items-center gap-1">
          {showKeyframeBtn && (
            <KeyframeToggleBtn
              property={studioKeyframeTarget?.prop ?? resolvedProp!}
              studioTarget={studioKeyframeTarget}
              currentValue={
                studioKeyframeTarget?.prop === 'opacity' || resolvedProp === 'opacity'
                  ? (max > 1 ? num / 100 : num)
                  : num
              }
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
            aria-label={`${def.label} exact value`}
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => {
              setInputVal(e.target.value);
            }}
            onBlur={() => {
              if (cancelledEdit.current) { setEditing(false); return; }
              const parsed = parseFloat(inputVal);
              if (Number.isFinite(parsed)) {
                onChange(clampValue(parsed));
              }
              setEditing(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.currentTarget.blur();
                requestAnimationFrame(() => exactButtonRef.current?.focus());
              } else if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                cancelledEdit.current = true;
                setEditing(false);
                requestAnimationFrame(() => exactButtonRef.current?.focus());
              }
            }}
          />
        ) : (
          <button
            ref={exactButtonRef}
            type="button"
            className="sval"
            title="Click to type exact number, double-click slider to reset"
            aria-label={`Edit ${def.label} exact value, ${num.toFixed(decimals)}${def.unit ?? ''}`}
            onClick={(e) => {
              e.stopPropagation();
              if (mobile) {
                openExact();
              } else {
                cancelledEdit.current = false;
                setInputVal(String(Number(num.toFixed(decimals))));
                setEditing(true);
              }
            }}
          >
            {num.toFixed(decimals)}{def.unit ?? ''}
          </button>
        )}
      </div>

      <div className="ctl-input">
        <div
          ref={trackRef}
          className={`strack ${mobile ? 'strack-mobile' : ''} ${dragging ? 'is-dragging' : ''}`}
          tabIndex={0}
          role="slider"
          aria-label={def.label}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={Math.max(min, Math.min(max, num))}
          aria-valuetext={`${num.toFixed(decimals)}${def.unit ?? ''}`}
          onPointerDown={(e) => {
            if (editing) return;
            (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
            setDragging(true);
            setFromX(e.clientX, e.shiftKey);
          }}
          onPointerMove={(e) => { if (!editing && dragging) setFromX(e.clientX, e.shiftKey); }}
          onPointerUp={(e) => {
            setDragging(false);
            try { (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId); } catch {}
          }}
          onPointerCancel={(e) => {
            setDragging(false);
            try { (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId); } catch {}
          }}
          onKeyDown={(e) => {
            if (editing) return;
            if (e.key === 'Home' || e.key === 'End') {
              e.preventDefault();
              onChange(e.key === 'Home' ? min : max);
              return;
            }
            if (!['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
            e.preventDefault();
            const sign = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1;
            const delta = step * (e.shiftKey ? 0.1 : 1) * sign;
            onChange(clampValue(num + delta));
          }}
          onDoubleClick={() => {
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
              aria-label={def.label + ' exact value'}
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
