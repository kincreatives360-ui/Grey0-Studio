import { use3DStore, type ThreeDState } from '@/store/use3DStore';
import { touchProject } from './projects';
import { markPending, markSaved, markSaveError, markSettled } from './saveStatus';
import { isProjectConflicted } from './projectConflict';
import { isStoredMedia, serializeMedia } from './persistedMedia';

// Per-project persistence for 3D state.
//
// lib/scenePersist covers useSceneStore, which is the 2D document: tracks,
// canvas, assets, clock.
//
// Kept in its own localStorage key rather than folded into ScenePartial. A
// project saved before this existed simply has no 3D blob and falls back to
// store defaults, so nothing needs migrating — and the two stores stay
// independently serialisable, which is what lets the autosaves be separate.
//
// Same throttle reasoning as scenePersist: writes are debounced and skipped when
// the serialised slice is unchanged.

const KEY_PREFIX = 'motion-3d-v1:';
export const CURRENT_3D_SCHEMA_VERSION = 1;
const keyFor = (projectId: string) => `${KEY_PREFIX}${projectId}`;

// The persisted slice.
//
// `parts` and `selectedPart` are excluded: the effect reports its colourable
// groups when the model loads, and a click-selection is session state.
//
// blob: urls are stripped, never saved — they are dead on the next load.
// An uploaded .glb and a sun mask have no byte store behind them, so
// they fall back to the bundled default rather than to a broken reference.
export function buildThreeDPartial(s: ThreeDState) {
  const models: ThreeDState['models'] = {};
  for (const [effectId, m] of Object.entries(s.models)) {
    models[effectId] = m.url?.startsWith('blob:') && !isStoredMedia(m.url) ? { ...m, url: null, name: null } : m;
  }

  return serializeMedia({
    schemaVersion: CURRENT_3D_SCHEMA_VERSION,
    effectId: s.effectId,
    params: s.params,
    models,
    partFills: s.partFills,
    bgFill: s.bgFill,
    bgTexAmount: s.bgTexAmount,
    bgTexScale: s.bgTexScale,
    sunIntensity: s.sunIntensity,
    sunShadow: s.sunShadow,
    sunMask: s.sunMask?.startsWith('blob:') && !isStoredMedia(s.sunMask) ? null : s.sunMask,
    sunMaskScale: s.sunMaskScale,
    sunMaskOffsetX: s.sunMaskOffsetX,
    sunMaskOffsetY: s.sunMaskOffsetY,
  });
}

export type ThreeDPartial = ReturnType<typeof buildThreeDPartial>;

/**
 * Migrate persisted 3D state from older schema versions.
 * Currently only version 1 exists, but this prepares for future migrations.
 */
export function migrateThreeDPartial(raw: unknown): ThreeDPartial | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, any>;
  const version = typeof obj.schemaVersion === 'number' ? obj.schemaVersion : 1;
  const migrated: Record<string, any> = { ...obj };
  if (version < 1) {
    // Future migration logic here
  }
  migrated.schemaVersion = CURRENT_3D_SCHEMA_VERSION;
  return migrated as ThreeDPartial;
}

