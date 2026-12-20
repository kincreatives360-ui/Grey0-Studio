'use client';

import { useRef, useState, useEffect } from 'react';
import { useSceneStore } from '@/store/useSceneStore';
import {
  EASING_PRESETS,
  EASING_MAP,
  SPRING_PRESETS,
  resolveEasing,
  easingBezier,
  sampleEasing,
  type Bezier,
  type EasingSpec,
} from '@/lib/easing';
import CollapsibleSection from './CollapsibleSection';
import AppDropdown from './AppDropdown';

// SVG unit square is 0..100; the viewBox adds padding so overshoot/spring
// curves that leave [0,1] stay visible.
const VB = { x: -16, y: -26, w: 132, h: 152 };

// Build an SVG polyline path for a curve fn across x∈[0,1].
function curvePath(fn: (t: number) => number, n = 48): string {
  return sampleEasing(fn, n)
    .map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${(x * 100).toFixed(2)} ${((1 - y) * 100).toFixed(2)}`)
    .join(' ');
}

// A small preset preview curve (own tiny viewBox with padding).
function MiniCurve({ spec }: { spec: EasingSpec }) {
  const fn = resolveEasing(spec);
  const d = sampleEasing(fn, 24)
    .map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${(x * 24).toFixed(2)} ${((1 - y) * 24).toFixed(2)}`)
    .join(' ');
  return (
    <svg className="ez-mini" viewBox="-4 -8 32 40" preserveAspectRatio="none" aria-hidden>
      <path d={d} />
    </svg>
  );
}

