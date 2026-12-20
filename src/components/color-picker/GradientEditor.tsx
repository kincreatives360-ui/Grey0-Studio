import { useRef } from 'react';
import { Plus, X } from 'lucide-react';
import type { GradientShape } from '@/lib/gradient';
import AppDropdown from '../AppDropdown';
import { clamp, gradientStopsCss, interpolateHexAt, normalizeGradientStops } from './colorMath';
import type { GradientStopItem, GradientValue } from './types';

const MAX_STOPS = 8;

const GRADIENT_SHAPES: { id: GradientShape; label: string }[] = [
  { id: 'linear', label: 'Linear' },
  { id: 'radial', label: 'Radial' },
  { id: 'reflected', label: 'Reflected' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'conic', label: 'Conic' },
  { id: 'mesh', label: 'Mesh' },
];

interface GradientEditorProps {
  gradState: GradientValue;
  activeStopId: string;
  onSelectStop: (stopId: string) => void;
  onChangeStops: (stops: GradientStopItem[], nextSelectedId?: string) => void;
  onChangeAngle: (angle: number) => void;
  onChangeShape: (shape: GradientShape) => void;
  onChangeNoise: (noise: number) => void;
}

export function GradientEditor({
  gradState,
  activeStopId,
  onSelectStop,
  onChangeStops,
  onChangeAngle,
  onChangeShape,
  onChangeNoise,
}: GradientEditorProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const stops = normalizeGradientStops(gradState);
  const activeStop = stops.find((s) => s.id === activeStopId) ?? stops[0];
  const activeShape: GradientShape = gradState.shape ?? 'linear';
  const stopOpacityPct = Math.round((activeStop.opacity ?? 1) * 100);
  const noisePct = Math.round((gradState.noise ?? 0) * 100);

  const posFromClientX = (clientX: number): number => {
    const rect = barRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 0.5;
    return clamp((clientX - rect.left) / rect.width, 0, 1);
  };

  const addStopAt = (pos: number) => {
    if (stops.length >= MAX_STOPS) return;
    const p = clamp(pos, 0, 1);
    const id = `stop-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const nextColor = interpolateHexAt(stops, p);
    const nextStops = [...stops, { id, color: nextColor, position: p, opacity: 1 }].sort((a, b) => a.position - b.position);
    onChangeStops(nextStops, id);
  };

  const addBetweenActive = () => {
    if (stops.length >= MAX_STOPS) return;
    const idx = stops.findIndex((s) => s.id === activeStop.id);
    const nextIdx = idx >= 0 && idx < stops.length - 1 ? idx + 1 : Math.max(0, idx - 1);
    const midPos = (stops[idx].position + stops[nextIdx].position) / 2;
    addStopAt(midPos);
  };

  const removeStop = (id: string) => {
    if (stops.length <= 2) return;
    const idx = stops.findIndex((s) => s.id === id);
    const nextStops = stops.filter((s) => s.id !== id);
    const fallback = nextStops[Math.max(0, Math.min(idx, nextStops.length - 1))];
    onChangeStops(nextStops, id === activeStop.id ? fallback?.id : undefined);
  };

  const updateStopPos = (id: string, pos: number) => {
    const p = clamp(pos, 0, 1);
    const nextStops = stops
      .map((s) => (s.id === id ? { ...s, position: p } : s))
      .sort((a, b) => a.position - b.position);
    onChangeStops(nextStops);
  };

  const updateStopOpacity = (id: string, opacity01: number) => {
    const op = clamp(opacity01, 0, 1);
    const nextStops = stops.map((s) => (s.id === id ? { ...s, opacity: op } : s));
    onChangeStops(nextStops);
  };

  return (
    <>
      <div className="cp-shape-row">
        <span className="lbl">Shape</span>
        <AppDropdown
          className="cp-shape-select"
          ariaLabel="Gradient shape"
          value={activeShape}
          options={GRADIENT_SHAPES.map((s) => ({ value: s.id, label: s.label }))}
          onChange={(val) => onChangeShape(val as GradientShape)}
        />
      </div>

      <div
        ref={barRef}
        className="cp-grad-bar-wrap"
        title="Click anywhere on the bar to add a colour stop; drag stops to reposition"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('.cp-grad-handle')) return;
          addStopAt(posFromClientX(e.clientX));
        }}
      >
        <div
          className="cp-grad-bar"
          style={{ background: `linear-gradient(to right, ${gradientStopsCss(stops)})` }}
        />
        {stops.map((stop) => {
          const isSelected = stop.id === activeStop.id;
          return (
            <button
              key={stop.id}
              type="button"
              className={`cp-grad-handle ${isSelected ? 'on' : ''}`}
              style={{ left: `${stop.position * 100}%`, background: stop.color }}
              aria-label={`Gradient stop at ${Math.round(stop.position * 100)}%`}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.dataset.dragging = '1';
                onSelectStop(stop.id);
                try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
              }}
              onPointerMove={(e) => {
                if (e.currentTarget.dataset.dragging !== '1') return;
                updateStopPos(stop.id, posFromClientX(e.clientX));
              }}
              onPointerUp={(e) => {
                delete e.currentTarget.dataset.dragging;
                try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
              }}
              onPointerCancel={(e) => {
                delete e.currentTarget.dataset.dragging;
                try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
              }}
            />
          );
        })}
      </div>

      <div className="cp-grad-stops-bar">
        <div className="cp-grad-stops-list">
          {stops.map((stop) => {
            const isSelected = stop.id === activeStop.id;
            return (
              <button
                key={stop.id}
                type="button"
                className={`cp-grad-stop-chip ${isSelected ? 'on' : ''}`}
                style={{ background: stop.color, opacity: stop.opacity ?? 1 }}
                title={`${stop.color} · ${Math.round((stop.opacity ?? 1) * 100)}% · ${Math.round(stop.position * 100)}%`}
                aria-label={`Select stop ${stop.color}`}
                onClick={() => onSelectStop(stop.id)}
              />
            );
          })}
        </div>
        <div className="cp-grad-stop-actions">
          <button
            type="button"
            className="cp-grad-act-btn"
            onClick={addBetweenActive}
            disabled={stops.length >= MAX_STOPS}
            title={stops.length >= MAX_STOPS ? 'Maximum 8 stops' : 'Add colour stop in between'}
            aria-label="Add colour stop"
          >
            <Plus size={11} />
          </button>
          <button
            type="button"
            className="cp-grad-act-btn"
            onClick={() => removeStop(activeStop.id)}
            disabled={stops.length <= 2}
            title={stops.length <= 2 ? 'Minimum 2 stops required' : 'Remove selected colour stop'}
            aria-label="Remove colour stop"
          >
            <X size={11} />
          </button>
        </div>
      </div>

      <div className="cp-angle-row">
        <span className="lbl">Opacity</span>
        <input
          type="range"
          aria-label="Gradient stop opacity"
          min={0}
          max={100}
          step={1}
          value={stopOpacityPct}
          onChange={(e) => updateStopOpacity(activeStop.id, Number(e.target.value) / 100)}
        />
        <span className="val">{stopOpacityPct}%</span>
      </div>

      <div className="cp-angle-row">
        <span className="lbl">Noise</span>
        <input
          type="range"
          aria-label="Gradient noise"
          min={0}
          max={100}
          step={1}
          value={noisePct}
          onChange={(e) => onChangeNoise(Number(e.target.value) / 100)}
        />
        <span className="val">{noisePct}%</span>
      </div>

      <div className="cp-angle-row">
        <span className="lbl">Angle</span>
        <input
          type="range"
          aria-label="Gradient angle"
          min={0}
          max={360}
          step={1}
          value={gradState.ang}
          onChange={(e) => onChangeAngle(Number(e.target.value))}
        />
        <span className="val">{gradState.ang}°</span>
      </div>
    </>
  );
}
