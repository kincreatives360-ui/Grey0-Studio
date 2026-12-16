// Multi-tab synchronization via localStorage `storage` event.
// Detects external changes to project data and notifies the app.

import { useEffect } from 'react';
import { useProjectStore } from '@/store/useProjectStore';
import { useSceneStore } from '@/store/useSceneStore';
import { use3DStore } from '@/store/use3DStore';
import { useStudioStore } from '@/store/useStudioStore';
import { readProjectScene } from '@/lib/projects';
import { readProjectThreeD } from '@/lib/three3dPersist';
import {
  STUDIO_KEY_PREFIX,
  readProjectStudio,
  setStudioSaveTarget,
} from '@/lib/studioPersist';

const PROJECTS_INDEX_KEY = 'motion-projects-v1';
const PROJECT_PREFIX = 'motion-project-';
const THREE_D_PREFIX = 'motion-3d-v1:';

export function useMultiTabSync(): void {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === null) return; // clear() was called

      // Project index changed (project created/deleted/renamed/reordered)
      if (event.key === PROJECTS_INDEX_KEY) {
        console.debug('[MultiTab] Project index changed externally');
        useProjectStore.getState().refresh();
        return;
      }

      // Individual project scene changed
      if (event.key?.startsWith(PROJECT_PREFIX)) {
        const projectId = event.key.slice(PROJECT_PREFIX.length);
        const activeId = useProjectStore.getState().activeId;
        
        if (projectId === activeId) {
          console.debug('[MultiTab] Active project scene changed externally');
          const scene = readProjectScene(projectId);
          if (scene) {
            useSceneStore.getState().hydrate(scene);
            void useSceneStore.getState().rehydrateUploads();
          }
        } else {
          // Another project changed - just refresh the list
          useProjectStore.getState().refresh();
        }
        return;
      }

      // 3D state changed
      if (event.key?.startsWith(THREE_D_PREFIX)) {
        const projectId = event.key.slice(THREE_D_PREFIX.length);
        const activeId = useProjectStore.getState().activeId;
        
        if (projectId === activeId) {
          console.debug('[MultiTab] Active project 3D state changed externally');
          const threeD = readProjectThreeD(projectId);
          if (threeD) {
            use3DStore.getState().hydrate3D(threeD);
          }
        }
        return;
      }

      // Studio composition changed
      if (event.key?.startsWith(STUDIO_KEY_PREFIX)) {
        const projectId = event.key.slice(STUDIO_KEY_PREFIX.length);
        const activeId = useProjectStore.getState().activeId ?? 'default';

        if (projectId === activeId) {
          console.debug('[MultiTab] Active project Studio composition changed externally');
          const comp = readProjectStudio(projectId);
          if (comp) {
            useStudioStore.getState().loadComposition(comp);
            setStudioSaveTarget(projectId, comp);
          }
        }
        return;
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);
}

// Toast notification for multi-tab changes (optional, requires a toast system)
export function showMultiTabToast(message: string): void {
  // This would integrate with your toast system
  console.log('[MultiTab Toast]', message);
}