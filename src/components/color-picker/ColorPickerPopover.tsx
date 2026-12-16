import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { GradientShape } from '@/lib/gradient';
import { ColorPickerFooter } from './ColorPickerFooter';
import { clamp, hexToHsv, normalizeGradientStops } from './colorMath';
import { pickColorWithEyedropper } from './eyedropper';
import { GradientEditor } from './GradientEditor';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { SolidHsvPicker } from './SolidHsvPicker';
import type { ColorPickerPopoverProps, ColorPickerTab, GradientStopItem, GradientValue } from './types';

function syncLegacyStops(
  stops: GradientStopItem[],
  ang: number,
  shape: GradientShape = 'linear',
  noise = 0,
): GradientValue {
  const sorted = [...stops].sort((a, b) => a.position - b.position);
  return {
    g: true,
    c1: sorted[0]?.color ?? '#ffffff',
    c2: sorted[sorted.length - 1]?.color ?? '#1a1a1e',
    ang,
    shape,
    noise,
    stops: sorted,
  };
}

export function ColorPickerPopover({
  anchorRect,
  value,
  gradient,
  activeTab,
  allowGradient = false,
  swatches = ['#0c0c0e', '#ffffff', '#d2d2d2', '#2565ff'],
  noise,
  onChangeSolid,
  onChangeGradient,
  onChangeNoise,
  onClose,
}: ColorPickerPopoverProps) {
  const [tab, setTab] = useState<ColorPickerTab>(activeTab ?? (gradient ? 'gradient' : 'solid'));
  const [solidNoise, setSolidNoise] = useState<number>(() => Math.max(0, Math.min(1, noise ?? 0)));
  const [gradState, setGradState] = useState<GradientValue>(() => {
    const base: GradientValue = gradient ?? { g: true, c1: value || '#ffffff', c2: '#1a1a1e', ang: 90, shape: 'linear', noise: 0 };
    return syncLegacyStops(normalizeGradientStops(base), base.ang ?? 90, base.shape ?? 'linear', base.noise ?? 0);
  });
  const [activeStopId, setActiveStopId] = useState<string>(() => normalizeGradientStops(gradState)[0].id);

  const stops = normalizeGradientStops(gradState);
  const currentStop = stops.find((s) => s.id === activeStopId) ?? stops[0];
  const activeHex = tab === 'gradient' ? currentStop.color : value || '#000000';
  const [hsv, setHsv] = useState<[number, number, number]>(() => hexToHsv(activeHex));
  const [hexDraft, setHexDraft] = useState(activeHex);

  const popRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    setHexDraft(activeHex);
    const next = hexToHsv(activeHex);
    setHsv((prev) => (next[1] === 0 ? [prev[0], next[1], next[2]] : next));
  }, [activeHex]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (popRef.current?.contains(target)) return;
      // Ignore clicks inside portaled dropdowns (e.g. Gradient Shape) and fallback eyedropper overlays
      if (target.closest('[data-cp-ignore], .app-dropdown-menu')) return;
      onCloseRef.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  useFocusTrap(popRef, { onEscape: onClose });

  const emitHex = (hex: string) => {
    setHexDraft(hex);
    if (tab === 'gradient') {
      const nextStops = stops.map((s) => (s.id === currentStop.id ? { ...s, color: hex } : s));
      const next = syncLegacyStops(nextStops, gradState.ang, gradState.shape, gradState.noise);
      setGradState(next);
      onChangeGradient?.(next);
    } else {
      onChangeSolid(hex);
    }
  };

  const handleEyedropper = () => {
    void pickColorWithEyedropper((picked) => {
      setHsv(hexToHsv(picked));
      emitHex(picked);
    });
  };

  const popW = Math.min(248, Math.max(200, window.innerWidth - 24));
  const popH = Math.min(tab === 'gradient' ? 468 : onChangeNoise ? 332 : 302, window.innerHeight - 24);
  const left = clamp(anchorRect.left - popW / 2 + anchorRect.width / 2, 12, window.innerWidth - popW - 12);
  const top =
    anchorRect.bottom + 8 + popH <= window.innerHeight - 12
      ? anchorRect.bottom + 8
      : clamp(anchorRect.top - popH - 8, 12, window.innerHeight - popH - 12);

  return createPortal(
    <div
      ref={popRef}
      className="cp-pop"
      style={{ position: 'fixed', left, top, width: popW, zIndex: 9999 }}
      role="dialog"
      aria-modal="true"
      aria-label="Colour picker"
    >
      {allowGradient && (
        <div className="cp-tabs" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
          <button
            type="button"
            className={tab === 'solid' ? 'on' : ''}
            onClick={() => {
              setTab('solid');
              onChangeSolid(value || gradState.c1);
            }}
          >
            Solid
          </button>
          <button
            type="button"
            className={tab === 'gradient' ? 'on' : ''}
            onClick={() => {
              setTab('gradient');
              onChangeGradient?.(gradState);
            }}
          >
            Gradient
          </button>
        </div>
      )}

      <SolidHsvPicker
        hsv={hsv}
        hexDraft={hexDraft}
        onHsvChange={setHsv}
        onHexDraftChange={setHexDraft}
        onEmitHex={emitHex}
      />
      {tab === 'solid' && onChangeNoise && (
        <div className="cp-angle-row">
          <span className="lbl">Noise</span>
          <input
            type="range"
            aria-label="Noise"
            min={0}
            max={100}
            step={1}
            value={Math.round(solidNoise * 100)}
            onChange={(e) => {
              const next = Number(e.target.value) / 100;
              setSolidNoise(next);
              onChangeNoise(next);
            }}
          />
          <span className="val">{Math.round(solidNoise * 100)}%</span>
        </div>
      )}
      {tab === 'gradient' && (
        <GradientEditor
          gradState={gradState}
          activeStopId={currentStop.id}
          onSelectStop={setActiveStopId}
          onChangeStops={(nextStops, nextSelectedId) => {
            const next = syncLegacyStops(nextStops, gradState.ang, gradState.shape, gradState.noise);
            setGradState(next);
            if (nextSelectedId) setActiveStopId(nextSelectedId);
            onChangeGradient?.(next);
          }}
          onChangeAngle={(ang) => {
            const next = syncLegacyStops(stops, ang, gradState.shape, gradState.noise);
            setGradState(next);
            onChangeGradient?.(next);
          }}
          onChangeShape={(shape) => {
            const next = syncLegacyStops(stops, gradState.ang, shape, gradState.noise);
            setGradState(next);
            onChangeGradient?.(next);
          }}
          onChangeNoise={(noise) => {
            const next = syncLegacyStops(stops, gradState.ang, gradState.shape, noise);
            setGradState(next);
            onChangeGradient?.(next);
          }}
        />
      )}

      <ColorPickerFooter
        swatches={swatches}
        activeHex={activeHex}
        onSelectSwatch={(c) => {
          setHsv(hexToHsv(c));
          emitHex(c);
        }}
        onPickEyedropper={handleEyedropper}
      />
    </div>,
    document.body,
  );
}
