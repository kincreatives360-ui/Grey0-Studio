import { create } from 'zustand';
import { useSceneStore, type SceneState } from './useSceneStore';
import { useStudioStore } from './useStudioStore';
import { use3DStore, type ThreeDState } from './use3DStore';
import { useWebStore, type WebState } from './useWebStore';
import { useBoardStore, type BoardState } from './useBoardStore';
import type { StudioComposition } from '@/lib/studio';

// ============================================================
//  UNDO / REDO
//
//  Every control in this app writes to the store on every pointer move, so a
//  naive "one entry per store change" history would put hundreds of entries in
//  a single slider drag and make undo useless. Entries are therefore COALESCED:
//  changes are collected and committed as one entry once the user stops for
//  COALESCE_MS. One gesture — a drag, a typed number, a template pick — becomes
//  one undo step.
//
//  Snapshots hold REFERENCES, not deep clones. Every action in useSceneStore
//  builds new objects rather than mutating (verified: no push/splice on state),
//  so a shallow capture is both safe and cheap — and a shallow reference
//  comparison detects any change exactly.
//
//  This deliberately does NOT reuse buildScenePartial from lib/scenePersist:
//  that blanks the url of uploaded assets (correct for disk, where a blob: URL
//  would be dead on reload) and reusing it here would make undo wipe uploaded
//  images. History lives in memory for one session, so it keeps live urls.
// ============================================================

const COALESCE_MS = 450;
// Bounded so a long session can't grow memory without limit. Snapshots are
// shallow, so each one is a handful of references.
const MAX_ENTRIES = 60;

// The undoable slice: everything describing the scene, minus the transient clock
// (frame / playing) and minus customPresets, which is a user-wide library rather
// than part of any one scene.
const KEYS = [
  'tracks', 'activeTrackId',
  'fps', 'duration',
  'aspect', 'width', 'height', 'customW', 'customH',
  'safeArea', 'safeZoneMode', 'studioLighting',
  'background', 'logo', 'audioUrl',
  'assets', 'cardShape', 'videoEnd', 'effects', 'captions',
] as const;

type SceneSnap = Pick<SceneState, (typeof KEYS)[number]>;
type ThreeDSnap = Pick<
  ThreeDState,
  'effectId' | 'params' | 'models' | 'partFills' | 'bgFill' | 'bgTexAmount' | 'bgTexScale' | 'sunIntensity' | 'sunShadow' | 'sunMask' | 'sunMaskScale' | 'sunMaskOffsetX' | 'sunMaskOffsetY'
>;
type WebSnap = Pick<WebState, 'source' | 'css' | 'layoutMode' | 'selected' | 'canvas' | 'hoverPause' | 'hoverMs'>;
type BoardSnap = Pick<
  BoardState,
  'count' | 'board' | 'perCard' | 'motionOn' | 'hoverPlay' | 'hoverMs' | 'hoverScope' | 'hoverRadius' | 'hoverSide' | 'liftOn' | 'frameW' | 'frameH'
>;

interface Snapshot {
  scene: SceneSnap;
  studio: StudioComposition;
  three3d: ThreeDSnap;
  web: WebSnap;
  board: BoardSnap;
}

function snapScene(s: SceneState): SceneSnap {
  const out = {} as Record<string, unknown>;
  for (const k of KEYS) out[k] = s[k];
  return out as SceneSnap;
}

function snap3D(s: ThreeDState): ThreeDSnap {
  return {
    effectId: s.effectId,
    params: s.params,
    models: s.models,
    partFills: s.partFills,
    bgFill: s.bgFill,
    bgTexAmount: s.bgTexAmount,
    bgTexScale: s.bgTexScale,
    sunIntensity: s.sunIntensity,
    sunShadow: s.sunShadow,
    sunMask: s.sunMask,
    sunMaskScale: s.sunMaskScale,
    sunMaskOffsetX: s.sunMaskOffsetX,
    sunMaskOffsetY: s.sunMaskOffsetY,
  };
}

