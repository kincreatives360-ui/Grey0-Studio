'use client';

import { useEffect, useState, useCallback, useRef, lazy, Suspense } from 'react';
import { LayoutGrid, Library, Sliders, Clock, RotateCcw, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, Copy, Check, Focus, MoreHorizontal, SlidersHorizontal, Type, Sparkles, Camera } from 'lucide-react';
import { motion, AnimatePresence, type Transition } from 'motion/react';
import AssetsPanel from '@/components/AssetsPanel';

type LeftPanelTab = 'library' | 'canvas' | 'text';

const PANEL_SPRING: Transition = {
  type: 'spring',
  visualDuration: 0.36,
  bounce: 0.14,
};
import BackgroundFill from '@/components/BackgroundFill';
import BoardExportBar from '@/components/BoardExportBar';
import BoardPanel from '@/components/BoardPanel';
import CanvasPanel from '@/components/CanvasPanel';
import Effect3DControls from '@/components/Effect3DControls';
import Effects3DPanel from '@/components/Effects3DPanel';
import EffectsPanel from '@/components/EffectsPanel';
import DockedPanel from '@/components/DockedPanel';
import HistoryControls from '@/components/HistoryControls';
import MaskPaintOverlay from '@/components/MaskPaintOverlay';
import StageTransformOverlay from '@/components/StageTransformOverlay';
import IconRail from '@/components/IconRail';
import ModelColors from '@/components/ModelColors';
import ModelControl from '@/components/ModelControl';
import ScenePanel from '@/components/ScenePanel';
import TemplatesCard from '@/components/TemplatesCard';
import Timeline from '@/components/Timeline';
import WebScenePanel from '@/components/WebScenePanel';
import WebSelectionPanel from '@/components/WebSelectionPanel';
import WebSourceBar from '@/components/WebSourceBar';
import PreviewStage from '@/components/PreviewStage';
import AdjustMediaPanel from '@/components/AdjustMediaPanel';
import CaptionsPanel from '@/components/CaptionsPanel';
import HeadingPanel from '@/components/HeadingPanel';
import HeadingInspector from '@/components/HeadingInspector';
import MaskControls from '@/components/MaskControls';
import SceneColorsPanel from '@/components/SceneColorsPanel';
import { ExportIcon } from '@/components/EditorIcons';
import { use3DStore } from '@/store/use3DStore';
import { useUIStore } from '@/store/useUIStore';
import { useStudioStore } from '@/store/useStudioStore';
import { useProjectStore } from '@/store/useProjectStore';
import {
  flushStudio,
  getStudioSaveTarget,
  readProjectStudio,
  setStudioSaveTarget,
  startStudioAutosave,
} from '@/lib/studioPersist';
import { getRendererInstance } from '@/lib/rendererInstance';
import { useWebStore } from '@/store/useWebStore';
import { useSceneStore } from '@/store/useSceneStore';
import { DESKTOP_LAYOUT_VERSION, resolveDesktopPanelState, resolveInspectorTab, type InspectorTab } from '@/lib/editorWorkspace';
import AppTour from '@/components/AppTour';
import SaveStatusIndicator from '@/components/SaveStatusIndicator';

const ExportDialog = lazy(() => import('@/components/ExportDialog'));
const ThreeStage3D = lazy(() => import('@/components/ThreeStage3D'));
const WebStage = lazy(() => import('@/components/WebStage'));
const BoardStage = lazy(() => import('@/components/BoardStage'));
const WebCodeModal = lazy(() => import('@/components/WebCodeModal'));
const ProjectsPanel = lazy(() => import('@/components/ProjectsPanel'));
const StudioOutliner = lazy(() => import('@/components/studio/StudioOutliner'));
const StudioViewport = lazy(() => import('@/components/studio/StudioViewport'));
const StudioNodeGraph = lazy(() => import('@/components/studio/StudioNodeGraph'));
const StudioInspector = lazy(() => import('@/components/studio/StudioInspector'));
const StudioShotBar = lazy(() => import('@/components/studio/StudioShotBar'));
const StudioTemplateModal = lazy(() => import('@/components/studio/StudioTemplateModal'));
const StudioExportModal = lazy(() => import('@/components/studio/StudioExportModal'));

