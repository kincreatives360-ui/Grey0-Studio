'use client';

import { use3DStore } from '@/store/use3DStore';
import FillRow from './FillRow';
import CollapsibleSection from './CollapsibleSection';

// Friendly display names for the bundled daisy groups (keys stay unchanged).
const PART_LABELS: Record<string, string> = { Cube: 'Center', Cylinder: 'Stem', Plane: 'Petals' };

// Per-part model colouring. Groups are detected generically by the effect and
// reported to the store. Each group uses the shared FillRow (solid / linear /
// radial), same pattern as the background. Click a part in the viewport to
// select/highlight its group here.
export default function ModelColors() {
  const parts = use3DStore((s) => s.parts);
  const partFills = use3DStore((s) => s.partFills);
  const selected = use3DStore((s) => s.selectedPart);
  const setPartFill = use3DStore((s) => s.setPartFill);
  const clearPartFill = use3DStore((s) => s.clearPartFill);
  const selectPart = use3DStore((s) => s.selectPart);

  if (parts.length === 0) return null;

  return (
    <CollapsibleSection
      title="Model Colors"
      headerAction={
        selected ? (
          <button className="mc-reset-model" onClick={(e) => { e.stopPropagation(); selectPart(null); }}>
            clear selection
          </button>
        ) : undefined
      }
    >
      <div className="mc-colors" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--gap-row, 16px)' }}>
        <>
          <div className="mc-colors-hint">Click a part in the view to find its group.</div>
          {parts.map((key) => (
              <FillRow
                key={key}
                label={PART_LABELS[key] ?? key}
                fill={partFills[key]}
                allowNone
                selected={selected === key}
                onEnter={() => selectPart(key)}
                onLeave={() => selected === key && selectPart(null)}
                onType={(t) => (t === 'none' ? clearPartFill(key) : setPartFill(key, { type: t }))}
                onColor={(which, hex) => setPartFill(key, { [which]: hex })}
                onGradient={(gradient) => setPartFill(key, { gradient })}
              />
          ))}
        </>
      </div>
    </CollapsibleSection>
  );
}
