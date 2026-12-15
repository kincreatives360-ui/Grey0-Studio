interface ColorPickerFooterProps {
  swatches: string[];
  activeHex: string;
  onSelectSwatch: (hex: string) => void;
  onPickEyedropper: () => void;
}

export function ColorPickerFooter({
  swatches,
  activeHex,
  onSelectSwatch,
  onPickEyedropper,
}: ColorPickerFooterProps) {
  return (
    <div className="cp-foot">
      <div className="cp-swatches">
        {swatches.slice(0, 6).map((c) => (
          <button
            key={`cp-sw-${c}`}
            type="button"
            className={`cp-swatch-dot ${activeHex.toLowerCase() === c.toLowerCase() ? 'on' : ''}`}
            style={{ background: c }}
            title={c}
            onClick={() => onSelectSwatch(c)}
          />
        ))}
      </div>
      <button type="button" className="cp-pick" onClick={onPickEyedropper}>
        ◎ Pick
      </button>
    </div>
  );
}
