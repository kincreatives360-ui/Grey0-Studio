'use client';

import { useRef, useState } from 'react';
import { Plus, Trash2, Eye, EyeOff, Unlink, RotateCcw } from 'lucide-react';
import { useStudioStore } from '@/store/useStudioStore';
import { useSceneStore } from '@/store/useSceneStore';
import { getBehaviorDef } from '@/lib/behaviors';
import { CARD_MATERIAL_OPTIONS, type CardMaterialId } from '@/lib/materials';
import type { StudioLayer } from '@/lib/studio';
import { ControlRow } from '@/components/Controls';
import CollapsibleSection from '@/components/CollapsibleSection';
import AppDropdown from '@/components/AppDropdown';
import BehaviorPickerPopover from './BehaviorPickerPopover';

interface Props {
  layer: StudioLayer;
  cardIndex: number;
}

export default function StudioCardOverrideInspector({ layer, cardIndex }: Props) {
  const selectLayer = useStudioStore((s) => s.selectLayer);
  const updateCardOverride = useStudioStore((s) => s.updateCardOverride);
  const resetCardOverride = useStudioStore((s) => s.resetCardOverride);
  const detachCardFromArray = useStudioStore((s) => s.detachCardFromArray);
  const addBehaviorToCard = useStudioStore((s) => s.addBehaviorToCard);
  const updateCardBehaviorParam = useStudioStore((s) => s.updateCardBehaviorParam);
  const toggleCardBehavior = useStudioStore((s) => s.toggleCardBehavior);
  const removeCardBehavior = useStudioStore((s) => s.removeCardBehavior);

  const assets = useSceneStore((s) => s.assets);
  const realAssets = assets.filter((a) => a.origin !== 'demo' && a.url);

  const [behPickerOpen, setBehPickerOpen] = useState(false);
  const addBtnRef = useRef<HTMLButtonElement>(null);

  const ov = layer.cardOverrides?.[cardIndex] ?? { index: cardIndex };
  const cardMatId = ov.material?.id ?? 'none';
  const cardBehaviors = ov.behaviors ?? [];

  return (
    <aside className="st-inspector" aria-label="Individual Card Inspector">
      <CollapsibleSection
        title={`Card ${cardIndex + 1}`}
        defaultOpen
        headerAction={
          <button type="button" className="badge" onClick={() => selectLayer(layer.id, null)}>
            Back to Array
          </button>
        }
      >
        {realAssets.length > 0 && (
          <div className="ctl-row">
            <label className="ctl-label">Media</label>
            <AppDropdown
              ariaLabel="Card media"
              value={ov.assetId ?? ''}
              options={[
                { value: '', label: 'Auto (Media Pool)' },
                ...realAssets.map((a) => ({ value: a.id, label: a.name })),
              ]}
              onChange={(val) => updateCardOverride(layer.id, cardIndex, { assetId: val || undefined })}
            />
          </div>
        )}

        <ControlRow
          def={{ key: '_cx', label: 'X Offset', type: 'slider', min: -800, max: 800, step: 2, default: 0, unit: 'px' }}
          value={ov.x ?? 0}
          studioKeyframeTarget={{ kind: 'layer', id: layer.id, prop: `card.${cardIndex}.x` }}
          onChange={(v) => updateCardOverride(layer.id, cardIndex, { x: Number(v) })}
        />
        <ControlRow
          def={{ key: '_cy', label: 'Y Offset', type: 'slider', min: -800, max: 800, step: 2, default: 0, unit: 'px' }}
          value={ov.y ?? 0}
          studioKeyframeTarget={{ kind: 'layer', id: layer.id, prop: `card.${cardIndex}.y` }}
          onChange={(v) => updateCardOverride(layer.id, cardIndex, { y: Number(v) })}
        />
        <ControlRow
          def={{ key: '_cz', label: 'Z Depth', type: 'slider', min: -1200, max: 1200, step: 5, default: 0, unit: 'px' }}
          value={ov.z ?? 0}
          studioKeyframeTarget={{ kind: 'layer', id: layer.id, prop: `card.${cardIndex}.z` }}
          onChange={(v) => updateCardOverride(layer.id, cardIndex, { z: Number(v) })}
        />
        <ControlRow
          def={{ key: '_crx', label: 'Rotate X', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°' }}
          value={ov.rx ?? 0}
          studioKeyframeTarget={{ kind: 'layer', id: layer.id, prop: `card.${cardIndex}.rx` }}
          onChange={(v) => updateCardOverride(layer.id, cardIndex, { rx: Number(v) })}
        />
        <ControlRow
          def={{ key: '_cry', label: 'Rotate Y', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°' }}
          value={ov.ry ?? 0}
          studioKeyframeTarget={{ kind: 'layer', id: layer.id, prop: `card.${cardIndex}.ry` }}
          onChange={(v) => updateCardOverride(layer.id, cardIndex, { ry: Number(v) })}
        />
        <ControlRow
          def={{ key: '_crz', label: 'Rotate Z', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°' }}
          value={ov.rz ?? 0}
          studioKeyframeTarget={{ kind: 'layer', id: layer.id, prop: `card.${cardIndex}.rz` }}
          onChange={(v) => updateCardOverride(layer.id, cardIndex, { rz: Number(v) })}
        />
        <ControlRow
          def={{ key: '_csc', label: 'Scale', type: 'slider', min: 0.1, max: 3, step: 0.05, default: 1 }}
          value={ov.scale ?? 1}
          studioKeyframeTarget={{ kind: 'layer', id: layer.id, prop: `card.${cardIndex}.scale` }}
          onChange={(v) => updateCardOverride(layer.id, cardIndex, { scale: Number(v) })}
        />

        <div className="ctl-row">
          <label className="ctl-label">Material</label>
          <AppDropdown
            ariaLabel="Card surface material"
            value={cardMatId}
            options={CARD_MATERIAL_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            onChange={(val) =>
              updateCardOverride(layer.id, cardIndex, {
                material: val === 'none' ? undefined : { id: val as CardMaterialId, intensity: 0.8, scale: 0.5 },
              })
            }
          />
        </div>
        {cardMatId !== 'none' && ov.material && (
          <>
            <ControlRow
              def={{ key: '_cmat_int', label: 'Intensity', type: 'slider', min: 0, max: 1, step: 0.02, default: 0.8 }}
              value={ov.material.intensity ?? 0.8}
              onChange={(v) =>
                updateCardOverride(layer.id, cardIndex, {
                  material: { ...ov.material!, intensity: Number(v) },
                })
              }
            />
            <ControlRow
              def={{ key: '_cmat_sc', label: 'Scale', type: 'slider', min: 0, max: 1, step: 0.02, default: 0.5 }}
              value={ov.material.scale ?? 0.5}
              onChange={(v) =>
                updateCardOverride(layer.id, cardIndex, {
                  material: { ...ov.material!, scale: Number(v) },
                })
              }
            />
          </>
        )}

        <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
          <button
            type="button"
            className="btn"
            style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            onClick={() =>
              ov.detached
                ? updateCardOverride(layer.id, cardIndex, { detached: false })
                : detachCardFromArray(layer.id, cardIndex)
            }
          >
            <Unlink size={12} />
            <span>{ov.detached ? 'Re-attach' : 'Detach 3D'}</span>
          </button>
          <button
            type="button"
            className="btn"
            title="Reset all overrides on this card"
            onClick={() => resetCardOverride(layer.id, cardIndex)}
          >
            <RotateCcw size={12} />
          </button>
        </div>
      </CollapsibleSection>

      <div className="hairline" />

      <CollapsibleSection
        title={`Card ${cardIndex + 1} Behaviors`}
        defaultOpen
        headerAction={
          <button
            ref={addBtnRef}
            type="button"
            className="st-plus-btn"
            onClick={(e) => {
              e.stopPropagation();
              setBehPickerOpen((v) => !v);
            }}
          >
            <Plus size={13} />
            <span>Add</span>
          </button>
        }
      >
        {cardBehaviors.length === 0 ? (
          <div className="ctl-hint">Add independent Rotate, Float, Wave, or Pulse motion just to Card {cardIndex + 1}.</div>
        ) : (
          cardBehaviors.map((inst) => {
            const def = getBehaviorDef(inst.behaviorId);
            if (!def) return null;
            return (
              <div key={inst.instanceId} className={`st-beh-card ${!inst.enabled ? 'is-muted' : ''}`}>
                <div className="st-beh-card-head">
                  <span>{def.label}</span>
                  <div className="st-beh-card-acts">
                    <button
                      type="button"
                      className="st-tree-act"
                      onClick={() => toggleCardBehavior(layer.id, cardIndex, inst.instanceId)}
                    >
                      {inst.enabled ? <Eye size={12} /> : <EyeOff size={12} />}
                    </button>
                    <button
                      type="button"
                      className="st-tree-act danger"
                      onClick={() => removeCardBehavior(layer.id, cardIndex, inst.instanceId)}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
                {inst.enabled && def.params.map((p) => (
                  <ControlRow
                    key={p.key}
                    def={p}
                    value={inst.values[p.key]}
                    onChange={(val) => updateCardBehaviorParam(layer.id, cardIndex, inst.instanceId, p.key, val)}
                  />
                ))}
              </div>
            );
          })
        )}
      </CollapsibleSection>

      {behPickerOpen && (
        <BehaviorPickerPopover
          anchorEl={addBtnRef.current}
          onSelect={(behaviorId) => addBehaviorToCard(layer.id, cardIndex, behaviorId)}
          onClose={() => setBehPickerOpen(false)}
        />
      )}
    </aside>
  );
}
