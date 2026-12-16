import { create } from 'zustand';
import {
  activeProjectId,
  createProject,
  deleteProject,
  duplicateProject,
  isAssetReferencedInOtherProjects,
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
import { flushScene, flushSceneResult, setAutosaveTarget } from '@/lib/scenePersist';
import {
  deleteProjectThreeD,
  flushThreeD,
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
} from '@/lib/studioPersist';
import { useSceneStore } from './useSceneStore';
import { use3DStore, reset3DMemory } from './use3DStore';
import { useStudioStore } from './useStudioStore';
import { useHistoryStore } from './useHistoryStore';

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

  open: (id: string) => void;
  create: (name: string, mode?: ProjectMode) => void;
  duplicate: (id: string) => void;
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
  flushThreeD();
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
  setAutosaveTarget(meta.id, scene);
  const threeD = readProjectThreeD(meta.id);
  if (threeD) {
    use3DStore.getState().hydrate3D(threeD);
  } else {
    reset3DMemory();
  }
  setThreeDSaveTarget(meta.id, threeD);

  const studioComp = readProjectStudio(meta.id);
  if (studioComp) {
    useStudioStore.getState().loadComposition(studioComp);
  } else {
    useStudioStore.getState().resetStudio();
  }
  setStudioSaveTarget(meta.id, studioComp);
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  projects: [],
  activeId: null,
  booted: false,
  lastError: null,

  refresh: () => set(() => ({ projects: listProjects(), activeId: activeProjectId() })),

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
      set({ lastError: 'Storage full — could not save current Studio edits. Free up space before switching projects.' });
      return;
    }
    setAutosaveTarget(null);
    setThreeDSaveTarget(null);
    setStudioSaveTarget(null);
    setActiveProject(id);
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
      set({ lastError: 'Storage full — could not save current Studio edits. Free up space before creating a project.' });
      return;
    }
    setAutosaveTarget(null);
    setThreeDSaveTarget(null);
    setStudioSaveTarget(null);
    const meta = createProject(name, mode);
    useSceneStore.getState().blankScene();
    setAutosaveTarget(meta.id, null);
    reset3DMemory();
    useStudioStore.getState().resetStudio();
    setStudioSaveTarget(meta.id, null);
    flushScene();
    resetHistory();
    resetSaveStatus(Date.now());
    set(() => ({ projects: listProjects(), activeId: meta.id, lastError: null }));
  },

  duplicate: (id) => {
    const current = get().projects.find((p) => p.id === get().activeId);
    if (!flushProject(current)) {
      set({ lastError: 'Storage full — could not save current Studio edits. Free up space before duplicating.' });
      return;
    }
    const meta = duplicateProject(id);
    if (!meta) return;
    copyPoster(id, meta.id);
    const sourceThreeD = readProjectThreeD(id);
    if (sourceThreeD) writeProjectThreeD(meta.id, sourceThreeD);
    copyProjectStudio(id, meta.id);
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
    if (wasActive) {
      setAutosaveTarget(null);
      setThreeDSaveTarget(null);
      setStudioSaveTarget(null);
    }
    const deletedScene = readProjectScene(id);
    deleteProject(id);
    deleteProjectThreeD(id);
    deleteProjectStudio(id);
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
          setThreeDSaveTarget(null);
          setStudioSaveTarget(meta.id, null);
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
    set(() => ({ projects: listProjects(), activeId: activeProjectId() }));

    if (deletedScene?.assets?.length) {
      void (async () => {
        for (const a of deletedScene.assets!) {
          if (a.origin === 'upload') {
            const referencedElsewhere = isAssetReferencedInOtherProjects(a.id, id);
            if (!referencedElsewhere) {
              // NOTE: We intentionally do NOT auto-delete the asset from IndexedDB here.
              // There is a race condition: another tab/window could create a new project
              // referencing this asset between the check and the delete. Instead, we leave
              // orphaned blobs (they're small) and rely on a manual "Clean up unused uploads"
              // action or a future reference-counting system.
              console.debug(`Asset ${a.id} orphaned after project delete; not auto-deleted to avoid race.`);
            }
          }
        }
      })();
    }
  },
}));
