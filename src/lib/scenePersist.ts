import { useSceneStore, type SceneState } from '@/store/useSceneStore';
import { writeProjectScene } from './projects';
import { markPending, markSaved, markSettled } from './saveStatus';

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

// The persisted slice — everything except the transient clock (frame/playing)
// and separately-stored custom presets. Uploaded assets keep only metadata; their
// url is rebuilt from IndexedDB on load, so a dead blob: string is never saved.
export function buildScenePartial(s: SceneState) {
  return {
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
    // blob-backed logo/background images aren't persisted (they'd be dead on
    // reload); remote/color backgrounds and logos restore normally.
    background: s.background.imageUrl?.startsWith('blob:')
      ? { ...s.background, imageUrl: null }
      : s.background,
    logo: s.logo.url?.startsWith('blob:') ? { ...s.logo, url: null } : s.logo,
    cardShape: s.cardShape,
    videoEnd: s.videoEnd,
    effects: s.effects,
    captions: s.captions,
    assets: s.assets.map((a) => (a.origin === 'upload' ? { ...a, url: '' } : a)),
  };
}

export type ScenePartial = ReturnType<typeof buildScenePartial>;

// Read the legacy single-scene blob. Projects superseded it (see lib/projects),
// which migrates this into a project on first run; the key is kept as a backup.
export function loadScene(): ScenePartial | null {
  try {
    const raw = localStorage.getItem(SCENE_KEY);
    return raw ? (JSON.parse(raw) as ScenePartial) : null;
  } catch {
    return null;
  }
}

// Which project the autosave writes into. Set when a project is opened; while
// null, autosave holds its writes rather than guessing a destination and
// stamping a scene onto the wrong project.
let autosaveTarget: string | null = null;
let lastSig = '';

export function setAutosaveTarget(projectId: string | null, seedSig?: ScenePartial | null): void {
  autosaveTarget = projectId;
  // Seed the change signature with what was just loaded, so merely opening a
  // project doesn't immediately rewrite it (and bump its updatedAt).
  lastSig = seedSig ? JSON.stringify(seedSig) : '';
}

/**
 * Write the live scene into the active project now, bypassing the throttle.
 * Call before switching projects, or the last edits land in the wrong one.
 * Returns whether it actually wrote — the autosave uses that to settle the
 * "saving…" state when the slice turned out to be unchanged.
 */
export function flushScene(): boolean {
  if (!autosaveTarget) return false;
  try {
    const partial = buildScenePartial(useSceneStore.getState());
    const sig = JSON.stringify(partial);
    if (sig === lastSig) return false;
    lastSig = sig;
    writeProjectScene(autosaveTarget, partial);
    markSaved();
    return true;
  } catch {
    return false; /* quota exceeded or serialize error — skip this write, non-fatal */
  }
}

// Start throttled auto-save into the active project. Returns an unsubscribe. At
// most one write every ~500ms, and only when the serialized slice actually
// changed — so play/scrub (frame churn) produces zero writes.
export function startSceneAutosave(): () => void {
  let scheduled = false;
  let announced = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    scheduled = false;
    timer = null;
    const wrote = flushScene();          // reports markSaved itself
    if (announced && !wrote) markSettled();
    announced = false;
  };
  const unsub = useSceneStore.subscribe((state, prev) => {
    if (!documentTouched(state, prev)) return;
    if (!announced) {
      announced = true;
      markPending();
    }
    if (scheduled) return;
    scheduled = true;
    timer = setTimeout(flush, 500);
  });
  return () => {
    unsub();
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };
}

// Every field buildScenePartial reads. Compared by identity: the store replaces
// these rather than mutating them, so a changed reference means a changed
// document — and the clock (frame/playing), which is not in the partial at all,
// can never look like one.
const DOC_KEYS = [
  'tracks', 'activeTrackId', 'activeTemplateId', 'values', 'easing', 'fps', 'duration',
  'aspect', 'width', 'height', 'customW', 'customH', 'safeArea', 'safeZoneMode', 'studioLighting',
  'background', 'logo', 'captions', 'cardShape', 'videoEnd', 'effects', 'assets',
] as const satisfies readonly (keyof SceneState)[];

function documentTouched(a: SceneState, b: SceneState): boolean {
  for (const k of DOC_KEYS) if (a[k] !== b[k]) return true;
  return false;
}
