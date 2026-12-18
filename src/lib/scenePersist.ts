import { useSceneStore, type SceneState } from '@/store/useSceneStore';
import { writeProjectScene } from './projects';
import { markPending, markSaved, markSaveError, markSettled } from './saveStatus';
import { isProjectConflicted } from './projectConflict';
import { isStoredMedia, serializeMedia } from './persistedMedia';

// Client-side scene persistence. Settings live in localStorage; uploaded media
// bytes live in IndexedDB (see lib/assetDb). A refresh restores the full working
// state instead of resetting to defaults.
//
// Why hand-rolled instead of zustand's persist middleware: `frame` changes every
// animation frame during playback. The middleware re-serializes and writes on
// EVERY store change, which would hammer localStorage ~30–60×/s. Here the auto-
// save is throttled and skips the write when the persisted slice is unchanged,
// so playback (frame-only churn) never touches disk.

export const SCENE_KEY = 'motion-scene-v1';
export const CURRENT_SCENE_SCHEMA_VERSION = 2;

// The persisted slice — everything except the transient clock (frame/playing)
// and separately-stored custom presets. Uploaded assets keep only metadata; their
// url is rebuilt from IndexedDB on load, so a dead blob: string is never saved.
export function buildScenePartial(s: SceneState) {
  return serializeMedia({
    schemaVersion: CURRENT_SCENE_SCHEMA_VERSION,
    // Motion tracks are the source of truth for what animates; the flat
    // activeTemplateId/values/easing triple below is the active track's
    // projection, kept for scenes saved before tracks existed (hydrate folds a
    // trackless save back into a single track).
    tracks: s.tracks,
    activeTrackId: s.activeTrackId,
    activeTemplateId: s.activeTemplateId,
    values: s.values,
    easing: s.easing,
    fps: s.fps,
    duration: s.duration,
    aspect: s.aspect,
    width: s.width,
    height: s.height,
    customW: s.customW,
    customH: s.customH,
    safeArea: s.safeArea,
    safeZoneMode: s.safeZoneMode,
    studioLighting: s.studioLighting,
    // Registered uploads are converted to durable references by serializeMedia.
    background: s.background.imageUrl?.startsWith('blob:') && !isStoredMedia(s.background.imageUrl)
      ? { ...s.background, imageUrl: null }
      : s.background,
    logo: s.logo.url?.startsWith('blob:') && !isStoredMedia(s.logo.url) ? { ...s.logo, url: null } : s.logo,
    audioUrl: s.audioUrl?.startsWith('blob:') && !isStoredMedia(s.audioUrl) ? null : s.audioUrl,
    cardShape: s.cardShape,
    videoEnd: s.videoEnd,
    effects: s.effects,
    captions: s.captions,
    assets: s.assets.map((a) => (a.origin === 'upload' ? { ...a, url: '' } : a)),
  });
}

export type ScenePartial = ReturnType<typeof buildScenePartial>;

/**
 * Normalize and migrate persisted scene payloads from older schema versions.
 * Ensures newly added fields (safeZoneMode, studioLighting, schemaVersion)
 * always have safe defaults when loading older browser data.
 */
export function migrateScenePartial(raw: unknown): ScenePartial | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, any>;
  const version = typeof obj.schemaVersion === 'number' ? obj.schemaVersion : 1;
  const migrated: Record<string, any> = { ...obj };
  if (version < 2) {
    if (!migrated.safeZoneMode) migrated.safeZoneMode = 'social';
    if (!migrated.studioLighting) migrated.studioLighting = 'softbox';
  }
  migrated.schemaVersion = CURRENT_SCENE_SCHEMA_VERSION;
  return migrated as ScenePartial;
}

// Read the legacy single-scene blob. Projects superseded it (see lib/projects),
// which migrates this into a project on first run; the key is kept as a backup.
export function loadScene(): ScenePartial | null {
  try {
    const raw = localStorage.getItem(SCENE_KEY);
    return raw ? migrateScenePartial(JSON.parse(raw)) : null;
  } catch (err) {
    console.warn('Failed to parse legacy scene from localStorage:', err);
    return null;
  }
}

// Which project the autosave writes into. Set when a project is opened; while
// null, autosave holds its writes rather than guessing a destination and
// stamping a scene onto the wrong project.
let autosaveTarget: string | null = null;
let lastSig = '';
let cancelPendingAutosave: (() => void) | null = null;

