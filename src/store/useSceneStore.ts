import { create } from 'zustand';
import { defaultsFor, easingFor, templates } from '@/templates';
import { carouselReferenceDurations } from '@/templates/carousel';
import type { EasingSpec, Bezier } from '@/lib/easing';
import type { EffectScope } from '@/lib/types';
import type { CropFocus } from '@/lib/crop';
import { DEMO_ASSETS, demoSourceForSlot, isDemoAssetSource } from '@/lib/demoAssets';
import { idbPut, idbGet, idbDelete } from '@/lib/assetDb';
import { activeProjectId, isAssetReferencedInOtherProjects } from '@/lib/projects';
import {
  DEFAULT_KINETIC_SETTINGS,
  DEFAULT_MORPH_SPEC,
  DEFAULT_TRACK_TRANSFORM,
  TRACK_END,
  makeAdjustmentTrack,
  type BlendMode,
  type MotionTrack,
  type Keyframe,
  type KeyframeEasing,
  addOrUpdateKeyframe,
  removeKeyframeById,
  moveKeyframeToFrame,
} from '@/lib/tracks';
import { createGradientSpec, legacyColorsForGradient, normalizeGradientSpec, type GradientSpec } from '@/lib/gradient';

// ---------- canvas dimension helpers ----------
export const ASPECTS: Record<string, [number, number]> = {
  '3:4': [3, 4],
  '4:5': [4, 5],   // Instagram portrait
  '9:16': [9, 16],
  '1:1': [1, 1],
  '4:3': [4, 3],
  '16:9': [16, 9],
};

const BASE = 1080; // longest edge in export pixels
export function dimsFor(aspect: string): { width: number; height: number } {
  const [aw, ah] = ASPECTS[aspect] ?? ASPECTS['3:4'];
  if (aw >= ah) return { width: BASE, height: Math.round((BASE * ah) / aw) };
  return { width: Math.round((BASE * aw) / ah), height: BASE };
}

// ---------- store types ----------
export interface AssetItem {
  id: string;
  name: string;
  url: string;
  visible: boolean;
  kind?: 'image' | 'video'; // media type; undefined = image (backward compatible)
  origin?: 'demo' | 'remote' | 'upload'; // demos preview empty slots; upload bytes live in IndexedDB
  crop?: CropFocus; // cover-fit focal point 0..1 per axis; undefined = centre
  cardRatio?: string;     // '1:1' | '9:16' | '16:9' | '4:5' | '3:4' | 'auto'
  cornerRadius?: number;  // percentage 0..50
  scale?: number;         // percentage 20..200
  offsetX?: number;       // per-card horizontal offset from its template pose, in canvas px
  offsetY?: number;       // per-card vertical offset from its template pose, in canvas px
  rotation?: number;      // per-card rotation in degrees, added to its template pose
  clip?: boolean;         // true/false
  blendMode?: BlendMode;  // per-card blend mode interacting with other cards and background
  opacity?: number;       // per-card opacity percentage 0..100
}

// Upload actions accept the source Blob so its bytes can be stashed in
// IndexedDB for persistence; it is never kept in the store itself.
type AssetInput = Omit<AssetItem, 'id' | 'visible'> & { blob?: Blob };

export interface ActiveEffect {
  instanceId: string;
  effectId: string;
  enabled: boolean;
  values: Record<string, any>;
  scope?: EffectScope;
}

export interface BackgroundSettings {
  source: 'color' | 'image' | 'card' | 'shader' | 'transparent'; // solid/gradient · uploaded image · reflected · shader
  color: string;
  alpha: number;                      // overall background opacity, 0..100
  gradient: boolean;
  color2: string;
  gradientSpec?: GradientSpec;           // v2; legacy color/gradient fields remain readable
  imageUrl: string | null;            // for source: 'image'
  imageFit?: 'fit' | 'fill' | 'contain' | 'cover'; // fit mode for background image
  blur: number;                       // px blur for image/card backgrounds
  shaderId?: string;                  // ReactBits shader id when source === 'shader'
  shaderValues?: Record<string, any>; // Dynamic shader controls
  userSet?: boolean;                  // preserve an explicit choice across template switches
}

export interface CaptionStyle {
  enabled: boolean;
  size: number;        // pt, matches the reference's "8pt" field
  opacity: number;      // 0-100
  padding: number;      // 0-100, gap between card bottom edge and text
  color: string;        // hex, no '#' prefix to match existing Text Color fields elsewhere in this codebase
  font: string;         // font-family name
  style: 'Light' | 'Regular' | 'Medium' | 'Bold';
  blend: BlendMode;      // reuse the type from '@/lib/tracks', do not redefine
  align: 'left' | 'center' | 'right';
}

export const DEFAULT_CAPTIONS: CaptionStyle = {
  enabled: false,
  size: 24,
  opacity: 100,
  padding: 12,
  color: 'ffffff',
  font: 'Inter',
  style: 'Regular',
  blend: 'normal',
  align: 'center',
};

export interface LogoSettings {
  url: string | null;
  position: 'tl' | 'tr' | 'bl' | 'br';
  size: number; // px
}

// A named snapshot of a template's tweaked values + easing ("Save as custom").
export interface CustomPreset {
  id: string;
  name: string;
  templateId: string;
  values: Record<string, any>;
  easing: EasingSpec;
}

const PRESETS_KEY = 'motion-custom-presets';
function persistPresets(list: CustomPreset[]) {
  try { localStorage.setItem(PRESETS_KEY, JSON.stringify(list)); } catch { /* storage full/blocked */ }
}

// Hearted templates, in the order they were favourited. Stored as ids rather
// than templates so a catalogue edit can never resurrect a stale copy of one.
const FAVORITES_KEY = 'motion-favorite-templates';
function persistFavorites(ids: string[]) {
  try { localStorage.setItem(FAVORITES_KEY, JSON.stringify(ids)); } catch { /* storage full/blocked */ }
}

export interface KeyframeClipboard {
  property: string;
  value: any;
  easing?: KeyframeEasing;
  bezier?: Bezier;
  sourceTrackId?: string;
  sourceTrackName?: string;
  sourceFrame?: number;
}

export interface SceneState {
  // ---- motion tracks: stacked motion layers, drawn in array order ----
  // The source of truth for what animates. See lib/tracks.ts.
  tracks: MotionTrack[];
  activeTrackId: string;

  // The active track's template / values / easing, mirrored to the top level.
  // These predate tracks and are still what 3D (renderer3d), web (WebStage),
  // board (BoardStage) and the zip export read, so they stay a first-class
  // projection of `tracks[active]` rather than being removed. Every mutator
  // goes through `projectActive` so the two can never drift.
  activeTemplateId: string;
  values: Record<string, any>;
  easing: EasingSpec;   // scene easing curve (seeded from the template default)

  // clock
  frame: number;
  fps: number;
  duration: number; // seconds
  playing: boolean;

  // canvas
  aspect: string;       // key of ASPECTS, or 'custom'
  width: number;        // logical/preview px (longest edge normalized to BASE)
  height: number;
  customW: number;      // exact export px when aspect === 'custom'
  customH: number;
  safeArea: boolean;
  safeZoneMode: 'social' | 'broadcast' | 'grid';
  setSafeZoneMode: (mode: 'social' | 'broadcast' | 'grid') => void;
  studioLighting: 'softbox' | 'twilight' | 'warm';
  setStudioLighting: (preset: 'softbox' | 'twilight' | 'warm') => void;
  background: BackgroundSettings;
  logo: LogoSettings;
  audioUrl: string | null;
  captions: CaptionStyle;

  // assets → layer slots
  assets: AssetItem[];
  cardShape: string; // scene-level crop aspect for cards: 'auto' or a CARD_SHAPES key
  // when a card video is shorter than the clip: restart it ('loop') or freeze
  // on its final frame ('hold') — applies to preview and export alike
  videoEnd: 'loop' | 'hold';

  // canvas interaction & selection
  selectedCardId: string | null;
  hoveredCardId: string | null;
  setSelectedCardId: (id: string | null) => void;
  setHoveredCardId: (id: string | null) => void;
  updateAssetSettings: (id: string, patch: Partial<AssetItem>) => void;

  // effects (SEAM 2)
  effects: ActiveEffect[];

  // custom presets (saved template snapshots)
  customPresets: CustomPreset[];

  // template ids the user hearted, oldest first
  favoriteTemplateIds: string[];

  // ---- actions ----
  // These four act on the ACTIVE track (and mirror to the legacy fields), so
  // every existing control panel keeps working untouched.
  setValue: (key: string, val: any) => void;
  setActiveTemplate: (id: string) => void;
  setEasing: (easing: EasingSpec) => void;
  resetValues: () => void;
  resetCamera: (trackId?: string, keepCustomOn?: boolean) => void;

