import type { EasingSpec, Bezier } from '@/lib/easing';
import type { CropFocus } from '@/lib/crop';
import type { BlendMode, MotionTrack, KeyframeEasing } from '@/lib/tracks';
import type { GradientSpec } from '@/lib/gradient';

export const ASPECTS: Record<string, [number, number]> = {
  '3:4': [3, 4],
  '4:5': [4, 5],
  '9:16': [9, 16],
  '1:1': [1, 1],
  '4:3': [4, 3],
  '16:9': [16, 9],
};

export const BASE = 1080;
export function dimsFor(aspect: string): { width: number; height: number } {
  const [aw, ah] = ASPECTS[aspect] ?? ASPECTS['3:4'];
  if (aw >= ah) return { width: BASE, height: Math.round((BASE * ah) / aw) };
  return { width: Math.round((BASE * aw) / ah), height: BASE };
}

export interface AssetItem {
  id: string;
  name: string;
  url: string;
  visible: boolean;
  kind?: 'image' | 'video';
  origin?: 'demo' | 'remote' | 'upload';
  /** Immutable IndexedDB key. Older uploads use the asset id directly. */
  blobId?: string;
  crop?: CropFocus;
  cardRatio?: string;
  cornerRadius?: number;
  scale?: number;
  offsetX?: number;
  offsetY?: number;
  rotation?: number;
  clip?: boolean;
  blendMode?: BlendMode;
  opacity?: number;
}

export type AssetInput = Omit<AssetItem, 'id' | 'visible'> & { blob?: Blob };

export interface ActiveEffect {
  instanceId: string;
  effectId: string;
  enabled: boolean;
  values: Record<string, any>;
  scope?: import('@/lib/types').EffectScope;
}

export interface BackgroundSettings {
  source: 'color' | 'image' | 'card' | 'shader' | 'transparent';
  color: string;
  alpha: number;
  gradient: boolean;
  color2: string;
  noise?: number;
  gradientSpec?: GradientSpec;
  imageUrl: string | null;
  imageFit?: 'fit' | 'fill' | 'contain' | 'cover';
  blur: number;
  shaderId?: string;
  shaderValues?: Record<string, any>;
  userSet?: boolean;
}

export interface CaptionStyle {
  enabled: boolean;
  size: number;
  opacity: number;
  padding: number;
  color: string;
  font: string;
  style: 'Light' | 'Regular' | 'Medium' | 'Bold';
  blend: BlendMode;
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
  size: number;
}

export interface CustomPreset {
  id: string;
  name: string;
  templateId: string;
  values: Record<string, any>;
  easing: EasingSpec;
  thumbnail?: string;
}

export interface KeyframeClipboard {
  property: string;
  value: any;
  easing?: KeyframeEasing;
  bezier?: Bezier;
  sourceTrackId?: string;
  sourceTrackName?: string;
  sourceFrame?: number;
  sourceLabel?: string;
}

export interface SceneState {
  tracks: MotionTrack[];
  activeTrackId: string;
  activeTemplateId: string;
  values: Record<string, any>;
  easing: EasingSpec;
  frame: number;
  fps: number;
  duration: number;
  playing: boolean;
  aspect: string;
  width: number;
  height: number;
  customW: number;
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
  assets: AssetItem[];
  cardShape: string;
  videoEnd: 'loop' | 'hold';
  selectedCardId: string | null;
  hoveredCardId: string | null;
  setSelectedCardId: (id: string | null) => void;
  setHoveredCardId: (id: string | null) => void;
  updateAssetSettings: (id: string, patch: Partial<AssetItem>) => void;
  effects: ActiveEffect[];
  customPresets: CustomPreset[];
  favoriteTemplateIds: string[];

  setValue: (key: string, val: any) => void;
  setActiveTemplate: (id: string) => void;
  setEasing: (easing: EasingSpec) => void;
  resetValues: () => void;
  resetCamera: (trackId?: string, keepCustomOn?: boolean) => void;
  setActiveTrack: (id: string) => void;
  addTrack: (templateId?: string) => void;
  addHeadingTrack: (text?: string) => void;
  addAdjustmentTrack: (name?: string) => void;
  addImageTrack: (imageUrl?: string | null, name?: string) => void;
  duplicateTrack: (id: string) => void;
  splitTrackAtFrame: (id: string, splitFrame: number) => void;
  addSideBySideTrack: (sourceId: string, templateId?: string) => void;
  removeTrack: (id: string) => void;
  reorderTracks: (from: number, to: number) => void;
  renameTrack: (id: string, name: string) => void;
  toggleTrackVisible: (id: string) => void;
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
  addAssets: (items: AssetInput[]) => Promise<void>;
  replaceAssetAt: (index: number, item: AssetInput) => Promise<void>;
  removeAsset: (id: string) => void;
  toggleAsset: (id: string) => void;
  reorderAssets: (from: number, to: number) => void;
  clearAssets: () => void;
  setAssetCrop: (id: string, crop: CropFocus) => void;
  setAllAssetCrops: (crop: CropFocus) => void;
  setCardShape: (shape: string) => void;
  setVideoEnd: (mode: 'loop' | 'hold') => void;
  hydrate: (partial: Partial<SceneState>) => void;
  resetScene: () => void;
  blankScene: () => void;
  rehydrateUploads: () => Promise<void>;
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
  setEffectScope: (instanceId: string, scope: import('@/lib/types').EffectScope) => void;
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
  setKeyframeEasing: (trackId: string, property: string, keyframeId: string, easing: KeyframeEasing, bezier?: [number, number, number, number]) => void;
  setKeyframeValue: (trackId: string, property: string, keyframeId: string, value: any) => void;
  togglePropertyKeyframing: (trackId: string, property: string, currentValue?: any) => void;
  jumpToKeyframe: (direction: 'prev' | 'next') => void;
  totalFrames: number;
}