export default function EasingPanel() {
  const easing = useSceneStore((s) => s.easing);
  const setEasing = useSceneStore((s) => s.setEasing);
  const resetValues = useSceneStore((s) => s.resetValues);

  const activePreset = EASING_MAP[easing.id];
  const isSpringMode = easing.id === 'spring-physics';
  const initialTab: 'defaults' | 'custom' =
    activePreset?.group === 'signature' ? 'defaults' : 'custom';
  const [tab, setTab] = useState<'defaults' | 'custom'>(initialTab);
  const springParams = easing.spring ?? { preset: 'pop', bounce: 0.32, duration: 0.5 };

  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<0 | 1 | null>(null);

  const bezier = easingBezier(easing);        // null for physics curves
  const fn = resolveEasing(easing);

  // Live motion simulation
  const [previewT, setPreviewT] = useState(0);
  const [copied, setCopied] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    let raf = 0;
    let start = performance.now();
    const tick = (now: number) => {
      const elapsed = (now - start) / 1600; // 1.6s loop
      setPreviewT(elapsed % 1);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // ---- handle dragging ----
  const pointFromEvent = (clientX: number, clientY: number): [number, number] | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const svgX = VB.x + ((clientX - rect.left) / rect.width) * VB.w;
    const svgY = VB.y + ((clientY - rect.top) / rect.height) * VB.h;
    const nx = Math.max(0, Math.min(1, svgX / 100));      // x locked to [0,1]
    const ny = Math.max(-0.4, Math.min(1.4, 1 - svgY / 100)); // y may overshoot
    return [Number(nx.toFixed(3)), Number(ny.toFixed(3))];
  };

  const updateHandle = (which: 0 | 1, clientX: number, clientY: number) => {
    const pt = pointFromEvent(clientX, clientY);
    if (!pt) return;
    const [nx, ny] = pt;
    const b: Bezier = (bezier ?? [0.25, 0.25, 0.75, 0.75]).slice() as Bezier;
    if (which === 0) { b[0] = nx; b[1] = ny; } else { b[2] = nx; b[3] = ny; }
    setEasing({ id: 'custom', bezier: b });
  };

  const onInput = (i: number, raw: string) => {
    const val = Number(raw);
    if (Number.isNaN(val)) return;
    const b: Bezier = (bezier ?? [0.25, 0.25, 0.75, 0.75]).slice() as Bezier;
    b[i] = i % 2 === 0 ? Math.max(0, Math.min(1, val)) : val; // clamp x, free y
    setEasing({ id: 'custom', bezier: b });
  };

  const signature = EASING_PRESETS.filter((p) => p.group === 'signature');
  const standard = EASING_PRESETS.filter((p) => p.group === 'standard');
  const physics = EASING_PRESETS.filter((p) => p.group === 'physics');

  // handle pixel positions in viewBox units
  const hx1 = (bezier?.[0] ?? 0) * 100, hy1 = (1 - (bezier?.[1] ?? 0)) * 100;
  const hx2 = (bezier?.[2] ?? 1) * 100, hy2 = (1 - (bezier?.[3] ?? 1)) * 100;

  const currentVal = fn(previewT);
  const tracerX = previewT * 100;
  const tracerY = (1 - currentVal) * 100;

  return (
    <CollapsibleSection title="Easing" defaultOpen={false}>
      <div className="ez-body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--gap-row, 12px)' }}>
        {/* ---- Curve / Spring Mode Switch ---- */}
        <div className="segmented ez-tabs">
          <button
            type="button"
            className={`seg ${!isSpringMode ? 'active' : ''}`}
            onClick={() => {
              if (isSpringMode) setEasing({ id: 'flow' });
            }}
          >
            Curve
          </button>
          <button
            type="button"
            className={`seg ${isSpringMode ? 'active' : ''}`}
            onClick={() => {
              if (!isSpringMode) {
                setEasing({ id: 'spring-physics', spring: springParams });
              }
            }}
          >
            Spring
          </button>
        </div>

        {/* ---- curve editor ---- */}
        <div
          className="ez-editor"
          onPointerMove={(e) => {
            if (dragging.current === null) return;
            updateHandle(dragging.current, e.clientX, e.clientY);
          }}
          onPointerUp={() => { dragging.current = null; }}
          onPointerCancel={() => { dragging.current = null; }}
        >
          <svg
            ref={svgRef}
            className="ez-svg"
            viewBox={`${VB.x} ${VB.y} ${VB.w} ${VB.h}`}
            preserveAspectRatio="none"
          >
            {/* dotted grid */}
            {[0, 25, 50, 75, 100].map((gx) =>
              [0, 25, 50, 75, 100].map((gy) => (
                <circle key={`${gx}-${gy}`} className="ez-grid-dot" cx={gx} cy={gy} r={0.9} />
              ))
            )}
            {/* curve */}
            <path className="ez-curve" d={curvePath(fn)} />

            {/* animated tracer dot */}
            <circle
              cx={tracerX}
              cy={tracerY}
              r={3.4}
              fill="var(--accent, #6366f1)"
              stroke="#ffffff"
              strokeWidth={1}
            />

            {/* handles (bezier curves only) */}
            {bezier && (
              <>
                <line className="ez-guide" x1={0} y1={100} x2={hx1} y2={hy1} />
                <line className="ez-guide" x1={100} y1={0} x2={hx2} y2={hy2} />
                <circle
                  className="ez-handle"
                  cx={hx1} cy={hy1} r={4.2}
                  onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); dragging.current = 0; }}
                />
                <circle
                  className="ez-handle"
                  cx={hx2} cy={hy2} r={4.2}
                  onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); dragging.current = 1; }}
                />
              </>
            )}
          </svg>
        </div>

        {/* ---- live motion feeler strip ---- */}
        <div className="ez-preview-strip" title="Live easing momentum preview">
          <div
            className="ez-preview-dot"
            style={{
              left: `${Math.max(0, Math.min(100, currentVal * 100))}%`,
            }}
          />
        </div>

        {/* ---- Spring Controls vs Bezier Controls ---- */}
        {isSpringMode ? (
          <>
            <div className="ctl-row">
              <label className="ctl-label">Bounce</label>
              <div className="flex items-center gap-2 flex-1">
                <input
                  type="range"
                  min={0}
                  max={0.9}
                  step={0.01}
                  value={springParams.bounce}
                  onChange={(e) => setEasing({
                    id: 'spring-physics',
                    spring: { ...springParams, preset: 'custom', bounce: Number(e.target.value) },
                  })}
                  className="flex-1"
                />
                <span className="text-xs font-mono w-10 text-right">{Math.round(springParams.bounce * 100)}%</span>
              </div>
            </div>
            <div className="ctl-row">
              <label className="ctl-label">Duration</label>
              <div className="flex items-center gap-2 flex-1">
                <input
                  type="range"
                  min={0.2}
                  max={2.0}
                  step={0.05}
                  value={springParams.duration}
                  onChange={(e) => setEasing({
                    id: 'spring-physics',
                    spring: { ...springParams, preset: 'custom', duration: Number(e.target.value) },
                  })}
                  className="flex-1"
                />
                <span className="text-xs font-mono w-10 text-right">{springParams.duration.toFixed(2)}s</span>
              </div>
            </div>
            <div className="ctl-row">
              <label className="ctl-label">Preset</label>
              <AppDropdown
                ariaLabel="Spring preset"
                value={springParams.preset ?? 'custom'}
                options={[
                  { value: 'custom', label: 'Custom', disabled: true },
                  ...SPRING_PRESETS.map((sp) => ({ value: sp.id, label: sp.label })),
                ]}
                onChange={(val) => {
                  const sp = SPRING_PRESETS.find((item) => item.id === val);
                  if (!sp) return;
                  setEasing({
                    id: 'spring-physics',
                    spring: { preset: sp.id, bounce: sp.bounce, duration: sp.duration },
                  });
                }}
              />
            </div>
          </>
        ) : (
          <>
            {/* ---- numeric control points ---- */}
            <div className="ez-nums">
              {[0, 1, 2, 3].map((i) => (
                <input
                  key={i}
                  className="ez-num"
                  type="number"
                  step={0.01}
                  value={bezier ? bezier[i].toFixed(2) : ''}
                  placeholder="—"
                  disabled={!bezier}
                  onChange={(e) => onInput(i, e.target.value)}
                />
              ))}
            </div>

            {/* ---- Flip & Copy CSS cubic-bezier buttons ---- */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className="ez-copy-btn flex-1"
                disabled={!bezier}
                onClick={() => {
                  if (!bezier) return;
                  const flipped: Bezier = [
                    Number((1 - bezier[2]).toFixed(3)),
                    Number((1 - bezier[3]).toFixed(3)),
                    Number((1 - bezier[0]).toFixed(3)),
                    Number((1 - bezier[1]).toFixed(3)),
                  ];
                  setEasing({ id: 'custom', bezier: flipped });
                }}
              >
                Flip curve
              </button>
              <button
                type="button"
                className="ez-copy-btn flex-1"
                onClick={() => {
                  const text = bezier
                    ? `cubic-bezier(${bezier.map((v) => v.toFixed(2)).join(', ')})`
                    : `/* ${easing.id} */`;
                  try {
                    const p = navigator.clipboard?.writeText(text);
                    if (p) {
                      void p.then(() => {
                        setCopied(true);
                        if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
                        copiedTimerRef.current = window.setTimeout(() => {
                          copiedTimerRef.current = null;
                          setCopied(false);
                        }, 1600);
                      }).catch(() => {});
                    }
                  } catch {}
                }}
              >
                {copied ? '✓ Copied' : 'Copy CSS'}
              </button>
            </div>

            {/* ---- Defaults / Custom tabs ---- */}
            <div className="segmented ez-tabs">
              <button type="button" className={`seg ${tab === 'defaults' ? 'active' : ''}`} onClick={() => setTab('defaults')}>Defaults</button>
              <button type="button" className={`seg ${tab === 'custom' ? 'active' : ''}`} onClick={() => setTab('custom')}>Custom</button>
            </div>

            {/* ---- preset list ---- */}
            {tab === 'defaults' ? (
              <div className="ez-list">
                {signature.map((p) => (
                  <PresetRow key={p.id} id={p.id} label={p.label} active={easing.id === p.id} onPick={() => setEasing({ id: p.id })} />
                ))}
              </div>
            ) : (
              <div className="ez-list">
                <div className="ez-group-label">Standard</div>
                {standard.map((p) => (
                  <PresetRow key={p.id} id={p.id} label={p.label} active={easing.id === p.id} onPick={() => setEasing({ id: p.id })} />
                ))}
                <div className="ez-group-label">Physics</div>
                {physics.map((p) => (
                  <PresetRow key={p.id} id={p.id} label={p.label} active={easing.id === p.id} onPick={() => setEasing({ id: p.id })} />
                ))}
              </div>
            )}
          </>
        )}

        {easing.id === 'custom' && <div className="ez-custom-tag">Custom curve</div>}

        {/* ---- reset ---- */}
        <button className="ez-reset" onClick={resetValues}>
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
            <path d="M3 8a5 5 0 1 1 1.5 3.5M3 8V4.5M3 8h3.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Reset all values
        </button>
      </div>
    </CollapsibleSection>
  );
}

function PresetRow({ id, label, active, onPick }: { id: string; label: string; active: boolean; onPick: () => void }) {
  return (
    <button className={`ez-item ${active ? 'active' : ''}`} onClick={onPick}>
      <span className="ez-item-label">{label}</span>
      <MiniCurve spec={{ id }} />
    </button>
  );
}
