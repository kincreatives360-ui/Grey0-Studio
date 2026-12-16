'use client';

import { useState } from 'react';
import { getTemplate } from '@/templates';
import { getLayoutDef, LAYOUT_CATALOG, type StudioLayoutId } from '@/lib/layouts';
import type { StudioLayer } from '@/lib/studio';
import { useStudioStore } from '@/store/useStudioStore';
import { ControlRow, controlVisible } from '@/components/Controls';
import CollapsibleSection from '@/components/CollapsibleSection';
import AppDropdown from '@/components/AppDropdown';

interface Props {
  layer: StudioLayer;
}

const LAYOUT_GROUPS = ['Linear & Grid', 'Radial & 3D', 'Organic & Path'] as const;

export default function StudioLayoutSection({ layer }: Props) {
  const updateLayer = useStudioStore((s) => s.updateLayer);
  const setLayerLayout = useStudioStore((s) => s.setLayerLayout);
  const updateLayerLayoutParam = useStudioStore((s) => s.updateLayerLayoutParam);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  if (layer.kind !== 'card-array') return null;

  // Mode A: Deconstructed Template (preserves 100% of native Primary + Advanced parameters)
  if (layer.templateId) {
    const template = getTemplate(layer.templateId);
    const tplVals = layer.templateValues ?? {};
    const visible = template.controls.filter((def) => controlVisible(def, tplVals, template.controls));
    const primary = visible.filter((d) => !d.advanced);
    const advanced = visible.filter((d) => d.advanced);

    const handleTplChange = (key: string, val: any) => {
      const nextVals = { ...tplVals, [key]: val };
      updateLayer(layer.id, {
        templateValues: nextVals,
        ...(key === 'count' ? { cardCount: Math.max(1, Number(val) || 1) } : {}),
      });
    };

    return (
      <>
        <CollapsibleSection
          title={`${template.meta.name} Parameters`}
          defaultOpen
          headerAction={
            <button
              type="button"
              className="badge"
              title="Replace template generator with a custom procedural Layout"
              onClick={(e) => {
                e.stopPropagation();
                setLayerLayout(layer.id, 'ring');
              }}
            >
              Custom Layout
            </button>
          }
        >
          {primary.map((def) => (
            <ControlRow
              key={def.key}
              def={def}
              value={tplVals[def.key]}
              studioKeyframeTarget={{ kind: 'layer', id: layer.id, prop: `tpl.${def.key}` }}
              onChange={(val) => handleTplChange(def.key, val)}
            />
          ))}
          {advanced.length > 0 && (
            <div className="ctl-advanced">
              <button
                type="button"
                className="ctl-advanced-toggle"
                aria-expanded={advancedOpen}
                onClick={() => setAdvancedOpen((o) => !o)}
              >
                Advanced parameters ({advanced.length}) <span>{advancedOpen ? '−' : '+'}</span>
              </button>
              {advancedOpen && advanced.map((def) => (
                <ControlRow
                  key={def.key}
                  def={def}
                  value={tplVals[def.key]}
                  studioKeyframeTarget={{ kind: 'layer', id: layer.id, prop: `tpl.${def.key}` }}
                  onChange={(val) => handleTplChange(def.key, val)}
                />
              ))}
            </div>
          )}
        </CollapsibleSection>
        <div className="hairline" />
      </>
    );
  }

  // Mode B: Custom Procedural Layout Builder (10 layouts)
  const layoutId: StudioLayoutId = layer.layoutId ?? 'strip';
  const layoutDef = getLayoutDef(layoutId);
  const layoutVals = layer.layoutValues ?? {};

  return (
    <>
      <CollapsibleSection title="Card Array Layout" defaultOpen>
        <div className="ctl-row">
          <label className="ctl-label">Layout</label>
          <AppDropdown
            ariaLabel="Card array layout"
            value={layoutId}
            groups={LAYOUT_GROUPS.map((grp) => ({
              label: grp,
              options: LAYOUT_CATALOG.filter((l) => l.group === grp).map((l) => ({
                value: l.id,
                label: l.label,
              })),
            }))}
            onChange={(val) => setLayerLayout(layer.id, val as StudioLayoutId)}
          />
        </div>

        <ControlRow
          def={{ key: '_cardCount', label: 'Cards', type: 'slider', min: 1, max: 36, step: 1, default: 8 }}
          value={layer.cardCount ?? 8}
          onChange={(v) => updateLayer(layer.id, { cardCount: Math.max(1, Math.round(Number(v))) })}
        />

        {layoutDef?.controls.map((def) => (
          <ControlRow
            key={def.key}
            def={def}
            value={layoutVals[def.key] ?? def.default}
            studioKeyframeTarget={{ kind: 'layer', id: layer.id, prop: `layout.${def.key}` }}
            onChange={(val) => updateLayerLayoutParam(layer.id, def.key, val)}
          />
        ))}
      </CollapsibleSection>
      <div className="hairline" />
    </>
  );
}
