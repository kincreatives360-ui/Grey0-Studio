'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, ChevronDown, Plus, X } from 'lucide-react';
import { useStudioStore } from '@/store/useStudioStore';

/**
 * Compact multishot control placed at the right end of the Keyframes header row.
 * - Single shot: shows only the constant `+` button (reveals "multishot" on hover).
 * - Multiple shots: shows a truncated `{N} shots` pill that opens a popover list
 *   of all shots, morph bridges, and Seq/Shot playback scope toggle, alongside `+`.
 */
export default function StudioShotBar() {
  const composition = useStudioStore((s) => s.composition);
  const selectedMorphId = useStudioStore((s) => s.selectedMorphId);
  const playbackScope = useStudioStore((s) => s.playbackScope);
  const selectShot = useStudioStore((s) => s.selectShot);
  const addShot = useStudioStore((s) => s.addShot);
  const removeShot = useStudioStore((s) => s.removeShot);
  const upsertMorphBridge = useStudioStore((s) => s.upsertMorphBridge);
  const selectMorph = useStudioStore((s) => s.selectMorph);
  const setPlaybackScope = useStudioStore((s) => s.setPlaybackScope);

  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const shots = composition.shots;
  const activeShotId = composition.activeShotId;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  useEffect(() => {
    if (shots.length <= 1 && open) setOpen(false);
  }, [shots.length, open]);

  return (
    <div
      ref={rootRef}
      className="st-multishot-group"
      role="region"
      aria-label="Shots"
    >
      {shots.length > 1 && (
        <div className="st-shots-trigger-wrap">
          <button
            type="button"
            className={`st-shots-trigger ${open ? 'is-open' : ''}`}
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-haspopup="listbox"
            title={`${shots.length} shots — click to manage shots`}
          >
            <span className="st-shots-trigger-text">{shots.length} shots</span>
            <ChevronDown size={11} />
          </button>

          {open && (
            <div className="st-shots-popover" role="listbox" aria-label="Shots list">
              <div className="st-shots-popover-head">
                <span>Shots ({shots.length})</span>
                <div className="st-shot-scope" role="group" aria-label="Playback scope">
                  <button
                    type="button"
                    className={`st-shot-scope-btn ${playbackScope === 'sequence' ? 'active' : ''}`}
                    onClick={() => setPlaybackScope('sequence')}
                    title="Play all shots continuously"
                  >
                    Seq
                  </button>
                  <button
                    type="button"
                    className={`st-shot-scope-btn ${playbackScope === 'shot' ? 'active' : ''}`}
                    onClick={() => setPlaybackScope('shot')}
                    title="Loop active shot only"
                  >
                    Shot
                  </button>
                </div>
              </div>

              <div className="st-shots-popover-list">
                {shots.map((shot, idx) => {
                  const isActive = shot.id === activeShotId;
                  const nextShot = shots[idx + 1];
                  const morph = nextShot
                    ? composition.morphs.find(
                        (m) => m.fromShotId === shot.id && m.toShotId === nextShot.id
                      )
                    : undefined;

                  return (
                    <div key={shot.id} className="st-shots-popover-entry">
                      <div
                        className={`st-shot-list-row ${isActive ? 'active' : ''}`}
                        onClick={() => {
                          selectShot(shot.id);
                          setOpen(false);
                        }}
                        role="option"
                        aria-selected={isActive}
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            selectShot(shot.id);
                            setOpen(false);
                          }
                        }}
                      >
                        <span className="st-shot-list-name">{shot.name}</span>
                        <span className="st-shot-list-dur">
                          {shot.durationSec.toFixed(1)}s
                        </span>
                        <button
                          type="button"
                          className="st-shot-close"
                          title={`Delete ${shot.name}`}
                          aria-label={`Delete ${shot.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            removeShot(shot.id);
                          }}
                        >
                          <X size={10} />
                        </button>
                      </div>

                      {nextShot && (
                        <button
                          type="button"
                          className={`st-morph-row-btn ${morph && selectedMorphId === morph.id ? 'active' : ''}`}
                          title={
                            morph
                              ? `Edit ${shot.name} → ${nextShot.name} morph (${morph.durationSec.toFixed(1)}s)`
                              : `Create morph between ${shot.name} & ${nextShot.name}`
                          }
                          onClick={() => {
                            const id = upsertMorphBridge(shot.id, nextShot.id);
                            if (id) selectMorph(id);
                            setOpen(false);
                          }}
                        >
                          <ArrowLeftRight size={10} />
                          <span>
                            {morph
                              ? `Morph ${shot.name} → ${nextShot.name} (${morph.durationSec.toFixed(1)}s)`
                              : `+ Morph ${shot.name} → ${nextShot.name}`}
                          </span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        className="st-multishot-btn"
        onClick={() => addShot()}
        title="Add new Shot (Multishot)"
        aria-label="Add Shot"
      >
        <Plus size={12} />
        <span className="st-multishot-label">multishot</span>
      </button>
    </div>
  );
}
