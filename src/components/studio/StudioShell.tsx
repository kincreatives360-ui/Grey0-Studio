'use client';

import { useCallback, useEffect, useState } from 'react';
import { useStudioStore } from '@/store/useStudioStore';
import { useProjectStore } from '@/store/useProjectStore';
import { useUIStore } from '@/store/useUIStore';
import {
  flushStudio,
  getStudioSaveTarget,
  readProjectStudio,
  setStudioSaveTarget,
  startStudioAutosave,
} from '@/lib/studioPersist';
import StudioTopBar from './StudioTopBar';
import StudioOutliner from './StudioOutliner';
import StudioViewport from './StudioViewport';
import StudioNodeGraph from './StudioNodeGraph';
import StudioInspector from './StudioInspector';
import StudioTimelineBar from './StudioTimelineBar';
import StudioTemplateModal from './StudioTemplateModal';
import StudioExportModal from './StudioExportModal';

export default function StudioShell() {
  const viewMode = useStudioStore((s) => s.viewMode);
  const loadTemplateIntoActiveShot = useStudioStore((s) => s.loadTemplateIntoActiveShot);
  const setNav = useUIStore((s) => s.setNav);

  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  // Hydrate persisted Studio composition (if any), seed starter template only
  // when completely empty, and start throttled autosave.
  const activeProjectId = useProjectStore((s) => s.activeId);
  useEffect(() => {
    const targetId = activeProjectId ?? getStudioSaveTarget() ?? 'default';
    const existing = readProjectStudio(targetId);
    if (existing) {
      // Compare full serialized content, not just composition.id, so any
      // persisted update from another tab or prior session is reconciled before
      // recording the save baseline.
      const currentComp = useStudioStore.getState().composition;
      let isSameContent = false;
      try {
        isSameContent = JSON.stringify(currentComp) === JSON.stringify(existing);
      } catch {
        isSameContent = false;
      }
      if (!isSameContent) {
        useStudioStore.getState().loadComposition(existing);
      }
      setStudioSaveTarget(targetId, existing);
    } else {
      const comp = useStudioStore.getState().composition;
      const shot = comp.shots.find((s) => s.id === comp.activeShotId) ?? comp.shots[0];
      if (shot && shot.layers.length === 0 && shot.frames.length === 0) {
        loadTemplateIntoActiveShot('orbit-01');
      }
      // Seed baseline AFTER optional starter template so untouched projects aren't dirty
      setStudioSaveTarget(targetId, useStudioStore.getState().composition);
    }
    const stopAutosave = startStudioAutosave();
    const onBeforeUnload = () => {
      flushStudio();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      flushStudio();
      stopAutosave();
    };
  }, [activeProjectId, loadTemplateIntoActiveShot]);

  // Space bar play/pause
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        tag === 'BUTTON' ||
        tag === 'A' ||
        tag === 'SUMMARY' ||
        target?.isContentEditable ||
        target?.getAttribute('role') === 'button' ||
        target?.getAttribute('role') === 'tab'
      ) {
        return;
      }
      e.preventDefault();
      setPlaying((p) => !p);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleTickFrame = useCallback((next: number) => {
    setFrame(next);
  }, []);

  const navigateTo = (id: 'projects' | 'library', path: string) => {
    setNav(id);
    try { window.history.pushState(null, '', path); } catch { /* noop */ }
  };

  return (
    <div className="st-shell">
      <StudioTopBar
        onOpenTemplates={() => setTemplatesOpen(true)}
        onOpenProjects={() => navigateTo('projects', '/projects')}
        onOpenExport={() => setExportOpen(true)}
        onSwitchClassic={() => navigateTo('library', '/library')}
      />

      <div className="st-workspace">
        <StudioOutliner />

        <main className={`st-center is-${viewMode}`}>
          {viewMode !== 'graph' && (
            <StudioViewport frame={frame} playing={playing} onTickFrame={handleTickFrame} />
          )}
          {viewMode !== 'studio' && <StudioNodeGraph />}
        </main>

        <StudioInspector />
      </div>

      <StudioTimelineBar
        frame={frame}
        playing={playing}
        onTogglePlay={() => setPlaying((p) => !p)}
        onScrub={(f) => {
          setPlaying(false);
          setFrame(f);
        }}
      />

      {templatesOpen && <StudioTemplateModal onClose={() => setTemplatesOpen(false)} />}
      {exportOpen && <StudioExportModal onClose={() => setExportOpen(false)} />}
    </div>
  );
}
