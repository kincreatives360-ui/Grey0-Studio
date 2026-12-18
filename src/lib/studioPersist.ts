import { useStudioStore } from '@/store/useStudioStore';
import type { StudioComposition } from '@/lib/studio/types';
import { touchProject } from './projects';
import { markPending, markSaved, markSaveError, markSettled } from './saveStatus';
import { isProjectConflicted } from './projectConflict';
import { serializeMedia } from './persistedMedia';

// Per-project persistence for Studio Mode compositions.
// Mirrors three3dPersist.ts: stored under its own localStorage key prefix,
// throttled on composition changes only, with cancelable pending timers on
// project switch so stale timers never write into another project.

export const STUDIO_KEY_PREFIX = 'motion-studio-v1:';
export const CURRENT_STUDIO_SCHEMA_VERSION = 1;

interface PersistedStudioPayload {
  schemaVersion: number;
  composition: StudioComposition;
}

const keyFor = (projectId: string) => `${STUDIO_KEY_PREFIX}${projectId}`;

function hasStorage(): boolean {
  try {
    return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function';
  } catch {
    return false;
  }
}

export function migrateStudioPayload(raw: unknown): StudioComposition | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  // Wrapped format: { schemaVersion, composition }
  const candidate = (obj.composition && typeof obj.composition === 'object'
    ? obj.composition
    : obj) as Partial<StudioComposition>;

  if (
    typeof candidate.id !== 'string' ||
    !Array.isArray(candidate.shots) ||
    candidate.shots.length === 0
  ) {
    return null;
  }

  return candidate as StudioComposition;
}

export function readProjectStudio(projectId: string): StudioComposition | null {
  if (!hasStorage()) return null;
  try {
    const raw = localStorage.getItem(keyFor(projectId));
    return raw ? migrateStudioPayload(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function writeProjectStudio(projectId: string, composition: StudioComposition, preSerializedComp?: string): boolean {
  if (!hasStorage()) return false;
  try {
    const body = preSerializedComp !== undefined
      ? `{"schemaVersion":${CURRENT_STUDIO_SCHEMA_VERSION},"composition":${preSerializedComp}}`
      : JSON.stringify({
          schemaVersion: CURRENT_STUDIO_SCHEMA_VERSION,
          composition: serializeMedia(composition),
        } satisfies PersistedStudioPayload);
    localStorage.setItem(keyFor(projectId), body);
    return true;
  } catch {
    // Quota or unavailable storage — non-fatal
    return false;
  }
}

export function deleteProjectStudio(projectId: string): void {
  if (!hasStorage()) return;
  try {
    localStorage.removeItem(keyFor(projectId));
  } catch {
    /* non-fatal */
  }
}

export function copyProjectStudio(fromId: string, toId: string): void {
  const existing = readProjectStudio(fromId);
  if (existing) {
    writeProjectStudio(toId, existing);
  }
}

let target: string | null = null;
let lastSaved = '';
let cancelPendingStudio: (() => void) | null = null;

export function getStudioSaveTarget(): string | null {
  return target;
}

export function setStudioSaveTarget(
  projectId: string | null,
  seed?: StudioComposition | null,
): void {
  if (target !== projectId) {
    cancelPendingStudio?.();
    lastSaved = '';
  }
  target = projectId;
  if (projectId === null) {
    lastSaved = '';
    return;
  }
  // Seed lastSaved with the loaded composition (or the current baseline
  // composition when seed is null) so opening a fresh project is not treated
  // as dirty until the user actually edits it.
  const baseline = seed ?? useStudioStore.getState().composition;
  try {
    lastSaved = JSON.stringify(serializeMedia(baseline));
  } catch {
    lastSaved = '';
  }
}

/** Write the current Studio composition into the active project. */
export function saveStudio(preSerialized?: string, settleQueue = true): boolean {
  if (!target) return false;
  if (isProjectConflicted(target)) { markSaveError('Resolve the project conflict before saving.', settleQueue); return false; }
  try {
    const comp = useStudioStore.getState().composition;
    const serialized = preSerialized ?? JSON.stringify(serializeMedia(comp));
    if (!writeProjectStudio(target, comp, serialized)) {
      markSaveError('Storage full — could not save Studio composition.', settleQueue);
      return false;
    }
    lastSaved = serialized;
    touchProject(target);
    markSaved(Date.now(), settleQueue);
    return true;
  } catch {
    markSaveError('Failed to save Studio composition.', settleQueue);
    return false;
  }
}

/** Whether the Studio composition differs from what was last saved/loaded. */
export function isStudioDirty(): boolean {
  if (!target) return false;
  try {
    return JSON.stringify(serializeMedia(useStudioStore.getState().composition)) !== lastSaved;
  } catch {
    return false;
  }
}

export type StudioFlushResult = 'saved' | 'unchanged' | 'error';

export function flushStudioResult(settleQueue = false): StudioFlushResult {
  if (!target) return 'unchanged';
  try {
    const comp = useStudioStore.getState().composition;
    const serialized = JSON.stringify(serializeMedia(comp));
    if (serialized === lastSaved) return 'unchanged';
    return saveStudio(serialized, settleQueue) ? 'saved' : 'error';
  } catch {
    markSaveError('Failed to serialize Studio composition.', settleQueue);
    return 'error';
  }
}

/** Flush now if the Studio composition has unsaved edits. */
export function flushStudio(): boolean {
  return flushStudioResult(false) === 'saved';
}

let studioAutosaveRefs = 0;
let studioAutosaveTeardown: (() => void) | null = null;

/**
 * Throttled autosave of the Studio composition into the open project.
 * Ref-counted so multiple mounts never create competing timers or corrupt saveStatus.
 */
export function startStudioAutosave(): () => void {
  studioAutosaveRefs += 1;
  if (!studioAutosaveTeardown) {
    let scheduled = false;
    let scheduledTarget: string | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const cancelPending = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      const wasScheduled = scheduled;
      scheduled = false;
      scheduledTarget = null;
      if (wasScheduled) markSettled();
    };
    cancelPendingStudio = cancelPending;

    const flush = () => {
      const expectedTarget = scheduledTarget;
      scheduled = false;
      scheduledTarget = null;
      timer = null;
      if (!expectedTarget || expectedTarget !== target) {
        markSettled();
        return;
      }
      if (flushStudioResult(true) === 'unchanged') markSettled();
    };

    const unsub = useStudioStore.subscribe((state, prev) => {
      if (state.composition === prev.composition) return;
      if (!target || scheduled) return;
      scheduled = true;
      scheduledTarget = target;
      markPending();
      timer = setTimeout(flush, 500);
    });

    studioAutosaveTeardown = () => {
      unsub();
      cancelPending();
      if (cancelPendingStudio === cancelPending) cancelPendingStudio = null;
    };
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    studioAutosaveRefs = Math.max(0, studioAutosaveRefs - 1);
    if (studioAutosaveRefs === 0 && studioAutosaveTeardown) {
      studioAutosaveTeardown();
      studioAutosaveTeardown = null;
    }
  };
}
