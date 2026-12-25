import { create } from 'zustand';
import { defaultsFor, easingFor, getAlignRawTemplate, templates } from '@/templates';
import { resolveReferencePresetLayout } from '@/templates/referenceDurations';
import { defaults as alignTemplateDefaults } from '@/engine/generators/choreography/templates/params';
import { durationRef as alignDurationRef } from '@/engine/generators/choreography/engine/timing';
const alignFlareDuration = (p: Record<string, unknown>, n: number) =>
  Math.max(0.5, ((Number(p.hold ?? 0) + Number(p.antic ?? 0) + Number(p.sweep ?? 0) + Number(p.settle ?? 0)) * n) / Math.max(0.05, Number(p.speed ?? 1)));
import { mergeAlignTemplateEffects, syncAlignValueToEffects, trackPatchForEffectToggle } from '@/engine/generators/choreography/styleSync';
import { getRendererInstance } from '@/lib/rendererInstance';
import { isDemoAssetSource } from '@/lib/demoAssets';
import { idbPut, idbGet } from '@/lib/assetDb';
import { newMediaId } from '@/lib/persistedMedia';
import { markSaveError } from '@/lib/saveStatus';
import { activeProjectId, isAssetReferencedInOtherProjects } from '@/lib/projects';
import {
DEFAULT_MORPH_SPEC,
DEFAULT_TRACK_TRANSFORM,
TRACK_END,
makeAdjustmentTrack,
makeImageTrack,
type MotionTrack,
addOrUpdateKeyframe,
removeKeyframeById,
moveKeyframeToFrame,
} from '@/lib/tracks';
import { legacyColorsForGradient, normalizeGradientSpec } from '@/lib/gradient';
import {
ASPECTS,
BASE,
dimsFor,
DEFAULT_CAPTIONS,
type AssetItem,
type ActiveEffect,
type BackgroundSettings,
type CaptionStyle,
type LogoSettings,
type CustomPreset,
type KeyframeClipboard,
type SceneState,
} from './sceneTypes';
import { isMediaReferencedInHistory } from './useHistoryStore';
import {
  nid,
  seedIdCounter,
  makeTrack,
  makeTextTrack,
  projectActive,
  withTrack,
  revokeSceneBlobUrls,
  blankSceneState,
  initialSceneState,
} from './sceneDefaults';

function computeTotalFrames(duration: number, fps: number): number {
  const d = Number.isFinite(duration) && duration > 0 ? duration : 8;
  const f = Number.isFinite(fps) && fps > 0 ? fps : 30;
  return Math.max(1, Math.round(d * f));
}

function cloneTrackSubfields(src: MotionTrack): Partial<MotionTrack> {
  return {
    values: { ...src.values },
    assetIds: [...src.assetIds],
    transform: { ...src.transform },
    ...(src.keyframes ? {
      keyframes: Object.fromEntries(
        Object.entries(src.keyframes).map(([k, ch]) => [k, ch.map((kf) => ({ ...kf, ...(kf.bezier ? { bezier: [...kf.bezier] as [number, number, number, number] } : {}) }))]),
      ),
    } : {}),
    ...(src.kinetic ? { kinetic: { ...src.kinetic } } : {}),
    ...(src.dynamics ? { dynamics: { ...src.dynamics } } : {}),
    ...(src.morphTo ? { morphTo: { ...src.morphTo } } : {}),
  };
}

export {
  makeTrack,
  makeTextTrack,
  blankSceneState,
};

export {
  ASPECTS,
  dimsFor,
  DEFAULT_CAPTIONS,
  type AssetItem,
  type ActiveEffect,
  type BackgroundSettings,
  type CaptionStyle,
  type LogoSettings,
  type CustomPreset,
  type KeyframeClipboard,
  type SceneState,
};

const PRESETS_KEY = 'motion-custom-presets';
function persistPresets(list: CustomPreset[]) {
  try { localStorage.setItem(PRESETS_KEY, JSON.stringify(list)); } catch { /* storage full/blocked */ }
}