function snapWeb(s: WebState): WebSnap {
  return {
    source: s.source,
    css: s.css,
    layoutMode: s.layoutMode,
    selected: s.selected,
    canvas: s.canvas,
    hoverPause: s.hoverPause,
    hoverMs: s.hoverMs,
  };
}

function snapBoard(s: BoardState): BoardSnap {
  return {
    count: s.count,
    board: s.board,
    perCard: s.perCard,
    motionOn: s.motionOn,
    hoverPlay: s.hoverPlay,
    hoverMs: s.hoverMs,
    hoverScope: s.hoverScope,
    hoverRadius: s.hoverRadius,
    hoverSide: s.hoverSide,
    liftOn: s.liftOn,
    frameW: s.frameW,
    frameH: s.frameH,
  };
}

function captureAll(): Snapshot {
  return {
    scene: snapScene(useSceneStore.getState()),
    studio: useStudioStore.getState().composition,
    three3d: snap3D(use3DStore.getState()),
    web: snapWeb(useWebStore.getState()),
    board: snapBoard(useBoardStore.getState()),
  };
}

function shallowEqualObj<T extends Record<string, any>>(a: T, b: T): boolean {
  for (const k of Object.keys(a)) if (a[k] !== b[k]) return false;
  return true;
}

function same(a: Snapshot, b: Snapshot): boolean {
  return (
    shallowEqualObj(a.scene, b.scene) &&
    a.studio === b.studio &&
    shallowEqualObj(a.three3d, b.three3d) &&
    shallowEqualObj(a.web, b.web) &&
    shallowEqualObj(a.board, b.board)
  );
}

// Zero-allocation comparison against live SceneState (called at 60fps during playback).
function sameSceneAsState(a: SceneSnap, s: SceneState): boolean {
  for (const k of KEYS) if (a[k] !== s[k]) return false;
  return true;
}

/** Check whether an asset ID or blob URL is still referenced by undo/redo history. */
export function isMediaReferencedInHistory(assetId?: string | null, blobUrl?: string | null): boolean {
  const { past, future } = useHistoryStore.getState();
  const checkSnap = (snap: Snapshot): boolean => {
    const sc = snap.scene;
    if (blobUrl) {
      if (sc.audioUrl === blobUrl || sc.background?.imageUrl === blobUrl || sc.logo?.url === blobUrl) return true;
      if (sc.assets.some((a) => a.url === blobUrl)) return true;
      if (snap.three3d.sunMask === blobUrl) return true;
      if (Object.values(snap.three3d.models).some((m) => m?.url === blobUrl)) return true;
    }
    if (assetId && sc.assets.some((a) => a.id === assetId)) return true;
    return false;
  };
  return past.some(checkSnap) || future.some(checkSnap);
}

function collectSnapBlobUrls(snap: Snapshot): string[] {
  const sc = snap.scene;
  const urls: string[] = [];
  for (const a of sc.assets) {
    if (a.url?.startsWith('blob:')) urls.push(a.url);
  }
  if (sc.background?.imageUrl?.startsWith('blob:')) urls.push(sc.background.imageUrl);
  if (sc.logo?.url?.startsWith('blob:')) urls.push(sc.logo.url);
  if (sc.audioUrl?.startsWith('blob:')) urls.push(sc.audioUrl);
  for (const m of Object.values(snap.three3d.models)) {
    if (m?.url?.startsWith('blob:')) urls.push(m.url);
  }
  if (snap.three3d.sunMask?.startsWith('blob:')) urls.push(snap.three3d.sunMask);
  return urls;
}

function isBlobInSnapshot(snap: Snapshot, url: string): boolean {
  const sc = snap.scene;
  if (sc.audioUrl === url || sc.background?.imageUrl === url || sc.logo?.url === url) return true;
  if (sc.assets.some((a) => a.url === url)) return true;
  if (snap.three3d.sunMask === url) return true;
  return Object.values(snap.three3d.models).some((m) => m?.url === url);
}

