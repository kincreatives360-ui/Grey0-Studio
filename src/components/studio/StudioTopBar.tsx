'use client';

import { Fragment } from 'react';
import {
  Plus,
  Sparkles,
  LayoutGrid,
  GitBranch,
  Columns2,
  Eye,
  Compass,
  FolderOpen,
  Sun,
  Moon,
  ArrowLeftRight,
  Download,
  X,
} from 'lucide-react';
import { useStudioStore } from '@/store/useStudioStore';
import { useUIStore } from '@/store/useUIStore';

interface StudioTopBarProps {
  onOpenTemplates: () => void;
  onOpenProjects: () => void;
  onOpenExport: () => void;
  onSwitchClassic: () => void;
}

export default function StudioTopBar({
  onOpenTemplates,
  onOpenProjects,
  onOpenExport,
  onSwitchClassic,
}: StudioTopBarProps) {
  const composition = useStudioStore((s) => s.composition);
  const selectedMorphId = useStudioStore((s) => s.selectedMorphId);
  const viewMode = useStudioStore((s) => s.viewMode);
  const cameraView = useStudioStore((s) => s.cameraView);
  const addShot = useStudioStore((s) => s.addShot);
  const selectShot = useStudioStore((s) => s.selectShot);
  const removeShot = useStudioStore((s) => s.removeShot);
  const upsertMorphBridge = useStudioStore((s) => s.upsertMorphBridge);
  const selectMorph = useStudioStore((s) => s.selectMorph);
  const setViewMode = useStudioStore((s) => s.setViewMode);
  const setCameraView = useStudioStore((s) => s.setCameraView);

  const theme = useUIStore((s) => s.theme);
  const toggleTheme = useUIStore((s) => s.toggleTheme);

  const { shots, morphs, activeShotId } = composition;

  return (
    <header className="st-topbar">
      <div className="st-topbar-left">
        <button type="button" className="st-brand" onClick={onOpenProjects} title="Projects">
          <FolderOpen size={14} />
          <span>Grey0 Studio</span>
        </button>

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
            <Plus size={13} />
          </button>
        </div>
      </div>

      <div className="st-topbar-right">
        <button type="button" className="btn primary" onClick={onOpenTemplates}>
          <Sparkles size={13} />
          <span>Templates</span>
        </button>

        <div className="st-seg-group" role="group" aria-label="Workspace view">
          <button
            type="button"
            className={viewMode === 'studio' ? 'is-active' : ''}
            onClick={() => setViewMode('studio')}
            title="3D Studio Viewport"
          >
            <LayoutGrid size={13} />
          </button>
          <button
            type="button"
            className={viewMode === 'split' ? 'is-active' : ''}
            onClick={() => setViewMode('split')}
            title="Split Viewport + Node Graph"
          >
            <Columns2 size={13} />
          </button>
          <button
            type="button"
            className={viewMode === 'graph' ? 'is-active' : ''}
            onClick={() => setViewMode('graph')}
            title="Node Graph View"
          >
            <GitBranch size={13} />
          </button>
        </div>

        <button
          type="button"
          className={`btn ${cameraView === 'director' ? 'primary' : ''}`}
          onClick={() => setCameraView(cameraView === 'active' ? 'director' : 'active')}
          title="Toggle Active Camera vs Director 3D Orbit View"
        >
          {cameraView === 'director' ? <Compass size={13} /> : <Eye size={13} />}
          <span>{cameraView === 'director' ? 'Orbit 3D' : 'Camera'}</span>
        </button>

        <button type="button" className="btn" onClick={onSwitchClassic} title="Open Classic Library Editor">
          <span>Classic</span>
        </button>

        <button type="button" className="btn" onClick={onOpenExport} title="Batch Render Queue & .grey0 Archive">
          <Download size={13} />
          <span>Export</span>
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        >
          {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
        </button>
      </div>
    </header>
  );
}
