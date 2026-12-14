'use client';

import { useRef } from 'react';
import { useMobileInteractions } from '../MobileInteractions';
import KeyframeToggleBtn from '../KeyframeToggleBtn';
import type { ControlRowProps } from './types';

export function XYPadControl({ def, value, onChange }: ControlRowProps) {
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
