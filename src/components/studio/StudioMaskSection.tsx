'use client';

import { Trash2 } from 'lucide-react';
import type { StudioLayer, StudioMaskConfig, StudioMaskKind } from '@/lib/studio';
import { useStudioStore } from '@/store/useStudioStore';
import { ControlRow } from '@/components/Controls';
import CollapsibleSection from '@/components/CollapsibleSection';
import AppDropdown from '@/components/AppDropdown';

interface Props {
  layer: StudioLayer;
  onRemove?: () => void;
}

const DEFAULT_MASK: StudioMaskConfig = {
  kind: 'none',
  enabled: false,
  invert: false,
  feather: 0,
  shape: 'circle',
  x: 0,
  y: 0,
  scale: 0.85,
  rotation: 0,
  portalAxis: 'y',
  portalOffset: 0,
};

export default function StudioMaskSection({ layer, onRemove }: Props) {
  const composition = useStudioStore((s) => s.composition);
  const updateLayer = useStudioStore((s) => s.updateLayer);

  const shot = composition.shots.find((s) => s.id === composition.activeShotId) ?? composition.shots[0];
  const textLayers = (shot?.layers ?? []).filter((l) => l.kind === 'text' && l.id !== layer.id);
  const mask: StudioMaskConfig = { ...DEFAULT_MASK, ...(layer.mask ?? {}) };

  const patchMask = (patch: Partial<StudioMaskConfig>) => {
    const next: StudioMaskConfig = { ...mask, ...patch };
    next.enabled = next.kind !== 'none';
    updateLayer(layer.id, { mask: next });
  };

  return (
    <>
      <CollapsibleSection
        title="Masking"
        defaultOpen={mask.enabled || Boolean(onRemove)}
        headerAction={
          onRemove ? (
            <button
              type="button"
              className="st-tree-act danger"
              title="Remove Masking tool"
              aria-label="Remove Masking tool"
              onClick={(e) => {
                e.stopPropagation();
                onRemove();
              }}
            >
              <Trash2 size={12} />
            </button>
          ) : undefined
        }
      >
        <div className="ctl-row">
          <label className="ctl-label">Type</label>
          <AppDropdown
            ariaLabel="Mask type"
            value={mask.kind}
            options={[
              { value: 'none', label: 'None' },
              { value: 'shape', label: 'Geometric Shape Mask' },
              { value: 'text', label: 'Text-as-Mask (Track Matte)' },
              { value: 'portal3d', label: '3D Portal Slice Plane' },
            ]}
            onChange={(val) =>
              patchMask({
                kind: val as StudioMaskKind,
                ...(val === 'text' && !mask.sourceLayerId && textLayers[0] ? { sourceLayerId: textLayers[0].id } : {}),
              })
            }
          />
        </div>

        {mask.kind === 'shape' && (
          <>
            <div className="ctl-row">
              <label className="ctl-label">Shape</label>
              <AppDropdown
                ariaLabel="Mask shape"
                value={mask.shape ?? 'circle'}
                options={[
                  { value: 'circle', label: 'Circle' },
                  { value: 'pill', label: 'Pill' },
                  { value: 'rect', label: 'Rounded Rect' },
                  { value: 'arch', label: 'Arch' },
                  { value: 'star', label: 'Star' },
                  { value: 'wipe', label: 'Split Wipe' },
                ]}
                onChange={(val) => patchMask({ shape: val as StudioMaskConfig['shape'] })}
              />
            </div>
            <ControlRow
              def={{ key: '_mkx', label: 'Offset X', type: 'slider', min: -100, max: 100, step: 1, default: 0, unit: '%' }}
              value={mask.x ?? 0}
              onChange={(v) => patchMask({ x: Number(v) })}
            />
            <ControlRow
              def={{ key: '_mky', label: 'Offset Y', type: 'slider', min: -100, max: 100, step: 1, default: 0, unit: '%' }}
              value={mask.y ?? 0}
              onChange={(v) => patchMask({ y: Number(v) })}
            />
            <ControlRow
              def={{ key: '_mksc', label: 'Scale', type: 'slider', min: 0.1, max: 2, step: 0.05, default: 0.85 }}
              value={mask.scale ?? 0.85}
              onChange={(v) => patchMask({ scale: Number(v) })}
            />
            <ControlRow
              def={{ key: '_mkrot', label: 'Rotation', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°' }}
              value={mask.rotation ?? 0}
              onChange={(v) => patchMask({ rotation: Number(v) })}
            />
            <ControlRow
              def={{ key: '_mkf', label: 'Feather', type: 'slider', min: 0, max: 40, step: 1, default: 0, unit: 'px' }}
              value={mask.feather}
              onChange={(v) => patchMask({ feather: Number(v) })}
            />
          </>
        )}

        {mask.kind === 'text' && (
          <>
            <div className="ctl-row">
              <label className="ctl-label">Text Layer</label>
              <AppDropdown
                ariaLabel="Mask text source layer"
                value={mask.sourceLayerId ?? ''}
                options={
                  textLayers.length === 0
                    ? [{ value: '', label: 'Add a Text layer first', disabled: true }]
                    : textLayers.map((t) => ({ value: t.id, label: t.name }))
                }
                onChange={(val) => patchMask({ sourceLayerId: val })}
              />
            </div>
            <ControlRow
              def={{ key: '_mktf', label: 'Feather', type: 'slider', min: 0, max: 30, step: 1, default: 0, unit: 'px' }}
              value={mask.feather}
              onChange={(v) => patchMask({ feather: Number(v) })}
            />
          </>
        )}

        {mask.kind === 'portal3d' && (
          <>
            <div className="ctl-row">
              <label className="ctl-label">Slice Axis</label>
              <AppDropdown
                ariaLabel="3D portal slice axis"
                value={mask.portalAxis ?? 'y'}
                options={[
                  { value: 'y', label: 'Horizontal Floor (Y)' },
                  { value: 'x', label: 'Vertical Doorway (X)' },
                  { value: 'z', label: 'Depth Plane (Z)' },
                ]}
                onChange={(val) => patchMask({ portalAxis: val as 'x' | 'y' | 'z' })}
              />
            </div>
            <ControlRow
              def={{ key: '_mkpo', label: 'Plane Offset', type: 'slider', min: -600, max: 600, step: 5, default: 0, unit: 'px' }}
              value={mask.portalOffset ?? 0}
              onChange={(v) => patchMask({ portalOffset: Number(v) })}
            />
          </>
        )}

        {mask.kind !== 'none' && (
          <div className="ctl-row">
            <label className="ctl-label">Invert</label>
            <AppDropdown
              ariaLabel="Invert mask"
              value={mask.invert ? 'yes' : 'no'}
              options={[
                { value: 'no', label: 'Normal (Reveal)' },
                { value: 'yes', label: 'Inverted (Cutout)' },
              ]}
              onChange={(val) => patchMask({ invert: val === 'yes' })}
            />
          </div>
        )}
      </CollapsibleSection>
      <div className="hairline" />
    </>
  );
}
