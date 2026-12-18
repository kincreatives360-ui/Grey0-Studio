import { useProjectStore } from '@/store/useProjectStore';
import { storeMedia } from './persistedMedia';

const requests = new Map<string, number>();
export function cancelProjectMediaUpload(slot: string): void {
  requests.set(slot, (requests.get(slot) ?? 0) + 1);
}

export async function uploadProjectMedia(file: Blob, apply: (url: string) => void, slot: string): Promise<void> {
  const projectId = useProjectStore.getState().activeId;
  cancelProjectMediaUpload(slot);
  const request = requests.get(slot);
  const url = await storeMedia(file);
  if (!url) return;
  if (useProjectStore.getState().activeId !== projectId || requests.get(slot) !== request) {
    URL.revokeObjectURL(url);
    return;
  }
  apply(url);
}