function cleanupDroppedSnapshots(dropped: Snapshot[], kept: Snapshot[]): void {
  if (dropped.length === 0) return;
  const live = useSceneStore.getState();
  const live3d = use3DStore.getState();
  const isLive = (url: string) =>
    live.audioUrl === url ||
    live.background?.imageUrl === url ||
    live.logo?.url === url ||
    live.assets.some((a) => a.url === url) ||
    live3d.sunMask === url ||
    Object.values(live3d.models).some((m) => m?.url === url);
  const seen = new Set<string>();
  for (const snap of dropped) {
    for (const url of collectSnapBlobUrls(snap)) {
      if (seen.has(url)) continue;
      seen.add(url);
      if (isLive(url)) continue;
      if (kept.some((k) => isBlobInSnapshot(k, url))) continue;
      try { URL.revokeObjectURL(url); } catch {}
    }
  }
}

/**
 * Apply a snapshot across all mode stores (only mutating slices that actually differ).
 */
function apply(snap: Snapshot, from: Snapshot | null) {
  if (!from || !shallowEqualObj(snap.scene, from.scene)) {
    const scene = useSceneStore.getState();
    const frame = scene.frame;
    scene.hydrate(snap.scene);
    const maxFrame = Math.max(0, useSceneStore.getState().totalFrames - 1);
    useSceneStore.setState({ frame: Math.max(0, Math.min(frame, maxFrame)) });
  }
  if (!from || snap.studio !== from.studio) {
    const curStudio = useStudioStore.getState();
    const shot = snap.studio.shots.find((sh) => sh.id === snap.studio.activeShotId) ?? snap.studio.shots[0];
    const hasLayer = curStudio.selectedLayerId && shot?.layers.some((l) => l.id === curStudio.selectedLayerId);
    useStudioStore.setState({
      composition: snap.studio,
      selectedLayerId: hasLayer ? curStudio.selectedLayerId : (shot?.activeLayerId ?? shot?.layers[0]?.id ?? null),
      selectedCardIndex: null,
      selectedMorphId: null,
    });
  }
  if (!from || !shallowEqualObj(snap.three3d, from.three3d)) {
    use3DStore.setState(snap.three3d);
  }
  if (!from || !shallowEqualObj(snap.web, from.web)) {
    useWebStore.setState(snap.web);
  }
  if (!from || !shallowEqualObj(snap.board, from.board)) {
    useBoardStore.setState(snap.board);
  }
}

interface HistoryState {
  past: Snapshot[];
  future: Snapshot[];
  canUndo: boolean;
  canRedo: boolean;

  undo: () => void;
  redo: () => void;
  /** Drop all history — called when the open project changes. */
  reset: () => void;
  /** Subscribe to the scene store. Returns an unsubscribe. */
  start: () => () => void;
}

