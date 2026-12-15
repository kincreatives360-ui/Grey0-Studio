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
import { idbDelete } from '@/lib/assetDb';
import { capturePoster, copyPoster, deletePoster } from '@/lib/projectPoster';
import { resetSaveStatus } from '@/lib/saveStatus';
import { flushScene, setAutosaveTarget } from '@/lib/scenePersist';
import {
  deleteProjectThreeD,
  readProjectThreeD,
  setThreeDSaveTarget,
} from '@/lib/three3dPersist';
import { useSceneStore } from './useSceneStore';
import { reset3DMemory } from './use3DStore';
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

  // Mount-time: resolve/create the project to open and hydrate its scene.
  bootstrap: (mode?: ProjectMode) => void;
  refresh: () => void;

  open: (id: string) => void;
  create: (name: string, mode?: ProjectMode) => void;
  duplicate: (id: string) => void;
  rename: (id: string, name: string) => void;
  remove: (id: string) => void;
}

const DEFAULT_NAME = 'Default project';

function flushProject(meta: ProjectMeta | undefined): void {
  if (meta) flushScene();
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
  reset3DMemory();
  setThreeDSaveTarget(null);
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  projects: [],
  activeId: null,
  booted: false,

  refresh: () => set(() => ({ projects: listProjects(), activeId: activeProjectId() })),

  bootstrap: (mode = '2d') => {
    if (get().booted || typeof window === 'undefined') return;
    const { meta } = openInitialProject(DEFAULT_NAME, mode);
    loadProject(meta);
    resetSaveStatus(meta.updatedAt);
    set(() => ({ projects: listProjects(), activeId: meta.id, booted: true }));
  },

  open: (id) => {
    if (id === get().activeId) return;
    const current = get().projects.find((p) => p.id === get().activeId);
    const next = listProjects().find((p) => p.id === id);
    if (!next) return;
    capturePoster(get().activeId);
    flushProject(current);
    setAutosaveTarget(null);
    setThreeDSaveTarget(null);
    setActiveProject(id);
    loadProject(next);
    resetHistory();
    const list = listProjects();
    resetSaveStatus(list.find((p) => p.id === id)?.updatedAt ?? Date.now());
    set(() => ({ projects: list, activeId: id }));
  },

  create: (name, mode = '2d') => {
    const current = get().projects.find((p) => p.id === get().activeId);
    capturePoster(get().activeId);
    flushProject(current);
    setAutosaveTarget(null);
    setThreeDSaveTarget(null);
    const meta = createProject(name, mode);
    useSceneStore.getState().blankScene();
    setAutosaveTarget(meta.id, null);
    reset3DMemory();
    flushScene();
    resetHistory();
    resetSaveStatus(Date.now());
    set(() => ({ projects: listProjects(), activeId: meta.id }));
  },

  duplicate: (id) => {
    const source = get().projects.find((p) => p.id === id);
    if (id === get().activeId) flushProject(source);
    const meta = duplicateProject(id);
    if (!meta) return;
    copyPoster(id, meta.id);
    setAutosaveTarget(meta.id, readProjectScene(meta.id));
    resetHistory();
    resetSaveStatus(Date.now());
    set(() => ({ projects: listProjects(), activeId: meta.id }));
  },

  rename: (id, name) => {
    renameProject(id, name);
    set(() => ({ projects: listProjects() }));
  },

  remove: (id) => {
    const wasActive = id === get().activeId;
    if (wasActive) {
      setAutosaveTarget(null);       // don't let a pending tick resurrect it
      setThreeDSaveTarget(null);
    }
    const deletedScene = readProjectScene(id);
    deleteProject(id);
    deleteProjectThreeD(id);
    deletePoster(id);            // nothing else would ever collect it

    const nextActive = activeProjectId();
    if (wasActive) {
      if (nextActive) {
        const next = listProjects().find((p) => p.id === nextActive);
        if (next) loadProject(next);
      } else {
        // Deleted the last project — start a fresh one rather than leaving the
        // app with nowhere to save. Blank, like any created project.
        useSceneStore.getState().blankScene();
        reset3DMemory();
        const meta = createProject(DEFAULT_NAME, '2d');
        setAutosaveTarget(meta.id, null);
        setThreeDSaveTarget(null);
        flushScene();
      }
    }
    resetHistory();
    if (wasActive) resetSaveStatus(Date.now());
    set(() => ({ projects: listProjects(), activeId: activeProjectId() }));

    if (deletedScene?.assets?.length) {
      void (async () => {
        for (const a of deletedScene.assets!) {
          if (a.origin === 'upload' && !isAssetReferencedInOtherProjects(a.id, id)) {
            try {
              await idbDelete(a.id);
            } catch (err) {
              console.error(`Failed to delete asset ${a.id} from IndexedDB:`, err);
            }
          }
        }
      })();
    }
  },
}));
