import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ControlRow } from '@/components/controls/ControlRow';
import type { ControlDef } from '@/lib/types';
import '@/index.css';
import '@/studio.css';

const controls: ControlDef[] = [
  { key: 'slider', label: 'Amount', type: 'slider', min: 0, max: 100, step: 1, default: 40 },
  { key: 'toggle', label: 'Enabled', type: 'toggle', default: false },
  { key: 'pills', label: 'Mode', type: 'pills', options: ['one', 'two', 'three'], default: 'one' },
  { key: 'select', label: 'Preset', type: 'select', options: ['Alpha', 'Beta'], default: 'Alpha' },
  { key: 'direction', label: 'Direction', type: 'direction', default: 'center' },
  { key: 'color', label: 'Fill', type: 'color', default: '#42aaff' },
  { key: 'xypad', label: 'Position', type: 'xypad', min: -100, max: 100, step: 1, default: { x: 0, y: 0 } },
  { key: 'upload', label: 'Image', type: 'upload', default: '' },
  { key: 'text', label: 'Title', type: 'text', default: 'Example' },
  { key: 'cameraCustom', label: 'Custom camera', type: 'toggle', default: false },
];

function Primitives() {
  const [values, setValues] = useState<Record<string, unknown>>(() => Object.fromEntries(controls.map((c) => [c.key, c.default])));
  return <main className="docked-panel-card" style={{ width: 680, margin: '20px auto', padding: 16 }}>
    <div className="docked-panel-body">
      {controls.map((def) => <div key={def.key} data-testid={`control-${def.key}`}>
        <ControlRow def={def} value={values[def.key]} noKeyframe onChange={(value) => setValues((old) => ({ ...old, [def.key]: value }))} />
      </div>)}
    </div>
    <output hidden data-testid="values">{JSON.stringify(values)}</output>
  </main>;
}
createRoot(document.getElementById('root')!).render(<Primitives />);
