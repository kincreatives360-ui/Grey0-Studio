// ============================================================
//  MOTION TRACKS — stacked motion layers on one shared timeline
//
//  A track is a self-contained mini-clip: its own template, its own control
//  values, its own easing curve, its own slice of the asset list, and its own
//  window on the scene timeline. The renderer draws one Pixi container per
//  track, in array order, so tracks composite over each other.
//
//  The scene clock stays single (principle 1: ONE clock for preview AND
//  export). Tracks never keep their own time — `resolveTrackTime` maps the
//  scene frame to a track-local frame, purely, every frame.
//
//  LOOP GUARANTEE. Templates quantize their speed with `loopCycles()` against
//  `ctx.totalFrames`, which is what makes frame 0 ≡ frame totalFrames. A track
//  therefore receives its WINDOW length as `totalFrames`, not the clip length:
//  each track loops seamlessly inside its own window. A track spanning the full
//  clip at timeScale 1 / offset 0 gets localFrame === frame and
//  localTotal === totalFrames, so it is bit-identical to the single-template
//  behaviour that predates tracks.
// ============================================================

import type { EasingSpec } from './easing';
import { clamp } from './motion';
import type { Keyframe } from './keyframeInterpolation';
import type { TrackTransitionSpec } from './transitions';
import type { TrackDynamics, TrackMorphSpec } from './morph';
export type { TrackTransitionSpec } from './transitions';
export type { TrackDynamics, TrackMorphSpec, MorphEasing } from './morph';
export { DEFAULT_MORPH_SPEC, DEFAULT_TRACK_DYNAMICS } from './morph';
export {
  ENTRANCE_PRESETS,
  EXIT_PRESETS,
  DEFAULT_ENTRANCE_SPEC,
  DEFAULT_EXIT_SPEC,
  evaluateCardTransitionProgress,
  buildTransformLifecycle,
  applyEntrance3D,
  applyExit3D,
  applyEntrance2D,
  applyExit2D,
} from './transitions';
export type { Keyframe, KeyframeEasing, PropertyChannelMeta } from './keyframeInterpolation';
export {
  ANIMATABLE_PROPERTIES,
  EASING_OPTIONS,
  evaluateEasing,
  evaluateNumericKeyframes,
  evaluateAngleKeyframes,
  evaluateColorKeyframes,
  resolveTrackKeyframeState,
  addOrUpdateKeyframe,
  removeKeyframeById,
  moveKeyframeToFrame,
  findKeyframeAtFrame,
  getNearestKeyframeFrames,
} from './keyframeInterpolation';

// Photoshop-style blend modes supported across 2D (PixiJS v8) and 3D compositing
export const BLEND_MODES = [
  'normal',
  // Darken
  'darken',
  'multiply',
  'color-burn',
  'linear-burn',
  // Lighten
  'lighten',
  'screen',
  'color-dodge',
  'linear-dodge',
  'add',
  // Contrast
  'overlay',
  'soft-light',
  'hard-light',
  'vivid-light',
  'linear-light',
  'pin-light',
  'hard-mix',
  // Inversion / Comparative
  'difference',
  'exclusion',
  'subtract',
  'divide',
  // Component
  'saturation',
  'color',
  'luminosity',
] as const;
export type BlendMode = (typeof BLEND_MODES)[number];

export interface BlendModeGroupItem {
  value: BlendMode;
  label: string;
}

export interface BlendModeGroup {
  group: string;
  options: BlendModeGroupItem[];
}

export const BLEND_MODE_GROUPS: BlendModeGroup[] = [
  {
    group: 'Normal',
    options: [{ value: 'normal', label: 'Normal' }],
  },
  {
    group: 'Darken',
    options: [
      { value: 'darken', label: 'Darken' },
      { value: 'multiply', label: 'Multiply' },
      { value: 'color-burn', label: 'Color Burn' },
      { value: 'linear-burn', label: 'Linear Burn' },
    ],
  },
  {
    group: 'Lighten',
    options: [
      { value: 'lighten', label: 'Lighten' },
      { value: 'screen', label: 'Screen' },
      { value: 'color-dodge', label: 'Color Dodge' },
      { value: 'linear-dodge', label: 'Linear Dodge (Add)' },
      { value: 'add', label: 'Add' },
    ],
  },
  {
    group: 'Contrast',
    options: [
      { value: 'overlay', label: 'Overlay' },
      { value: 'soft-light', label: 'Soft Light' },
      { value: 'hard-light', label: 'Hard Light' },
      { value: 'vivid-light', label: 'Vivid Light' },
      { value: 'linear-light', label: 'Linear Light' },
      { value: 'pin-light', label: 'Pin Light' },
      { value: 'hard-mix', label: 'Hard Mix' },
    ],
  },
  {
    group: 'Inversion',
    options: [
      { value: 'difference', label: 'Difference' },
      { value: 'exclusion', label: 'Exclusion' },
      { value: 'subtract', label: 'Subtract' },
      { value: 'divide', label: 'Divide' },
    ],
  },
  {
    group: 'Component',
    options: [
      { value: 'saturation', label: 'Saturation' },
      { value: 'color', label: 'Color' },
      { value: 'luminosity', label: 'Luminosity' },
    ],
  },
];

