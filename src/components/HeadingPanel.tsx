'use client';

import { Copy, Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { useSceneStore } from '@/store/useSceneStore';
import CollapsibleSection from './CollapsibleSection';

/** Layer list only. Text styling and animation live in the selected layer inspector. */
export default function HeadingPanel({ defaultOpen = false }: { defaultOpen?: boolean } = {}) {
  const tracks = useSceneStore((s) => s.tracks);
  const activeTrackId = useSceneStore((s) => s.activeTrackId);
  const setActiveTrack = useSceneStore((s) => s.setActiveTrack);
  const setSelectedCardId = useSceneStore((s) => s.setSelectedCardId);
  const patchTrack = useSceneStore((s) => s.patchTrack);
  const removeTrack = useSceneStore((s) => s.removeTrack);
  const duplicateTrack = useSceneStore((s) => s.duplicateTrack);
  const addHeadingTrack = useSceneStore((s) => s.addHeadingTrack);
  const textTracks = tracks.filter((track) => track.kind === 'text');

  return (
    <CollapsibleSection title="Heading layers" defaultOpen={defaultOpen} badge={textTracks.length || undefined}>
      {textTracks.length === 0 ? (
        <button type="button" className="btn full" onClick={() => addHeadingTrack()}>
          <Plus size={13} /> Add heading
        </button>
      ) : (
        <div className="flex flex-col gap-1.5">
          {textTracks.map((track, index) => {
            const selected = track.id === activeTrackId;
            const visible = track.visible !== false;
            const label = track.text?.trim() || track.name || `Heading ${index + 1}`;
            return (
              <div key={track.id} className={`flex items-center gap-1 rounded border px-1.5 py-1 ${selected ? 'border-[var(--accent)] bg-[var(--surface-active)]' : 'border-transparent bg-[var(--surface-dim)]'}`}>
                <button
                  type="button"
                  className="min-w-0 flex-1 truncate text-left text-xs"
                  aria-pressed={selected}
                  onClick={() => { setActiveTrack(track.id); setSelectedCardId(`text_${track.id}`); }}
                >
                  {label}
                </button>
                <button type="button" className="btn-icon" aria-label={visible ? `Hide ${label}` : `Show ${label}`} onClick={() => patchTrack(track.id, { visible: !visible })}>
                  {visible ? <Eye size={13} /> : <EyeOff size={13} />}
                </button>
                <button type="button" className="btn-icon" aria-label={`Duplicate ${label}`} onClick={() => duplicateTrack(track.id)}><Copy size={12} /></button>
                <button type="button" className="btn-icon" aria-label={`Delete ${label}`} onClick={() => removeTrack(track.id)}><Trash2 size={12} /></button>
              </div>
            );
          })}
          <button type="button" className="btn full" onClick={() => addHeadingTrack()}><Plus size={13} /> Add heading</button>
        </div>
      )}
    </CollapsibleSection>
  );
}