  // ---- track actions ----
  setActiveTrack: (id: string) => void;
  addTrack: (templateId?: string) => void;
  addHeadingTrack: (text?: string) => void;
  addAdjustmentTrack: (name?: string) => void;
  duplicateTrack: (id: string) => void;
  splitTrackAtFrame: (id: string, splitFrame: number) => void;
  addSideBySideTrack: (sourceId: string, templateId?: string) => void;
  removeTrack: (id: string) => void;
  reorderTracks: (from: number, to: number) => void;
  renameTrack: (id: string, name: string) => void;
  toggleTrackVisible: (id: string) => void;
  // Patch any non-motion field of a track (window, blend, opacity, transform…).
  patchTrack: (id: string, patch: Partial<MotionTrack>) => void;
  setTrackBlend: (id: string, blend: BlendMode) => void;
  toggleTrackAsset: (id: string, assetId: string) => void;
  setFrame: (frame: number) => void;
  setPlaying: (p: boolean) => void;
  setFps: (fps: number) => void;
  setAspect: (aspect: string) => void;
  setCustomDims: (w: number, h: number) => void;
  setDuration: (d: number) => void;
  toggleSafeArea: () => void;
  setBackground: (patch: Partial<BackgroundSettings>) => void;
  setLogo: (patch: Partial<LogoSettings>) => void;
  setAudioUrl: (url: string | null) => void;
  setCaptions: (patch: Partial<CaptionStyle>) => void;

  addAssets: (items: AssetInput[]) => void;
  replaceAssetAt: (index: number, item: AssetInput) => void;
  removeAsset: (id: string) => void;
  toggleAsset: (id: string) => void;
  reorderAssets: (from: number, to: number) => void;
  clearAssets: () => void;
  setAssetCrop: (id: string, crop: CropFocus) => void;
  setAllAssetCrops: (crop: CropFocus) => void;
  setCardShape: (shape: string) => void;
  setVideoEnd: (mode: 'loop' | 'hold') => void;

  // persistence (see lib/scenePersist)
  hydrate: (partial: Partial<SceneState>) => void;   // apply a loaded scene
  resetScene: () => void;                            // back to the app defaults (demo scene)
  blankScene: () => void;                            // back to defaults with NO layers (new project)
  rehydrateUploads: () => Promise<void>;             // rebuild upload urls from IndexedDB

  loadCustomPresets: () => void;
  saveCustomPreset: (name: string) => void;
  applyCustomPreset: (id: string) => void;
  deleteCustomPreset: (id: string) => void;

  loadFavorites: () => void;
  toggleFavorite: (templateId: string) => void;

  addEffect: (effectId: string, values: Record<string, any>) => void;
  removeEffect: (instanceId: string) => void;
  toggleEffect: (instanceId: string) => void;
  reorderEffects: (from: number, to: number) => void;
  setEffectValue: (instanceId: string, key: string, val: any) => void;

  // Keyframing & Timeline Modes
  autoKeyframe: boolean;
  setAutoKeyframe: (enabled: boolean) => void;
  timelineMode: 'fullwidth' | 'compact';
  setTimelineMode: (mode: 'fullwidth' | 'compact') => void;
  selectedKeyframe: { trackId: string; property: string; keyframeId: string } | null;
  setSelectedKeyframe: (kf: { trackId: string; property: string; keyframeId: string } | null) => void;
  keyframeClipboard: KeyframeClipboard | null;
  keyframeNotification: string | null;
  setKeyframeNotification: (msg: string | null) => void;
  copySelectedKeyframe: () => boolean;
  pasteKeyframe: (targetFrame?: number, targetTrackId?: string, targetProperty?: string) => boolean;
  duplicateSelectedKeyframe: (frameOffset?: number) => boolean;
  cutSelectedKeyframe: () => boolean;
  deleteSelectedKeyframe: () => boolean;
  expandedTrackIds: string[];
  toggleTrackExpanded: (trackId: string) => void;
  addKeyframe: (trackId: string, property: string, frame: number, value: any, easing?: KeyframeEasing) => void;
  removeKeyframe: (trackId: string, property: string, keyframeId: string) => void;
  moveKeyframe: (trackId: string, property: string, keyframeId: string, newFrame: number) => void;
  setKeyframeEasing: (trackId: string, property: string, keyframeId: string, easing: KeyframeEasing) => void;
  setKeyframeValue: (trackId: string, property: string, keyframeId: string, value: any) => void;
  togglePropertyKeyframing: (trackId: string, property: string, currentValue?: any) => void;
  jumpToKeyframe: (direction: 'prev' | 'next') => void;

  get totalFrames(): number;
}

// simple id generator (no Date.now/Math.random constraints in app runtime, but keep it counter-based for determinism)
let _idc = 0;
const nid = (prefix: string) => `${prefix}_${++_idc}`;

// After restoring persisted assets, advance the counter past any restored ids so
// freshly-generated ids can never collide with rehydrated ones.
function seedIdCounter(assets: { id: string }[]) {
  for (const a of assets) {
    const m = /_(\d+)$/.exec(a.id);
    if (m) _idc = Math.max(_idc, Number(m[1]));
  }
}

// ---------- track helpers ----------

// A fresh track spans the whole clip, inherits the template's own defaults and
// easing curve, and draws every asset — so adding one immediately shows real
// motion over the existing stack.
export function makeTrack(templateId: string, name: string, patch: Partial<MotionTrack> = {}): MotionTrack {
  return {
    id: nid('track'),
    name,
    kind: 'media',
    templateId,
    values: defaultsFor(templateId),
    easing: easingFor(templateId),
    assetIds: [],
    visible: true,
    opacity: 1,
    blend: 'normal',
    inFrame: 0,
    outFrame: TRACK_END,
    offset: 0,
    timeScale: 1,
    fade: 0,
    transform: { ...DEFAULT_TRACK_TRANSFORM },
    ...patch,
  };
}

export function makeTextTrack(name = 'Heading', patch: Partial<MotionTrack> = {}): MotionTrack {
  return {
    id: nid('track'),
    name,
    kind: 'text',
    templateId: '',
    values: {},
    easing: easingFor(''),
    assetIds: [],
    visible: true,
    opacity: 1,
    blend: 'normal',
    inFrame: 0,
    outFrame: TRACK_END,
    offset: 0,
    timeScale: 1,
    fade: 0,
    transform: { ...DEFAULT_TRACK_TRANSFORM },
    text: 'Heading',
    fontSize: 48,
    lineHeight: 120,
    color: '#ffffff',
    font: 'Inter',
    style: 'Bold',
    align: 'center',
    kinetic: { ...DEFAULT_KINETIC_SETTINGS },
    ...patch,
  };
}

// The ONE place the legacy top-level motion fields are derived. Every action
// that touches `tracks` or `activeTrackId` returns through here, which is what
// guarantees `values`/`easing`/`activeTemplateId` always describe the active
// track — the invariant 3D/web/board/persist depend on.
function projectActive(tracks: MotionTrack[], activeTrackId: string) {
  const active = tracks.find((t) => t.id === activeTrackId) ?? tracks[0];
  // A scene with NO layers is a real state: a new project starts blank so the
  // first template is chosen rather than inherited. Nothing downstream needs a
  // stand-in track — the renderer's forEach over an empty list draws just the
  // background, getTemplate('') falls back on its own, and setActiveTemplate
  // turns the first pick into the first layer.
  if (!active) {
    return { tracks, activeTrackId: '', activeTemplateId: '', values: {}, easing: easingFor('') };
  }
  // When active is a text track (Heading layer), resolve activeTemplateId,
  // values, and easing from the underlying motion track so templates,
  // presets, and canvas controls accurately reflect the motion template.
  const motionTrack = (active.kind !== 'text' ? active : tracks.find((t) => t.kind !== 'text')) ?? active;
  return {
    tracks,
    activeTrackId: active.id,
    activeTemplateId: motionTrack.templateId || 'carousel',
    values: motionTrack.values || {},
    easing: motionTrack.easing || easingFor(motionTrack.templateId || 'carousel'),
  };
}

// Apply a patch to one track and re-project. `patch` may replace values/easing/
// templateId, which is how setValue & friends reach the active track.
function withTrack(
  s: Pick<SceneState, 'tracks' | 'activeTrackId'>,
  id: string,
  patch: Partial<MotionTrack>,
) {
  const tracks = s.tracks.map((t) => (t.id === id ? { ...t, ...patch } : t));
  return projectActive(tracks, s.activeTrackId);
}

const INITIAL_TEMPLATE = 'carousel';
const initDims = dimsFor('3:4');

/**
 * The scene a fresh project starts from. Factored out (rather than inlined into
 * create()) because "new project" has to restore exactly this — one definition,
 * so the app's defaults and a new project's defaults can never disagree.
 *
 * Deliberately excludes `customPresets` and `favoriteTemplateIds`: saved presets
 * and hearted templates are a user-wide library, not per-project, so creating a
 * project must not wipe them.
 */
/**
 * What an explicitly CREATED project starts from: the same canvas, assets and
 * clock as `initialSceneState`, with no layers at all.
 *
 * A new project used to open on the app's default template (`carousel`, which
 * the UI calls "Runway") with the demo set already animating — so every new
 * project was a copy of the last one and the list read as two of the same thing.
 * Blank means the first template pick is the user's.
 *
 * First run still gets the demo scene: the store's own defaults are what boots,
 * and a first-time visitor with an empty stage would have nothing to look at.
 */
let rehydrateEpoch = 0;

function revokeSceneBlobUrls(s: Pick<SceneState, 'assets' | 'background' | 'logo' | 'audioUrl'>): void {
  for (const a of s.assets) {
    if (a.url?.startsWith('blob:')) {
      try { URL.revokeObjectURL(a.url); } catch {}
    }
  }
  if (s.background.imageUrl?.startsWith('blob:')) {
    try { URL.revokeObjectURL(s.background.imageUrl); } catch {}
  }
  if (s.logo.url?.startsWith('blob:')) {
    try { URL.revokeObjectURL(s.logo.url); } catch {}
  }
  if (s.audioUrl?.startsWith('blob:')) {
    try { URL.revokeObjectURL(s.audioUrl); } catch {}
  }
}

