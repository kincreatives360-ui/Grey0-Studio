import { create } from 'zustand';
import {
activeProjectId,
createProject,
deleteProject,
duplicateProject,
listProjects,
openInitialProject,
readProjectScene,
renameProject,
setActiveProject,
type ProjectMode,
type ProjectMeta,
} from '@/lib/projects';
import { capturePoster, copyPoster, deletePoster } from '@/lib/projectPoster';
import { resetSaveStatus } from '@/lib/saveStatus';
import { buildScenePartial, flushScene, flushSceneResult, setAutosaveTarget } from '@/lib/scenePersist';
import {
deleteProjectThreeD,
buildThreeDPartial,
flushThreeDResult,
readProjectThreeD,
setThreeDSaveTarget,
writeProjectThreeD,
} from '@/lib/three3dPersist';
import {
  copyProjectStudio,
  deleteProjectStudio,
  flushStudio,
  isStudioDirty,
  readProjectStudio,
  setStudioSaveTarget,
  writeProjectStudio,
} from '@/lib/studioPersist';
import { useSceneStore } from './useSceneStore';
import { use3DStore, reset3DMemory } from './use3DStore';
import { useStudioStore } from './useStudioStore';
import { useHistoryStore } from './useHistoryStore';
import { restoreProjectMedia } from '@/lib/restoreProjectMedia';
import { clearWorkspaceTarget, deleteWorkspace, flushWorkspace, loadWorkspace, readWorkspace, writeWorkspace } from '@/lib/workspacePersist';
import type { ProjectDocument } from '@/lib/projectDocuments';

// Any switch of the open project drops undo history: undoing across a switch
// would write one project's scene into another.
const resetHistory = () => useHistoryStore.getState().reset();

// The project list, and the switching that keeps the scene store and the
// autosave target in step. Kept out of useSceneStore: a project is ABOUT a
// scene, it isn't part of one — and the scene store is what gets serialized.
export interface ProjectState {
  projects: ProjectMeta[];
  activeId: string | null;
  booted: boolean;
  lastError: string | null;

  // Mount-time: resolve/create the project to open and hydrate its scene.
  bootstrap: (mode?: ProjectMode) => void;
  refresh: () => void;
  reconcileExternalDeletion: () => void;

  open: (id: string) => void;
  create: (name: string, mode?: ProjectMode) => void;
  duplicate: (id: string) => void;
  importDocument: (document: ProjectDocument) => boolean;
  reloadActive: () => void;
  rename: (id: string, name: string) => void;
  remove: (id: string) => void;
  clearError: () => void;
}

const DEFAULT_NAME = 'Default project';

/**
 * Flush all dirty stores for the current project.
 * Returns `false` if Studio has unsaved edits that failed to persist (e.g.
 * storage quota full), allowing callers to abort switching/resetting memory.
 */
function flushProject(meta: ProjectMeta | undefined): boolean {
  if (!meta) return true;
  if (flushSceneResult() === 'error') {
    return false;
  }
  if (flushThreeDResult() === 'error') return false;
  if (flushWorkspace() === 'error') return false;
  if (isStudioDirty() && !flushStudio()) {
    return false;
  }
  return true;
}

