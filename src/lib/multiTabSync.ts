import { useEffect } from 'react';
import { useProjectStore } from '@/store/useProjectStore';
import { listProjects } from './projects';
import { isSceneDirty } from './scenePersist';
import { isThreeDDirty } from './three3dPersist';
import { isStudioDirty } from './studioPersist';
import { isWorkspaceDirty, WORKSPACE_PREFIX } from './workspacePersist';
import { useProjectConflict } from './projectConflict';

export function hasLocalProjectChanges(): boolean {
  return isSceneDirty() || isThreeDDirty() || isStudioDirty() || isWorkspaceDirty();
}

export function useMultiTabSync(): void {
  useEffect(() => {
    const handleStorageChange = (event: StorageEvent) => {
      const key = event.key;
      if (!key) return;
      const state = useProjectStore.getState();
      const active = state.activeId;
      if (!active) return;
      if (key === 'motion-projects-v1') {
        if (!listProjects().some((p) => p.id === active)) {
          if (hasLocalProjectChanges()) {
            useProjectConflict.getState().setConflict(active);
          } else state.reconcileExternalDeletion();
        } else state.refresh();
        return;
      }
      const matches = key === 'motion-project-' + active || key === 'motion-3d-v1:' + active ||
        key === 'motion-studio-v1:' + active || key === WORKSPACE_PREFIX + active;
      if (!matches) return;
      if (useProjectConflict.getState().projectId === active) return;
      if (hasLocalProjectChanges()) {
        useProjectConflict.getState().setConflict(active);
        return;
      }
      state.reloadActive();
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);
}
