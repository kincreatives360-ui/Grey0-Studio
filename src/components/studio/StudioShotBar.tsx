'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeftRight, ChevronDown, Clapperboard, Plus, X } from 'lucide-react';
import { useStudioStore } from '@/store/useStudioStore';

/** Shot selection and management in the timeline header. */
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
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ top: 0, left: 0, maxHeight: 260, transform: 'none' });

  const shots = composition.shots;
  const activeShotId = composition.activeShotId;

  useEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(260, window.innerWidth - 16);
      const above = rect.top - 8;
      const below = window.innerHeight - rect.bottom - 8;
      const up = above >= Math.min(260, below);
      const height = Math.min(320, Math.max(80, up ? above : below));
      setPosition({ left: Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8)),
        top: up ? rect.top - 8 : rect.bottom + 8, maxHeight: height, transform: up ? 'translateY(-100%)' : 'none' });
    };
    place();
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node) && !popupRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); triggerRef.current?.focus(); }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className="st-multishot-group"
      role="region"
      aria-label="Shots"
    >
      {(
        <div className="st-shots-trigger-wrap">
          <button
            ref={triggerRef}
            type="button"
            className={`app-dd-trigger is-compact st-shot-trigger ${open ? 'is-open' : ''}`}
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-haspopup="dialog"
            title={`${shots.length} shots — click to manage shots`}
          >
            <Clapperboard size={14} />
            <span className="st-shots-trigger-text">{shots.length} {shots.length === 1 ? 'shot' : 'shots'}</span>
            <ChevronDown size={12} className="app-dd-chevron" />
          </button>

          {open && createPortal(
            <div ref={popupRef} className="app-dd-menu st-shots-portal" style={{ position: 'fixed', ...position }} role="dialog" aria-label="Manage shots">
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
                        className={`app-dd-item st-shot-list-row ${isActive ? 'is-selected' : ''}`}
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
                          disabled={shots.length <= 1}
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
            </div>, document.body
          )}
        </div>
      )}

      <button
        type="button"
        className="app-dd-trigger is-compact st-shot-add"
        onClick={() => addShot()}
        title="Add new Shot (Multishot)"
        aria-label="Add Shot"
      >
        <Plus size={12} />
      </button>
    </div>
  );
}