/** Hydrate one document and explicitly disable the other save target. */
function loadProject(meta: ProjectMeta): void {
  const scene = readProjectScene(meta.id);
  if (scene) {
    useSceneStore.getState().hydrate(scene);
    void useSceneStore.getState().rehydrateUploads();
  } else {
    useSceneStore.getState().blankScene();
  }
  setAutosaveTarget(meta.id, buildScenePartial(useSceneStore.getState()));
  const threeD = readProjectThreeD(meta.id);
  if (threeD) {
    use3DStore.getState().hydrate3D(threeD);
  } else {
    reset3DMemory();
  }
  setThreeDSaveTarget(meta.id, buildThreeDPartial(use3DStore.getState()));

  const studioComp = readProjectStudio(meta.id);
  if (studioComp) {
    useStudioStore.getState().loadComposition(studioComp);
  } else {
    useStudioStore.getState().resetStudio();
  }
  setStudioSaveTarget(meta.id, useStudioStore.getState().composition);
  loadWorkspace(meta.id);
  restoreProjectMedia();
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  projects: [],
  activeId: null,
  booted: false,
  lastError: null,

  refresh: () => set(() => ({ projects: listProjects() })),

  reloadActive: () => {
    const meta = listProjects().find((p) => p.id === get().activeId);
    if (!meta) return;
    setAutosaveTarget(null);
    setThreeDSaveTarget(null);
    setStudioSaveTarget(null);
    clearWorkspaceTarget();
    loadProject(meta);
    resetHistory();
    resetSaveStatus(meta.updatedAt);
    set({ projects: listProjects(), lastError: null });
  },

  importDocument: (document) => {
    const current = get().projects.find((p) => p.id === get().activeId);
    if (!flushProject(current)) {
      set({ lastError: 'Could not save the current project before importing.' });
      return false;
    }
    let meta: ProjectMeta | undefined;
    try {
      meta = createProject(document.name, '2d', document.scene);
      if (document.threeD && !writeProjectThreeD(meta.id, document.threeD)) throw new Error('Could not save 3D state');
      if (document.studio && !writeProjectStudio(meta.id, document.studio)) throw new Error('Could not save Studio state');
      if (document.workspace) writeWorkspace(meta.id, document.workspace);
    } catch {
      if (meta) {
        deleteProject(meta.id);
        deleteProjectThreeD(meta.id);
        deleteProjectStudio(meta.id);
        deleteWorkspace(meta.id);
      }
      if (current) setActiveProject(current.id);
      set({ projects: listProjects(), lastError: 'Could not import the project. Check browser storage.' });
      return false;
    }
    setAutosaveTarget(null);
    setThreeDSaveTarget(null);
    setStudioSaveTarget(null);
    clearWorkspaceTarget();
    loadProject(meta);
    resetHistory();
    resetSaveStatus(meta.updatedAt);
    set({ projects: listProjects(), activeId: meta.id, lastError: null });
    return true;
  },

  reconcileExternalDeletion: () => {
    const projects = listProjects();
    const previous = get().activeId;
    if (!previous || projects.some((p) => p.id === previous)) {
      set({ projects });
      return;
    }
    setAutosaveTarget(null);
    setThreeDSaveTarget(null);
    setStudioSaveTarget(null);
    clearWorkspaceTarget();
    const nextId = activeProjectId() ?? projects[0]?.id;
    const next = projects.find((p) => p.id === nextId);
    if (next) {
      setActiveProject(next.id);
      loadProject(next);
      resetHistory();
      resetSaveStatus(next.updatedAt);
      set({ projects, activeId: next.id, lastError: null });
    } else {
      useSceneStore.getState().blankScene();
      reset3DMemory();
      useStudioStore.getState().resetStudio();
      resetHistory();
      set({ projects, activeId: null });
      try { get().create(DEFAULT_NAME); }
      catch { set({ lastError: 'Could not create a replacement project. Check browser storage.' }); }
    }
  },

  bootstrap: (mode = '2d') => {
    if (get().booted || typeof window === 'undefined') return;
    const { meta } = openInitialProject(DEFAULT_NAME, mode);
    loadProject(meta);
    resetSaveStatus(meta.updatedAt);
    set(() => ({ projects: listProjects(), activeId: meta.id, booted: true, lastError: null }));
  },

  open: (id) => {
    if (id === get().activeId) return;
    const current = get().projects.find((p) => p.id === get().activeId);
    const next = listProjects().find((p) => p.id === id);
    if (!next) return;
    capturePoster(get().activeId);
    if (!flushProject(current)) {
      set({ lastError: 'Could not save the current project. Check browser storage before switching.' });
      return;
    }
    if (!setActiveProject(id)) {
      set({ lastError: 'Could not open the project. Check browser storage.' });
      return;
    }
    setAutosaveTarget(null);
    setThreeDSaveTarget(null);
    setStudioSaveTarget(null);
    loadProject(next);
    resetHistory();
    const list = listProjects();
    resetSaveStatus(list.find((p) => p.id === id)?.updatedAt ?? Date.now());
    set(() => ({ projects: list, activeId: id, lastError: null }));
  },

  create: (name, mode = '2d') => {
    const current = get().projects.find((p) => p.id === get().activeId);
    capturePoster(get().activeId);
    if (!flushProject(current)) {
      set({ lastError: 'Could not save the current project. Check browser storage before creating another.' });
      return;
    }
    let meta: ProjectMeta;
    try { meta = createProject(name, mode); }
    catch {
      set({ lastError: 'Could not create the project. Check browser storage.' });
      return;
    }
    setAutosaveTarget(null);
    setThreeDSaveTarget(null);
    setStudioSaveTarget(null);
    useSceneStore.getState().blankScene();
    setAutosaveTarget(meta.id, null);
    reset3DMemory();
    setThreeDSaveTarget(meta.id, null);
    useStudioStore.getState().resetStudio();
    setStudioSaveTarget(meta.id, null);
    loadWorkspace(meta.id, null);
    flushScene();
    resetHistory();
    resetSaveStatus(Date.now());
    set(() => ({ projects: listProjects(), activeId: meta.id, lastError: null }));
  },

  duplicate: (id) => {
    const current = get().projects.find((p) => p.id === get().activeId);
    if (!flushProject(current)) {
      set({ lastError: 'Could not save the current project. Check browser storage before duplicating.' });
      return;
    }
    let meta: ProjectMeta | null;
    try { meta = duplicateProject(id); }
    catch {
      set({ lastError: 'Could not duplicate the project. Check browser storage.' });
      return;
    }
    if (!meta) return;
    copyPoster(id, meta.id);
    const sourceThreeD = readProjectThreeD(id);
    if (sourceThreeD) writeProjectThreeD(meta.id, sourceThreeD);
    copyProjectStudio(id, meta.id);
    const workspace = readWorkspace(id);
    if (workspace) writeWorkspace(meta.id, workspace);
    setAutosaveTarget(null);
    setThreeDSaveTarget(null);
    setStudioSaveTarget(null);
    loadProject(meta);
    resetHistory();
    resetSaveStatus(Date.now());
    set(() => ({ projects: listProjects(), activeId: meta.id, lastError: null }));
  },

  rename: (id, name) => {
    renameProject(id, name);
    set(() => ({ projects: listProjects() }));
  },

  clearError: () => set({ lastError: null }),

  remove: (id) => {
    const wasActive = id === get().activeId;
    if (!deleteProject(id)) {
      set({ lastError: 'Could not delete the project. Check browser storage.' });
      return;
    }
    if (wasActive) {
      setAutosaveTarget(null);
      setThreeDSaveTarget(null);
      setStudioSaveTarget(null);
      clearWorkspaceTarget();
    }
    deleteProjectThreeD(id);
    deleteProjectStudio(id);
    deleteWorkspace(id);
    deletePoster(id);

    const nextActive = activeProjectId();
    if (wasActive) {
      if (nextActive) {
        const next = listProjects().find((p) => p.id === nextActive);
        if (next) loadProject(next);
      } else {
        useSceneStore.getState().blankScene();
        reset3DMemory();
        useStudioStore.getState().resetStudio();
        try {
          const meta = createProject(DEFAULT_NAME, '2d');
          setAutosaveTarget(meta.id, null);
          setThreeDSaveTarget(meta.id, null);
          setStudioSaveTarget(meta.id, null);
          loadWorkspace(meta.id, null);
          flushScene();
          set(() => ({ projects: listProjects(), activeId: meta.id, lastError: null }));
        } catch (err) {
          console.error('Failed to create fallback project:', err);
          set(() => ({ 
            projects: [], 
            activeId: null, 
            lastError: 'Storage full — could not create project. Free up space and retry.' 
          }));
        }
      }
      resetHistory();
      resetSaveStatus(Date.now());
    }
    set(() => ({ projects: listProjects(), activeId: wasActive ? activeProjectId() : get().activeId }));

  },
}));
