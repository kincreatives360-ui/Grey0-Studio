import { useRef, useState } from 'react';
import { ColorPickerPopover } from './ColorPickerPopover';
import { colorOrGradientCss } from './colorMath';
import type { ColorPickerTriggerProps } from './types';

export function ColorPickerTrigger({
  value,
  gradient,
  activeTab,
  allowGradient = false,
  swatches,
  rainbow = false,
  splitIcon = false,
  title = 'Pick colour',
  className = '',
  noise,
  onChangeSolid,
  onChangeGradient,
  onChangeNoise,
}: ColorPickerTriggerProps) {
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={`cp-trigger ${className}`.trim()}
        title={title}
        aria-label={title}
        style={{
          background: rainbow
            ? 'conic-gradient(from 90deg,#ff0000,#ff8a00,#ffe600,#33dd00,#00d4ff,#0044ff,#cc00ff,#ff0000)'
            : gradient
              ? colorOrGradientCss(gradient)
              : splitIcon
                ? `linear-gradient(135deg, ${value || '#ffffff'} 50%, #1c1c21 50%)`
                : value || '#ffffff',
          boxShadow: splitIcon ? 'inset 0 0 0 1px rgba(128, 128, 128, 0.38)' : undefined,
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (anchor) {
            setAnchor(null);
          } else if (btnRef.current) {
            setAnchor(btnRef.current.getBoundingClientRect());
          }
        }}
      />
      {anchor && (
        <ColorPickerPopover
          anchorRect={anchor}
          value={value}
          gradient={gradient}
          activeTab={activeTab}
          allowGradient={allowGradient}
          swatches={swatches}
          noise={noise}
          onChangeSolid={onChangeSolid}
          onChangeGradient={onChangeGradient}
          onChangeNoise={onChangeNoise}
          onClose={() => setAnchor(null)}
        />
      )}
    </>
  );
}