export const useHistoryStore = create<HistoryState>((set, get) => {
  // `baseline` is the snapshot the scene currently sits on. Undo walks backwards
  // from it; redo walks forwards. It is not React state — nothing renders from
  // it, and it changes on every commit.
  let baseline: Snapshot | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  // Set while apply() runs, so restoring a snapshot can't be recorded as a new
  // edit and trap the user in a loop.
  let applying = false;
  let activeRefs = 0;
  let activeUnsub: (() => void) | null = null;

  const commit = () => {
    timer = null;
    if (applying) return;
    const current = captureAll();
    if (!baseline) { baseline = current; return; }
    if (same(baseline, current)) return;

    const prevFuture = get().future;
    const past = [...get().past, baseline];
    const dropped: Snapshot[] = [...prevFuture];
    if (past.length > MAX_ENTRIES) {
      const evicted = past.shift();
      if (evicted) dropped.push(evicted);
    }
    baseline = current;
    // A fresh edit invalidates the redo branch.
    set({ past, future: [], canUndo: past.length > 0, canRedo: false });
    cleanupDroppedSnapshots(dropped, [...past, current]);
  };

  return {
    past: [],
    future: [],
    canUndo: false,
    canRedo: false,

    undo: () => {
      // Flush any in-flight gesture first, or the edit being undone would still
      // be pending and would land on top afterwards.
      if (timer) { clearTimeout(timer); commit(); }
      const { past, future } = get();
      if (past.length === 0 || !baseline) return;
      const prev = past[past.length - 1];
      const restored = baseline;
      const nextPast = past.slice(0, -1);
      const nextFuture = [restored, ...future];
      // Publish nextPast/nextFuture BEFORE apply() so hydrate() sees `restored`
      // in history and does not revoke its blob: URLs needed for redo().
      baseline = prev;
      set({
        past: nextPast,
        future: nextFuture,
        canUndo: nextPast.length > 0,
        canRedo: true,
      });
      applying = true;
      try {
        apply(prev, restored);
      } finally {
        applying = false;
      }
    },

    redo: () => {
      if (timer) { clearTimeout(timer); commit(); }
      const { past, future } = get();
      if (future.length === 0 || !baseline) return;
      const next = future[0];
      const left = baseline;
      const nextPast = [...past, left];
      const nextFuture = future.slice(1);
      // Publish nextPast/nextFuture BEFORE apply() so hydrate() sees `left`
      // in history and does not revoke its blob: URLs needed for undo().
      baseline = next;
      set({
        past: nextPast,
        future: nextFuture,
        canUndo: true,
        canRedo: nextFuture.length > 0,
      });
      applying = true;
      try {
        apply(next, left);
      } finally {
        applying = false;
      }
    },

    // Switching projects must clear history: undoing across the switch would
    // write one project's scene into another.
    reset: () => {
      if (timer) { clearTimeout(timer); timer = null; }
      const { past, future } = get();
      const dropped = baseline ? [...past, ...future, baseline] : [...past, ...future];
      const nextBaseline = captureAll();
      baseline = nextBaseline;
      set({ past: [], future: [], canUndo: false, canRedo: false });
      cleanupDroppedSnapshots(dropped, [nextBaseline]);
    },

    start: () => {
      activeRefs += 1;
      if (!activeUnsub) {
        baseline = captureAll();
        const schedule = () => {
          if (timer) clearTimeout(timer);
          timer = setTimeout(commit, COALESCE_MS);
        };
        const unsubScene = useSceneStore.subscribe((state) => {
          if (applying) return;
          if (baseline && sameSceneAsState(baseline.scene, state)) return;
          schedule();
        });
        const unsubStudio = useStudioStore.subscribe((state, prev) => {
          if (applying || state.composition === prev.composition) return;
          schedule();
        });
        const unsub3D = use3DStore.subscribe((state) => {
          if (applying) return;
          if (baseline && shallowEqualObj(baseline.three3d, snap3D(state))) return;
          schedule();
        });
        const unsubWeb = useWebStore.subscribe((state) => {
          if (applying) return;
          if (baseline && shallowEqualObj(baseline.web, snapWeb(state))) return;
          schedule();
        });
        const unsubBoard = useBoardStore.subscribe((state) => {
          if (applying) return;
          if (baseline && shallowEqualObj(baseline.board, snapBoard(state))) return;
          schedule();
        });
        activeUnsub = () => {
          unsubScene();
          unsubStudio();
          unsub3D();
          unsubWeb();
          unsubBoard();
          if (timer) {
            clearTimeout(timer);
            timer = null;
          }
          activeUnsub = null;
        };
      }
      let released = false;
      return () => {
        if (released) return;
        released = true;
        activeRefs = Math.max(0, activeRefs - 1);
        if (activeRefs === 0) activeUnsub?.();
      };
    },
  };
});
