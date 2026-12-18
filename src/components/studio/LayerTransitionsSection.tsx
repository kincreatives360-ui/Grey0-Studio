'use client';

import { Trash2 } from 'lucide-react';
import { useStudioStore } from '@/store/useStudioStore';
import type { StudioLayer } from '@/lib/studio';
import {
  DEFAULT_ENTRANCE_SPEC,
  DEFAULT_EXIT_SPEC,
  ENTRANCE_PRESETS,
  EXIT_PRESETS,
  type TrackTransitionSpec,
} from '@/lib/tracks';
import { ControlRow } from '@/components/Controls';
import CollapsibleSection from '@/components/CollapsibleSection';

export default function LayerTransitionsSection({
  layer,
  onRemove,
}: {
  layer: StudioLayer;
  onRemove?: () => void;
}) {
  const updateLayer = useStudioStore((s) => s.updateLayer);
  const ent: TrackTransitionSpec = layer.entrance ?? DEFAULT_ENTRANCE_SPEC;
  const ext: TrackTransitionSpec = layer.exit ?? DEFAULT_EXIT_SPEC;
  const hasEnt = Boolean(ent.preset && ent.preset !== 'none');
  const hasExt = Boolean(ext.preset && ext.preset !== 'none');
  const patchEnt = (p: Partial<TrackTransitionSpec>) =>
    updateLayer(layer.id, { entrance: { ...ent, ...p } });
  const patchExt = (p: Partial<TrackTransitionSpec>) =>
    updateLayer(layer.id, { exit: { ...ext, ...p } });

  return (
    <>
      <CollapsibleSection
        title="Entrance & Exit"
        defaultOpen={hasEnt || hasExt || Boolean(onRemove)}
        headerAction={
          (onRemove || hasEnt || hasExt) ? (
            <button
              type="button"
              className="st-tree-act danger"
              title="Remove Entrance & Exit tool"
              aria-label="Remove Entrance and Exit tool"
              onClick={(e) => {
                e.stopPropagation();
                if (onRemove) {
                  onRemove();
                } else {
                  updateLayer(layer.id, { entrance: undefined, exit: undefined });
                }
              }}
            >
              <Trash2 size={12} />
            </button>
          ) : undefined
        }
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
          <span className="ctl-subhead">Entrance</span>
          {hasEnt && (
            <button
              type="button"
              className="st-tree-act danger"
              title="Delete entrance animation"
              aria-label="Delete entrance animation"
              onClick={() => updateLayer(layer.id, { entrance: undefined })}
            >
              <Trash2 size={11} />
            </button>
          )}
        </div>
        <ControlRow
          def={{
            key: '_st_ent_preset',
            label: 'Preset',
            type: 'select',
            options: ENTRANCE_PRESETS.map((p) => p.id),
            optionLabels: Object.fromEntries(ENTRANCE_PRESETS.map((p) => [p.id, p.label])),
            default: 'none',
          }}
          value={ent.preset}
          onChange={(v) => patchEnt({ preset: String(v) })}
        />
        {hasEnt && (
          <>
            <ControlRow
              def={{ key: '_st_ent_dur', label: 'Duration', type: 'slider', min: 0.1, max: 4, step: 0.05, default: 0.8, unit: 's' }}
              value={ent.duration}
              onChange={(v) => patchEnt({ duration: Number(v) })}
            />
            <ControlRow
              def={{ key: '_st_ent_stag', label: 'Stagger', type: 'slider', min: 0, max: 0.5, step: 0.01, default: 0.06, unit: 's' }}
              value={ent.stagger}
              onChange={(v) => patchEnt({ stagger: Number(v) })}
            />
            <ControlRow
              def={{ key: '_st_ent_dist', label: 'Distance', type: 'slider', min: 0.2, max: 3, step: 0.1, default: 1 }}
              value={ent.distance ?? 1}
              onChange={(v) => patchEnt({ distance: Number(v) })}
            />
            <ControlRow
              def={{
                key: '_st_ent_order',
                label: 'Order',
                type: 'select',
                options: ['forward', 'reverse', 'center-out', 'random'],
                optionLabels: { forward: 'Forward', reverse: 'Reverse', 'center-out': 'Center Out', random: 'Random' },
                default: 'forward',
              }}
              value={ent.order ?? 'forward'}
              onChange={(v) => patchEnt({ order: v as TrackTransitionSpec['order'] })}
            />
          </>
        )}

        <div className="hairline" style={{ margin: '8px 0' }} />

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
          <span className="ctl-subhead">Exit</span>
          {hasExt && (
            <button
              type="button"
              className="st-tree-act danger"
              title="Delete exit animation"
              aria-label="Delete exit animation"
              onClick={() => updateLayer(layer.id, { exit: undefined })}
            >
              <Trash2 size={11} />
            </button>
          )}
        </div>
        <ControlRow
          def={{
            key: '_st_ext_preset',
            label: 'Preset',
            type: 'select',
            options: EXIT_PRESETS.map((p) => p.id),
            optionLabels: Object.fromEntries(EXIT_PRESETS.map((p) => [p.id, p.label])),
            default: 'none',
          }}
          value={ext.preset}
          onChange={(v) => patchExt({ preset: String(v) })}
        />
        {hasExt && (
          <>
            <ControlRow
              def={{ key: '_st_ext_dur', label: 'Duration', type: 'slider', min: 0.1, max: 4, step: 0.05, default: 0.65, unit: 's' }}
              value={ext.duration}
              onChange={(v) => patchExt({ duration: Number(v) })}
            />
            <ControlRow
              def={{ key: '_st_ext_stag', label: 'Stagger', type: 'slider', min: 0, max: 0.5, step: 0.01, default: 0.05, unit: 's' }}
              value={ext.stagger}
              onChange={(v) => patchExt({ stagger: Number(v) })}
            />
            <ControlRow
              def={{ key: '_st_ext_dist', label: 'Distance', type: 'slider', min: 0.2, max: 3, step: 0.1, default: 1 }}
              value={ext.distance ?? 1}
              onChange={(v) => patchExt({ distance: Number(v) })}
            />
            <ControlRow
              def={{
                key: '_st_ext_order',
                label: 'Order',
                type: 'select',
                options: ['forward', 'reverse', 'center-out', 'random'],
                optionLabels: { forward: 'Forward', reverse: 'Reverse', 'center-out': 'Center Out', random: 'Random' },
                default: 'forward',
              }}
              value={ext.order ?? 'forward'}
              onChange={(v) => patchExt({ order: v as TrackTransitionSpec['order'] })}
            />
          </>
        )}
      </CollapsibleSection>
      <div className="hairline" />
    </>
  );
}
