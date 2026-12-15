'use client';

import type { ControlRowProps } from './types';
import AppDropdown from '../AppDropdown';

export function SelectControl({ def, value, onChange }: ControlRowProps) {
  const current = String(value !== undefined ? value : (def.default ?? ''));
  if (def.optionGroups && def.optionGroups.length > 0) {
    return (
      <AppDropdown
        ariaLabel={def.label}
        value={current}
        groups={def.optionGroups.map((g) => ({
          label: g.group,
          options: g.options.map((opt) => ({ value: opt.value, label: opt.label })),
        }))}
        onChange={onChange}
      />
    );
  }
  return (
    <AppDropdown
      ariaLabel={def.label}
      value={current}
      options={(def.options ?? []).map((opt) => ({
        value: opt,
        label: def.optionLabels?.[opt] ?? opt,
      }))}
      onChange={onChange}
    />
  );
}
