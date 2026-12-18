'use client';

import type { ControlRowProps } from './types';
import AppDropdown from '../AppDropdown';

export function PillsControl({ def, value, onChange }: ControlRowProps) {
  const options = def.options ?? [];
  const current = value !== undefined ? value : def.default;
  if (options.length > 4) {
    return (
      <AppDropdown
        ariaLabel={def.label}
        value={String(current)}
        options={options.map((opt) => ({ value: opt, label: def.optionLabels?.[opt] ?? opt }))}
        onChange={onChange}
      />
    );
  }
  return (
    <div className="pills pills-fit" role="group" aria-label={def.label}>
      {options.map((opt) => (
        <button
          key={opt}
          type="button"
          className={`pill ${current === opt ? 'active' : ''}`}
          aria-pressed={current === opt}
          onClick={() => onChange(opt)}
        >
          {def.optionLabels?.[opt] ?? opt}
        </button>
      ))}
    </div>
  );
}
