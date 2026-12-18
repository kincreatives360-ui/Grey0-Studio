'use client';

import type { ControlRowProps } from './types';

export function ToggleControl({ def, value, onChange }: ControlRowProps) {
  const options = def.options ?? ['off', 'on'];
  const current = value !== undefined ? value : def.default;
  const isBool = typeof def.default === 'boolean' || typeof value === 'boolean';

  const isOptActive = (opt: string) => {
    if (current === opt) return true;
    if (isBool) {
      if ((opt === 'on' || opt === 'yes') && (current === true || current === 'on' || current === 'yes')) return true;
      if ((opt === 'off' || opt === 'no') && (current === false || current === 'off' || current === 'no' || current === undefined)) return true;
    }
    return false;
  };

  const handleSelect = (opt: string) => {
    if (isBool && !def.options) {
      onChange(opt === 'on' || opt === 'yes');
    } else {
      onChange(opt);
    }
  };

  return (
    <div className="segmented" role="group" aria-label={def.label}>
      {options.map((opt) => (
        <button
          key={opt}
          type="button"
          className={`seg ${isOptActive(opt) ? 'active' : ''}`}
          aria-pressed={isOptActive(opt)}
          onClick={() => handleSelect(opt)}
        >
          {opt}
        </button>
      ))}
    </div>
  );
}
