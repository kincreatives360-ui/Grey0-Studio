'use client';

import { useRef, useState } from 'react';
import { clamp } from '@/lib/motion';
import type { Bezier } from '@/lib/easing';
import type { Keyframe, KeyframeEasing } from '@/lib/tracks';

interface StudioCurveEditorProps {
  keyframe: Keyframe<number> | null;
  onChangeCurve: (easing: KeyframeEasing, bezier?: Bezier) => void;
}

const PRESETS: Array<{ label: string; easing: KeyframeEasing; bezier: Bezier }> = [
  { label: 'Linear', easing: 'linear', bezier: [0.25, 0.25, 0.75, 0.75] },
  { label: 'Smooth', easing: 'bezier', bezier: [0.42, 0, 0.58, 1] },
  { label: 'Snap', easing: 'bezier', bezier: [0.85, 0, 0.15, 1] },
  { label: 'Overshoot', easing: 'bezier', bezier: [0.34, 1.38, 0.64, 1] },
];

export default function StudioCurveEditor({ keyframe, onChangeCurve }: StudioCurveEditorProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState<'p1' | 'p2' | null>(null);

  if (!keyframe) {
    return (
      <div className="st-curve-empty">
        Add or click a diamond keyframe (◆) in the Dope Sheet to edit its Bezier easing curve.
      </div>
    );
  }

  const bez: Bezier = keyframe.bezier ?? [0.42, 0, 0.58, 1];
  const W = 220;
  const H = 112;
  const padX = 16;
  const padY = 18;
  const iw = W - padX * 2;
  const ih = H - padY * 2;

  const toSvg = (nx: number, ny: number) => ({
    x: padX + nx * iw,
    y: padY + (1 - ny) * ih,
  });

  const p0 = toSvg(0, 0);
  const p1 = toSvg(bez[0], bez[1]);
  const p2 = toSvg(bez[2], bez[3]);
  const p3 = toSvg(1, 1);

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const nx = clamp((e.clientX - rect.left - padX) / iw, 0, 1);
    const ny = clamp(1 - (e.clientY - rect.top - padY) / ih, -0.45, 1.45);
    const next: Bezier =
      dragging === 'p1'
        ? [Number(nx.toFixed(2)), Number(ny.toFixed(2)), bez[2], bez[3]]
        : [bez[0], bez[1], Number(nx.toFixed(2)), Number(ny.toFixed(2))];
    onChangeCurve('bezier', next);
  };

  return (
    <div className="st-curve-wrap">
      <svg
        ref={svgRef}
        className="st-curve-svg"
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        onPointerMove={handlePointerMove}
        onPointerUp={() => setDragging(null)}
        onPointerLeave={() => setDragging(null)}
      >
        <rect x={padX} y={padY} width={iw} height={ih} rx={4} fill="var(--card-inset)" stroke="var(--line)" />
        <line x1={p0.x} y1={p0.y} x2={p3.x} y2={p3.y} stroke="var(--line)" strokeDasharray="3 3" />
        <line x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="var(--fg-muted)" strokeWidth={1.2} />
        <line x1={p3.x} y1={p3.y} x2={p2.x} y2={p2.y} stroke="var(--fg-muted)" strokeWidth={1.2} />
        <path
          d={`M ${p0.x} ${p0.y} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${p3.x} ${p3.y}`}
          fill="none"
          stroke="var(--accent, #60a5fa)"
          strokeWidth={2.2}
        />
        <circle
          cx={p1.x}
          cy={p1.y}
          r={5.5}
          fill="var(--fg)"
          stroke="var(--card)"
          strokeWidth={2}
          style={{ cursor: 'grab' }}
          onPointerDown={(e) => {
            e.stopPropagation();
            setDragging('p1');
            try { svgRef.current?.setPointerCapture(e.pointerId); } catch { /* noop */ }
          }}
        />
        <circle
          cx={p2.x}
          cy={p2.y}
          r={5.5}
          fill="var(--accent, #60a5fa)"
          stroke="var(--card)"
          strokeWidth={2}
          style={{ cursor: 'grab' }}
          onPointerDown={(e) => {
            e.stopPropagation();
            setDragging('p2');
            try { svgRef.current?.setPointerCapture(e.pointerId); } catch { /* noop */ }
          }}
        />
      </svg>

      <div className="st-curve-controls">
        <div className="st-curve-meta">
          <span>Frame {keyframe.frame}</span>
          <span>[{bez.map((n) => n.toFixed(2)).join(', ')}]</span>
        </div>
        <div className="st-curve-presets">
          {PRESETS.map((pr) => (
            <button
              key={pr.label}
              type="button"
              className="st-curve-preset-btn"
              onClick={() => onChangeCurve(pr.easing, pr.bezier)}
            >
              {pr.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
