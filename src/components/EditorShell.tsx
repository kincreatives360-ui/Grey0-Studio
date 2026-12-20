'use client';

import { lazy, Suspense, useEffect, useState } from 'react';
import EditorLoadingSkeleton from '@/components/EditorLoadingSkeleton';
import AudioSyncManager from '@/components/AudioSyncManager';
import EditorErrorBoundary from '@/components/EditorErrorBoundary';
import { sectionFromPathname } from '@/lib/navSections';
import { flushSceneResult, startSceneAutosave } from '@/lib/scenePersist';
import { flushThreeDResult, startThreeDAutosave } from '@/lib/three3dPersist';
import { flushStudioResult, readProjectStudio, startStudioAutosave } from '@/lib/studioPersist';
import { useStudioStore } from '@/store/useStudioStore';
import { useSceneStore } from '@/store/useSceneStore';
import { useHistoryStore } from '@/store/useHistoryStore';
import { useProjectStore } from '@/store/useProjectStore';
import { useUIStore } from '@/store/useUIStore';
import { MOBILE_QUERY, type ViewportMode } from '@/lib/viewport';
import { useMultiTabSync } from '@/lib/multiTabSync';
import { flushWorkspace, startWorkspaceAutosave } from '@/lib/workspacePersist';
import ProjectConflictBanner from '@/components/ProjectConflictBanner';
import { captureProjectDocument } from '@/lib/projectDocuments';
import { saveRecovery } from '@/lib/projectRecovery';
import { detectWebGPUSupport } from '@/lib/webgpu';
import { StudioCollabSession } from '@/lib/collab/crdtSync';

const MobileEditor = lazy(() => import('@/components/MobileEditor'));
const DesktopEditor = lazy(() => import('@/components/DesktopEditor'));

// The desktop shell is a five-column grid whose four fixed columns need
// 64 + 296 + 280 + 280 = 920px before the stage — minmax(0, 1fr) — gets ANY
// width. Below that the preview collapses to zero and the editor looks broken:
// measured on the deploy at 769px, the stage column was 0px and the canvas 0x525.
// So the phone layout has to own everything up to the width where the desktop
// grid actually fits. Keep this in step with the same breakpoint in
// app/globals.css and components/ExportDialog.tsx.

function useViewportMode(): ViewportMode | 'pending' {
  const [mode, setMode] = useState<ViewportMode | 'pending'>(() => {
    if (typeof window === 'undefined') return 'pending';
    return window.matchMedia(MOBILE_QUERY).matches ? 'mobile' : 'desktop';
  });

  useEffect(() => {
    const query = window.matchMedia(MOBILE_QUERY);
    const sync = () => setMode(query.matches ? 'mobile' : 'desktop');
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);

  return mode;
}

/**
 * Mounted by layout, so it survives section navigation:
 * the Pixi and Three canvases, the autosave loop and the whole store graph stay
 * alive.
 *
 * The URL is the source of truth for which section is open; useUIStore.nav is
 * the read path the panels already use, mirrored from it here.
 */
export default function EditorShell({ children }: { children?: React.ReactNode }) {
  const mode = useViewportMode();
  const nav = useUIStore((s) => s.nav);
  const projectId = useProjectStore((s) => s.activeId);
  useMultiTabSync();

  // Respect the motion preference on entry and when it changes. Playback can
  // still be started explicitly by the user.
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => { if (preference.matches) useSceneStore.getState().setPlaying(false); };
    sync();
    preference.addEventListener('change', sync);
    return () => preference.removeEventListener('change', sync);
  }, []);

  // Sync URL pathname -> store on mount and browser back/forward (popstate).
  useEffect(() => {
    const syncFromUrl = () => {
      const section = sectionFromPathname(window.location.pathname);
      if (useUIStore.getState().nav !== section) useUIStore.setState({ nav: section });
    };
    syncFromUrl();
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, []);

  useEffect(() => {
    let previous = '';
    const snapshot = () => {
      const state = useProjectStore.getState();
      const project = state.projects.find((p) => p.id === state.activeId);
      if (!project) return;
      const doc = captureProjectDocument(project.name);
      const signature = project.id + JSON.stringify(doc);
      if (signature === previous) return;
      void saveRecovery(project.id, doc).then(() => { previous = signature; }).catch(() => {});
    };
    const timer = setInterval(snapshot, 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    void detectWebGPUSupport();
    useUIStore.getState().hydratePreferences();
    useProjectStore.getState().bootstrap();
    const stopHistory = useHistoryStore.getState().start();
    const stopAutosave = startSceneAutosave();
    const stopThreeD = startThreeDAutosave();
    // const stopStudio = startStudioAutosave();
    const stopWorkspace = startWorkspaceAutosave();
    const flush = () => {
      flushSceneResult();
      flushThreeDResult();
      // flushStudioResult();
      flushWorkspace();
    };
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', flush);
      document.removeEventListener('visibilitychange', onVisibility);
      flush();
      stopHistory();
      stopAutosave();
      stopThreeD();
      // stopStudio();
      stopWorkspace();
    };
  }, []);

  // Studio feature disabled — Classic-only interface
  /*
  useEffect(() => {
    if (nav !== 'studio' || !projectId || readProjectStudio(projectId)) return;
    const studio = useStudioStore.getState();
    const shot = studio.composition.shots.find((s) => s.id === studio.composition.activeShotId);
    if (shot && shot.layers.length === 0 && shot.frames.length === 0) {
      studio.loadTemplateIntoActiveShot('orbit-01');
    }
  }, [nav, projectId]);

  useEffect(() => {
    if (nav !== 'studio' || !projectId) return;
    const session = new StudioCollabSession(`studio:${projectId}`);
    const studio = useStudioStore.getState();
    session.broadcastPresence({
      name: 'Local Peer',
      color: '#6366f1',
      activeShotId: studio.composition.activeShotId,
      selectedLayerId: studio.selectedLayerId,
      frame: 0,
    });
    return () => session.dispose();
  }, [nav, projectId]);
  */

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
      e.preventDefault();
      const history = useHistoryStore.getState();
      if (key === 'y' || e.shiftKey) history.redo();
      else history.undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (mode === 'pending') {
    return (
      <>
        <EditorLoadingSkeleton />
        {children}
      </>
    );
  }

  return (
    <EditorErrorBoundary>
      <ProjectConflictBanner />
      <AudioSyncManager />
      <Suspense fallback={<EditorLoadingSkeleton />}>
        {mode === 'mobile' ? <MobileEditor /> : <DesktopEditor />}
      </Suspense>
      {children}
    </EditorErrorBoundary>
  );
}
