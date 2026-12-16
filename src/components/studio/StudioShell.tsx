'use client';

import { useCallback, useEffect, useState } from 'react';
import { useStudioStore } from '@/store/useStudioStore';
import { useUIStore } from '@/store/useUIStore';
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
  const composition = useStudioStore((s) => s.composition);
  const loadTemplateIntoActiveShot = useStudioStore((s) => s.loadTemplateIntoActiveShot);
  const setNav = useUIStore((s) => s.setNav);

  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  // Seed initial shot with a deconstructed starter template once if completely empty
  const activeShot = composition.shots.find((s) => s.id === composition.activeShotId) ?? composition.shots[0];
  useEffect(() => {
    if (activeShot && activeShot.layers.length === 0 && activeShot.frames.length === 0) {
      loadTemplateIntoActiveShot('orbit-01');
    }
  }, []);

  // Space bar play/pause
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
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
