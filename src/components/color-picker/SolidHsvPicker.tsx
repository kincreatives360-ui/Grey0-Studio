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
  const svDraggingRef = useRef(false);
  const hueDraggingRef = useRef(false);

  const handleSvPointer = (clientX: number, clientY: number) => {
    const box = svRef.current?.getBoundingClientRect();
    if (!box || box.width <= 0 || box.height <= 0) return;
    const s = clamp((clientX - box.left) / box.width, 0, 1);
    const v = clamp(1 - (clientY - box.top) / box.height, 0, 1);
    const next: [number, number, number] = [hsv[0], s, v];
    onHsvChange(next);
    onEmitHex(hsvToHex(next[0], next[1], next[2]));
  };

  const handleHuePointer = (clientX: number) => {
    const box = hueRef.current?.getBoundingClientRect();
    if (!box || box.width <= 0) return;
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
        role="slider"
        tabIndex={0}
        aria-label="Saturation and brightness"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(hsv[1] * 100)}
        aria-valuetext={`Saturation ${Math.round(hsv[1] * 100)}%, Brightness ${Math.round(hsv[2] * 100)}%`}
        style={{ backgroundColor: pureHueHex }}
        onPointerDown={(e) => {
          svDraggingRef.current = true;
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
          handleSvPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (!svDraggingRef.current) return;
          handleSvPointer(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          svDraggingRef.current = false;
          try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
        }}
        onPointerCancel={(e) => {
          svDraggingRef.current = false;
          try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
        }}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 0.1 : 0.02;
          let s = hsv[1];
          let v = hsv[2];
          if (e.key === 'ArrowRight') s = clamp(s + step, 0, 1);
          else if (e.key === 'ArrowLeft') s = clamp(s - step, 0, 1);
          else if (e.key === 'ArrowUp') v = clamp(v + step, 0, 1);
          else if (e.key === 'ArrowDown') v = clamp(v - step, 0, 1);
          else return;
          e.preventDefault();
          const next: [number, number, number] = [hsv[0], s, v];
          onHsvChange(next);
          onEmitHex(hsvToHex(next[0], next[1], next[2]));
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
        role="slider"
        tabIndex={0}
        aria-label="Hue"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(hsv[0])}
        onPointerDown={(e) => {
          hueDraggingRef.current = true;
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
          handleHuePointer(e.clientX);
        }}
        onPointerMove={(e) => {
          if (!hueDraggingRef.current) return;
          handleHuePointer(e.clientX);
        }}
        onPointerUp={(e) => {
          hueDraggingRef.current = false;
          try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
        }}
        onPointerCancel={(e) => {
          hueDraggingRef.current = false;
          try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
        }}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 15 : 3;
          let h = hsv[0];
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') h = clamp(h + step, 0, 359.9);
          else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') h = clamp(h - step, 0, 359.9);
          else if (e.key === 'Home') h = 0;
          else if (e.key === 'End') h = 359.9;
          else return;
          e.preventDefault();
          const next: [number, number, number] = [h, hsv[1], hsv[2]];
          onHsvChange(next);
          onEmitHex(hsvToHex(next[0], next[1], next[2]));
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