export function readProjectThreeD(projectId: string): ThreeDPartial | null {
  try {
    const raw = localStorage.getItem(keyFor(projectId));
    return raw ? migrateThreeDPartial(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function writeProjectThreeD(projectId: string, partial: ThreeDPartial): boolean {
  try {
    localStorage.setItem(keyFor(projectId), JSON.stringify(partial));
    return true;
  } catch {
    return false;
  }
}

export function deleteProjectThreeD(projectId: string): void {
  try { localStorage.removeItem(keyFor(projectId)); } catch { /* non-fatal */ }
}

// Which project a save writes into. While null a save is a no-op rather than
// stamping 3D state onto whichever project happens to be open next.
let target: string | null = null;
let lastSaved = '';
let cancelPendingThreeD: (() => void) | null = null;

export function setThreeDSaveTarget(projectId: string | null, seed?: ThreeDPartial | null): void {
  // If the target is changing, cancel any pending throttled write and reset the
  // signature so a stale timer can never write into the wrong project.
  if (target !== projectId) {
    cancelPendingThreeD?.();
    lastSaved = '';
  }
  target = projectId;
  // Seed with what was just loaded so `isThreeDDirty` starts out false: opening
  // a project is not an edit.
  if (projectId) lastSaved = JSON.stringify(seed ?? buildThreeDPartial(use3DStore.getState()));
}

/** Write the current 3D state into the open project. Returns false if it could not. */
export function saveThreeD(settleQueue = false): boolean {
  if (!target) return false;
  if (isProjectConflicted(target)) { markSaveError('Resolve the project conflict before saving.', settleQueue); return false; }
  try {
    const partial = buildThreeDPartial(use3DStore.getState());
    const serialized = JSON.stringify(partial);
    if (!writeProjectThreeD(target, partial)) {
      markSaveError('Storage full — could not save 3D state.', settleQueue);
      return false;
    }
    lastSaved = serialized;
    touchProject(target);
    markSaved(Date.now(), settleQueue);
    return true;
  } catch {
    markSaveError('Failed to save 3D state.', settleQueue);
    return false; // serialize or quota error
  }
}

/**
 * Write now if the studio differs from what was last saved. Same contract as
 * scenePersist's flushScene: call it before switching projects, or the last
 * arrangement lands in the wrong one (or nowhere).
 */
export function flushThreeDResult(): 'saved' | 'unchanged' | 'error' {
  if (!target) return 'unchanged';
  try {
    if (JSON.stringify(buildThreeDPartial(use3DStore.getState())) === lastSaved) return 'unchanged';
    return saveThreeD() ? 'saved' : 'error';
  } catch {
    markSaveError('Failed to serialize 3D state.');
    return 'error';
  }
}

/**
 * Throttled autosave of the 3D slice into the open project. Returns an
 * unsubscribe. Mirrors startSceneAutosave.
 */
export function startThreeDAutosave(): () => void {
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
  cancelPendingThreeD = cancelPending;
  const flush = () => {
    const expectedTarget = scheduledTarget;
    scheduled = false;
    scheduledTarget = null;
    timer = null;
    if (!expectedTarget || expectedTarget !== target) {
      markSettled();
      return;
    }
    if (!isThreeDDirty()) {
      markSettled();
      return;
    }
    saveThreeD(true); // reports markSaved or markSaveError itself
  };
  const unsub = use3DStore.subscribe((state, prev) => {
    if (
      state.effectId === prev.effectId &&
      state.params === prev.params &&
      state.models === prev.models &&
      state.partFills === prev.partFills &&
      state.bgFill === prev.bgFill &&
      state.bgTexAmount === prev.bgTexAmount &&
      state.bgTexScale === prev.bgTexScale &&
      state.sunIntensity === prev.sunIntensity &&
      state.sunShadow === prev.sunShadow &&
      state.sunMask === prev.sunMask &&
      state.sunMaskScale === prev.sunMaskScale &&
      state.sunMaskOffsetX === prev.sunMaskOffsetX &&
      state.sunMaskOffsetY === prev.sunMaskOffsetY
    ) return;
    if (!target || scheduled) return;
    scheduled = true;
    scheduledTarget = target;
    markPending();
    timer = setTimeout(flush, 600);
  });
  return () => {
    unsub();
    cancelPending();
    if (cancelPendingThreeD === cancelPending) cancelPendingThreeD = null;
  };
}

/** Whether the studio differs from what was last saved (or loaded). */
export function isThreeDDirty(): boolean {
  if (!target) return false;
  try {
    return JSON.stringify(buildThreeDPartial(use3DStore.getState())) !== lastSaved;
  } catch {
    return false;
  }
}