const FAVORITES_KEY = 'motion-favorite-templates';
function persistFavorites(ids: string[]) {
  try { localStorage.setItem(FAVORITES_KEY, JSON.stringify(ids)); } catch { /* storage full/blocked */ }
}

let rehydrateEpoch = 0;
const slotUploadVersions = new Map<number, number>();

export const useSceneStore = create<SceneState>((set, get) => {
  const init = initialSceneState();
  return {
  ...init,
  totalFrames: computeTotalFrames(init.duration, init.fps),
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
        if (!Number.isInteger(slotIdx) || slotIdx < 0 || slotIdx > 500) return s;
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
      const nextState = withTrack(s, targetTrack.id, {
        values: { ...(targetTrack.values || {}), [key]: val },
        ...(keyframes ? { keyframes } : {}),
      });
      if (templates[targetTrack.templateId]?.meta.engine === 'align') {
        const syncedFx = syncAlignValueToEffects(s.effects, key, val);
        if (syncedFx) return { ...nextState, effects: syncedFx };
      }
      return nextState;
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
      const refLayout = resolveReferencePresetLayout(id);
      const referenceAspect = (isSpinnerPreset || isStickerPreset || isPosterPreset) ? '4:5' : refLayout.aspect;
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
      let alignDuration: number | undefined;
      const visibleMediaAfter = nextTracks.filter((t) => t.visible && t.kind !== 'text' && t.kind !== 'adjustment' && t.templateId);
      const allAlignAfter = visibleMediaAfter.length > 0 && visibleMediaAfter.every((t) => templates[t.templateId]?.meta.engine === 'align');
      let nextEffects = mergeAlignTemplateEffects(s.effects, null);
      if (templates[id]?.meta.engine === 'align') {
        const tpl = getAlignRawTemplate(id);
        if (tpl) {
          const P = { ...alignTemplateDefaults(tpl), ...(tpl.mods ?? {}) };
          const n = tpl.fixedN ? tpl.n : Math.max(1, Math.round(Number(P.count ?? tpl.n) || tpl.n));
          const rawLoop = tpl.kind === 'flare' ? alignFlareDuration(P, n) : alignDurationRef(tpl, P);
          alignDuration = Math.max(1, Math.min(240, Math.round(rawLoop * 10) / 10));
          if (allAlignAfter) {
            nextEffects = mergeAlignTemplateEffects(s.effects, tpl);
          }
        }
      }
      const nextDuration = isSpinnerPreset ? spinnerDuration : isStickerPreset ? stickerDuration : isPosterPreset ? posterDuration
        : isPulseRefPreset ? pulseDuration : isFlipPreset ? 12 : alignDuration ?? refLayout.duration ?? s.duration;
      return {
        ...layers,
        effects: nextEffects,
        cardShape: group === 'Spinner' || refLayout.autoCardShape ? 'auto' : isStickerPreset ? '1:1' : isPosterPreset ? '4:5' : s.cardShape,
        duration: nextDuration,
        totalFrames: computeTotalFrames(nextDuration, s.fps),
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
  setActiveTrack: (id) =>
    set((s) => {
      const next = projectActive(s.tracks, id);
      const tr = s.tracks.find((t) => t.id === id);
      if (tr && tr.kind !== 'text' && tr.kind !== 'adjustment' && templates[tr.templateId]?.meta.engine === 'align') {
        const visMedia = s.tracks.filter((t) => t.visible && t.kind !== 'text' && t.kind !== 'adjustment' && t.templateId);
        const allAlign = visMedia.length > 0 && visMedia.every((t) => templates[t.templateId]?.meta.engine === 'align');
        return { ...next, effects: mergeAlignTemplateEffects(s.effects, allAlign ? getAlignRawTemplate(tr.templateId) : null) };
      }
      return next;
    }),

  // New layers start on a template that contrasts with what's already stacked,
  // so the very first "add layer" reads as two distinct animations rather than
  // one doubled up. Both ids must be REAL registry ids — getTemplate falls back
  // to carousel silently, so a typo here would look like a duplicated layer.
  addTrack: (templateId) =>
    set((s) => {
      const id = templateId || (s.activeTemplateId === 'parallax-01' ? 'carousel' : 'parallax-01');
      const track = makeTrack(id, `Layer ${s.tracks.length + 1}`);
      const next = projectActive([...s.tracks, track], track.id);
      if (templates[id]?.meta.engine === 'align') {
        const nextTracks = [...s.tracks, track];
        const visMedia = nextTracks.filter((t) => t.visible && t.kind !== 'text' && t.kind !== 'adjustment' && t.templateId);
        const allAlign = visMedia.length > 0 && visMedia.every((t) => templates[t.templateId]?.meta.engine === 'align');
        return { ...next, effects: mergeAlignTemplateEffects(s.effects, allAlign ? getAlignRawTemplate(id) : null) };
      }
      return next;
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

  addImageTrack: (imageUrl, name) =>
    set((s) => {
      const n = s.tracks.filter((t) => t.kind === 'image').length + 1;
      const track = makeImageTrack(name ?? `Image ${n}`, {
        imageUrl: imageUrl ?? null,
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
        ...cloneTrackSubfields(src),
        id: nid('track'),
        name: `${src.name} copy`,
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
        morphTo: undefined,
      };
      const right: MotionTrack = {
        ...src,
        ...cloneTrackSubfields(src),
        id: nid('track'),
        name: `${src.name} (2)`,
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

      const nextTplId = templateId ?? (
        src.templateId?.startsWith('align:')
          ? (src.templateId === 'align:coverflow' ? 'align:glass-carousel' : 'align:coverflow')
          : (src.templateId === 'ring-01' ? 'carousel-01' : 'ring-01')
      );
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
      const visMedia = tracks.filter((t) => t.visible && t.kind !== 'text' && t.kind !== 'adjustment' && t.templateId);
      const allAlign = visMedia.length > 0 && visMedia.every((t) => templates[t.templateId]?.meta.engine === 'align');
      return {
        ...projectActive(tracks, nextId),
        ...(!allAlign ? { effects: mergeAlignTemplateEffects(s.effects, null) } : {}),
      };
    }),

  // An empty scene is a supported state; panels and renderers handle it directly.
  removeTrack: (id) =>
    set((s) => {
      if (!s.tracks.some((track) => track.id === id)) return {};
      const tracks = s.tracks
        .filter((t) => t.id !== id)
        .map((t) => (t.morphTo?.targetTrackId === id ? { ...t, morphTo: undefined } : t));
      const nextActive = s.activeTrackId === id
        ? tracks[tracks.length - 1]?.id ?? ''
        : s.activeTrackId;
      const removedSelection = s.selectedCardId === `text_${id}` || s.selectedCardId?.startsWith(`slot_${id}_`);
      return {
        ...projectActive(tracks, nextActive),
        ...(s.activeTrackId === id || removedSelection ? { selectedCardId: null } : {}),
        hoveredCardId: null,
      };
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
        if (patch.lineHeight !== undefined) {
          nextKf['lineHeight'] = addOrUpdateKeyframe(nextKf['lineHeight'] ?? [], s.frame, patch.lineHeight, 'easeInOut');
          updatedKf = true;
        }
        if (patch.letterSpacing !== undefined) {
          nextKf['letterSpacing'] = addOrUpdateKeyframe(nextKf['letterSpacing'] ?? [], s.frame, patch.letterSpacing, 'easeInOut');
          updatedKf = true;
        }
        if (patch.cornerRadius !== undefined) {
          nextKf['cornerRadius'] = addOrUpdateKeyframe(nextKf['cornerRadius'] ?? [], s.frame, patch.cornerRadius, 'easeInOut');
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
    const nextTotal = computeTotalFrames(s.duration, nextFps);
    return {
      fps: nextFps,
      totalFrames: nextTotal,
      frame: Math.min(nextTotal - 1, Math.max(0, Math.round(currentTime * nextFps))),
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
    const nextTotal = computeTotalFrames(nextDuration, s.fps);
    return {
      duration: nextDuration,
      totalFrames: nextTotal,
      frame: Math.min(nextTotal - 1, Math.max(0, s.frame)),
    };
  }),
  toggleSafeArea: () => set((s) => ({ safeArea: !s.safeArea })),
  setSafeZoneMode: (mode) => set(() => ({ safeZoneMode: mode, safeArea: true })),
  setStudioLighting: (preset) => set(() => ({ studioLighting: preset })),
  setBackground: (patch) => set((s) => {
    if (
      'imageUrl' in patch &&
      s.background.imageUrl?.startsWith('blob:') &&
      s.background.imageUrl !== patch.imageUrl &&
      !isMediaReferencedInHistory(null, s.background.imageUrl)
    ) {
      try { URL.revokeObjectURL(s.background.imageUrl); } catch {}
    }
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
  setLogo: (patch) => set((s) => {
    if (
      'url' in patch &&
      s.logo.url?.startsWith('blob:') &&
      s.logo.url !== patch.url &&
      !isMediaReferencedInHistory(null, s.logo.url)
    ) {
      try { URL.revokeObjectURL(s.logo.url); } catch {}
    }
    return { logo: { ...s.logo, ...patch } };
  }),
  setAudioUrl: (url) => set((s) => {
    if (
      s.audioUrl?.startsWith('blob:') &&
      s.audioUrl !== url &&
      !isMediaReferencedInHistory(null, s.audioUrl)
    ) {
      try { URL.revokeObjectURL(s.audioUrl); } catch {}
    }
    return { audioUrl: url };
  }),
  setCaptions: (patch) => set((s) => ({ captions: { ...s.captions, ...patch } })),

  addAssets: async (items) => {
    const epoch = rehydrateEpoch;
    const ready = await Promise.all(items.map(async ({ blob, ...item }) => {
      if (!blob) return item;
      const blobId = newMediaId();
      try {
        await idbPut(blobId, blob);
        return { ...item, blobId };
      } catch {
        if (item.url.startsWith('blob:')) URL.revokeObjectURL(item.url);
        markSaveError('Could not store uploaded media. Check browser storage and retry.', false);
        return null;
      }
    }));
    if (rehydrateEpoch !== epoch) {
      for (const item of ready) if (item?.url.startsWith('blob:')) URL.revokeObjectURL(item.url);
      return;
    }
    const toRevokeAfter: string[] = [];
    set((s) => {
    const next = s.assets.slice();
    for (const item of ready) {
      if (!item) continue;
      const demoIndex = next.findIndex((asset) => asset.origin === 'demo');
      const origin: 'remote' | 'upload' = item.blobId || item.url.startsWith('blob:') ? 'upload' : 'remote';
      if (demoIndex >= 0) {
        const previous = next[demoIndex];
        if (
          previous.url?.startsWith('blob:') &&
          previous.url !== item.url &&
          !isMediaReferencedInHistory(previous.id, previous.url) &&
          !next.some((a, i) => i !== demoIndex && a.url === previous.url)
        ) {
          toRevokeAfter.push(previous.url);
        }
        next[demoIndex] = { ...previous, ...item, blobId: item.blobId, visible: true, origin, crop: undefined };
      } else {
        const id = nid('asset');
        next.push({ ...item, id, visible: true, origin });
      }
    }
    return { assets: next };
    });
    for (const url of toRevokeAfter) {
      try { URL.revokeObjectURL(url); } catch {}
    }
  },
  // Set the image at a specific slot; appends if the slot is the next empty one.
  // A new image gets a fresh (centre) crop — the old focal point rarely fits it.
  replaceAssetAt: async (index, item) => {
    if (!Number.isInteger(index) || index < 0 || index > 500) return;
    const { blob, ...it } = item;
    const epoch = rehydrateEpoch;
    const version = (slotUploadVersions.get(index) ?? 0) + 1;
    slotUploadVersions.set(index, version);
    let blobId: string | undefined;
    if (blob) {
      blobId = newMediaId();
      try { await idbPut(blobId, blob); }
      catch {
        if (it.url.startsWith('blob:')) try { URL.revokeObjectURL(it.url); } catch {}
        markSaveError('Could not store uploaded media. Check browser storage and retry.', false);
        return;
      }
    }
    if (rehydrateEpoch !== epoch || slotUploadVersions.get(index) !== version) {
      if (it.url.startsWith('blob:')) try { URL.revokeObjectURL(it.url); } catch {}
      return;
    }
    const origin: 'remote' | 'upload' = blob || it.url.startsWith('blob:') ? 'upload' : 'remote';
    let urlToRevoke: string | null = null;
    set((s) => {
      const next = s.assets.slice();
      while (next.length <= index) {
        const idx = next.length;
        next.push({ id: nid('asset'), name: `Slot ${idx + 1}`, url: '', kind: 'image', visible: true, origin: 'remote' });
      }
      const prev = next[index];
      const inHistory = prev ? isMediaReferencedInHistory(prev.id, prev.url) : false;
      const sharedInAssets = prev?.url ? next.some((a, i) => i !== index && a.url === prev.url) : false;
      if (prev?.url?.startsWith('blob:') && prev.url !== it.url && !inHistory && !sharedInAssets) {
        urlToRevoke = prev.url;
      }
      const prevShared = prev?.origin === 'upload' && (inHistory || isAssetReferencedInOtherProjects(prev.id, activeProjectId()));
      const targetId = prevShared ? nid('asset') : (prev?.id ?? nid('asset'));
      const realName = (it.name && it.name.trim() !== '')
        ? it.name
        : (it.url ? it.url.split('/').pop()?.split('?')[0] : '') || `Slot ${index + 1}`;
      next[index] = { ...prev, id: targetId, blobId, name: realName, url: it.url, kind: it.kind, origin, visible: true, crop: undefined };
      return { assets: next };
    });
    if (urlToRevoke) {
      try { URL.revokeObjectURL(urlToRevoke); } catch {}
    }
  },
  removeAsset: (id) => {
    const current = get().assets;
    const index = current.findIndex((asset) => asset.id === id);
    const a = current[index];
    const inHistory = a ? isMediaReferencedInHistory(a.id, a.url) : false;
    if (a?.url?.startsWith('blob:') && !inHistory) URL.revokeObjectURL(a.url);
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
      if (from === to || from < 0 || from >= s.assets.length) return s;
      const next = s.assets.slice();
      const [moved] = next.splice(from, 1);
      const clampedTo = Math.max(0, Math.min(next.length, to));
      next.splice(clampedTo, 0, moved);
      return { assets: next };
    }),
  clearAssets: () => {
    rehydrateEpoch += 1;
    for (const a of get().assets) {
      const inHistory = isMediaReferencedInHistory(a.id, a.url);
      if (a.url?.startsWith('blob:') && !inHistory) {
        try { URL.revokeObjectURL(a.url); } catch {}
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
  hydrate: (partial) => {
    rehydrateEpoch++;
    set((s) => {
      // Preserve uploaded assets even when their persisted url is '' so rehydrateUploads()
      // can rebuild their blob: URLs from IndexedDB.
      const assets = (partial.assets ?? s.assets).filter(
        (asset) => asset.origin === 'upload' || (Boolean(asset.url) && !isDemoAssetSource(asset)),
      );
      const realAssetIds = new Set(assets.map((asset) => asset.id));
      seedIdCounter(assets);
      if (Array.isArray(partial.effects)) {
        seedIdCounter(partial.effects.map((e) => ({ id: e.instanceId })));
      }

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
        .filter((t) => t.kind === 'text' || t.kind === 'adjustment' || t.kind === 'image' || (typeof t.templateId === 'string' && t.templateId in templates))
        .map((t) => {
          if (t.kind === 'text') {
            return {
              ...makeTextTrack(t.name || 'Heading', t),
              ...t,
              id: t.id || nid('track'),
              transform: { ...DEFAULT_TRACK_TRANSFORM, ...(t.transform ?? {}) },
            };
          }
          if (t.kind === 'adjustment') {
            return {
              ...makeAdjustmentTrack(t.name || 'Adjustment', t),
              ...t,
              id: t.id || nid('track'),
              transform: { ...DEFAULT_TRACK_TRANSFORM, ...(t.transform ?? {}) },
            };
          }
          if (t.kind === 'image') {
            return {
              ...makeImageTrack(t.name || 'Image', t),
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

      const nextDuration = partial.duration ?? s.duration;
      const nextFps = partial.fps ?? s.fps;
      const nextAudioUrl = 'audioUrl' in partial ? partial.audioUrl : s.audioUrl;

      const nextUrls = new Set<string>();
      for (const a of assets) if (a.url?.startsWith('blob:')) nextUrls.add(a.url);
      if (background.imageUrl?.startsWith('blob:')) nextUrls.add(background.imageUrl);
      if ((partial.logo?.url ?? s.logo.url)?.startsWith('blob:')) nextUrls.add((partial.logo?.url ?? s.logo.url)!);
      if (nextAudioUrl?.startsWith('blob:')) nextUrls.add(nextAudioUrl);

      const prevCandidates: string[] = [];
      for (const a of s.assets) if (a.url?.startsWith('blob:')) prevCandidates.push(a.url);
      if (s.background.imageUrl?.startsWith('blob:')) prevCandidates.push(s.background.imageUrl);
      if (s.logo.url?.startsWith('blob:')) prevCandidates.push(s.logo.url);
      if (s.audioUrl?.startsWith('blob:')) prevCandidates.push(s.audioUrl);
      for (const url of prevCandidates) {
        if (!nextUrls.has(url) && !isMediaReferencedInHistory(null, url)) {
          try { URL.revokeObjectURL(url); } catch {}
        }
      }

      return {
        ...s,
        ...partial,
        totalFrames: computeTotalFrames(nextDuration, nextFps),
        background,
        assets,
        captions,
        ...projectActive(safeTracks, activeId),
        frame: 0, // always start at the clip head
      };
    });
  },

  // Back to the built-in defaults, for "new project". Uploaded bytes in
  // IndexedDB are deliberately NOT deleted: they still belong to the scenes of
  // other projects, which reference them by asset id.
  resetScene: () => {
    revokeSceneBlobUrls(get());
    rehydrateEpoch++;
    const next = initialSceneState();
    set(() => ({ ...next, totalFrames: computeTotalFrames(next.duration, next.fps) }));
  },
  blankScene: () => {
    revokeSceneBlobUrls(get());
    rehydrateEpoch++;
    const next = blankSceneState();
    set(() => ({ ...next, totalFrames: computeTotalFrames(next.duration, next.fps) }));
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
        const blob = await idbGet(a.blobId ?? a.id).catch(() => undefined);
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
    const applied = new Set<string>();
    set((s) => ({
      assets: s.assets.map((a) => {
        const u = urls.get(a.id);
        if (a.origin === 'upload' && u) {
          applied.add(a.id);
          return { ...a, url: u };
        }
        return a;
      }),
    }));
    for (const r of resolved) {
      if (r.url.startsWith('blob:') && !applied.has(r.id)) {
        try { URL.revokeObjectURL(r.url); } catch {}
      }
    }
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
      let thumbnail: string | undefined;
      try {
        thumbnail = getRendererInstance()?.captureFrame?.(s.frame, 'jpeg');
      } catch { /* ignore capture error */ }
      const preset: CustomPreset = {
        id: `custom_${Date.now().toString(36)}_${s.customPresets.length}`,
        name,
        templateId: s.activeTemplateId,
        values: { ...s.values },
        easing: s.easing,
        ...(thumbnail ? { thumbnail } : {}),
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
    set((s) => {
      const activeTrack = s.tracks.find((t) => t.id === s.activeTrackId);
      const defaultScope = activeTrack?.kind === 'adjustment' ? (`track:${activeTrack.id}` as const) : undefined;
      return {
        effects: [
          ...s.effects,
          { instanceId: nid('fx'), effectId, enabled: true, values: { ...values }, ...(defaultScope ? { scope: defaultScope } : {}) },
        ],
      };
    }),
  setEffectScope: (instanceId, scope) =>
    set((s) => ({
      effects: s.effects.map((e) => (e.instanceId === instanceId ? { ...e, scope } : e)),
    })),
  removeEffect: (instanceId) =>
    set((s) => {
      const nextEffects = s.effects.filter((e) => e.instanceId !== instanceId);
      const patch = trackPatchForEffectToggle(instanceId, false);
      const active = s.tracks.find((t) => t.id === s.activeTrackId);
      const target = (active && active.kind !== 'text' ? active : s.tracks.find((t) => t.kind !== 'text'));
      if (patch && target) {
        return {
          ...withTrack(s, target.id, { values: { ...(target.values || {}), ...patch } }),
          effects: nextEffects,
        };
      }
      return { effects: nextEffects };
    }),
  toggleEffect: (instanceId) =>
    set((s) => {
      const target = s.effects.find((e) => e.instanceId === instanceId);
      const nextEnabled = target ? !target.enabled : true;
      const nextEffects = s.effects.map((e) =>
        e.instanceId === instanceId ? { ...e, enabled: nextEnabled } : e
      );
      const patch = trackPatchForEffectToggle(instanceId, nextEnabled);
      const active = s.tracks.find((t) => t.id === s.activeTrackId);
      const trackTarget = (active && active.kind !== 'text' ? active : s.tracks.find((t) => t.kind !== 'text'));
      if (patch && trackTarget) {
        return {
          ...withTrack(s, trackTarget.id, { values: { ...(trackTarget.values || {}), ...patch } }),
          effects: nextEffects,
        };
      }
      return { effects: nextEffects };
    }),
  reorderEffects: (from, to) =>
    set((s) => {
      if (from === to || from < 0 || from >= s.effects.length) return s;
      const next = s.effects.slice();
      const [moved] = next.splice(from, 1);
      const clampedTo = Math.max(0, Math.min(next.length, to));
      next.splice(clampedTo, 0, moved);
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
    let autoSelected = false;
    if (!kf) {
      const activeTrack = s.tracks.find((t) => t.id === s.activeTrackId);
      if (activeTrack?.keyframes) {
        for (const [prop, kfs] of Object.entries(activeTrack.keyframes)) {
          const matchingKf = kfs.find((k) => k.frame === s.frame);
          if (matchingKf) {
            track = activeTrack;
            sel = { trackId: activeTrack.id, property: prop, keyframeId: matchingKf.id };
            kf = matchingKf;
            autoSelected = true;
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
      ...(autoSelected ? { selectedKeyframe: sel } : {}),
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
    const totalFrames = computeTotalFrames(s.duration, s.fps);
    const clampedFrame = Math.max(0, Math.min(totalFrames - 1, Math.round(destFrame)));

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
    const sel = s.selectedKeyframe;
    if (!sel) return false;
    const track = s.tracks.find((t) => t.id === sel.trackId);
    const channel = track?.keyframes?.[sel.property];
    const kf = channel?.find((k) => k.id === sel.keyframeId);
    if (!track || !kf) return false;

    const totalFrames = computeTotalFrames(s.duration, s.fps);
    const targetF = Math.max(0, Math.min(totalFrames - 1, Math.round(kf.frame + frameOffset)));
    const keyframes = { ...(track.keyframes ?? {}) };
    const updatedChannel = addOrUpdateKeyframe(
      keyframes[sel.property] ?? [],
      targetF,
      kf.value,
      kf.easing ?? 'easeInOut',
      kf.bezier,
    );
    keyframes[sel.property] = updatedChannel;
    const dupKf = updatedChannel.find((k) => k.frame === targetF);
    const propLabel = sel.property.startsWith('values.')
      ? sel.property.replace('values.', '')
      : sel.property.replace('transform.', '');
    set({
      ...withTrack(s, track.id, { keyframes }),
      selectedKeyframe: dupKf
        ? { trackId: track.id, property: sel.property, keyframeId: dupKf.id }
        : s.selectedKeyframe,
      keyframeNotification: `Duplicated ${propLabel} keyframe to Frame ${targetF}`,
    });
    return true;
  },

  cutSelectedKeyframe: () => {
    let didCut = false;
    set((s) => {
      const sel = s.selectedKeyframe;
      if (!sel) return s;
      const track = s.tracks.find((t) => t.id === sel.trackId);
      const channel = track?.keyframes?.[sel.property];
      const kf = channel?.find((k) => k.id === sel.keyframeId);
      if (!track || !channel || !kf) return s;
      const updatedChannel = removeKeyframeById(channel, sel.keyframeId);
      const nextKeyframes = { ...track.keyframes };
      if (updatedChannel.length === 0) delete nextKeyframes[sel.property];
      else nextKeyframes[sel.property] = updatedChannel;
      const propLabel = sel.property.startsWith('values.')
        ? sel.property.replace('values.', '')
        : sel.property.replace('transform.', '');
      didCut = true;
      return {
        ...withTrack(s, track.id, { keyframes: nextKeyframes }),
        keyframeClipboard: {
          property: sel.property,
          value: kf.value,
          easing: kf.easing,
          bezier: kf.bezier,
          sourceTrackId: track.id,
          sourceTrackName: track.name,
          sourceFrame: kf.frame,
          sourceLabel: propLabel,
        },
        keyframeNotification: `Cut ${propLabel} keyframe`,
        selectedKeyframe: null,
      };
    });
    return didCut;
  },

  deleteSelectedKeyframe: () => {
    let didDelete = false;
    set((s) => {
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
      if (!sel) return s;
      const track = s.tracks.find((t) => t.id === sel!.trackId);
      const channel = track?.keyframes?.[sel.property];
      if (!track || !channel) return s;
      const updatedChannel = removeKeyframeById(channel, sel.keyframeId);
      const nextKeyframes = { ...track.keyframes };
      if (updatedChannel.length === 0) delete nextKeyframes[sel.property];
      else nextKeyframes[sel.property] = updatedChannel;
      didDelete = true;
      return {
        ...withTrack(s, track.id, { keyframes: nextKeyframes }),
        keyframeNotification: `Deleted keyframe`,
        selectedKeyframe: null,
      };
    });
    return didDelete;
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
      const totalFrames = computeTotalFrames(s.duration, s.fps);
      const clampedFrame = Math.max(0, Math.min(totalFrames - 1, Math.round(newFrame)));
      const updatedChannel = moveKeyframeToFrame(channel, keyframeId, clampedFrame);
      return withTrack(s, trackId, {
        keyframes: { ...track.keyframes, [property]: updatedChannel },
      });
    }),

  setKeyframeEasing: (trackId, property, keyframeId, easing, bezier) =>
    set((s) => {
      const track = s.tracks.find((t) => t.id === trackId);
      if (!track || !track.keyframes) return s;
      const channel = track.keyframes[property];
      if (!channel) return s;
      const updatedChannel = channel.map((k) =>
        k.id === keyframeId ? { ...k, easing, ...(bezier ? { bezier } : {}) } : k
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
          else if (property === 'lineHeight') val = track.lineHeight ?? 1.15;
          else if (property === 'letterSpacing') val = track.letterSpacing ?? 0;
          else if (property === 'cornerRadius') val = track.cornerRadius ?? 0;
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

  };
});
