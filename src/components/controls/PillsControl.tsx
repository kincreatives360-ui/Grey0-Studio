'use client';

import type { ControlRowProps } from './types';

export function PillsControl({ def, value, onChange }: ControlRowProps) {
  const options = def.options ?? [];
  const current = value !== undefined ? value : def.default;
  return (
    <div className={`pills ${options.length <= 4 ? 'pills-fit' : ''}`}>
      {options.map((opt) => (
        <button
          key={opt}
          type="button"
          className={`pill ${current === opt ? 'active' : ''}`}
          onClick={() => onChange(opt)}
        >
          {def.optionLabels?.[opt] ?? opt}
        </button>
      ))}
    </div>
  );
}
