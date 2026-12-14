'use client';

import type { ControlRowProps } from './types';

const GRID_CELLS: { id: string; label: string; icon: string }[] = [
  { id: 'top left', label: 'Top Left', icon: '↖' },
  { id: 'top', label: 'Top', icon: '↑' },
  { id: 'top right', label: 'Top Right', icon: '↗' },
  { id: 'left', label: 'Left', icon: '←' },
  { id: 'center', label: 'Center', icon: '•' },
  { id: 'right', label: 'Right', icon: '→' },
  { id: 'bottom left', label: 'Bottom Left', icon: '↙' },
  { id: 'bottom', label: 'Bottom', icon: '↓' },
  { id: 'bottom right', label: 'Bottom Right', icon: '↘' },
];

export function DirectionControl({ def, value, onChange }: ControlRowProps) {
  const options = def.options ?? [
    'top left', 'top', 'top right',
    'left', 'center', 'right',
    'bottom left', 'bottom', 'bottom right',
  ];
  const current = String(value !== undefined ? value : (def.default ?? 'top'));
  const hasRandom = options.includes('random');

  return (
    <div className="dir-ctl">
      <div className="dir-grid">
        {GRID_CELLS.map((c) => {
          const isAllowed = options.includes(c.id);
          const active = current === c.id;
          return (
            <button
              key={c.id}
              type="button"
              className={`dir-btn ${active ? 'active' : ''}`}
              title={c.label}
              disabled={!isAllowed}
              onClick={() => onChange(c.id)}
            >
              {c.icon}
            </button>
          );
        })}
      </div>
      {hasRandom && (
        <button
          type="button"
          className={`pill ${current === 'random' ? 'active' : ''}`}
          onClick={() => onChange('random')}
          style={{ height: '28px', fontSize: '11px', padding: '0 8px', flexShrink: 0 }}
        >
          Random
        </button>
      )}
    </div>
  );
}
