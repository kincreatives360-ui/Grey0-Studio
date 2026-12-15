'use client';

import { useUIStore } from '@/store/useUIStore';
import { ColorPickerTrigger } from '@/components/color-picker';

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

export function ColorControl({ value, onChange }: { value: any; onChange: (v: any) => void }) {
  const safeHex = normalizeColorHex(value);
  const customPalette = useUIStore((s) => s.customPalette);
  const addPaletteColor = useUIStore((s) => s.addPaletteColor);
  const removePaletteColor = useUIStore((s) => s.removePaletteColor);

  return (
    <div className="flex flex-col gap-1.5 flex-1">
      <div className="color">
        <ColorPickerTrigger value={safeHex} onChangeSolid={onChange} />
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
