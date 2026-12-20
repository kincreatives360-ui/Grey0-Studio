import { defaultsFor, easingFor } from '@/templates';
import {
  DEFAULT_KINETIC_SETTINGS,
  DEFAULT_TRACK_TRANSFORM,
  TRACK_END,
  type MotionTrack,
} from '@/lib/tracks';
import { createGradientSpec } from '@/lib/gradient';
import {
  dimsFor,
  DEFAULT_CAPTIONS,
  type BackgroundSettings,
  type SceneState,
} from './sceneTypes';

// simple id generator (no Date.now/Math.random constraints in app runtime, but keep it counter-based for determinism)
let _idc = 0;
export const nid = (prefix: string) => `${prefix}_${++_idc}`;

// After restoring persisted assets, advance the counter past any restored ids so
// freshly-generated ids can never collide with rehydrated ones.
export function seedIdCounter(assets: { id: string }[]) {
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
export function projectActive(tracks: MotionTrack[], activeTrackId: string) {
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
  const motionTrack = active.kind !== 'text' ? active : tracks.find((t) => t.kind !== 'text');
  return {
    tracks,
    activeTrackId: active.id,
    activeTemplateId: motionTrack ? (motionTrack.templateId || 'carousel') : '',
    values: motionTrack?.values || {},
    easing: motionTrack?.easing || easingFor(motionTrack ? (motionTrack.templateId || 'carousel') : ''),
  };
}

// Apply a patch to one track and re-project. `patch` may replace values/easing/
// templateId, which is how setValue & friends reach the active track.
export function withTrack(
  s: Pick<SceneState, 'tracks' | 'activeTrackId'>,
  id: string,
  patch: Partial<MotionTrack>,
) {
  if (!s.tracks.some((t) => t.id === id)) return projectActive(s.tracks, s.activeTrackId);
  const tracks = s.tracks.map((t) => (t.id === id ? { ...t, ...patch } : t));
  return projectActive(tracks, s.activeTrackId);
}

const INITIAL_TEMPLATE = 'carousel';
const initDims = dimsFor('3:4');

export function revokeSceneBlobUrls(s: Pick<SceneState, 'assets' | 'background' | 'logo' | 'audioUrl'>): void {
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

export function initialSceneState() {
  const tracks = [makeTrack(INITIAL_TEMPLATE, 'Layer 1')];
  return {
    ...projectActive(tracks, tracks[0].id),

    frame: 0,
    fps: 30,
    duration: 8,
    playing: typeof window === 'undefined' || !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,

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