export default function DesktopEditor() {
  const nav = useUIStore((s) => s.nav);
  const setNav = useUIStore((s) => s.setNav);
  const codeOpen = useWebStore((s) => s.codeOpen);
  const safeArea = useSceneStore((s) => s.safeArea);
  const toggleSafeArea = useSceneStore((s) => s.toggleSafeArea);
  const timelineMode = useSceneStore((s) => s.timelineMode);
  const isFullWidthTimeline = timelineMode === 'fullwidth';
  const isStudio = nav === 'studio';
  const is3D = nav === '3d';
  const isWeb = nav === 'web';
  const isBoard = nav === 'board';
  const isProjects = nav === 'projects';
  const activeTrack = useSceneStore((s) => s.tracks.find((t) => t.id === s.activeTrackId));
  const selectedCardId = useSceneStore((s) => s.selectedCardId);

  const studioViewMode = useStudioStore((s) => s.viewMode);
  const loadTemplateIntoActiveShot = useStudioStore((s) => s.loadTemplateIntoActiveShot);
  const activeProjectId = useProjectStore((s) => s.activeId);

  const [showExportDialog, setShowExportDialog] = useState(false);
  const [studioTemplatesOpen, setStudioTemplatesOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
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

  // Hydrate Studio composition & start autosave when in Studio mode
  useEffect(() => {
    if (!isStudio) return;
    const targetId = activeProjectId ?? getStudioSaveTarget() ?? 'default';
    const existing = readProjectStudio(targetId);
    if (existing) {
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
  }, [isStudio, activeProjectId, loadTemplateIntoActiveShot]);

  const switchEditorMode = useCallback((mode: 'library' | 'studio') => {
    setNav(mode);
    try {
      window.history.pushState(null, '', mode === 'studio' ? '/studio' : '/library');
    } catch { /* fallback */ }
  }, [setNav]);

  const [collapsedPanels, setCollapsedPanels] = useState<Record<string, boolean>>(() => {
    if (typeof window !== 'undefined') {
      try {
        const version = localStorage.getItem('canvas-first-layout-version');
        const saved = {
          rail: JSON.parse(localStorage.getItem('floating-panel-collapsed-rail') ?? 'false'),
          templates: JSON.parse(localStorage.getItem('floating-panel-collapsed-templates') ?? 'false'),
          right: JSON.parse(localStorage.getItem('floating-panel-collapsed-right') ?? 'false'),
          timeline: JSON.parse(localStorage.getItem('floating-panel-collapsed-timeline') ?? 'false'),
        };
        const initial = resolveDesktopPanelState(version, saved);
        if (version !== DESKTOP_LAYOUT_VERSION) {
          for (const [id, collapsed] of Object.entries(initial)) {
            localStorage.setItem(`floating-panel-collapsed-${id}`, JSON.stringify(collapsed));
          }
          localStorage.setItem('canvas-first-layout-version', DESKTOP_LAYOUT_VERSION);
        }
        return initial;
      } catch {
        /* fallback */
      }
    }
    return resolveDesktopPanelState(null);
  });

  const [isDockCollapsed, setIsDockCollapsed] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      try {
        return JSON.parse(localStorage.getItem('floating-dock-collapsed') ?? 'false');
      } catch {
        return false;
      }
    }
    return false;
  });

  const toggleDockCollapse = useCallback(() => {
    setIsDockCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('floating-dock-collapsed', JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const togglePanel = useCallback((id: string) => {
    setCollapsedPanels((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(`floating-panel-collapsed-${id}`, JSON.stringify(next[id]));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const [leftTab, setLeftTab] = useState<LeftPanelTab>('library');
  const [rightTab, setRightTab] = useState<InspectorTab>('motion');
  const [tourRequest, setTourRequest] = useState(0);
  const tourWorkspace = useRef<{ panels: Record<string, boolean>; nav: string; path: string } | null>(null);
  const selectionKey = `${activeTrack?.id ?? ''}|${selectedCardId ?? ''}`;
  const previousSelectionKey = useRef(selectionKey);

  useEffect(() => {
    if (previousSelectionKey.current === selectionKey) return;
    previousSelectionKey.current = selectionKey;
    if (isProjects) return;
    setRightTab(resolveInspectorTab({ selectedCardId, activeTrackKind: activeTrack?.kind ?? null }));
    setCollapsedPanels((prev) => {
      if (!prev.right) return prev;
      try { localStorage.setItem('floating-panel-collapsed-right', 'false'); } catch { /* storage blocked */ }
      return { ...prev, right: false };
    });
  }, [selectionKey, selectedCardId, activeTrack?.kind, isProjects]);

  const setPanelCollapsed = useCallback((id: string, collapsed: boolean) => {
    setCollapsedPanels((prev) => {
      if (prev[id] === collapsed) return prev;
      try { localStorage.setItem(`floating-panel-collapsed-${id}`, JSON.stringify(collapsed)); } catch { /* storage blocked */ }
      return { ...prev, [id]: collapsed };
    });
  }, []);

  const openLeftPanel = useCallback(
    (tab: LeftPanelTab) => {
      setLeftTab(tab);
      setPanelCollapsed('templates', false);
    },
    [setPanelCollapsed]
  );

  const selectRightTab = useCallback(
    (tab: InspectorTab) => {
      setRightTab(tab);
      setCollapsedPanels((prev) => {
        if (prev.right) {
          try {
            localStorage.setItem('floating-panel-collapsed-right', 'false');
          } catch {
            /* ignore */
          }
          return { ...prev, right: false };
        }
        return prev;
      });
    },
    []
  );

  const isCanvasFocus = Boolean(collapsedPanels.templates && collapsedPanels.right);
  const toggleCanvasFocus = useCallback(() => {
    setCollapsedPanels((prev) => {
      const nextCollapsed = !(prev.templates && prev.right);
      const next = { ...prev, templates: nextCollapsed, right: nextCollapsed };
      try {
        localStorage.setItem('floating-panel-collapsed-templates', JSON.stringify(nextCollapsed));
        localStorage.setItem('floating-panel-collapsed-right', JSON.stringify(nextCollapsed));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const [resetKey, setResetKey] = useState(0);

  const resetAllPositions = useCallback(() => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const h = typeof window !== 'undefined' ? window.innerHeight : 800;

    const defaults: Record<string, { x: number; y: number }> = {
      rail: { x: 16, y: 56 },
      templates: { x: 92, y: 56 },
      right: { x: Math.max(16, w - 320), y: 56 },
      timeline: { x: Math.max(16, (w - 780) / 2), y: h - 120 },
    };

    Object.keys(defaults).forEach((key) => {
      try {
        localStorage.setItem(`floating-panel-pos-${key}`, JSON.stringify(defaults[key]));
        localStorage.setItem(`floating-panel-collapsed-${key}`, JSON.stringify(key === 'templates' || key === 'right'));
      } catch {
        /* ignore */
      }
    });

    setCollapsedPanels(resolveDesktopPanelState(DESKTOP_LAYOUT_VERSION));
    try { localStorage.setItem('canvas-first-layout-version', DESKTOP_LAYOUT_VERSION); } catch { /* storage blocked */ }
    setLeftTab('library');
    setRightTab('motion');
    setResetKey(Date.now());
  }, []);

  // Fullscreen state and handling for the main stage area
  const [copiedFrame, setCopiedFrame] = useState(false);

  const copyCurrentFrame = useCallback(async () => {
    const renderer = getRendererInstance();
    if (!renderer) return;
    try {
      const canvas = renderer.extractCanvas();
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (blob && navigator.clipboard && 'ClipboardItem' in window) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setCopiedFrame(true);
        setTimeout(() => setCopiedFrame(false), 1600);
      }
    } catch {
      /* clipboard permission denied */
    }
  }, []);

  const stageRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const toggleFullscreen = useCallback(() => {
    if (!stageRef.current) return;
    const isFs = Boolean(document.fullscreenElement) || stageRef.current.classList.contains('stage-fullscreen-override');
    if (!isFs) {
      if (stageRef.current.requestFullscreen) {
        stageRef.current.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {
          setIsFullscreen(true);
        });
      } else {
        setIsFullscreen(true);
      }
    } else {
      if (document.fullscreenElement) {
        document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => setIsFullscreen(false));
      } else {
        setIsFullscreen(false);
      }
    }
  }, []);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement && stageRef.current?.classList.contains('stage-fullscreen-override')) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <div className="app-docked">
      {/* Top Aligned Workspace Bar */}
      <header className={`workspace-topbar ${isDockCollapsed ? 'is-collapsed' : ''}`}>
        <div className="workspace-topbar-group">
          {isDockCollapsed ? (
            <button type="button" className="floating-dock-item floating-dock-expand-btn" onClick={toggleDockCollapse} title="Expand workspace tools" aria-label="Expand workspace tools">
              <LayoutGrid size={13} /><span>Tools</span><ChevronDown size={13} />
            </button>
          ) : (
            <>
              <button
                type="button"
                className={`floating-dock-item ${!collapsedPanels.templates ? 'active' : ''}`}
                onClick={() => {
                  if (isProjects) switchEditorMode('library');
                  setPanelCollapsed('templates', false);
                }}
                title={isStudio ? 'Open Scene & Canvas Panel' : 'Open Library'}
              >
                <Library size={13} /><span>{isStudio ? 'Scene' : 'Library'}</span>
              </button>
              <button
                type="button"
                className={`floating-dock-item ${!collapsedPanels.right ? 'active' : ''}`}
                onClick={() => {
                  if (isProjects) switchEditorMode('library');
                  selectRightTab(rightTab);
                }}
                title="Open Inspector"
              >
                <Sliders size={13} /><span>Inspector</span>
              </button>
              {isStudio ? (
                <button type="button" className="floating-dock-item" onClick={() => setStudioTemplatesOpen(true)} title="Load Template into Studio Shot">
                  <Sparkles size={13} /><span>Templates</span>
                </button>
              ) : (
                <button type="button" className={`floating-dock-item ${isCanvasFocus ? 'active' : ''}`} onClick={toggleCanvasFocus} title={isCanvasFocus ? 'Show Library and Inspector' : 'Focus Canvas'}>
                  <Focus size={13} /><span>Focus</span>
                </button>
              )}
              <div ref={moreMenuRef} className="workspace-more-menu" data-open={moreOpen ? 'true' : 'false'}>
                <button
                  type="button"
                  className={`floating-dock-item ${moreOpen ? 'active' : ''}`}
                  aria-label="More workspace tools"
                  aria-expanded={moreOpen}
                  onClick={() => setMoreOpen((o) => !o)}
                >
                  <MoreHorizontal size={14} /><span>More</span>
                </button>
                {moreOpen && (
                  <div className="workspace-more-menu-body">
                    <button type="button" className="floating-dock-item" onClick={() => { togglePanel('timeline'); setMoreOpen(false); }}><Clock size={13} /><span>{collapsedPanels.timeline ? 'Show timeline' : 'Hide timeline'}</span></button>
                    <button type="button" className="floating-dock-item" onClick={() => { resetAllPositions(); setMoreOpen(false); }}><RotateCcw size={12} /><span>Reset layout</span></button>
                    {!isStudio && <button type="button" className="floating-dock-item" onClick={() => { void copyCurrentFrame(); setMoreOpen(false); }}>{copiedFrame ? <Check size={13} /> : <Copy size={13} />}<span>{copiedFrame ? 'Copied PNG' : 'Copy PNG'}</span></button>}
                    <button type="button" className={`floating-dock-item ${safeArea ? 'active' : ''}`} onClick={() => { toggleSafeArea(); setMoreOpen(false); }}><span className="workspace-menu-glyph">▧</span><span>{safeArea ? 'Hide safe guides' : 'Show safe guides'}</span></button>
                    <button type="button" className="floating-dock-item" onClick={() => { toggleFullscreen(); setMoreOpen(false); }}><span className="workspace-menu-glyph">⛶</span><span>{isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}</span></button>
                    <button type="button" className="floating-dock-item" onClick={() => { setTourRequest((count) => count + 1); setMoreOpen(false); }}><span className="workspace-menu-glyph">?</span><span>Quick tour</span></button>
                    <button type="button" className="floating-dock-item" onClick={() => { toggleDockCollapse(); setMoreOpen(false); }}><ChevronUp size={13} /><span>Collapse toolbar</span></button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Center Mode Switcher: Classic | Studio */}
        <div className="workspace-mode-tabs" role="tablist" aria-label="Editor Mode">
          <button
            type="button"
            role="tab"
            aria-selected={!isStudio}
            className={`workspace-mode-tab ${!isStudio ? 'is-active' : ''}`}
            onClick={() => switchEditorMode('library')}
          >
            Classic
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isStudio}
            className={`workspace-mode-tab ${isStudio ? 'is-active' : ''}`}
            onClick={() => switchEditorMode('studio')}
          >
            <Sparkles size={11} />
            <span>Studio</span>
          </button>
        </div>

        <div className="workspace-topbar-group workspace-topbar-right">
          <SaveStatusIndicator />
          <HistoryControls className="topbar-history" />
          <IconRail variant="topbar" />
        </div>
      </header>

      {/* Main Workspace Grid */}
      <div className="docked-workspace">
        {/* 1. Docked Left Panel (Library / Canvas Settings / Text — or Scene / Canvas / Media in Studio) */}
        <DockedPanel
          id="templates"
          title={
            leftTab === 'canvas'
              ? 'Canvas & Background'
              : leftTab === 'text'
                ? (isStudio ? 'Media' : 'Text')
                : isStudio
                  ? 'Studio Scene'
                  : is3D
                    ? 'Effects 3D'
                    : 'Library'
          }
          isCollapsed={collapsedPanels.templates}
          onToggleCollapse={() => togglePanel('templates')}
          resizeDirection="right"
          defaultSize={248}
          minSize={180}
          maxSize={480}
          resetKey={resetKey}
        >
          <div className="inspector-tabs-wrap">
            <div className="tabs" role="tablist" aria-label="Left panel sections">
              {([
                ['library', isStudio ? 'Scene' : is3D ? '3D' : 'Library'],
                ['canvas', 'Canvas'],
                ['text', isStudio ? 'Media' : 'Text'],
              ] as [LeftPanelTab, string][]).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={leftTab === id}
                  className={`tab ${leftTab === id ? 'active' : ''}`}
                  onClick={() => openLeftPanel(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div style={{ flex: 1, minHeight: 0 }}>
            {leftTab === 'canvas' ? (
              <>
                <CanvasPanel is3DMode={is3D} />
                {is3D && (
                  <>
                    <div className="hairline" />
                    <BackgroundFill />
                  </>
                )}
              </>
            ) : leftTab === 'text' ? (
              isStudio ? (
                <AssetsPanel />
              ) : (
                <>
                  <HeadingPanel defaultOpen />
                  {activeTrack?.kind === 'text' && (
                    <>
                      <div className="hairline" />
                      <HeadingInspector track={activeTrack} />
                    </>
                  )}
                </>
              )
            ) : isStudio ? (
              <Suspense fallback={<div className="p-4 text-xs text-zinc-500">Loading scene tree…</div>}>
                <StudioOutliner />
              </Suspense>
            ) : is3D ? (
              <Effects3DPanel />
            ) : (
              <TemplatesCard controlsInline={isBoard} onSelect={() => setPanelCollapsed('templates', true)} />
            )}
          </div>
        </DockedPanel>

        {/* Center Column: Stage + Bottom Timeline */}
        <div className="docked-center-col" style={{ position: 'relative' }}>
          {/* Edge expand tabs when side panels are collapsed */}
          <AnimatePresence>
            {collapsedPanels.templates && (
              <motion.button
                key="expand-templates-tab"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={PANEL_SPRING}
                type="button"
                className="docked-edge-expand-tab left"
                onClick={() => togglePanel('templates')}
                title={isProjects ? 'Expand Projects' : is3D ? 'Expand Effects 3D' : 'Expand Library'}
                aria-label="Expand Library panel"
              >
                <ChevronRight size={13} />
                <span>{leftTab === 'canvas' ? 'Canvas' : leftTab === 'text' ? 'Text' : isProjects ? 'Projects' : is3D ? 'Effects 3D' : 'Library'}</span>
              </motion.button>
            )}
            {collapsedPanels.right && (
              <motion.button
                key="expand-right-tab"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                transition={PANEL_SPRING}
                type="button"
                className="docked-edge-expand-tab right"
                onClick={() => togglePanel('right')}
                title="Expand Inspector"
                aria-label="Expand Inspector panel"
              >
                <span>{rightTab === 'motion' ? 'Motion' : rightTab === 'style' ? 'Style' : rightTab === 'media' || is3D || isWeb || isBoard ? 'Media' : 'Motion'}</span>
                <ChevronLeft size={13} />
              </motion.button>
            )}
          </AnimatePresence>

          {/* Main Stage */}
          <div ref={stageRef} className={`docked-stage-area ${isFullscreen ? 'stage-fullscreen-override' : ''}`}>
            <Suspense fallback={<div className="docked-stage-loader" style={{ display: 'grid', placeItems: 'center', width: '100%', height: '100%' }}><div className="skeleton-spinner" /></div>}>
              {isStudio ? (
                <div className={`st-center is-${studioViewMode}`} style={{ width: '100%', height: '100%' }}>
                  {studioViewMode !== 'graph' && <StudioViewport />}
                  {studioViewMode !== 'studio' && <StudioNodeGraph />}
                </div>
              ) : isBoard ? (
                <BoardStage />
              ) : isWeb ? (
                <WebStage />
              ) : is3D ? (
                <ThreeStage3D />
              ) : (
                <PreviewStage />
              )}
            </Suspense>
            {isFullscreen && (
              <div className="stage-overlay-actions">
                <button
                  type="button"
                  className={`stage-overlay-btn ${safeArea ? 'is-active' : ''}`}
                  title={safeArea ? 'Hide Safe Area & Social Guides' : 'Show Safe Area & Social Guides'}
                  onClick={toggleSafeArea}
                  aria-label="Toggle Safe Area"
                >
                  <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
                    <rect x="2.5" y="2.5" width="11" height="11" rx="1" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 2" />
                    <rect x="4.5" y="4.5" width="7" height="7" stroke="currentColor" strokeWidth="1.2" />
                  </svg>
                </button>
                <button
                  type="button"
                  className={`stage-overlay-btn ${isFullscreen ? 'is-active' : ''}`}
                  title="Exit Fullscreen"
                  onClick={toggleFullscreen}
                  aria-label="Exit Fullscreen"
                >
                  <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
                    <path d="M6 2v4H2M10 2v4h4M6 14v-4H2M10 14v-4h4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </div>
            )}
            {!isProjects && !isStudio && (
              <div className="stage-hover-actions" role="toolbar" aria-label="Canvas quick actions">
                <button
                  type="button"
                  className={`stage-hover-btn ${!collapsedPanels.templates && leftTab === 'canvas' ? 'is-active' : ''}`}
                  onClick={() => openLeftPanel('canvas')}
                  title="Open Canvas Settings in left panel"
                >
                  <SlidersHorizontal size={13} />
                  <span>Canvas</span>
                </button>
                {!isWeb && !isBoard && !is3D && (
                  <>
                    <button
                      type="button"
                      className={`stage-hover-btn ${!collapsedPanels.templates && leftTab === 'text' ? 'is-active' : ''}`}
                      onClick={() => openLeftPanel('text')}
                      title="Open Add Text in left panel"
                    >
                      <Type size={13} />
                      <span>Add Text</span>
                    </button>
                    <button
                      type="button"
                      className="stage-hover-btn"
                      onClick={() => {
                        selectRightTab('motion');
                        window.dispatchEvent(new CustomEvent('stage:focus-camera'));
                      }}
                      title="Open Camera Settings in Inspector"
                    >
                      <Camera size={13} />
                      <span>Camera</span>
                    </button>
                  </>
                )}
              </div>
            )}
            {!isStudio && !isBoard && !isWeb && !is3D && (
              <>
                <StageTransformOverlay />
                <MaskPaintOverlay />
              </>
            )}
          </div>

          {/* Shared Bottom Compact Timeline (same instance for Classic & Studio) */}
          {!isFullWidthTimeline && !collapsedPanels.timeline && (
            <div className="center-compact-timeline-container">
              <Timeline
                showExport={false}
                extra={
                  isStudio ? (
                    <Suspense fallback={null}>
                      <StudioShotBar />
                    </Suspense>
                  ) : isWeb ? (
                    <WebSourceBar />
                  ) : isBoard ? (
                    <BoardExportBar />
                  ) : undefined
                }
              />
            </div>
          )}
        </div>

        {/* 3. Docked Right Inspector Panel */}
        <DockedPanel
          id="right"
          className="right controls"
          title={
            isStudio
              ? (rightTab === 'style' ? 'Effects & Style' : 'Studio Inspector')
              : is3D
                ? (rightTab === 'motion' || rightTab === 'style' ? '3D Controls' : '3D Settings')
                : isBoard
                  ? (rightTab === 'motion' || rightTab === 'style' ? 'Board Controls' : 'Board Settings')
                  : isWeb
                    ? (rightTab === 'motion' || rightTab === 'style' ? 'Web Selection' : 'Web Scene')
                    : rightTab === 'style'
                      ? 'Style'
                      : rightTab === 'media'
                        ? 'Media'
                        : 'Motion'
          }
          isCollapsed={collapsedPanels.right}
          onToggleCollapse={() => togglePanel('right')}
          resizeDirection="left"
          defaultSize={296}
          minSize={240}
          maxSize={560}
          resetKey={resetKey}
          footer={
            <button
              type="button"
              className="docked-export-btn"
              onClick={() => setShowExportDialog(true)}
              title={isStudio ? 'Batch Render Queue & .grey0 Archive' : 'Export scene (Video, GIF, PNG)'}
            >
              <ExportIcon size={14} />
              <span>Export</span>
            </button>
          }
        >
          {/* Tabs bar */}
          <div className="inspector-tabs-wrap">
            {isStudio ? (
              <div className="tabs" role="tablist" aria-label="Studio Inspector sections">
                <button
                  type="button"
                  role="tab"
                  aria-selected={rightTab !== 'style'}
                  className={`tab ${rightTab !== 'style' ? 'active' : ''}`}
                  onClick={() => selectRightTab('motion')}
                >
                  Inspector
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={rightTab === 'style'}
                  className={`tab ${rightTab === 'style' ? 'active' : ''}`}
                  onClick={() => selectRightTab('style')}
                >
                  Effects &amp; Style
                </button>
              </div>
            ) : is3D || isWeb || isBoard ? (
              <div className="tabs" role="tablist" aria-label="Inspector sections">
                <button
                  type="button"
                  role="tab"
                  aria-selected={rightTab === 'motion' || rightTab === 'style'}
                  className={`tab ${rightTab === 'motion' || rightTab === 'style' ? 'active' : ''}`}
                  onClick={() => selectRightTab('motion')}
                >
                  Controls
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={rightTab === 'media' || rightTab === 'canvas'}
                  className={`tab ${rightTab === 'media' || rightTab === 'canvas' ? 'active' : ''}`}
                  onClick={() => selectRightTab('canvas')}
                >
                  Settings
                </button>
              </div>
            ) : (
              <div className="tabs" role="tablist" aria-label="Inspector sections">
                {([
                  ['motion', 'Motion'],
                  ['style', 'Style'],
                  ['media', 'Media'],
                ] as [InspectorTab, string][]).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={(rightTab === 'canvas' ? 'motion' : rightTab) === id}
                    className={`tab ${(rightTab === 'canvas' ? 'motion' : rightTab) === id ? 'active' : ''}`}
                    onClick={() => selectRightTab(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Panel content based on active tab */}
          <div style={{ flex: 1, minHeight: 0 }}>
            {isStudio ? (
              rightTab === 'style' ? (
                <>
                  <EffectsPanel />
                  <div className="hairline" />
                  <SceneColorsPanel />
                </>
              ) : (
                <Suspense fallback={<div className="p-4 text-xs text-zinc-500">Loading Studio Inspector…</div>}>
                  <StudioInspector />
                </Suspense>
              )
            ) : is3D ? (
              rightTab === 'motion' || rightTab === 'style' ? (
                <>
                  <ModelControl />
                  <div className="hairline" />
                  <ModelColors />
                  <div className="hairline" />
                  <Effect3DControls />
                </>
              ) : (
                <>
                  <CaptionsPanel />
                  {activeTrack?.kind === 'text' && (
                    <>
                      <div className="hairline" />
                      <HeadingInspector track={activeTrack} />
                    </>
                  )}
                  <div className="hairline" />
                  <AssetsPanel />
                </>
              )
            ) : isWeb ? (
              rightTab === 'motion' || rightTab === 'style' ? <WebSelectionPanel /> : <WebScenePanel />
            ) : isBoard ? (
              rightTab === 'motion' || rightTab === 'style' ? <ScenePanel /> : <BoardPanel />
            ) : rightTab === 'style' ? (
              <>
                <EffectsPanel />
                {activeTrack && (
                  <>
                    <div className="hairline" />
                    <MaskControls track={activeTrack} />
                  </>
                )}
                <div className="hairline" />
                <SceneColorsPanel />
              </>
            ) : rightTab === 'media' ? (
              <>
                {selectedCardId && !selectedCardId.startsWith('text_') && <AdjustMediaPanel presentation="inline" />}
                <AssetsPanel />
                <div className="hairline" />
                <CaptionsPanel />
              </>
            ) : (
              <ScenePanel />
            )}
          </div>
        </DockedPanel>
      </div>

      {/* Shared Full-Window Width Timeline Bar (same instance for Classic & Studio) */}
      {isFullWidthTimeline && !collapsedPanels.timeline && (
        <div className="docked-fullwidth-timeline-wrap">
          <Timeline
            showExport={false}
            extra={
              isStudio ? (
                <Suspense fallback={null}>
                  <StudioShotBar />
                </Suspense>
              ) : isWeb ? (
                <WebSourceBar />
              ) : isBoard ? (
                <BoardExportBar />
              ) : undefined
            }
          />
        </div>
      )}

      {isWeb && codeOpen && (
        <Suspense fallback={null}>
          <WebCodeModal />
        </Suspense>
      )}

      {/* Studio Dashboard Overlay (Projects) */}
      {isProjects && (
        <div className="pj-dashboard-overlay">
          <Suspense fallback={<div className="p-6 text-xs text-zinc-500">Loading projects...</div>}>
            <ProjectsPanel
              onProjectOpen={() => {
                useUIStore.setState({ nav: 'library' });
                if (typeof window !== 'undefined') {
                  window.history.pushState(null, '', '/library');
                }
              }}
            />
          </Suspense>
        </div>
      )}

      {showExportDialog && (
        <Suspense fallback={null}>
          {isStudio ? (
            <StudioExportModal onClose={() => setShowExportDialog(false)} />
          ) : (
            <ExportDialog onClose={() => setShowExportDialog(false)} />
          )}
        </Suspense>
      )}
      {studioTemplatesOpen && (
        <Suspense fallback={null}>
          <StudioTemplateModal onClose={() => setStudioTemplatesOpen(false)} />
        </Suspense>
      )}
      <AppTour
        startRequest={tourRequest}
        onStart={() => {
          tourWorkspace.current = { panels: { ...collapsedPanels }, nav, path: window.location.pathname };
          setPanelCollapsed('templates', false);
          setPanelCollapsed('right', false);
        }}
        onEnd={() => {
          const previous = tourWorkspace.current;
          if (!previous) return;
          tourWorkspace.current = null;
          setCollapsedPanels(previous.panels);
          for (const [id, collapsed] of Object.entries(previous.panels)) {
            try { localStorage.setItem(`floating-panel-collapsed-${id}`, JSON.stringify(collapsed)); } catch { /* storage blocked */ }
          }
          useUIStore.setState({ nav: previous.nav });
          window.history.pushState(null, '', previous.path);
        }}
      />
    </div>
  );
}