export function blankSceneState() {
  return { ...initialSceneState(), ...projectActive([], '') };
}

function initialSceneState() {
  const tracks = [makeTrack(INITIAL_TEMPLATE, 'Layer 1')];
  return {
    ...projectActive(tracks, tracks[0].id),

    frame: 0,
    fps: 30,
    duration: 8,
    playing: true, // autoplay loop by default

    aspect: '3:4',
    width: initDims.width,
    height: initDims.height,
    customW: initDims.width,
    customH: initDims.height,
    safeArea: false,
    safeZoneMode: 'social' as const,
    studioLighting: 'softbox' as const,
    background: {
      source: 'color' as BackgroundSettings['source'],
      color: '#FFFFFF',
      alpha: 100,
      gradient: false,
      color2: '#FFFFFF',
      gradientSpec: createGradientSpec('#FFFFFF', '#FFFFFF'),
      imageUrl: null,
      imageFit: 'fit' as BackgroundSettings['imageFit'],
      blur: 28,
    },
    logo: { url: null, position: 'br' as const, size: 96 },
    audioUrl: null,
    captions: { ...DEFAULT_CAPTIONS },

    // start plain and empty so assets panel and cards use clean slot placeholders
    assets: [],
    cardShape: 'auto',
    videoEnd: 'loop' as const,
    effects: [],
    selectedCardId: null,
    hoveredCardId: null,

    autoKeyframe: false,
    timelineMode: 'compact' as const,
    selectedKeyframe: null,
    expandedTrackIds: [],
  };
}

