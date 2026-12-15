import { useRef } from 'react';
import { clamp, hexToHsv, hsvToHex } from './colorMath';

interface SolidHsvPickerProps {
  hsv: [number, number, number];
  hexDraft: string;
  onHsvChange: (nextHsv: [number, number, number]) => void;
  onHexDraftChange: (raw: string) => void;
  onEmitHex: (hex: string) => void;
}

export function SolidHsvPicker({
  hsv,
  hexDraft,
  onHsvChange,
  onHexDraftChange,
  onEmitHex,
}: SolidHsvPickerProps) {
  const svRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);

  const handleSvPointer = (clientX: number, clientY: number) => {
    const box = svRef.current?.getBoundingClientRect();
    if (!box) return;
    const s = clamp((clientX - box.left) / box.width, 0, 1);
    const v = clamp(1 - (clientY - box.top) / box.height, 0, 1);
    const next: [number, number, number] = [hsv[0], s, v];
    onHsvChange(next);
    onEmitHex(hsvToHex(next[0], next[1], next[2]));
  };

  const handleHuePointer = (clientX: number) => {
    const box = hueRef.current?.getBoundingClientRect();
    if (!box) return;
    const h = clamp(((clientX - box.left) / box.width) * 360, 0, 359.9);
    const next: [number, number, number] = [h, hsv[1], hsv[2]];
    onHsvChange(next);
    onEmitHex(hsvToHex(next[0], next[1], next[2]));
  };

  const pureHueHex = hsvToHex(hsv[0], 1, 1);

  return (
    <>
      <div
        ref={svRef}
        className="cp-sv"
        style={{ backgroundColor: pureHueHex }}
        onPointerDown={(e) => {
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
          handleSvPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (e.buttons !== 1) return;
          handleSvPointer(e.clientX, e.clientY);
        }}
      >
        <div className="cp-sv-w" />
        <div className="cp-sv-b" />
        <div
          className="cp-sv-dot"
          style={{
            left: `${hsv[1] * 100}%`,
            top: `${(1 - hsv[2]) * 100}%`,
          }}
        />
      </div>

      <div
        ref={hueRef}
        className="cp-hue"
        onPointerDown={(e) => {
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
          handleHuePointer(e.clientX);
        }}
        onPointerMove={(e) => {
          if (e.buttons !== 1) return;
          handleHuePointer(e.clientX);
        }}
      >
        <div className="cp-hue-dot" style={{ left: `${(hsv[0] / 360) * 100}%` }} />
      </div>

      <input
        type="text"
        className="cp-hex"
        aria-label="Hex colour"
        value={hexDraft}
        onChange={(e) => {
          const raw = e.target.value;
          onHexDraftChange(raw);
          if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(raw.trim())) {
            const clean = raw.trim().toLowerCase();
            onHsvChange(hexToHsv(clean));
            onEmitHex(clean);
          }
        }}
      />
    </>
  );
}
