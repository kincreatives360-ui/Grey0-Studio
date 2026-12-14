'use client';

import { useSceneStore } from '@/store/useSceneStore';
import {
  ENTRANCE_PRESETS,
  EXIT_PRESETS,
  DEFAULT_ENTRANCE_SPEC,
  DEFAULT_EXIT_SPEC,
  type TrackTransitionSpec,
} from '@/lib/tracks';
import { ControlRow } from './Controls';
import CollapsibleSection from './CollapsibleSection';

export default function TransitionsInspector() {
  const activeTrackId = useSceneStore((s) => s.activeTrackId);
  const track = useSceneStore((s) => s.tracks.find((t) => t.id === s.activeTrackId));
  const patchTrack = useSceneStore((s) => s.patchTrack);

  if (!track || track.kind === 'text') return null;

  const entrance: TrackTransitionSpec = track.entrance ?? DEFAULT_ENTRANCE_SPEC;
  const exit: TrackTransitionSpec = track.exit ?? DEFAULT_EXIT_SPEC;

  const patchEntrance = (patch: Partial<TrackTransitionSpec>) => {
    patchTrack(track.id, {
      entrance: { ...entrance, ...patch },
    });
  };

  const patchExit = (patch: Partial<TrackTransitionSpec>) => {
    patchTrack(track.id, {
      exit: { ...exit, ...patch },
    });
  };

  const hasEntrance = entrance.preset && entrance.preset !== 'none';
  const hasExit = exit.preset && exit.preset !== 'none';

  return (
    <>
      <div className="hairline" />
      <CollapsibleSection
        title="Card Transitions"
        defaultOpen={Boolean(hasEntrance || hasExit)}
        headerAction={
          (hasEntrance || hasExit) ? (
            <span className="badge" style={{ background: 'rgba(59, 130, 246, 0.15)', color: '#60a5fa' }}>
              {[hasEntrance ? 'In' : null, hasExit ? 'Out' : null].filter(Boolean).join(' + ')}
            </span>
          ) : undefined
        }
      >
        {/* Entrance Config */}
        <div style={{ marginBottom: 4 }}>
          <div className="ctl-subhead" style={{ marginBottom: 6 }}>
            Entrance Animation
          </div>
          <ControlRow
            def={{
              key: '_ent_preset',
              label: 'Entrance Preset',
              type: 'select',
              options: ENTRANCE_PRESETS.map((p) => p.id),
              optionLabels: Object.fromEntries(ENTRANCE_PRESETS.map((p) => [p.id, p.label])),
              default: 'none',
            }}
            value={entrance.preset}
            onChange={(v) => patchEntrance({ preset: String(v) })}
          />

          {hasEntrance && (
            <>
              <ControlRow
                def={{
                  key: '_ent_dur',
                  label: 'Duration',
                  type: 'slider',
                  min: 0.1,
                  max: 4.0,
                  step: 0.05,
                  unit: 's',
                  default: 0.8,
                }}
                value={entrance.duration}
                onChange={(v) => patchEntrance({ duration: Number(v) })}
              />
              <ControlRow
                def={{
                  key: '_ent_stagger',
                  label: 'Card Stagger',
                  type: 'slider',
                  min: 0.0,
                  max: 0.4,
                  step: 0.01,
                  unit: 's',
                  default: 0.05,
                }}
                value={entrance.stagger}
                onChange={(v) => patchEntrance({ stagger: Number(v) })}
              />
              <ControlRow
                def={{
                  key: '_ent_order',
                  label: 'Order',
                  type: 'pills',
                  options: ['forward', 'reverse', 'center-out', 'random'],
                  optionLabels: {
                    forward: 'Forward',
                    reverse: 'Reverse',
                    'center-out': 'Center',
                    random: 'Random',
                  },
                  default: 'forward',
                }}
                value={entrance.order ?? 'forward'}
                onChange={(v) => patchEntrance({ order: v as any })}
              />
              <ControlRow
                def={{
                  key: '_ent_dist',
                  label: 'Motion Range',
                  type: 'slider',
                  min: 0.2,
                  max: 2.5,
                  step: 0.05,
                  unit: '×',
                  default: 1.0,
                }}
                value={entrance.distance ?? 1.0}
                onChange={(v) => patchEntrance({ distance: Number(v) })}
              />
            </>
          )}
        </div>

        <div className="hairline" style={{ margin: '8px 0' }} />

        {/* Exit Config */}
        <div>
          <div className="ctl-subhead" style={{ marginBottom: 6 }}>
            Exit Animation
          </div>
          <ControlRow
            def={{
              key: '_exit_preset',
              label: 'Exit Preset',
              type: 'select',
              options: EXIT_PRESETS.map((p) => p.id),
              optionLabels: Object.fromEntries(EXIT_PRESETS.map((p) => [p.id, p.label])),
              default: 'none',
            }}
            value={exit.preset}
            onChange={(v) => patchExit({ preset: String(v) })}
          />

          {hasExit && (
            <>
              <ControlRow
                def={{
                  key: '_exit_dur',
                  label: 'Duration',
                  type: 'slider',
                  min: 0.1,
                  max: 4.0,
                  step: 0.05,
                  unit: 's',
                  default: 0.8,
                }}
                value={exit.duration}
                onChange={(v) => patchExit({ duration: Number(v) })}
              />
              <ControlRow
                def={{
                  key: '_exit_stagger',
                  label: 'Card Stagger',
                  type: 'slider',
                  min: 0.0,
                  max: 0.4,
                  step: 0.01,
                  unit: 's',
                  default: 0.05,
                }}
                value={exit.stagger}
                onChange={(v) => patchExit({ stagger: Number(v) })}
              />
              <ControlRow
                def={{
                  key: '_exit_order',
                  label: 'Order',
                  type: 'pills',
                  options: ['forward', 'reverse', 'center-out', 'random'],
                  optionLabels: {
                    forward: 'Forward',
                    reverse: 'Reverse',
                    'center-out': 'Center',
                    random: 'Random',
                  },
                  default: 'forward',
                }}
                value={exit.order ?? 'forward'}
                onChange={(v) => patchExit({ order: v as any })}
              />
              <ControlRow
                def={{
                  key: '_exit_dist',
                  label: 'Motion Range',
                  type: 'slider',
                  min: 0.2,
                  max: 2.5,
                  step: 0.05,
                  unit: '×',
                  default: 1.0,
                }}
                value={exit.distance ?? 1.0}
                onChange={(v) => patchExit({ distance: Number(v) })}
              />
            </>
          )}
        </div>
      </CollapsibleSection>
    </>
  );
}
