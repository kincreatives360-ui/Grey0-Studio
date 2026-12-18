import { useSceneStore } from '@/store/useSceneStore';
import { use3DStore } from '@/store/use3DStore';
import { resolveMedia } from './persistedMedia';

let generation = 0;

/** Rebuild URLs after hydration, without overwriting edits made during the read. */
export function restoreProjectMedia(): void {
  const current = ++generation;
  void resolveMedia(useSceneStore.getState()).then((apply) => {
    if (current !== generation) { apply({} as ReturnType<typeof useSceneStore.getState>); return; }
    const before = useSceneStore.getState();
    const after = apply(before);
    if (after !== before) useSceneStore.setState(after);
  });
  void resolveMedia(use3DStore.getState()).then((apply) => {
    if (current !== generation) { apply({} as ReturnType<typeof use3DStore.getState>); return; }
    const before = use3DStore.getState();
    const after = apply(before);
    if (after !== before) use3DStore.setState(after);
  });
}
