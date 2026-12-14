'use client';

import { useSceneStore } from '@/store/useSceneStore';
import { useUIStore, type MaskToolShape } from '@/store/useUIStore';
import type { MotionTrack } from '@/lib/tracks';
import { ControlRow } from './Controls';
import CollapsibleSection from './CollapsibleSection';

export default function MaskControls({ track }: { track: MotionTrack }) {
  const patchTrack = useSceneStore((s) => s.patchTrack);
  const width = useSceneStore((s) => s.width);
  const height = useSceneStore((s) => s.height);
  const maskTool = useUIStore((s) => s.maskTool);
  const setMaskTool = useUIStore((s) => s.setMaskTool);

  const mask = track.mask ?? { enabled: false, mode: 'reveal' as const, invert: false, feather: 0 };
  const patchMask = (p: Partial<typeof mask>) =>
    patchTrack(track.id, { mask: { ...mask, ...p } });

  const fillSolidMask = (color: '#ffffff' | '#000000') => {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, width, height);
      patchMask({ enabled: true, dataUrl: c.toDataURL('image/png') });
    }
  };

  return (
    <CollapsibleSection
      title="Mask"
      badge={mask.enabled ? <span className="badge">ON</span> : undefined}
      defaultOpen={mask.enabled}
    >
        <div className="ctl-row">
          <label className="ctl-label">Enable</label>
          <div className="segmented">
            <button
              type="button"
              className={`seg ${!mask.enabled ? 'active' : ''}`}
              onClick={() => {
                patchMask({ enabled: false });
                if (maskTool.active) setMaskTool({ active: false });
              }}
            >
              Off
            </button>
            <button
              type="button"
              className={`seg ${mask.enabled ? 'active' : ''}`}
              onClick={() => patchMask({ enabled: true })}
            >
              On
            </button>
          </div>
        </div>

        <button
          type="button"
          className={`btn full ${maskTool.active ? 'primary' : ''}`}
          onClick={() => {
            if (!mask.enabled) patchMask({ enabled: true });
            setMaskTool({ active: !maskTool.active });
          }}
        >
          {maskTool.active ? 'Finish Painting Mask' : 'Paint / Draw Mask'}
        </button>

        <div className="ctl-row">
          <label className="ctl-label">Tool</label>
          <div className="pills">
            {([
              ['brush', 'Brush'],
              ['eraser', 'Unmask'],
              ['rect', 'Rect'],
              ['ellipse', 'Oval'],
            ] as [MaskToolShape, string][]).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`pill ${maskTool.tool === id ? 'active' : ''}`}
                onClick={() => setMaskTool({ tool: id, active: true })}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="ctl-row">
          <label className="ctl-label">Action</label>
          <div className="segmented">
            <button
              type="button"
              className={`seg ${mask.mode === 'reveal' ? 'active' : ''}`}
              onClick={() => patchMask({ mode: 'reveal' })}
              title="Painted strokes reveal the layer"
            >
              Reveal
            </button>
            <button
              type="button"
              className={`seg ${mask.mode === 'hide' ? 'active' : ''}`}
              onClick={() => patchMask({ mode: 'hide' })}
              title="Painted strokes mask out the layer"
            >
              Mask Out
            </button>
          </div>
        </div>

        <ControlRow
          def={{ key: '_maskSize', label: 'Brush Size', type: 'slider', min: 6, max: 160, step: 2, default: 42, unit: 'px', noKeyframe: true }}
          value={maskTool.size}
          onChange={(v) => setMaskTool({ size: Number(v) })}
        />

        <ControlRow
          def={{ key: '_maskFeather', label: 'Feather', type: 'slider', min: 0, max: 40, step: 1, default: 0, unit: 'px', noKeyframe: true }}
          value={mask.feather}
          onChange={(v) => patchMask({ feather: Number(v) })}
        />

        <div className="ctl-row">
          <label className="ctl-label">Invert</label>
          <div className="segmented">
            <button type="button" className={`seg ${!mask.invert ? 'active' : ''}`} onClick={() => patchMask({ invert: false })}>Off</button>
            <button type="button" className={`seg ${mask.invert ? 'active' : ''}`} onClick={() => patchMask({ invert: true })}>On</button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button type="button" className="btn flex-1" onClick={() => fillSolidMask('#ffffff')}>
            Show All
          </button>
          <button
            type="button"
            className="btn flex-1"
            onClick={() => patchTrack(track.id, { mask: { ...mask, enabled: false, dataUrl: undefined } })}
          >
            Clear
          </button>
        </div>
    </CollapsibleSection>
  );
}
