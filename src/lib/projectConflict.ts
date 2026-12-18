import { create } from 'zustand';

export const useProjectConflict = create<{ projectId: string | null; setConflict: (id: string | null) => void }>((set) => ({
  projectId: null,
  setConflict: (projectId) => set({ projectId }),
}));

export function isProjectConflicted(id: string | null): boolean {
  return !!id && useProjectConflict.getState().projectId === id;
}
