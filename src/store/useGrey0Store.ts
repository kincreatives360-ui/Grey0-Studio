import { create } from 'zustand';
import { DEFAULT_GREY0_BRAND_KIT, type Grey0BrandKit } from '@/engine/assets/BrandKit';
import { useSceneStore } from './useSceneStore';
import { use3DStore } from './use3DStore';
import { useStudioStore } from './useStudioStore';
import { useBoardStore } from './useBoardStore';
import { useHistoryStore } from './useHistoryStore';
import { useProjectStore } from './useProjectStore';

export type Grey0WorkspaceMode = 'templates' | 'materials' | 'bento' | 'studio';

export interface Grey0ProjectDocument {
  id: string;
  name: string;
  mode: Grey0WorkspaceMode;
  brandKit: Grey0BrandKit;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
}

export interface Grey0StoreState {
  mode: Grey0WorkspaceMode;
  brandKit: Grey0BrandKit;
  setMode: (mode: Grey0WorkspaceMode) => void;
  setBrandKit: (patch: Partial<Grey0BrandKit>) => void;
  getProjectDocument: () => Grey0ProjectDocument;
  undo: () => void;
  redo: () => void;
}

export const useGrey0Store = create<Grey0StoreState>((set, get) => ({
  mode: 'templates',
  brandKit: DEFAULT_GREY0_BRAND_KIT,
  setMode: (mode) => set({ mode }),
  setBrandKit: (patch) => set((s) => ({ brandKit: { ...s.brandKit, ...patch } })),
  getProjectDocument: () => {
    const scene = useSceneStore.getState();
    const project = useProjectStore.getState();
    return {
      id: project.activeId ?? 'grey0-default',
      name: 'Grey0 Project',
      mode: get().mode,
      brandKit: get().brandKit,
      width: scene.width,
      height: scene.height,
      fps: scene.fps,
      durationSec: scene.duration,
    };
  },
  undo: () => {
    useHistoryStore.getState().undo();
  },
  redo: () => {
    useHistoryStore.getState().redo();
  },
}));

export { useSceneStore, use3DStore, useStudioStore, useBoardStore, useHistoryStore, useProjectStore };
