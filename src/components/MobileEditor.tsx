'use client';

import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { MoreHorizontal, Sparkles } from 'lucide-react';
import PreviewStage from './PreviewStage';
import AssetsPanel from './AssetsPanel';
import ScenePanel from './ScenePanel';
import EffectsPanel from './EffectsPanel';
import CanvasPanel from './CanvasPanel';
import CaptionsPanel from './CaptionsPanel';
import HeadingPanel from './HeadingPanel';
import TemplatesCard from './TemplatesCard';
import HistoryControls from './HistoryControls';
import SaveStatusIndicator from './SaveStatusIndicator';
import MobileTransport from './MobileTransport';
import AdjustMediaPanel from './AdjustMediaPanel';
import { useUIStore } from '@/store/useUIStore';

const ExportDialog = lazy(() => import('./ExportDialog'));
const StudioExportModal = lazy(() => import('./studio/StudioExportModal'));
const ProjectsPanel = lazy(() => import('./ProjectsPanel'));
const StudioViewport = lazy(() => import('./studio/StudioViewport'));
const StudioInspector = lazy(() => import('./studio/StudioInspector'));
const StudioOutliner = lazy(() => import('./studio/StudioOutliner'));
import { useProjectStore } from '@/store/useProjectStore';
import { useSceneStore } from '@/store/useSceneStore';
import { AdjustIcon, BackIcon, CanvasIcon, ChevronDownIcon, ExportIcon, InfoIcon, LibraryIcon, MediaIcon, MoonIcon, ProjectsIcon, SunIcon } from './EditorIcons';
import { MobileInteractionProvider } from './MobileInteractions';

type Tab = 'templates' | 'media' | 'adjust' | 'canvas';

const NAV: { id: Tab | 'export'; label: string; icon: React.ReactNode }[] = [
  { id: 'templates', label: 'Templates', icon: <LibraryIcon /> },
  { id: 'media', label: 'Media', icon: <MediaIcon /> },
  { id: 'adjust', label: 'Adjust', icon: <AdjustIcon /> },
  { id: 'canvas', label: 'Canvas', icon: <CanvasIcon /> },
  { id: 'export', label: 'Export', icon: <ExportIcon size={20} /> },
];