export const BLEND_MODE_LABEL_MAP: Record<BlendMode, string> = Object.fromEntries(
  BLEND_MODE_GROUPS.flatMap((g) => g.options.map((m) => [m.value, m.label]))
) as Record<BlendMode, string>;

export type TrackKind = 'media' | 'text' | 'adjustment' | 'image';

export interface TrackMask {
  enabled: boolean;
  mode: 'reveal' | 'hide';
  invert: boolean;
  feather: number; // px blur 0..40
  dataUrl?: string;
}

export const TEXT_FONT_OPTIONS = [
  'Inter',
  'Antonio',
  'Bebas Neue',
  'Champion Gothic',
  'Champion Gothic Featherweight',
  'Champion Gothic Bantamweight',
  'Champion Gothic Lightweight',
  'Champion Gothic Welterweight',
  'Champion Gothic Middleweight',
  'Champion Gothic Heavyweight',
  'Oswald',
  'Barlow Condensed',
  'Fjalla One',
  'League Gothic',
  'Saira Extra Condensed',
  'Teko',
  'Anton',
  'Staatliches',
  'Archivo Black',
  'Syne',
  'Space Grotesk',
  'Playfair Display',
  'JetBrains Mono',
  'Arial',
  'Georgia',
  'Impact',
  'system-ui',
] as const;

export const TEXT_STYLE_OPTIONS = ['Light', 'Regular', 'Medium', 'Bold'] as const;
export const TEXT_ALIGN_OPTIONS = ['left', 'center', 'right'] as const;

export const KINETIC_PRESETS = [
  'fadeUp',
  'fadeDown',
  'slideInLeft',
  'slideInRight',
  'wave',
  'stagger',
  'popIn',
  'bounceIn',
  'elastic',
  'rotateIn',
  'typewriter',
  'splitReveal',
  'blurIn',
  'flicker',
  'colorSweep',
  'tracking',
  'scramble',
  'counter',
  // ReactBits text effects
  'blurText',
  'splitText',
  'shinyText',
  'gradientText',
  'glitchText',
  'decryptedText',
  'fallingText',
  'trueFocus',
  'fuzzyText',
  'curvedLoop',
  'variableProximity',
  // Text Character Animations (Codrops)
  'cursorScramble',
  'proofread',
  'telegram',
  'loupe',
  'overtype',
  'autocomplete',
  'multiCursor',
  'swipe',
  't9',
  'findAll',
  'collaborators',
  'liveCaptions',
  'voiceNote',
  'speedReader',
  'screenReader',
  'filament',
  'photocopy',
  'photon',
  'caustics',
  // Dynamic Kinetic Presets
  'blurReveal',
  'trackingSpread',
  'charWave',
  'punchPop',
  'lineMask',
] as const;
export type KineticPreset = (typeof KINETIC_PRESETS)[number];

export type KineticMode = 'none' | 'char' | 'word' | 'line';
export type KineticOrder = 'ltr' | 'rtl' | 'outwards' | 'inwards' | 'random';

export interface KineticSettings {
  mode: KineticMode;
  preset: KineticPreset;
  stagger: number;     // seconds between each unit's start, e.g. 0.03-0.08
  duration: number;    // seconds each unit takes to animate in
  easing: EasingSpec;  // reuse the type from '@/lib/easing'
  order?: KineticOrder;
  sweepColor?: string; // accent color for colorSweep / character animations
  distance?: number;   // travel distance in px (0..160)
  delay?: number;      // initial delay in seconds (0..3)
  fade?: number;       // opacity fade softness (0..1)
  tracking?: number;   // dynamic letter-spacing spread (-20..60 px)
  skew?: number;       // velocity/preset skew (-0.6..0.6 rad)
  waveAmp?: number;    // continuous wave amplitude (0..40 px)
  waveSpeed?: number;  // continuous wave frequency (0..5 Hz)
  loopMotion?: boolean;// keep wave/float motion running continuously after entrance
}

export const DEFAULT_KINETIC_SETTINGS: KineticSettings = {
  mode: 'none',
  preset: 'fadeUp',
  stagger: 0.04,
  duration: 0.5,
  easing: { id: 'cubicOut' },
  sweepColor: '00e5ff',
  distance: 36,
  delay: 0,
  fade: 1,
  tracking: 0,
  skew: 0,
  waveAmp: 0,
  waveSpeed: 1.6,
  loopMotion: false,
};

