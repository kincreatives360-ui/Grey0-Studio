'use client';

import type { ControlRowProps } from './types';

export function SelectControl({ def, value, onChange }: ControlRowProps) {
  const current = value !== undefined ? value : (def.default ?? '');
  if (def.optionGroups && def.optionGroups.length > 0) {
    return (
      <select className="field" value={current} onChange={(e) => onChange(e.target.value)}>
        {def.optionGroups.map((g) => (
          <optgroup key={g.group} label={g.group}>
            {g.options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    );
  }
  return (
    <select className="field" value={current} onChange={(e) => onChange(e.target.value)}>
      {(def.options ?? []).map((opt) => (
        <option key={opt} value={opt}>
          {def.optionLabels?.[opt] ?? opt}
        </option>
      ))}
    </select>
  );
}