export default function MobileEditor() {
  const nav = useUIStore((s) => s.nav);
  const setNav = useUIStore((s) => s.setNav);
  const isStudio = false; // nav === 'studio';
  const tab = useUIStore((s) => s.mobileTab);
  const panelOpen = useUIStore((s) => s.mobilePanelOpen);
  const projectsOpen = useUIStore((s) => s.mobileProjectsOpen);
  const setTab = useUIStore((s) => s.setMobileTab);
  const setPanelOpen = useUIStore((s) => s.setMobilePanelOpen);
  const setProjectsOpen = useUIStore((s) => s.setMobileProjectsOpen);
  const theme = useUIStore((s) => s.theme);
  const toggleTheme = useUIStore((s) => s.toggleTheme);
  const projects = useProjectStore((s) => s.projects);
  const activeId = useProjectStore((s) => s.activeId);
  const trackCount = useSceneStore((s) => s.tracks.length);
  const [exportOpen, setExportOpen] = useState(false);
  const [desktopNotice, setDesktopNotice] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [adjustMode, setAdjustMode] = useState<'motion' | 'effects'>('motion');
  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!moreOpen) return;
    const onDown = (e: PointerEvent) => {
      if (moreMenuRef.current?.contains(e.target as Node)) return;
      setMoreOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [moreOpen]);
  const activeProject = projects.find((project) => project.id === activeId);
  const selectedCardId = useSceneStore((s) => s.selectedCardId);
  const panelRef = useRef<HTMLElement>(null);
  const projectsRef = useRef<HTMLDivElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const motionTabRef = useRef<HTMLButtonElement>(null);
  const effectsTabRef = useRef<HTMLButtonElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  // Move focus into opened mobile overlays/sheets and restore on close
  useEffect(() => {
    if (!projectsOpen && !desktopNotice) {
      if (prevFocusRef.current && typeof prevFocusRef.current.focus === 'function') {
        prevFocusRef.current.focus();
        prevFocusRef.current = null;
      }
      return;
    }
    if (!prevFocusRef.current && document.activeElement instanceof HTMLElement) {
      prevFocusRef.current = document.activeElement;
    }
    const target = desktopNotice ? noticeRef.current : projectsRef.current;
    const focusable = target?.querySelector<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    (focusable ?? target)?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (desktopNotice) setDesktopNotice(false);
        else if (projectsOpen) setProjectsOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [projectsOpen, desktopNotice, setProjectsOpen]);

  useEffect(() => {
    if (!panelOpen) return;
    const first = panelRef.current?.querySelector<HTMLElement>('button, input, select, [tabindex]:not([tabindex="-1"])');
    first?.focus();
  }, [panelOpen, tab]);

  const selectTab = (id: Tab | 'export') => {
    if (id === 'export') {
      setExportOpen(true);
      return;
    }
    if (id === tab && panelOpen) {
      setPanelOpen(false);
      return;
    }
    setTab(id);
  };

  return (
    <MobileInteractionProvider>
    <div className={`mobile-editor ${panelOpen ? 'mobile-panel-is-open' : 'mobile-panel-is-closed'}`}>
      <header className="mobile-topbar">
        <button className="mobile-project-button" onClick={() => setProjectsOpen(true)} aria-label="Open projects">
          <ProjectsIcon size={18} />
          <span>{activeProject?.name ?? 'Projects'}</span>
          <ChevronDownIcon size={12} />
        </button>
        {/* Studio mode switcher commented out for Classic-only interface */}
        {/* <div className="workspace-mode-tabs" role="tablist" aria-label="Editor Mode">
          <button
            type="button"
            role="tab"
            aria-selected={!isStudio}
            className={`workspace-mode-tab ${!isStudio ? 'is-active' : ''}`}
            onClick={() => {
              setNav('library');
              try { window.history.pushState(null, '', '/library'); } catch {}
            }}
          >
            Classic
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isStudio}
            className={`workspace-mode-tab ${isStudio ? 'is-active' : ''}`}
            onClick={() => {
              setNav('studio');
              try { window.history.pushState(null, '', '/studio'); } catch {}
            }}
          >
            <Sparkles size={11} />
            <span>Studio</span>
          </button>
        </div> */}
        <div className="mobile-top-actions">
          <SaveStatusIndicator />
          <HistoryControls />
          <div ref={moreMenuRef} className="mobile-more-menu" data-open={moreOpen ? 'true' : 'false'}>
            <button
              type="button"
              className="mobile-icon-button"
              aria-label="More project options"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen((o) => !o)}
            >
              <MoreHorizontal size={19} />
            </button>
            {moreOpen && (
              <div className="mobile-more-menu-body">
                <button type="button" className="mobile-more-menu-action" onClick={() => { toggleTheme(); setMoreOpen(false); }}>
                  {theme === 'dark' ? <SunIcon size={16} /> : <MoonIcon size={16} />}
                  <span>{theme === 'dark' ? 'Light theme' : 'Dark theme'}</span>
                </button>
                <button type="button" className="mobile-more-menu-action" onClick={() => { setDesktopNotice(true); setMoreOpen(false); }}>
                  <InfoIcon size={16} /><span>Desktop tools</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="stage-col mobile-stage" style={{ position: 'relative' }}>
        {isStudio ? (
          <Suspense fallback={<div className="p-4 text-xs text-zinc-500">Loading Studio…</div>}>
            <StudioViewport />
          </Suspense>
        ) : (
          <>
            <PreviewStage />
            {!((tab === 'adjust' || tab === 'media') && panelOpen) && <AdjustMediaPanel />}
          </>
        )}
      </main>

      <MobileTransport />

      <section ref={panelRef} className="mobile-panel" aria-label={`${tab} controls`}>
        <div className="mobile-panel-handle" aria-hidden="true" />
        <div className="mobile-panel-scroll">
          {tab === 'templates' && (
            isStudio ? (
              <Suspense fallback={<div className="p-4 text-xs text-zinc-500">Loading scene…</div>}>
                <StudioOutliner />
              </Suspense>
            ) : (
              <TemplatesCard
                customPresetsEnabled={false}
                onSelect={() => setPanelOpen(false)}
              />
            )
          )}
          {tab === 'media' && (
            selectedCardId && !selectedCardId.startsWith('text_') ? (
              <div className="mobile-composed-panel">
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 6 }}>
                  <button
                    type="button"
                    className="pill"
                    onClick={() => useSceneStore.getState().setSelectedCardId(null)}
                  >
                    Back to Media
                  </button>
                </div>
                <AdjustMediaPanel presentation="inline" />
              </div>
            ) : (
              <AssetsPanel />
            )
          )}
          {tab === 'adjust' && (
            <div className="mobile-composed-panel">
              {trackCount > 1 && <div className="mobile-desktop-hint">This project has {trackCount} layers. Fine tune their timing on desktop.</div>}
              {selectedCardId && !selectedCardId.startsWith('text_') ? (
                <>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 6 }}>
                    <button
                      type="button"
                      className="pill"
                      onClick={() => useSceneStore.getState().setSelectedCardId(null)}
                    >
                      Back to {isStudio ? 'Inspector' : 'Motion & Effects'}
                    </button>
                  </div>
                  <AdjustMediaPanel presentation="inline" />
                </>
              ) : (
                <>
                  <div
                    className="tabs mobile-adjust-tabs"
                    role="tablist"
                    aria-label="Adjust controls"
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                        e.preventDefault();
                        const next = adjustMode === 'motion' ? 'effects' : 'motion';
                        setAdjustMode(next);
                        (next === 'motion' ? motionTabRef.current : effectsTabRef.current)?.focus();
                      } else if (e.key === 'Home') {
                        e.preventDefault();
                        setAdjustMode('motion');
                        motionTabRef.current?.focus();
                      } else if (e.key === 'End') {
                        e.preventDefault();
                        setAdjustMode('effects');
                        effectsTabRef.current?.focus();
                      }
                    }}
                  >
                    <button
                      ref={motionTabRef}
                      id="mobile-adjust-tab-motion"
                      type="button"
                      role="tab"
                      tabIndex={adjustMode === 'motion' ? 0 : -1}
                      aria-controls="mobile-adjust-panel-motion"
                      className={`tab ${adjustMode === 'motion' ? 'active' : ''}`}
                      aria-selected={adjustMode === 'motion'}
                      onClick={() => setAdjustMode('motion')}
                    >
                      {isStudio ? 'Inspector' : 'Motion'}
                    </button>
                    <button
                      ref={effectsTabRef}
                      id="mobile-adjust-tab-effects"
                      type="button"
                      role="tab"
                      tabIndex={adjustMode === 'effects' ? 0 : -1}
                      aria-controls="mobile-adjust-panel-effects"
                      className={`tab ${adjustMode === 'effects' ? 'active' : ''}`}
                      aria-selected={adjustMode === 'effects'}
                      onClick={() => setAdjustMode('effects')}
                    >
                      Effects
                    </button>
                  </div>
                  <div
                    id={adjustMode === 'motion' ? 'mobile-adjust-panel-motion' : 'mobile-adjust-panel-effects'}
                    role="tabpanel"
                    aria-labelledby={adjustMode === 'motion' ? 'mobile-adjust-tab-motion' : 'mobile-adjust-tab-effects'}
                  >
                    {adjustMode === 'motion' ? (
                      isStudio ? (
                        <Suspense fallback={<div className="p-4 text-xs text-zinc-500">Loading Studio Inspector…</div>}>
                          <StudioInspector />
                        </Suspense>
                      ) : (
                        <ScenePanel />
                      )
                    ) : (
                      <EffectsPanel />
                    )}
                  </div>
                </>
              )}
            </div>
          )}
          {tab === 'canvas' && (
            <div className="mobile-composed-panel">
              <CanvasPanel />
              <div className="hairline" />
              <CaptionsPanel />
              <div className="hairline" />
              <HeadingPanel />
              <div className="mobile-desktop-hint">3D, Web and Board tools are available on desktop.</div>
            </div>
          )}
        </div>
      </section>

      <nav className="mobile-bottom-nav" aria-label="Editor sections">
        {NAV.map((item) => (
          <button
            key={item.id}
            className={`mobile-nav-item ${item.id === tab && panelOpen ? 'active' : ''} ${item.id === 'export' ? 'mobile-nav-export' : ''}`}
            onClick={() => selectTab(item.id)}
            aria-current={item.id === tab && panelOpen ? 'page' : undefined}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {projectsOpen && (
        <div ref={projectsRef} className="mobile-projects-screen" role="dialog" aria-modal="true" aria-label="Projects" tabIndex={-1}>
          <header className="mobile-subpage-head">
            <button className="mobile-icon-button" onClick={() => setProjectsOpen(false)} aria-label="Back to editor">
              <BackIcon />
            </button>
            <strong>Projects</strong>
            <span />
          </header>
          <Suspense fallback={<div className="p-4 text-xs text-zinc-500">Loading projects...</div>}>
            <ProjectsPanel onProjectOpen={() => setProjectsOpen(false)} />
          </Suspense>
        </div>
      )}

      {desktopNotice && (
        <div className="mobile-notice-backdrop" onClick={() => setDesktopNotice(false)}>
          <div ref={noticeRef} className="mobile-notice" role="dialog" aria-modal="true" aria-labelledby="desktop-tools-title" tabIndex={-1} onClick={(event) => event.stopPropagation()}>
            <strong id="desktop-tools-title">Desktop tools</strong>
            <p>3D, Web, Board and advanced layer timeline editing need a larger screen. Your projects remain available when you return on desktop.</p>
            <button className="btn primary full" onClick={() => setDesktopNotice(false)}>Got it</button>
          </div>
        </div>
      )}

      {exportOpen && (
        <Suspense fallback={null}>
          {isStudio ? (
            <StudioExportModal onClose={() => setExportOpen(false)} />
          ) : (
            <ExportDialog onClose={() => setExportOpen(false)} />
          )}
        </Suspense>
      )}
    </div>
    </MobileInteractionProvider>
  );
}