export interface TextTrackContent {
  text: string;
  fontSize: number;      // pt
  lineHeight: number;    // percent, matches the reference's "120%" field
  letterSpacing?: number; // px tracking/kerning
  color: string;         // hex
  font: string;
  style: 'Light' | 'Regular' | 'Medium' | 'Bold';
  align: 'left' | 'center' | 'right';
  kinetic?: KineticSettings;
}

export const DEFAULT_TEXT_TRACK_CONTENT: TextTrackContent = {
  text: 'Heading',
  fontSize: 48,
  lineHeight: 120,
  letterSpacing: 0,
  color: '#ffffff',
  font: 'Inter',
  style: 'Bold',
  align: 'center',
  kinetic: { ...DEFAULT_KINETIC_SETTINGS },
};

export interface TrackTransform {
  x: number;         // px offset applied on top of the template's pose
  y: number;
  scale: number;     // multiplies the template scale (1 = untouched)
  rotation: number;  // degrees, added to the template rotation
}

export interface MotionTrack {
  id: string;
  name: string;
  kind?: TrackKind;
  templateId: string;
  values: Record<string, any>;
  easing: EasingSpec;

  // Which assets feed this track's slots. Empty = the whole asset list (the
  // pre-track behaviour). Ids rather than indices so reordering assets in the
  // panel doesn't silently repoint a track at different images.
  assetIds: string[];

  visible: boolean;
  opacity: number;      // 0..1, multiplies every layer's alpha
  blend: BlendMode;

  // Window on the scene timeline, in scene frames. outFrame is exclusive.
  inFrame: number;
  outFrame: number;
  // Phase slip as a percentage of the window (0..100). Two tracks on the same
  // template at different offsets read as an echo/trail rather than a copy.
  offset: number;
  timeScale: number;    // 0.25..4 — how fast the track runs inside its window
  fade: number;         // frames of auto in/out fade at the window edges

  // Configurable entrance and exit animations
  entrance?: TrackTransitionSpec;
  exit?: TrackTransitionSpec;

  // Optional side-by-side lane grouping & template-to-template morph bridge
  laneId?: string;
  morphTo?: TrackMorphSpec;
  dynamics?: TrackDynamics;

  transform: TrackTransform;

  // Keyframes per property channel (e.g. 'opacity', 'transform.x', 'transform.rotation', 'fontSize')
  keyframes?: Record<string, Keyframe[]>;

  // Per-layer painted/drawn mask
  mask?: TrackMask;

  // Text layer specific properties (when kind === 'text')
  text?: string;
  fontSize?: number;
  lineHeight?: number;
  letterSpacing?: number;
  color?: string;
  font?: string;
  style?: 'Light' | 'Regular' | 'Medium' | 'Bold';
  align?: 'left' | 'center' | 'right';
  kinetic?: KineticSettings;

  // Image layer specific properties (when kind === 'image')
  imageUrl?: string | null;
  imageFit?: 'fit' | 'fill' | 'contain';
  cornerRadius?: number;
}

export const DEFAULT_TRACK_TRANSFORM: TrackTransform = { x: 0, y: 0, scale: 1, rotation: 0 };

export function makeAdjustmentTrack(name = 'Adjustment', patch: Partial<MotionTrack> = {}): MotionTrack {
  const id = typeof crypto !== 'undefined' && crypto.randomUUID
    ? `trk_${crypto.randomUUID().slice(0, 8)}`
    : `trk_${Math.random().toString(36).slice(2, 9)}`;
  return {
    id,
    name,
    kind: 'adjustment',
    templateId: 'blank',
    values: {},
    easing: { id: 'linear' },
    assetIds: [],
    visible: true,
    opacity: 1,
    blend: 'normal',
    inFrame: 0,
    outFrame: 240,
    offset: 0,
    timeScale: 1,
    fade: 0,
    transform: { ...DEFAULT_TRACK_TRANSFORM },
    ...patch,
  };
}

export function makeImageTrack(name = 'Image', patch: Partial<MotionTrack> = {}): MotionTrack {
  const id = typeof crypto !== 'undefined' && crypto.randomUUID
    ? `trk_${crypto.randomUUID().slice(0, 8)}`
    : `trk_${Math.random().toString(36).slice(2, 9)}`;
  return {
    id,
    name,
    kind: 'image',
    templateId: '',
    values: {},
    easing: { id: 'linear' },
    assetIds: [],
    visible: true,
    opacity: 1,
    blend: 'normal',
    inFrame: 0,
    outFrame: 240,
    offset: 0,
    timeScale: 1,
    fade: 0,
    transform: { ...DEFAULT_TRACK_TRANSFORM },
    imageUrl: null,
    imageFit: 'contain',
    cornerRadius: 0,
    ...patch,
  };
}

