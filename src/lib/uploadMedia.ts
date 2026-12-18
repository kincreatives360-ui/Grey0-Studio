import { useProjectStore } from '@/store/useProjectStore';
import { storeMedia } from './persistedMedia';

export async function uploadProjectMedia(file: Blob, apply: (url: string) => void): Promise<void> {
  const projectId = useProjectStore.getState().activeId;
  const url = await storeMedia(file);
  if (!url) return;
  if (useProjectStore.getState().activeId !== projectId) {
    URL.revokeObjectURL(url);
    return;
  }
  apply(url);
}
