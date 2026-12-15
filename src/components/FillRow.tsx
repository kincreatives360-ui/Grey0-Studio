'use client';

import type { FillSpec } from '@/store/use3DStore';
import { createGradientSpec, type GradientSpec } from '@/lib/gradient';
import { ColorPickerTrigger } from './color-picker';
import AppDropdown from './AppDropdown';

// One colour/fill row — the single shared pattern for BOTH model parts and the
// background. Type (Original / Solid / Linear / Radial) + start/centre colour +
// end/edge colour (gradients only). `allowNone` shows the Original option
// (parts revert to the model's own colour); the background has no Original.
export interface FillRowProps {
  label: string;
  fill: FillSpec | undefined;               // undefined = Original
  allowNone?: boolean;
  allowTransparent?: boolean;
  onType: (type: 'none' | 'solid' | 'linear' | 'radial' | 'transparent') => void;
  onColor: (which: 'c1' | 'c2', hex: string) => void;
  onGradient?: (gradient: GradientSpec) => void;
  selected?: boolean;
  onEnter?: () => void;
  onLeave?: () => void;
}

export default function FillRow({ label, fill, allowNone, allowTransparent, onType, onColor, onGradient, selected, onEnter, onLeave }: FillRowProps) {
  const type: string = fill ? fill.type : 'none';
  const c1 = fill?.c1 ?? '#cccccc';
  const c2 = fill?.c2 ?? '#ffffff';
  const isGrad = type === 'linear' || type === 'radial';

  return (
    <div
      className={`mc-color-row ${selected ? 'sel' : ''}`}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
    >
      <span className="mc-color-name" title={label}>{label}</span>
      <AppDropdown
        compact
        className="mc-fill-type"
        ariaLabel={`${label} fill type`}
        value={type}
        options={[
          ...(allowNone ? [{ value: 'none', label: 'Original' }] : []),
          ...(allowTransparent ? [{ value: 'transparent', label: 'Transparent' }] : []),
          { value: 'solid', label: 'Solid' },
          { value: 'linear', label: 'Linear' },
          { value: 'radial', label: 'Radial' },
        ]}
        onChange={(val) => onType(val as any)}
      />
      {type !== 'none' && type !== 'transparent' && (
        <ColorPickerTrigger
          value={c1}
          gradient={
            isGrad
              ? {
                  g: true,
                  c1,
                  c2,
                  ang: fill?.gradient?.angle ?? 90,
                  shape: fill?.gradient?.shape ?? (type === 'radial' ? 'radial' : 'linear'),
                  noise: fill?.gradient?.noise ?? 0,
                  stops: fill?.gradient?.stops?.map((s) => ({
                    id: s.id,
                    color: s.color,
                    position: s.position,
                    opacity: s.opacity ?? 1,
                  })),
                }
              : null
          }
          allowGradient
          title="Pick solid colour or gradient"
          onChangeSolid={(hex) => {
            if (isGrad) onType('solid');
            onColor('c1', hex);
          }}
          onChangeGradient={(grad) => {
            const nextShape = grad.shape ?? (type === 'radial' ? 'radial' : 'linear');
            if (!isGrad) onType(nextShape === 'radial' ? 'radial' : 'linear');
            if (onGradient) {
              const base = fill?.gradient ?? createGradientSpec(grad.c1, grad.c2, nextShape);
              onGradient({
                ...base,
                shape: nextShape,
                noise: grad.noise ?? base.noise ?? 0,
                angle: grad.ang,
                stops: grad.stops && grad.stops.length >= 2
                  ? grad.stops.map((s) => ({ id: s.id, color: s.color, position: s.position, opacity: s.opacity ?? 1 }))
                  : base.stops,
              });
            } else {
              onColor('c1', grad.c1);
              onColor('c2', grad.c2);
            }
          }}
        />
      )}
    </div>
  );
}