export function makeTextTrack(name = 'Heading', patch: Partial<MotionTrack> = {}): MotionTrack {
  const id = typeof crypto !== 'undefined' && crypto.randomUUID
    ? `trk_${crypto.randomUUID().slice(0, 8)}`
    : `trk_${Math.random().toString(36).slice(2, 9)}`;
  return {
    id,
    name,
    kind: 'text',
    templateId: '',
    values: {},
    easing: { id: 'linear' },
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

// `outFrame: TRACK_END` means "to the end of the clip", whatever the clip length
// becomes. A real frame number lands there the moment the user trims the bar.
// Storing the sentinel (rather than the resolved length) keeps an untrimmed
// track spanning the full clip after the duration changes — and unlike
// Infinity it survives JSON.stringify for persistence.
export const TRACK_END = 1e9;

// What the renderer needs to draw one track at one scene frame.
export interface TrackTime {
  active: boolean;      // the window contains this frame
  localFrame: number;   // the frame to hand the template (modulo wrapped for seamless loops)
  localTotal: number;   // the window length — becomes ctx.totalFrames
  linearFrame: number;  // unwrapped relative frame (0 .. length - 1)
  linearProgress: number; // 0.0 .. 1.0 linear progress across the track window
  envelope: number;     // 0..1 fade envelope from the window edges
}

const INACTIVE: TrackTime = { active: false, localFrame: 0, localTotal: 1, linearFrame: 0, linearProgress: 0, envelope: 0 };

// Positive modulo — `%` keeps the sign of the dividend, which would send a
// negative offset outside the window.
const mod = (a: number, n: number) => ((a % n) + n) % n;

/**
 * Clamp a track's window to the clip and return it in whole frames. Exported
 * because the timeline UI has to draw exactly the window the renderer uses —
 * one source of truth for the geometry, or bars drift from behaviour.
 */
export function trackWindow(track: MotionTrack, totalFrames: number): { inFrame: number; outFrame: number; length: number } {
  const total = Math.max(1, Math.round(totalFrames));
  const inFrame = clamp(Math.round(track.inFrame), 0, total - 1);
  const outFrame = clamp(Math.round(track.outFrame), inFrame + 1, total);
  return { inFrame, outFrame, length: outFrame - inFrame };
}

/**
 * Map a scene frame to this track's local time. PURE — same inputs, same
 * output, every call. Both the live preview and the export capture go through
 * it, so a track's retiming is WYSIWYG.
 */
export function resolveTrackTime(track: MotionTrack, frame: number, totalFrames: number): TrackTime {
  if (!track.visible || track.opacity <= 0) return INACTIVE;

  const { inFrame, outFrame, length } = trackWindow(track, totalFrames);
  if (frame < inFrame || frame >= outFrame) return INACTIVE;

  const rel = frame - inFrame;
  // linearProgress reaches 1.0 on the last frame (rel === length - 1)
  // so entrance/exit transitions that depend on progress === 1 complete correctly.
  const linearProgress = length > 1 ? clamp(rel / (length - 1), 0, 1) : (length === 1 ? 1 : 0);

  // Slip the phase, then wrap into the window. The wrap is seam-free because
  // the template's own pose at local frame 0 equals its pose at `length`.
  const slip = (clamp(track.offset, 0, 100) / 100) * length;
  const scale = clamp(track.timeScale, 0.05, 8);
  const localFrame = mod(rel * scale + slip, length);

  // Symmetric edge fade, capped at half the window so in and out can't cross.
  const fadeFrames = clamp(Math.round(track.fade), 0, Math.floor(length / 2));
  let envelope = 1;
  if (fadeFrames > 0) {
    const rise = rel / fadeFrames;
    const fall = (length - rel) / fadeFrames;
    envelope = clamp(Math.min(rise, fall), 0, 1);
  }

  return { active: true, localFrame, localTotal: length, linearFrame: rel, linearProgress, envelope };
}

/**
 * The assets a track draws, as indices into the scene asset list. An empty
 * `assetIds` means "all of them" — that keeps a freshly added track showing
 * real images instead of placeholders.
 */
export function trackAssetIndices(track: MotionTrack, assets: { id: string }[]): number[] {
  if (track.assetIds.length === 0) return assets.map((_, i) => i);
  const picked: number[] = [];
  for (const id of track.assetIds) {
    const idx = assets.findIndex((a) => a.id === id);
    if (idx >= 0) picked.push(idx);
  }
  // Every id is stale (assets deleted) → fall back to the full list rather
  // than rendering an empty track the user can't explain.
  return picked.length > 0 ? picked : assets.map((_, i) => i);
}