export const useSceneStore = create<SceneState>((set, get) => ({
  ...initialSceneState(),
  customPresets: [],
  favoriteTemplateIds: [],

  setSelectedCardId: (id) => set({ selectedCardId: id }),
  setHoveredCardId: (id) => set({ hoveredCardId: id }),
  updateAssetSettings: (id, patch) =>
    set((s) => {
      const idx = s.assets.findIndex((a) => a.id === id);
      if (idx !== -1) {
        return {
          assets: s.assets.map((a, i) => (i === idx ? { ...a, ...patch } : a)),
        };
      }
      const match = id.match(/^slot_(?:.*_)?(\d+)$/);
      if (match) {
        const slotIdx = parseInt(match[1], 10);
        const next = s.assets.slice();
        while (next.length <= slotIdx) {
          const i = next.length;
          next.push({
            id: nid('asset'),
            name: `Card ${i + 1}`,
            url: '',
            kind: 'image',
            visible: true,
            origin: 'remote',
          });
        }
        next[slotIdx] = { ...next[slotIdx], ...patch };
        return {
          assets: next,
          selectedCardId: next[slotIdx].id,
        };
      }
      return s;
    }),

  setValue: (key, val) =>
    set((s) => {
      const active = s.tracks.find((t) => t.id === s.activeTrackId);
      const targetTrack = (active && active.kind !== 'text')
        ? active
        : s.tracks.find((t) => t.kind !== 'text');
      if (!targetTrack) return s;
      const propKey = `values.${key}`;
      let keyframes = targetTrack.keyframes;
      if (s.autoKeyframe || (keyframes && keyframes[propKey] && keyframes[propKey].length > 0)) {
        const channel = keyframes?.[propKey] ?? [];
        const updated = addOrUpdateKeyframe(channel, s.frame, val, 'easeInOut');
        keyframes = { ...(keyframes ?? {}), [propKey]: updated };
      }
      return withTrack(s, targetTrack.id, {
        values: { ...(targetTrack.values || {}), [key]: val },
        ...(keyframes ? { keyframes } : {}),
      });
    }),

  // full reset on template switch: wipe bag, refill from declared defaults,
  // and seed the track easing from the template's default curve. Only the
  // ACTIVE track switches — the other layers keep their own motion.
  setActiveTemplate: (id) =>
    set((s) => {
      const group = templates[id]?.meta.group;
      const isStickerPreset = id.startsWith('stickers-');
      const isPosterPreset = id.startsWith('poster-');
      const isSpinnerPreset = group === 'Spinner';
      const posterDuration = id === 'poster-04' || id === 'poster-05' ? 13
        : id === 'poster-06' ? 22 : 21;
      const stickerDuration = id === 'stickers-01' ? 36 : id === 'stickers-02' ? 5 : 13;
      // The reference authors a Duration per spinner preset, and what that
      // really pins is the SECONDS PER CARD: its belt advances one slot per
      // step, so the cadence is duration/count and the same 18s clip is a third
      // slower on a 6-card belt than on a 9-card one. These are its authored
      // numbers — 2s per card everywhere except the Hinge subfamily, which runs
      // 1.33s (1s at count 12, 1.25s on Hinge 05).
      const spinnerDuration = id === 'spinner-06' ? 80
        : id === 'spinner-03' || id === 'spinner-05' ? 64
          : id === 'spinner-04' ? 36
            : id === 'fan-01' ? 24
              : id === 'fan-03' ? 18
                : id === 'hinge-05' ? 15
                  // Hinge 01-04 at count 9/12, and Spinner 01/02 + Fan 02 at count 6.
                  : 12;
      // Flicker/Pulse 03-12 (`flicker-r01..r10`) each bake a cards/sec `speed`
      // computed from the reference's own clip length (see templates/flicker.ts
      // refFlicker). That rate only lands on the intended lap count when the
      // scene duration matches the length it was measured at — left at
      // whatever duration the previous template used, most of them drift off
      // their authored cadence, and the short ones (3-4s) can end up repeating
      // extra laps in a still-short clip and read as "too fast". Pin it, same
      // as Spinner/Sticker/Poster do above.
      const isPulseRefPreset = id.startsWith('flicker-r');
      const pulseDuration = id === 'flicker-r02' ? 4 : id === 'flicker-r10' ? 3
        : (id === 'flicker-r06' || id === 'flicker-r07' || id === 'flicker-r08' || id === 'flicker-r09') ? 8
          : 6; // flicker-r01, r03, r04, r05
      // Flip advances one card every `stepTime` seconds, but `loopCycles` snaps
      // the clip to a whole number of passes through the pool — so the authored
      // 2s step only survives when the clip is a multiple of count * stepTime.
      // At the app's default 8s, all six presets would silently run their step
      // in 1.33s instead. The reference's own clip is 12s for exactly this
      // reason (6 cards x 2s), so pin it, as Pulse above does.
      const isFlipPreset = group === 'Flip';
      // Orbit 3D's ported presets, same story as Spinner's: the reference
      // authors a Duration per preset and what it pins is the SECONDS PER CARD,
      // because its ring advances one slot per step. Left at whatever duration
      // the previous template used, every one of them reads at the wrong
      // cadence — and the ones that step (a curve plus a Hold) stop landing on
      // their own beat, which is the whole character of the Carousel and
      // Lightroom subfamilies. Its own numbers, off its preset table:
      const ORBIT_3D_DURATION: Record<string, number> = {
        'orbit-3d-04': 20, 'orbit-3d-05': 20, 'orbit-3d-06': 18, 'orbit-3d-07': 36,
        'orbit-3d-08': 36, 'orbit-3d-09': 36,
        'orbit-3d-10': 20, 'orbit-3d-11': 20, 'orbit-3d-12': 11.25, 'orbit-3d-13': 25,
        'orbit-3d-14': 7.5,
        'orbit-3d-15': 20, 'orbit-3d-16': 20, 'orbit-3d-17': 20, 'orbit-3d-18': 30,
        'orbit-3d-19': 18, 'orbit-3d-20': 18, 'orbit-3d-21': 36, 'orbit-3d-22': 36,
        'orbit-3d-23': 20, 'orbit-3d-24': 10, 'orbit-3d-25': 10, 'orbit-3d-26': 10,
        'orbit-3d-27': 12,
      };
      // Its artboard is per preset too — square for five of the six Pure
      // presets, 4:5 for the rest — and the ring is framed against the frame's
      // half-HEIGHT, so the canvas ratio decides how much of the ring the
      // sides show. Only the ported presets pin it; orbit-3d-01..03 are ours
      // and leave the user's canvas alone.
      const ORBIT_3D_SQUARE = new Set(['orbit-3d-04', 'orbit-3d-05', 'orbit-3d-07', 'orbit-3d-08', 'orbit-3d-09']);
      const orbitDuration = ORBIT_3D_DURATION[id];
      const isOrbit3dPreset = orbitDuration !== undefined;
      // The Arc is the reference's other ported engine (its Wheel category, our
      // Ferris group): a row of cards on the rim of a very large wheel. Its
      // Pause and Stagger are authored in SECONDS against a specific clip
      // length, so the clip is what has to be pinned — at another duration the
      // pause eats a different share of each step and Arc 01's settle turns
      // into a drift.
      const ARC_DURATION: Record<string, number> = {
        'arc-01': 4.2, 'arc-02': 13.5, 'arc-03': 13.5,
      };
      const arcDuration = ARC_DURATION[id];
      const isArcPreset = arcDuration !== undefined;
      // The reference's Wheel, same reasoning again: its ring advances one slot
      // per step, so what its Duration pins is the seconds per card. Its own
      // artboard for the family is 1:1 (the family default, which none of the
      // five presets overrides).
      const WHEEL_R_DURATION: Record<string, number> = {
        'wheel-r01': 20, 'wheel-r02': 12, 'wheel-r03': 12, 'wheel-r04': 10, 'wheel-r05': 12,
      };
      // Revolve and Proximity, the reference's Spin and Proximity families.
      // Both author their cadence as a CLIP LENGTH: Revolve turns 180 degrees
      // every duration/count seconds, and Proximity walks its whole path once
      // per duration. Left at whatever the previous template used, Revolve's
      // step lands on the wrong beat and Proximity laps its tour at the wrong
      // speed — the same reason Pulse and Flip are pinned above.
      const REF_2D_DURATION: Record<string, number> = {
        'revolve-01': 8, 'revolve-02': 7, 'revolve-03': 12, 'revolve-04': 10,
        'field-prox-01': 14.3, 'field-prox-02': 12, 'field-prox-03': 16,
        'field-prox-04': 15, 'field-prox-05': 14,
        'magazine-01': 10, 'magazine-02': 12, 'magazine-03': 10, 'magazine-04': 10,
        'magazine-05': 10, 'magazine-06': 10, 'magazine-07': 8, 'magazine-08': 10, 'magazine-09': 10,
      };
      const ref2dDuration = REF_2D_DURATION[id];
      const isRef2dPreset = ref2dDuration !== undefined;
      const wheelRefDuration = WHEEL_R_DURATION[id];
      const isWheelRefPreset = wheelRefDuration !== undefined;
      // The reference's Globe: its continuous presets run one CYCLE per
      // its own Duration, so the clip is duration * cycles; the stepped ones
      // author the clip outright. Same reasoning as Pulse and Flip above.
      const GLOBE_R_DURATION: Record<string, number> = {
        'globe-r01': 7, 'globe-r02': 6, 'globe-r03': 15, 'globe-r04': 10,
        'globe-r05': 10, 'globe-r06': 15, 'globe-r07': 15, 'globe-r08': 10,
        'globe-r09': 10, 'globe-r10': 9, 'globe-r11': 15, 'globe-r12': 15,
        'globe-r13': 15, 'globe-r14': 15, 'globe-r15': 12, 'globe-r16': 10,
      };
      const globeRefDuration = GLOBE_R_DURATION[id];
      const isGlobeRefPreset = globeRefDuration !== undefined;
      // The reference's one 3D scene, three of its branches. Coil and
      // Carousel 3D run its continuous model, so their clip is
      // duration * cycles; the Ring steps per CARD, so its Duration is what
      // fixes the seconds per slot. Same reasoning as Spinner and Orbit 3D.
      const REF_3D_DURATION: Record<string, number> = {
        'ring-r01': 12.8, 'ring-r02': 16, 'ring-r03': 12.8, 'ring-r04': 15, 'ring-r05': 15,
        'ring-r06': 12.8, 'ring-r07': 12.8, 'ring-r08': 12.8, 'ring-r09': 12.8, 'ring-r10': 16,
        'ring-r11': 12.8, 'ring-r12': 20, 'ring-r13': 12.8, 'ring-r14': 12.8, 'ring-r15': 20,
        'coil-01': 10, 'coil-02': 10, 'coil-03': 10, 'coil-04': 15, 'coil-05': 12,
        'coil-06': 12, 'coil-07': 20, 'coil-08': 15, 'coil-09': 24,
        'carousel3d-01': 8, 'carousel3d-02': 9,
        'carousel3d-03': 8, 'carousel3d-04': 12, 'carousel3d-05': 20,
        'deck-r01': 7, 'deck-r02': 7, 'deck-r03': 7, 'deck-r04': 7, 'deck-r05': 10,
        'deck-r06': 7, 'deck-r07': 7, 'deck-r08': 7, 'deck-r09': 10, 'deck-r10': 10,
        'deck-r11': 10, 'deck-r12': 10,
      };
      const ref3dDuration = REF_3D_DURATION[id];
      const isRef3dPreset = ref3dDuration !== undefined;
      const runwayRefDuration = carouselReferenceDurations[id];
      const isRunwayRefPreset = runwayRefDuration !== undefined;
      const referenceAspect = (isSpinnerPreset || isStickerPreset || isPosterPreset || isArcPreset) ? '4:5'
        : isOrbit3dPreset ? (ORBIT_3D_SQUARE.has(id) ? '1:1' : '4:5')
          : isWheelRefPreset ? '1:1'
            : isRunwayRefPreset || isRef2dPreset || isGlobeRefPreset || isRef3dPreset ? '3:4'
              : null;
      const referenceCanvas = referenceAspect ? dimsFor(referenceAspect) : null;
      // Find the motion track to receive the new template.
      // Text tracks (kind === 'text') render heading overlays and cannot host motion templates.
      // If the current active track is a text track, route the template to the first motion track
      // (or create a motion track if none exist yet).
      const activeTrack = s.tracks.find((t) => t.id === s.activeTrackId);
      const targetMotionTrack = (activeTrack && activeTrack.kind !== 'text')
        ? activeTrack
        : s.tracks.find((t) => t.kind !== 'text');

      let nextTracks: MotionTrack[];
      let nextActiveId: string;

      if (!targetMotionTrack) {
        const first = makeTrack(id, `Layer ${s.tracks.length + 1}`);
        nextTracks = [...s.tracks, first];
        nextActiveId = first.id;
      } else {
        nextTracks = s.tracks.map((t) =>
          t.id === targetMotionTrack.id
            ? { ...t, templateId: id, values: defaultsFor(id), easing: easingFor(id) }
            : t
        );
        nextActiveId = targetMotionTrack.id;
      }

      const layers = projectActive(nextTracks, nextActiveId);
      return {
        ...layers,
        // These reconstructed families have an intrinsic source ratio, just as
        // their reference presets do. Users can still change it afterwards.
        // Spinner takes 'auto' rather than one ratio for the whole family: the
        // reference authors the card shape PER PRESET — square for Spinner 01-05
        // and every Hinge, 4:3 for Spinner 06, 4:5 for all three Fans — and
        // 'auto' is what defers to each template's own declared cardAspect.
        // Pinning the family to 4:3 made every square preset a wide slab.
        // Orbit 3D takes 'auto' for the same reason Spinner does: the reference
        // authors the card shape per preset (square for most, 4:5 for the
        // Lightroom drums, 9:16 for Bloom 05), and 'auto' is what defers to each
        // template's own declared cardAspect. Any fixed shape here overrides it
        // and every preset comes out the same proportion.
        cardShape: group === 'Spinner' || isOrbit3dPreset || isArcPreset || isWheelRefPreset ? 'auto' : isStickerPreset ? '1:1' : isPosterPreset ? '4:5' : s.cardShape,
        duration: isSpinnerPreset ? spinnerDuration : isStickerPreset ? stickerDuration : isPosterPreset ? posterDuration
          : isPulseRefPreset ? pulseDuration : isFlipPreset ? 12 : isOrbit3dPreset ? orbitDuration
            : isArcPreset ? arcDuration : isWheelRefPreset ? wheelRefDuration
              : isRunwayRefPreset ? runwayRefDuration
                : isRef2dPreset ? ref2dDuration : isGlobeRefPreset ? globeRefDuration
                  : isRef3dPreset ? ref3dDuration : s.duration,
        ...((isSpinnerPreset || isStickerPreset || isPosterPreset) && !s.background.userSet ? {
          background: { ...s.background, source: 'color' as BackgroundSettings['source'], color: '#FFFFFF', gradient: false },
        } : {}),
        ...(referenceCanvas && referenceAspect ? { aspect: referenceAspect, ...referenceCanvas } : {}),
        frame: 0,
      };
    }),

  setEasing: (easing) =>
    set((s) => {
      const activeTrack = s.tracks.find((t) => t.id === s.activeTrackId);
      const targetTrack = (activeTrack && activeTrack.kind !== 'text')
        ? activeTrack
        : s.tracks.find((t) => t.kind !== 'text');
      if (!targetTrack) return s;
      return withTrack(s, targetTrack.id, { easing });
    }),

  // "Reset all values": restore the active track template's declared defaults + easing.
  resetValues: () =>
    set((s) => {
      const activeTrack = s.tracks.find((t) => t.id === s.activeTrackId);
      const targetTrack = (activeTrack && activeTrack.kind !== 'text')
        ? activeTrack
        : s.tracks.find((t) => t.kind !== 'text');
      if (!targetTrack) return s;
      return withTrack(s, targetTrack.id, {
        values: defaultsFor(targetTrack.templateId),
        easing: easingFor(targetTrack.templateId),
      });
    }),

  // "Reset Camera": restore all 3D camera and depth parameters to their default values.
  resetCamera: (trackId?: string, keepCustomOn: boolean = true) =>
    set((s) => {
      const activeTrack = s.tracks.find((t) => t.id === s.activeTrackId);
      const targetMotionTrack = (activeTrack && activeTrack.kind !== 'text')
        ? activeTrack
        : s.tracks.find((t) => t.kind !== 'text');
      const targetId = trackId ?? (targetMotionTrack?.id ?? s.activeTrackId);
      const trk = s.tracks.find((t) => t.id === targetId);
      if (!trk) return s;
      const cameraDefaults: Record<string, any> = {
        cameraCustom: keepCustomOn ? (trk.values?.cameraCustom ?? 'on') : 'off',
        viewPreset: 'custom',
        fov: 50,
        dollyX: 0,
        dollyY: 0,
        dollyZ: 0,
        cameraTilt: 0,
        cameraPan: 0,
        cameraRoll: 0,
        trackCard: 'off',
        cameraShake: 0,
        shakeSpeed: 1,
        enableDoF: 'off',
        pickFocus: 'off',
        focusDist: 1100,
        focusBlur: 45,
        aperture: 35,
        camFov: undefined,
        camPan: undefined,
        camTilt: undefined,
        camRoll: undefined,
      };
      return withTrack(s, targetId, {
        values: { ...trk.values, ...cameraDefaults },
      });
    }),

  // ---- track actions ----
  setActiveTrack: (id) => set((s) => projectActive(s.tracks, id)),

  // New layers start on a template that contrasts with what's already stacked,
  // so the very first "add layer" reads as two distinct animations rather than
  // one doubled up. Both ids must be REAL registry ids — getTemplate falls back
  // to carousel silently, so a typo here would look like a duplicated layer.
  addTrack: (templateId) =>
    set((s) => {
      const id = templateId ?? (s.activeTemplateId === 'parallax-01' ? 'carousel' : 'parallax-01');
      const track = makeTrack(id, `Layer ${s.tracks.length + 1}`);
      return projectActive([...s.tracks, track], track.id);
    }),

  addHeadingTrack: (text?: string) =>
    set((s) => {
      const existingTextTracks = s.tracks.filter((t) => t.kind === 'text');
      const count = existingTextTracks.length;
      const defaultName = count === 0 ? 'Heading' : `Heading ${count + 1}`;
      const defaultText = text ?? (count === 0 ? 'Heading' : count === 1 ? 'Subheading' : `Heading ${count + 1}`);
      const yOffset = count === 0 ? 0 : count === 1 ? 64 : (count % 2 === 0 ? -1 : 1) * (Math.floor(count / 2) + 1) * 60;
      const track = makeTextTrack(defaultName, {
        text: defaultText,
        fontSize: count === 0 ? 48 : 32,
        transform: {
          ...DEFAULT_TRACK_TRANSFORM,
          y: yOffset,
        },
      });
      return projectActive([...s.tracks, track], track.id);
    }),

  addAdjustmentTrack: (name) =>
    set((s) => {
      const n = s.tracks.filter((t) => t.kind === 'adjustment').length + 1;
      const track = makeAdjustmentTrack(name ?? `Adjustment ${n}`, {
        outFrame: Math.max(1, Math.round(s.duration * s.fps)),
      });
      return projectActive([...s.tracks, track], track.id);
    }),

  // Duplicate + slip half a window: the copy reads as an echo of the original
  // instead of hiding exactly behind it.
  duplicateTrack: (id) =>
    set((s) => {
      const i = s.tracks.findIndex((t) => t.id === id);
      if (i < 0) return {};
      const src = s.tracks[i];
      const copy: MotionTrack = {
        ...src,
        id: nid('track'),
        name: `${src.name} copy`,
        values: { ...src.values },
        assetIds: [...src.assetIds],
        transform: { ...src.transform },
        offset: (src.offset + 50) % 100,
      };
      const tracks = s.tracks.slice();
      tracks.splice(i + 1, 0, copy);
      return projectActive(tracks, copy.id);
    }),

  splitTrackAtFrame: (id, splitFrame) =>
    set((s) => {
      const i = s.tracks.findIndex((t) => t.id === id);
      if (i < 0) return {};
      const src = s.tracks[i];
      const totalFrames = Math.max(1, Math.round(s.duration * s.fps));
      const f = Math.max(1, Math.min(totalFrames - 1, Math.round(splitFrame)));
      if (f <= src.inFrame || f >= src.outFrame) return {};

      const left: MotionTrack = {
        ...src,
        outFrame: f,
      };
      const right: MotionTrack = {
        ...src,
        id: nid('track'),
        name: `${src.name} (2)`,
        values: { ...src.values },
        assetIds: [...src.assetIds],
        transform: { ...src.transform },
        inFrame: f,
      };
      const tracks = s.tracks.slice();
      tracks.splice(i, 1, left, right);
      return projectActive(tracks, right.id);
    }),

  addSideBySideTrack: (sourceId, templateId) =>
    set((s) => {
      const i = s.tracks.findIndex((t) => t.id === sourceId);
      if (i < 0) return {};
      const src = s.tracks[i];
      if (src.kind === 'text' || src.kind === 'adjustment') return {};
      const totalFrames = Math.max(1, Math.round(s.duration * s.fps));
      const inF = Math.max(0, Math.min(totalFrames - 1, Math.round(src.inFrame)));
      const outF = Math.max(inF + 1, Math.min(totalFrames, Math.round(src.outFrame)));
      const laneId = src.laneId || src.id;

      let leftOut = outF;
      let rightIn = outF;
      let rightOut = totalFrames;
      if (outF >= totalFrames - 2) {
        const mid = Math.max(inF + 2, Math.min(outF - 2, Math.floor((inF + outF) / 2)));
        if (mid <= inF || mid >= outF) return {};
        leftOut = mid;
        rightIn = mid;
        rightOut = outF;
      }

      const nextTplId = templateId ?? (src.templateId === 'ring-01' ? 'carousel-01' : 'ring-01');
      const nextId = nid('track');
      const right: MotionTrack = {
        id: nextId,
        name: `${src.name} → Next`,
        kind: src.kind,
        templateId: nextTplId,
        values: { ...defaultsFor(nextTplId) },
        easing: easingFor(nextTplId),
        assetIds: [...src.assetIds],
        visible: true,
        opacity: src.opacity,
        blend: src.blend,
        inFrame: rightIn,
        outFrame: rightOut === totalFrames && src.outFrame === TRACK_END ? TRACK_END : rightOut,
        offset: 0,
        timeScale: 1,
        fade: 0,
        laneId,
        transform: { ...src.transform },
        dynamics: src.dynamics ? { ...src.dynamics } : undefined,
      };
      const left: MotionTrack = {
        ...src,
        laneId,
        outFrame: leftOut,
        morphTo: {
          targetTrackId: nextId,
          ...DEFAULT_MORPH_SPEC,
          durationFrames: Math.min(24, Math.max(4, Math.floor((leftOut - inF) / 2))),
        },
      };
      const tracks = s.tracks.slice();
      tracks.splice(i, 1, left, right);
      return projectActive(tracks, nextId);
    }),

  // The last track is never removed — the scene would have nothing to animate
  // and every panel reads through the active track.
  removeTrack: (id) =>
    set((s) => {
      if (s.tracks.length <= 1) return {};
      const tracks = s.tracks
        .filter((t) => t.id !== id)
        .map((t) => (t.morphTo?.targetTrackId === id ? { ...t, morphTo: undefined } : t));
      const nextActive = s.activeTrackId === id ? tracks[tracks.length - 1].id : s.activeTrackId;
      return projectActive(tracks, nextActive);
    }),

  // Array order IS stacking order: later = drawn on top.
  reorderTracks: (from, to) =>
    set((s) => {
      if (from === to || from < 0 || from >= s.tracks.length) return {};
      const tracks = s.tracks.slice();
      const [moved] = tracks.splice(from, 1);
      tracks.splice(Math.max(0, Math.min(tracks.length, to)), 0, moved);
      return projectActive(tracks, s.activeTrackId);
    }),

  renameTrack: (id, name) => set((s) => withTrack(s, id, { name })),

  toggleTrackVisible: (id) =>
    set((s) => {
      const t = s.tracks.find((x) => x.id === id);
      return t ? withTrack(s, id, { visible: !t.visible }) : {};
    }),

  patchTrack: (id, patch) =>
    set((s) => {
      const track = s.tracks.find((t) => t.id === id);
      if (!track) return s;
      let keyframes = track.keyframes;
      if (s.autoKeyframe) {
        let updatedKf = false;
        const nextKf = { ...(keyframes ?? {}) };
        if (patch.opacity !== undefined) {
          nextKf['opacity'] = addOrUpdateKeyframe(nextKf['opacity'] ?? [], s.frame, patch.opacity, 'easeInOut');
          updatedKf = true;
        }
        if (patch.fontSize !== undefined) {
          nextKf['fontSize'] = addOrUpdateKeyframe(nextKf['fontSize'] ?? [], s.frame, patch.fontSize, 'easeInOut');
          updatedKf = true;
        }
        if (patch.color !== undefined) {
          nextKf['color'] = addOrUpdateKeyframe<any>(nextKf['color'] ?? [], s.frame, patch.color, 'easeInOut');
          updatedKf = true;
        }
        if (patch.transform) {
          if (patch.transform.x !== undefined) {
            nextKf['transform.x'] = addOrUpdateKeyframe(nextKf['transform.x'] ?? [], s.frame, patch.transform.x, 'easeInOut');
            updatedKf = true;
          }
          if (patch.transform.y !== undefined) {
            nextKf['transform.y'] = addOrUpdateKeyframe(nextKf['transform.y'] ?? [], s.frame, patch.transform.y, 'easeInOut');
            updatedKf = true;
          }
          if (patch.transform.scale !== undefined) {
            nextKf['transform.scale'] = addOrUpdateKeyframe(nextKf['transform.scale'] ?? [], s.frame, patch.transform.scale, 'easeInOut');
            updatedKf = true;
          }
          if (patch.transform.rotation !== undefined) {
            nextKf['transform.rotation'] = addOrUpdateKeyframe(nextKf['transform.rotation'] ?? [], s.frame, patch.transform.rotation, 'easeInOut');
            updatedKf = true;
          }
        }
        if (updatedKf) {
          keyframes = nextKf;
        }
      }
      return withTrack(s, id, { ...patch, ...(keyframes ? { keyframes } : {}) });
    }),

  setTrackBlend: (id, blend) => set((s) => withTrack(s, id, { blend })),

  // Toggle one asset in/out of a track's slice. Turning the last one off means
  // "all assets" again (assetIds: []), which is what the empty list encodes.
  toggleTrackAsset: (id, assetId) =>
    set((s) => {
      const t = s.tracks.find((x) => x.id === id);
      if (!t) return {};
      // An empty list means "all" — materialize it before removing one, or the
      // first click would read as adding to nothing.
      const current = t.assetIds.length > 0
        ? t.assetIds
        : s.assets.filter((asset) => asset.origin !== 'demo').map((asset) => asset.id);
      const next = current.includes(assetId)
        ? current.filter((x) => x !== assetId)
        : [...current, assetId];
      return withTrack(s, id, { assetIds: next.length === 0 ? [] : next });
    }),

  setFrame: (frame) => set((s) => ({
    frame: Number.isFinite(frame) ? Math.max(0, Math.round(frame)) : s.frame,
  })),
  setPlaying: (p) => set(() => ({ playing: Boolean(p) })),

  setFps: (fps) => set((s) => {
    const raw = Number(fps);
    const nextFps = Math.max(1, Math.min(120, Math.round(Number.isFinite(raw) ? raw : s.fps)));
    const currentTime = s.frame / Math.max(1, s.fps);
    const maxFrame = Math.max(0, Math.round(s.duration * nextFps) - 1);
    return {
      fps: nextFps,
      frame: Math.min(maxFrame, Math.max(0, Math.round(currentTime * nextFps))),
    };
  }),
  setAspect: (aspect) =>
    set(() => ({ aspect, ...dimsFor(aspect) })),
  // Custom canvas: preview stays normalized to BASE on the longest edge so
  // template layout keeps its proportions; the exact pixels apply at export.
  setCustomDims: (w, h) =>
    set(() => {
      const cw = Math.min(8192, Math.max(16, Math.round(w) || 16));
      const ch = Math.min(8192, Math.max(16, Math.round(h) || 16));
      const k = BASE / Math.max(cw, ch);
      return {
        aspect: 'custom',
        customW: cw,
        customH: ch,
        width: Math.max(2, Math.round(cw * k)),
        height: Math.max(2, Math.round(ch * k)),
      };
    }),
  setDuration: (d) => set((s) => {
    const raw = Number(d);
    const nextDuration = Number.isFinite(raw) && raw > 0 ? Math.max(0.1, Math.min(600, raw)) : s.duration;
    return { duration: nextDuration };
  }),
  toggleSafeArea: () => set((s) => ({ safeArea: !s.safeArea })),
  setSafeZoneMode: (mode) => set(() => ({ safeZoneMode: mode, safeArea: true })),
  setStudioLighting: (preset) => set(() => ({ studioLighting: preset })),
  setBackground: (patch) => set((s) => {
    if (patch.gradientSpec) {
      const gradientSpec = normalizeGradientSpec(patch.gradientSpec, s.background.color, s.background.color2);
      const legacy = legacyColorsForGradient(gradientSpec);
      // A gradient document is an applied background, not a detached draft.
      // Keep source + mode atomic so a hydrated legacy project cannot update
      // the ramp while the renderer still believes it should paint a solid,
      // uploaded image or reflected card.
      return {
        background: {
          ...s.background,
          ...patch,
          source: 'color',
          gradient: true,
          color: legacy.c1,
          color2: legacy.c2,
          gradientSpec,
          userSet: true,
        },
      };
    }
    const nextBackground = { ...s.background, ...patch, userSet: true };
    if (patch.source === 'transparent') {
      nextBackground.alpha = 0;
    } else if (patch.source && s.background.source === 'transparent') {
      nextBackground.alpha = (s.background.alpha === 0) ? 100 : (s.background.alpha ?? 100);
    }
    return { background: nextBackground };
  }),
  setLogo: (patch) => set((s) => ({ logo: { ...s.logo, ...patch } })),
  setAudioUrl: (url) => set((s) => {
    if (s.audioUrl?.startsWith('blob:') && s.audioUrl !== url) {
      try { URL.revokeObjectURL(s.audioUrl); } catch {}
    }
    return { audioUrl: url };
  }),
  setCaptions: (patch) => set((s) => ({ captions: { ...s.captions, ...patch } })),

  addAssets: (items) => set((s) => {
    const next = s.assets.slice();
    for (const { blob, ...item } of items) {
      const demoIndex = next.findIndex((asset) => asset.origin === 'demo');
      const origin: 'remote' | 'upload' = blob || item.url.startsWith('blob:') ? 'upload' : 'remote';
      if (demoIndex >= 0) {
        const previous = next[demoIndex];
        if (blob) idbPut(previous.id, blob).catch(() => { });
        next[demoIndex] = { ...previous, ...item, visible: true, origin, crop: undefined };
      } else {
        const id = nid('asset');
        if (blob) idbPut(id, blob).catch(() => { });
        next.push({ ...item, id, visible: true, origin });
      }
    }
    return { assets: next };
  }),
  // Set the image at a specific slot; appends if the slot is the next empty one.
  // A new image gets a fresh (centre) crop — the old focal point rarely fits it.
  replaceAssetAt: (index, item) => {
    const { blob, ...it } = item;
    const origin: 'remote' | 'upload' = blob || it.url.startsWith('blob:') ? 'upload' : 'remote';
    set((s) => {
      const next = s.assets.slice();
      while (next.length <= index) {
        const idx = next.length;
        next.push({ id: nid('asset'), name: `Slot ${idx + 1}`, url: '', kind: 'image', visible: true, origin: 'remote' });
      }
      const prev = next[index];
      if (prev?.url?.startsWith('blob:')) URL.revokeObjectURL(prev.url);
      const prevShared = prev?.origin === 'upload' && isAssetReferencedInOtherProjects(prev.id, activeProjectId());
      if (prev?.origin === 'upload' && !prevShared) idbDelete(prev.id).catch(() => { });
      const targetId = prevShared ? nid('asset') : (prev?.id ?? nid('asset'));
      if (blob) idbPut(targetId, blob).catch(() => { });
      const realName = (it.name && it.name.trim() !== '')
        ? it.name
        : (it.url ? it.url.split('/').pop()?.split('?')[0] : '') || `Slot ${index + 1}`;
      next[index] = { ...prev, id: targetId, name: realName, url: it.url, kind: it.kind, origin, visible: true, crop: undefined };
      return { assets: next };
    });
  },
  removeAsset: (id) => {
    const current = get().assets;
    const index = current.findIndex((asset) => asset.id === id);
    const a = current[index];
    if (a?.url?.startsWith('blob:')) URL.revokeObjectURL(a.url);
    if (a?.origin === 'upload' && !isAssetReferencedInOtherProjects(id, activeProjectId())) {
      idbDelete(id).catch(() => { });
    }
    if (index < 0) return;
    // Removal must remove the media item itself.
    set((s) => ({ assets: s.assets.filter((asset) => asset.id !== id) }));
  },
  toggleAsset: (id) =>
    set((s) => ({
      assets: s.assets.map((a) => (a.id === id ? { ...a, visible: !a.visible } : a)),
    })),
  reorderAssets: (from, to) =>
    set((s) => {
      const next = s.assets.slice();
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return { assets: next };
    }),
  clearAssets: () => {
    for (const a of get().assets) {
      if (a.url?.startsWith('blob:')) URL.revokeObjectURL(a.url);
      if (a.origin === 'upload' && !isAssetReferencedInOtherProjects(a.id, activeProjectId())) {
        idbDelete(a.id).catch(() => { });
      }
    }
    set(() => ({ assets: [] }));
  },
  setAssetCrop: (id, crop) =>
    set((s) => ({ assets: s.assets.map((a) => (a.id === id ? { ...a, crop } : a)) })),
  setAllAssetCrops: (crop) =>
    set((s) => ({ assets: s.assets.map((a) => ({ ...a, crop })) })),
  setCardShape: (shape) => set(() => ({ cardShape: shape })),
  setVideoEnd: (mode) => set(() => ({ videoEnd: mode })),

  // Apply a persisted scene (from lib/scenePersist). Each track's `values` is
  // merged over its template's current defaults so a saved scene survives
  // added/removed controls.
  hydrate: (partial) =>
    set((s) => {
      const assets = (partial.assets ?? s.assets).filter((asset) => asset.url && !isDemoAssetSource(asset));
      const realAssetIds = new Set(assets.map((asset) => asset.id));
      seedIdCounter(assets);

      // Scenes saved before motion tracks existed carry only the flat
      // activeTemplateId/values/easing triple — fold it into a single track so
      // an old autosave still opens.
      const hasTrackList = Array.isArray(partial.tracks);
      const explicitlyBlank = hasTrackList && partial.tracks!.length === 0;
      const rawTracks: MotionTrack[] = hasTrackList
        ? partial.tracks!
        : [makeTrack(partial.activeTemplateId ?? s.activeTemplateId, 'Layer 1', {
          values: partial.values,
          easing: partial.easing,
        })];

      // Drop tracks whose template no longer exists, and re-merge the rest over
      // live defaults. A scene that references only removed templates keeps the
      // current tracks rather than leaving nothing to animate.
      //
      // The check is registry membership, NOT a try/catch around defaultsFor:
      // getTemplate falls back to carousel for an unknown id, so defaultsFor
      // never throws and a catch would validate nothing. A stale id would then
      // silently animate as Runway under the wrong name.
      const tracks = rawTracks
        .filter((t) => t.kind === 'text' || (typeof t.templateId === 'string' && t.templateId in templates))
        .map((t) => {
          if (t.kind === 'text') {
            return {
              ...makeTextTrack(t.name || 'Heading', t),
              ...t,
              id: t.id || nid('track'),
              transform: { ...DEFAULT_TRACK_TRANSFORM, ...(t.transform ?? {}) },
            };
          }
          return {
            ...makeTrack(t.templateId, t.name),
            ...t,
            id: t.id || nid('track'),
            values: { ...defaultsFor(t.templateId), ...(t.values ?? {}) },
            easing: t.easing ?? easingFor(t.templateId),
            transform: { ...DEFAULT_TRACK_TRANSFORM, ...(t.transform ?? {}) },
            assetIds: (t.assetIds ?? []).filter((id) => realAssetIds.has(id)),
          };
        });
      seedIdCounter(tracks);

      // An explicitly persisted empty list is the intentional blank-project
      // state. Only a non-empty list made invalid by removed templates falls
      // back to the currently loaded scene.
      const safeTracks = tracks.length > 0 ? tracks : explicitlyBlank ? [] : s.tracks;
      const activeId = safeTracks.length === 0
        ? ''
        : safeTracks.some((t) => t.id === partial.activeTrackId)
          ? partial.activeTrackId!
          : safeTracks[0].id;

      const rawBackground = partial.background ?? s.background;
      const background = {
        // A persisted project may predate source, blur, imageUrl or the v2
        // gradient document. Keep today's complete background contract and
        // layer the saved values over it instead of replacing it wholesale.
        // Without this merge, an old project hydrates `source` as undefined;
        // the renderer's colour-background guard then rejects a gradient even
        // though the editor shows it as selected.
        ...s.background,
        ...rawBackground,
        gradientSpec: normalizeGradientSpec(
          rawBackground.gradientSpec,
          rawBackground.color,
          rawBackground.color2,
        ),
      };

      const captions = partial.captions ? { ...s.captions, ...partial.captions } : s.captions;

      return {
        ...s,
        ...partial,
        background,
        assets,
        captions,
        ...projectActive(safeTracks, activeId),
        frame: 0, // always start at the clip head
      };
    }),

  // Back to the built-in defaults, for "new project". Uploaded bytes in
  // IndexedDB are deliberately NOT deleted: they still belong to the scenes of
  // other projects, which reference them by asset id.
  resetScene: () => {
    revokeSceneBlobUrls(get());
    rehydrateEpoch++;
    set(() => initialSceneState());
  },
  blankScene: () => {
    revokeSceneBlobUrls(get());
    rehydrateEpoch++;
    set(() => blankSceneState());
  },

  // Rebuild object URLs for uploaded assets from their IndexedDB bytes. Runs after
  // hydrate; assets whose bytes are gone (evicted/quota) keep an empty url and
  // fall back to the numbered placeholder.
  rehydrateUploads: async () => {
    const epoch = ++rehydrateEpoch;
    const uploads = get().assets.filter((a) => a.origin === 'upload' && !a.url);
    if (uploads.length === 0) return;
    const resolved = await Promise.all(
      uploads.map(async (a) => {
        const blob = await idbGet(a.id).catch(() => undefined);
        return { id: a.id, url: blob ? URL.createObjectURL(blob) : '' };
      }),
    );
    if (epoch !== rehydrateEpoch) {
      for (const r of resolved) {
        if (r.url.startsWith('blob:')) URL.revokeObjectURL(r.url);
      }
      return;
    }
    const urls = new Map(resolved.map((r) => [r.id, r.url]));
    set((s) => ({
      assets: s.assets.map((a) =>
        a.origin === 'upload' && urls.get(a.id) ? { ...a, url: urls.get(a.id)! } : a,
      ),
    }));
  },

  // Loaded lazily on the client (localStorage isn't available during SSR,
  // and seeding it at create() time would cause a hydration mismatch).
  loadCustomPresets: () =>
    set(() => {
      if (typeof window === 'undefined') return {};
      try {
        const raw = localStorage.getItem(PRESETS_KEY);
        return raw ? { customPresets: JSON.parse(raw) as CustomPreset[] } : {};
      } catch { return {}; }
    }),
  saveCustomPreset: (name) =>
    set((s) => {
      const preset: CustomPreset = {
        id: `custom_${Date.now().toString(36)}_${s.customPresets.length}`,
        name,
        templateId: s.activeTemplateId,
        values: { ...s.values },
        easing: s.easing,
      };
      const next = [...s.customPresets, preset];
      persistPresets(next);
      return { customPresets: next };
    }),
  // A preset lands on the ACTIVE motion track, like picking a template does — the
  // other layers keep their own motion.
  applyCustomPreset: (id) =>
    set((s) => {
      const p = s.customPresets.find((c) => c.id === id);
      if (!p) return {};
      const activeTrack = s.tracks.find((t) => t.id === s.activeTrackId);
      const targetMotionTrack = (activeTrack && activeTrack.kind !== 'text')
        ? activeTrack
        : s.tracks.find((t) => t.kind !== 'text');

      let nextTracks: MotionTrack[];
      let nextActiveId: string;

      if (!targetMotionTrack) {
        const newTrack = {
          ...makeTrack(p.templateId, `Layer ${s.tracks.length + 1}`),
          values: { ...defaultsFor(p.templateId), ...p.values },
          easing: p.easing,
        };
        nextTracks = [...s.tracks, newTrack];
        nextActiveId = newTrack.id;
      } else {
        nextTracks = s.tracks.map((t) =>
          t.id === targetMotionTrack.id
            ? {
                ...t,
                templateId: p.templateId,
                values: { ...defaultsFor(p.templateId), ...p.values },
                easing: p.easing,
              }
            : t
        );
        nextActiveId = targetMotionTrack.id;
      }

      // merge over current defaults so presets survive template control changes
      return {
        ...projectActive(nextTracks, nextActiveId),
        frame: 0,
      };
    }),
  deleteCustomPreset: (id) =>
    set((s) => {
      const next = s.customPresets.filter((c) => c.id !== id);
      persistPresets(next);
      return { customPresets: next };
    }),

  // Same client-only lazy read as the presets above: localStorage is absent
  // during SSR, and seeding at create() time would desync the first render.
  loadFavorites: () =>
    set(() => {
      if (typeof window === 'undefined') return {};
      try {
        const raw = localStorage.getItem(FAVORITES_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        // Storage is user-editable and survives across app versions, so accept
        // only what this build can actually render back.
        if (!Array.isArray(parsed)) return {};
        return { favoriteTemplateIds: parsed.filter((id): id is string => typeof id === 'string') };
      } catch { return {}; }
    }),
  toggleFavorite: (templateId) =>
    set((s) => {
      const on = s.favoriteTemplateIds.includes(templateId);
      const next = on
        ? s.favoriteTemplateIds.filter((id) => id !== templateId)
        : [...s.favoriteTemplateIds, templateId];
      persistFavorites(next);
      return { favoriteTemplateIds: next };
    }),

  addEffect: (effectId, values) =>
    set((s) => ({
      effects: [
        ...s.effects,
        { instanceId: nid('fx'), effectId, enabled: true, values: { ...values } },
      ],
    })),
  removeEffect: (instanceId) =>
    set((s) => ({ effects: s.effects.filter((e) => e.instanceId !== instanceId) })),
  toggleEffect: (instanceId) =>
    set((s) => ({
      effects: s.effects.map((e) =>
        e.instanceId === instanceId ? { ...e, enabled: !e.enabled } : e
      ),
    })),
  reorderEffects: (from, to) =>
    set((s) => {
      const next = s.effects.slice();
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return { effects: next };
    }),
  setEffectValue: (instanceId, key, val) =>
    set((s) => ({
      effects: s.effects.map((e) =>
        e.instanceId === instanceId
          ? { ...e, values: { ...(e.values ?? {}), [key]: val } }
          : e
      ),
    })),

  // Keyframing & Timeline Layout Actions
  setAutoKeyframe: (autoKeyframe) => set({ autoKeyframe }),
  setTimelineMode: (timelineMode) => set({ timelineMode }),
  selectedKeyframe: null,
  setSelectedKeyframe: (selectedKeyframe) => set({ selectedKeyframe }),
  keyframeClipboard: null,
  keyframeNotification: null,
  setKeyframeNotification: (keyframeNotification) => set({ keyframeNotification }),

  copySelectedKeyframe: () => {
    const s = get();
    let sel = s.selectedKeyframe;
    let track = sel ? s.tracks.find((t) => t.id === sel.trackId) : null;
    let channel = sel && track?.keyframes ? track.keyframes[sel.property] : undefined;
    let kf = channel?.find((k) => k.id === sel?.keyframeId);

    // If no keyframe explicitly selected, check if activeTrack has a keyframe at the current frame
    if (!kf) {
      const activeTrack = s.tracks.find((t) => t.id === s.activeTrackId);
      if (activeTrack?.keyframes) {
        for (const [prop, kfs] of Object.entries(activeTrack.keyframes)) {
          const matchingKf = kfs.find((k) => k.frame === s.frame);
          if (matchingKf) {
            track = activeTrack;
            sel = { trackId: activeTrack.id, property: prop, keyframeId: matchingKf.id };
            kf = matchingKf;
            set({ selectedKeyframe: sel });
            break;
          }
        }
      }
    }

    if (!kf || !sel || !track) {
      return false;
    }

    const clipboardItem: KeyframeClipboard = {
      property: sel.property,
      value: kf.value,
      easing: kf.easing,
      bezier: kf.bezier,
      sourceTrackId: track.id,
      sourceTrackName: track.name,
      sourceFrame: kf.frame,
    };

    const propLabel = sel.property.startsWith('values.')
      ? sel.property.replace('values.', '')
      : sel.property.replace('transform.', '');

    set({
      keyframeClipboard: clipboardItem,
      keyframeNotification: `Copied ${propLabel} keyframe (Frame ${kf.frame})`,
    });

    return true;
  },

  pasteKeyframe: (targetFrame, targetTrackId, targetProperty) => {
    const s = get();
    const clip = s.keyframeClipboard;
    if (!clip) return false;

    const destTrackId = targetTrackId || s.activeTrackId || clip.sourceTrackId || s.tracks[0]?.id;
    const track = s.tracks.find((t) => t.id === destTrackId);
    if (!track) return false;

    const destProp = targetProperty || clip.property;
    const destFrame = targetFrame !== undefined ? targetFrame : s.frame;
    const clampedFrame = Math.max(0, Math.min(s.totalFrames - 1, Math.round(destFrame)));

    const keyframes = { ...(track.keyframes ?? {}) };
    const currentChannel = keyframes[destProp] ?? [];
    const updatedChannel = addOrUpdateKeyframe(
      currentChannel,
      clampedFrame,
      clip.value,
      clip.easing ?? 'easeInOut',
      clip.bezier
    );
    keyframes[destProp] = updatedChannel;

    const pastedKf = updatedChannel.find((k) => k.frame === clampedFrame);
    const newKfId = pastedKf?.id;

    const propLabel = destProp.startsWith('values.')
      ? destProp.replace('values.', '')
      : destProp.replace('transform.', '');

    set({
      ...withTrack(s, destTrackId, { keyframes }),
      selectedKeyframe: newKfId
        ? { trackId: destTrackId, property: destProp, keyframeId: newKfId }
        : s.selectedKeyframe,
      keyframeNotification: `Pasted ${propLabel} keyframe at Frame ${clampedFrame}`,
    });

    return true;
  },

  duplicateSelectedKeyframe: (frameOffset = 5) => {
    const s = get();
    if (!s.selectedKeyframe) return false;
    const copied = s.copySelectedKeyframe();
    if (!copied) return false;
    const nextState = get();
    const clip = nextState.keyframeClipboard;
    if (!clip) return false;
    const targetF = Math.min(s.totalFrames - 1, (clip.sourceFrame ?? s.frame) + frameOffset);
    return s.pasteKeyframe(targetF, clip.sourceTrackId, clip.property);
  },

  cutSelectedKeyframe: () => {
    const s = get();
    const sel = s.selectedKeyframe;
    if (!sel) return false;
    const copied = s.copySelectedKeyframe();
    if (copied) {
      s.removeKeyframe(sel.trackId, sel.property, sel.keyframeId);
      const propLabel = sel.property.startsWith('values.')
        ? sel.property.replace('values.', '')
        : sel.property.replace('transform.', '');
      set({
        keyframeNotification: `Cut ${propLabel} keyframe`,
        selectedKeyframe: null,
      });
      return true;
    }
    return false;
  },

  deleteSelectedKeyframe: () => {
    const s = get();
    let sel = s.selectedKeyframe;
    if (!sel) {
      const activeTrack = s.tracks.find((t) => t.id === s.activeTrackId);
      if (activeTrack?.keyframes) {
        for (const [prop, kfs] of Object.entries(activeTrack.keyframes)) {
          const matchingKf = kfs.find((k) => k.frame === s.frame);
          if (matchingKf) {
            sel = { trackId: activeTrack.id, property: prop, keyframeId: matchingKf.id };
            break;
          }
        }
      }
    }
    if (!sel) return false;
    s.removeKeyframe(sel.trackId, sel.property, sel.keyframeId);
    set({
      keyframeNotification: `Deleted keyframe`,
      selectedKeyframe: null,
    });
    return true;
  },
  toggleTrackExpanded: (trackId) =>
    set((s) => ({
      expandedTrackIds: s.expandedTrackIds.includes(trackId)
        ? s.expandedTrackIds.filter((id) => id !== trackId)
        : [...s.expandedTrackIds, trackId],
    })),

  addKeyframe: (trackId, property, frame, value, easing = 'easeInOut') =>
    set((s) => {
      const track = s.tracks.find((t) => t.id === trackId);
      if (!track) return s;
      const keyframes = track.keyframes ?? {};
      const channel = keyframes[property] ?? [];
      const updatedChannel = addOrUpdateKeyframe(channel, frame, value, easing);
      return withTrack(s, trackId, {
        keyframes: { ...keyframes, [property]: updatedChannel },
      });
    }),

  removeKeyframe: (trackId, property, keyframeId) =>
    set((s) => {
      const track = s.tracks.find((t) => t.id === trackId);
      if (!track || !track.keyframes) return s;
      const channel = track.keyframes[property];
      if (!channel) return s;
      const updatedChannel = removeKeyframeById(channel, keyframeId);
      const nextKeyframes = { ...track.keyframes };
      if (updatedChannel.length === 0) {
        delete nextKeyframes[property];
      } else {
        nextKeyframes[property] = updatedChannel;
      }
      return {
        ...withTrack(s, trackId, { keyframes: nextKeyframes }),
        selectedKeyframe:
          s.selectedKeyframe?.keyframeId === keyframeId ? null : s.selectedKeyframe,
      };
    }),

  moveKeyframe: (trackId, property, keyframeId, newFrame) =>
    set((s) => {
      const track = s.tracks.find((t) => t.id === trackId);
      if (!track || !track.keyframes) return s;
      const channel = track.keyframes[property];
      if (!channel) return s;
      const totalFrames = s.totalFrames;
      const clampedFrame = Math.max(0, Math.min(totalFrames - 1, Math.round(newFrame)));
      const updatedChannel = moveKeyframeToFrame(channel, keyframeId, clampedFrame);
      return withTrack(s, trackId, {
        keyframes: { ...track.keyframes, [property]: updatedChannel },
      });
    }),

  setKeyframeEasing: (trackId, property, keyframeId, easing) =>
    set((s) => {
      const track = s.tracks.find((t) => t.id === trackId);
      if (!track || !track.keyframes) return s;
      const channel = track.keyframes[property];
      if (!channel) return s;
      const updatedChannel = channel.map((k) =>
        k.id === keyframeId ? { ...k, easing } : k
      );
      return withTrack(s, trackId, {
        keyframes: { ...track.keyframes, [property]: updatedChannel },
      });
    }),

  setKeyframeValue: (trackId, property, keyframeId, value) =>
    set((s) => {
      const track = s.tracks.find((t) => t.id === trackId);
      if (!track || !track.keyframes) return s;
      const channel = track.keyframes[property];
      if (!channel) return s;
      const updatedChannel = channel.map((k) =>
        k.id === keyframeId ? { ...k, value } : k
      );
      return withTrack(s, trackId, {
        keyframes: { ...track.keyframes, [property]: updatedChannel },
      });
    }),

  togglePropertyKeyframing: (trackId, property, currentValue) =>
    set((s) => {
      const track = s.tracks.find((t) => t.id === trackId);
      if (!track) return s;
      const keyframes = { ...(track.keyframes ?? {}) };
      if (keyframes[property] && keyframes[property].length > 0) {
        delete keyframes[property];
      } else {
        let val = currentValue;
        if (val === undefined) {
          if (property === 'opacity') val = track.opacity ?? 1;
          else if (property === 'transform.x') val = track.transform?.x ?? 0;
          else if (property === 'transform.y') val = track.transform?.y ?? 0;
          else if (property === 'transform.scale') val = track.transform?.scale ?? 1;
          else if (property === 'transform.rotation') val = track.transform?.rotation ?? 0;
          else if (property === 'fontSize') val = track.fontSize ?? 48;
          else if (property === 'color') val = track.color ?? '#ffffff';
          else if (property.startsWith('values.')) val = track.values?.[property.replace('values.', '')] ?? 0;
          else val = 0;
        }
        keyframes[property] = addOrUpdateKeyframe([], s.frame, val, 'easeInOut');
      }
      return withTrack(s, trackId, { keyframes });
    }),

  jumpToKeyframe: (direction) => {
    const s = get();
    const currentFrame = s.frame;
    const framesSet = new Set<number>();
    s.tracks.forEach((track) => {
      if (track.keyframes) {
        Object.values(track.keyframes).forEach((channel) => {
          channel.forEach((kf) => framesSet.add(kf.frame));
        });
      }
    });
    const allFrames = Array.from(framesSet).sort((a, b) => a - b);
    if (allFrames.length === 0) return;

    if (direction === 'prev') {
      const prev = [...allFrames].reverse().find((f) => f < currentFrame);
      if (prev !== undefined) set({ frame: prev });
      else set({ frame: allFrames[allFrames.length - 1] });
    } else {
      const next = allFrames.find((f) => f > currentFrame);
      if (next !== undefined) set({ frame: next });
      else set({ frame: allFrames[0] });
    }
  },

  get totalFrames() {
    const d = get().duration;
    const fps = get().fps;
    const total = Math.round((Number.isFinite(d) && d > 0 ? d : 8) * (Number.isFinite(fps) && fps > 0 ? fps : 30));
    return Math.max(1, total);
  },
}));
