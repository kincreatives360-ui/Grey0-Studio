'use client';

import type { ControlDef } from '@/lib/types';
import { BACK_MATERIAL_LABELS, BACK_MATERIAL_VALUES, CARD_MATERIAL_OPTIONS } from '@/lib/materials';
import CollapsibleSection from './CollapsibleSection';
import { ControlRow } from './Controls';

const FRONT_MATERIAL_DEF: ControlDef = {
  key: 'cardMaterial',
  label: 'Material',
  type: 'select',
  options: CARD_MATERIAL_OPTIONS.map((o) => o.value),
  optionLabels: Object.fromEntries(CARD_MATERIAL_OPTIONS.map((o) => [o.value, o.label])),
  default: 'none',
  section: 'Finish',
};

const FRONT_INTENSITY_DEF: ControlDef = {
  key: 'cardMaterialIntensity',
  label: 'Strength',
  type: 'slider',
  min: 0,
  max: 100,
  step: 1,
  default: 75,
  unit: '%',
  section: 'Finish',
};

const FRONT_SCALE_DEF: ControlDef = {
  key: 'cardMaterialScale',
  label: 'Detail',
  type: 'slider',
  min: 0,
  max: 100,
  step: 1,
  default: 50,
  unit: '%',
  section: 'Finish',
};

const BACK_SIDE_DEF: ControlDef = {
  key: 'backSide',
  label: 'Back Face',
  type: 'pills',
  options: ['image', 'color', 'material'],
  optionLabels: { image: 'Image', color: 'Color', material: 'Material' },
  default: 'image',
  section: 'Finish',
};

const BACK_COLOR_DEF: ControlDef = {
  key: 'backColor',
  label: 'Back Color',
  type: 'color',
  default: '#17171b',
  section: 'Finish',
};

const BACK_MATERIAL_DEF: ControlDef = {
  key: 'backMaterial',
  label: 'Back Material',
  type: 'select',
  options: BACK_MATERIAL_VALUES,
  optionLabels: BACK_MATERIAL_LABELS,
  default: 'holographic-foil',
  section: 'Finish',
};

const BACK_TINT_DEF: ControlDef = {
  key: 'backColor',
  label: 'Back Tint',
  type: 'color',
  default: '#d8dde6',
  section: 'Finish',
};

interface Props {
  values: Record<string, any>;
  onChange: (key: string, value: any) => void;
  /** Hide the generic back-face picker when the template already defines backSide/faces. */
  showBackFaceControls: boolean;
}

export default function SurfaceMaterialSection({ values, onChange, showBackFaceControls }: Props) {
  const activeFront = String(values.cardMaterial ?? 'none');
  const backSide = String(values.backSide ?? 'image');

  return (
    <CollapsibleSection title="Surface" defaultOpen={false}>
      <ControlRow
        def={FRONT_MATERIAL_DEF}
        value={activeFront}
        onChange={(v) => onChange('cardMaterial', v)}
      />
      {activeFront !== 'none' && (
        <>
          <ControlRow
            def={FRONT_INTENSITY_DEF}
            value={values.cardMaterialIntensity ?? 75}
            onChange={(v) => onChange('cardMaterialIntensity', v)}
          />
          <ControlRow
            def={FRONT_SCALE_DEF}
            value={values.cardMaterialScale ?? 50}
            onChange={(v) => onChange('cardMaterialScale', v)}
          />
        </>
      )}
      {showBackFaceControls && (
        <>
          <ControlRow
            def={BACK_SIDE_DEF}
            value={backSide}
            onChange={(v) => onChange('backSide', v)}
          />
          {backSide === 'color' && (
            <ControlRow
              def={BACK_COLOR_DEF}
              value={values.backColor ?? '#17171b'}
              onChange={(v) => onChange('backColor', v)}
            />
          )}
          {backSide === 'material' && (
            <>
              <ControlRow
                def={BACK_MATERIAL_DEF}
                value={values.backMaterial ?? 'holographic-foil'}
                onChange={(v) => onChange('backMaterial', v)}
              />
              <ControlRow
                def={BACK_TINT_DEF}
                value={values.backColor ?? '#d8dde6'}
                onChange={(v) => onChange('backColor', v)}
              />
            </>
          )}
        </>
      )}
    </CollapsibleSection>
  );
}
