'use client';

import { Fragment } from 'react';
import { ArrowLeftRight, Film, Plus, X } from 'lucide-react';
import { useStudioStore } from '@/store/useStudioStore';

/**
 * Compact Shot Sequencer & Morph Bridge strip rendered inside the shared
 * Timeline (`extra` slot) when in Studio mode, keeping Classic and Studio on
 * one shared Timeline instance.
 */
export default function StudioShotBar() {
  const composition = useStudioStore((s) => s.composition);
  const selectedMorphId = useStudioStore((s) => s.selectedMorphId);
  const playbackScope = useStudioStore((s) => s.playbackScope);
  const addShot = useStudioStore((s) => s.addShot);
  const selectShot = useStudioStore((s) => s.selectShot);
  const removeShot = useStudioStore((s) => s.removeShot);
  const upsertMorphBridge = useStudioStore((s) => s.upsertMorphBridge);
  const selectMorph = useStudioStore((s) => s.selectMorph);
  const setPlaybackScope = useStudioStore((s) => s.setPlaybackScope);

  const { shots, morphs, activeShotId } = composition;

  return (
    <div className="st-timeline-shotbar" role="region" aria-label="Studio Shots">
      <div className="st-shot-strip" role="tablist" aria-label="Shots">
        {shots.map((shot, idx) => {
          const isActive = shot.id === activeShotId && !selectedMorphId;
          const nextShot = shots[idx + 1];
          const bridge = nextShot
            ? morphs.find((m) => m.fromShotId === shot.id && m.toShotId === nextShot.id)
            : undefined;

          return (
            <Fragment key={shot.id}>
              <div className={`st-shot-pill ${isActive ? 'is-active' : ''}`}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className="st-shot-btn"
                  onClick={() => selectShot(shot.id)}
                >
                  <span>{shot.name}</span>
                  <span className="st-shot-dur">{shot.durationSec.toFixed(1)}s</span>
                </button>
                {shots.length > 1 && (
                  <button
                    type="button"
                    className="st-shot-del"
                    aria-label={`Remove ${shot.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      removeShot(shot.id);
                    }}
                  >
                    <X size={10} />
                  </button>
                )}
              </div>

              {nextShot && (
                <button
                  type="button"
                  className={`st-morph-pill ${bridge ? 'has-morph' : ''} ${selectedMorphId === bridge?.id ? 'is-active' : ''}`}
                  title={bridge ? `Edit Morph (${bridge.style})` : 'Add Morph transition between shots'}
                  onClick={() => {
                    if (bridge) selectMorph(bridge.id);
                    else upsertMorphBridge(shot.id, nextShot.id);
                  }}
                >
                  <ArrowLeftRight size={11} />
                  {bridge && <span>{bridge.durationSec.toFixed(1)}s</span>}
                </button>
              )}
            </Fragment>
          );
        })}

        <button
          type="button"
          className="st-add-shot-btn"
          onClick={() => addShot()}
          title="Add new Shot"
          aria-label="Add Shot"
        >
          <Plus size={12} />
        </button>
      </div>

      {shots.length > 1 && (
        <button
          type="button"
          className={`tl-snap-btn ${playbackScope === 'sequence' ? 'active' : ''}`}
          onClick={() => setPlaybackScope(playbackScope === 'sequence' ? 'shot' : 'sequence')}
          title={playbackScope === 'sequence' ? 'Playing full multi-shot sequence' : 'Playing active shot only'}
        >
          <Film size={11} />
          <span>{playbackScope === 'sequence' ? 'Seq' : 'Shot'}</span>
        </button>
      )}
    </div>
  );
}