export function setAutosaveTarget(projectId: string | null, seedSig?: ScenePartial | null): void {
  // If the target is changing, cancel any pending throttled write from the
  // previous project and reset the signature so the first write after a switch
  // never races with the old target or skips due to a stale signature.
  if (autosaveTarget !== projectId) {
    cancelPendingAutosave?.();
    lastSig = '';
  }
  autosaveTarget = projectId;
  // Seed the change signature with what was just loaded, so merely opening a
  // project doesn't immediately rewrite it (and bump its updatedAt).
  if (seedSig) lastSig = JSON.stringify(seedSig);
}

export function isSceneDirty(): boolean {
  return !!autosaveTarget && JSON.stringify(buildScenePartial(useSceneStore.getState())) !== lastSig;
}

export type FlushResult = 'saved' | 'unchanged' | 'error';

/**
 * Write the live scene into the active project now, bypassing the throttle.
 * Returns `'saved'`, `'unchanged'`, or `'error'` so callers can distinguish
 * a no-op from a storage failure without double-settling saveStatus.
 */
export function flushSceneResult(settleQueue = false): FlushResult {
  if (!autosaveTarget) return 'unchanged';
  if (isProjectConflicted(autosaveTarget)) { markSaveError('Resolve the project conflict before saving.', settleQueue); return 'error'; }
  try {
    const partial = buildScenePartial(useSceneStore.getState());
    const sig = JSON.stringify(partial);
    if (sig === lastSig) return 'unchanged';
    const ok = writeProjectScene(autosaveTarget, partial);
    if (!ok) {
      markSaveError('Storage full — could not save project to localStorage.', settleQueue);
      return 'error';
    }
    lastSig = sig;
    markSaved(Date.now(), settleQueue);
    return 'saved';
  } catch (err: unknown) {
    const name = err && typeof err === 'object' && 'name' in err ? String((err as { name?: unknown }).name) : '';
    markSaveError(name === 'QuotaExceededError' ? 'Storage full — could not save project.' : 'Failed to save project.', settleQueue);
    return 'error';
  }
}

export function flushScene(): boolean {
  return flushSceneResult(false) === 'saved';
}

// Start throttled auto-save into the active project. Returns an unsubscribe. At
// most one write every ~500ms, and only when the serialized slice actually
// changed — so play/scrub (frame churn) produces zero writes.
export function startSceneAutosave(): () => void {
  let scheduled = false;
  let announced = false;
  let scheduledTarget: string | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const cancelPending = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    scheduled = false;
    scheduledTarget = null;
    if (announced) {
      announced = false;
      markSettled();
    }
  };
  cancelPendingAutosave = cancelPending;
  const flush = () => {
    const expectedTarget = scheduledTarget;
    scheduled = false;
    scheduledTarget = null;
    timer = null;
    if (!expectedTarget || expectedTarget !== autosaveTarget) {
      if (announced) markSettled();
      announced = false;
      return;
    }
    const res = flushSceneResult(announced);          // reports markSaved / markSaveError itself
    if (announced && res === 'unchanged') markSettled();
    announced = false;
  };
  const unsub = useSceneStore.subscribe((state, prev) => {
    if (!autosaveTarget || !documentTouched(state, prev)) return;
    if (!announced) {
      announced = true;
      markPending();
    }
    if (scheduled) return;
    scheduled = true;
    scheduledTarget = autosaveTarget;
    timer = setTimeout(flush, 500);
  });
  return () => {
    unsub();
    cancelPending();
    if (cancelPendingAutosave === cancelPending) cancelPendingAutosave = null;
  };
}

// Every field buildScenePartial reads. Compared by identity: the store replaces
// these rather than mutating them, so a changed reference means a changed
// document — and the clock (frame/playing), which is not in the partial at all,
// can never look like one.
const DOC_KEYS = [
  'tracks', 'activeTrackId', 'activeTemplateId', 'values', 'easing', 'fps', 'duration',
  'aspect', 'width', 'height', 'customW', 'customH', 'safeArea', 'safeZoneMode', 'studioLighting',
  'background', 'logo', 'audioUrl', 'captions', 'cardShape', 'videoEnd', 'effects', 'assets',
] as const satisfies readonly (keyof SceneState)[];

function documentTouched(a: SceneState, b: SceneState): boolean {
  for (const k of DOC_KEYS) if (a[k] !== b[k]) return true;
  return false;
}
