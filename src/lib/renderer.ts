import * as PIXI from 'pixi.js';
import 'pixi.js/advanced-blend-modes';

// Silence Pixi deprecation warnings in console
if (PIXI.deprecation) {
  PIXI.deprecation.quiet = true;
}
import type { LayerTransform } from '@/lib/types';
import { getTemplate, layerCountFor } from '@/templates';
import { getEffect, effectDefaults } from '@/effects';
import { applyPixiUniforms, clearPixiFilterCache, dropPixiFilters, pixiFiltersFor } from '@/effects/adapters/pixi';
import { useSceneStore, type SceneState } from '@/store/useSceneStore';
import { resolveEasing } from '@/lib/easing';
import { assetIndexForSlot, clamp, hash2, lerp } from '@/lib/motion';
import { DEFAULT_KINETIC_SETTINGS, resolveTrackTime, resolveTrackKeyframeState, trackAssetIndices, trackWindow, type MotionTrack } from '@/lib/tracks';
import { applyEntrance2D, applyExit2D, buildTransformLifecycle } from '@/lib/transitions';
import { cardAspectFor, coverCrop, cropKey, type CropFocus } from '@/lib/crop';
import { advanceVideoForExport, createCardVideo, isVideoSource, prepareVideoForSequentialExport, whenVideoReady } from '@/lib/videoTexture';
import { advancedRasterSize, gradientRasterMaxEdge, gradientSignature, normalizeGradientSpec, paintGradientCanvas } from '@/lib/gradient';
import type { CardSlotBounds } from '@/lib/rendererTypes';
import { resolveCardOverrides } from '@/lib/cardOverrides';
import { applySecondaryDynamics2D, morphPose2D, resolveMorphWindow } from '@/lib/morph';
import { parseHexColor, layoutKineticUnits } from '@/lib/textLayout';
import { applyKineticModifiers, sampleTextCharacter } from '@/lib/textCharacterAnimations';
import { SPRITE_BASE, PLACEHOLDER_FILL, PLACEHOLDER_LABEL, type Slot, taperCorners, type TrackRT, scaleTint, makePlaceholderTexture } from '@/lib/renderer2d/helpers';



export class SceneRenderer {
  app: PIXI.Application;
  onDirty?: () => void;   // preview loop hooks this to redraw once after async loads
  private content = new PIXI.Container();       // bg + motion (effects applied here)
  private bg = new PIXI.Graphics();
  private gradientSprite = new PIXI.Sprite();
  private bgSprite = new PIXI.Sprite();          // image / card-reflected background
  private bgBlur = new PIXI.BlurFilter({ strength: 28, quality: 4 });
  private motion = new PIXI.Container();         // card sprites
  private overlay = new PIXI.Container();        // logo/safe-area (unfiltered)
  private safeGfx = new PIXI.Graphics();
  private lightboxGfx = new PIXI.Graphics();
  private logoSprite: PIXI.Sprite | null = null;
  private logoUrl = '';
  private logoTex: PIXI.Texture | null = null;
  private placeholder!: PIXI.Texture;
  private textureCache = new Map<string, PIXI.Texture>();
  private texturePromises = new Map<string, Promise<PIXI.Texture | null>>();
  private croppedCache = new Map<string, PIXI.Texture>(); // cover-crop views over cached base textures
  private videoEls = new Map<string, HTMLVideoElement>();  // live <video> per url, for playback + cleanup
  private videoAccessOrder: string[] = []; // LRU tracking for video elements
  private readonly MAX_VIDEO_ELEMENTS = 12; // cap to avoid GPU memory pressure
  private exportVideoFrames = new Map<string, { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; texture: PIXI.Texture }>();
  private liveVideoTextures = new Map<string, PIXI.Texture>();
  // One runtime per motion track, keyed by track id. `motion` holds their
  // containers; zIndex mirrors the store's track order.
  private trackRTs = new Map<string, TrackRT>();
  private cardSlotBoundsList: CardSlotBounds[] = [];
  private ready = false;
  private destroyed = false;
  private isExporting = false;

  public setExporting(exporting: boolean) {
    this.isExporting = exporting;
  }

  private lastFxSig = '';
  private bgImageUrl = '';                        // last-loaded uploaded bg url
  private bgImageTex: PIXI.Texture | null = null;
  private gradientCanvas: HTMLCanvasElement | null = null;
  private gradientTexture: PIXI.Texture | null = null;
  private gradientKey = '';
  private syncAssetsTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.app = new PIXI.Application();
  }

  // Debounced syncAssets to batch rapid asset changes (e.g., drag-drop multiple files)
  private scheduleSyncAssets(): void {
    if (this.syncAssetsTimer) return;
    this.syncAssetsTimer = setTimeout(() => {
      this.syncAssetsTimer = null;
      if (this.ready && !this.destroyed) this.syncAssets();
    }, 0);
  }

  // Public method to trigger debounced sync
  requestSyncAssets(): void {
    this.scheduleSyncAssets();
  }

  async init(canvas: HTMLCanvasElement) {
    if (this.destroyed) return;
    const { width, height } = useSceneStore.getState();
    const baseInit = {
      canvas,
      width,
      height,
      backgroundAlpha: 0,
      antialias: true,
      autoStart: false,          // we drive rendering ourselves
      preference: 'webgl' as const,
      resolution: 1,
      useBackBuffer: true,
      preserveDrawingBuffer: true, // so toDataURL reads real pixels during export
    };
    try {
      await this.app.init({
        ...baseInit,
        powerPreference: 'high-performance', // hint the browser to use the discrete GPU
      });
    } catch {
      if (this.destroyed) return;
      this.app = new PIXI.Application();
      try {
        await this.app.init({ ...baseInit, powerPreference: 'low-power' });
      } catch {
        if (this.destroyed) return;
        this.app = new PIXI.Application();
        await this.app.init({ ...baseInit, antialias: false });
      }
    }

    if (this.destroyed || !this.app?.renderer) return;

    this.motion.sortableChildren = true;
    this.bgSprite.anchor.set(0.5);
    this.gradientSprite.anchor.set(0.5);
    this.gradientSprite.visible = false;
    this.bgSprite.visible = false;
    this.bgSprite.filters = [this.bgBlur];
    this.content.addChild(this.bg, this.gradientSprite, this.bgSprite, this.motion);
    this.app.stage.addChild(this.content, this.overlay);
    this.overlay.addChild(this.safeGfx, this.lightboxGfx);

    const placeholder = makePlaceholderTexture(this.app);
    if (!placeholder) {
      // Without a GL context there is nothing to render. Failing here, loud and
      // clear, is better than carrying on with a half-built renderer and blowing
      // up downstream at a site that fails to explain the underlying cause.
      this.ready = false;
      throw new Error(
        'SceneRenderer: browser denied WebGL context '
        + '(likely exhausted by other canvases on the page).',
      );
    }
    this.placeholder = placeholder;
    this.ready = true;
    this.resize(width, height);
    this.syncAssets();
  }

  resize(width: number, height: number, resolution = 1) {
    if (!this.ready || this.destroyed || !this.app?.renderer) return;
    try {
      this.app.renderer.resize(width, height, resolution);
      this.motion.position.set(width / 2, height / 2);
      this.bgSprite.position.set(width / 2, height / 2);
      this.gradientSprite.position.set(width / 2, height / 2);
      this.content.filterArea = new PIXI.Rectangle(0, 0, width, height);
      this.overlay.position.set(0, 0);
    } catch { /* noop */ }
  }

  // ---- asset / slot management ----
  // Loads via HTMLImageElement instead of PIXI.Assets: uploads are blob: URLs
  // with no file extension, which Assets can't route to a parser (resolves null).
  // Video assets decode into a VideoSource whose texture auto-updates each frame.
  private loadTexture(url: string, kind?: string): Promise<PIXI.Texture | null> {
    const cached = this.textureCache.get(url);
    if (cached) {
      if (this.videoEls.has(url)) this.markVideoAccessed(url);
      return Promise.resolve(cached);
    }
    const pending = this.texturePromises.get(url);
    if (pending) return pending;
    const promise = this.decodeTexture(url, kind)
      .finally(() => { this.texturePromises.delete(url); });
    this.texturePromises.set(url, promise);
    return promise;
  }

  private isTextureBoundToActiveSlot(tex: PIXI.Texture | undefined): boolean {
    if (!tex) return false;
    for (const rt of this.trackRTs.values()) {
      for (const slot of rt.slots) {
        if (slot.sprite.texture === tex || slot.sprite.texture?.source === tex.source) return true;
        if (slot.mesh && (slot.mesh.texture === tex || slot.mesh.texture?.source === tex.source)) return true;
      }
    }
    return false;
  }

  private markVideoAccessed(url: string): void {
    // Move to end (most recently used)
    const idx = this.videoAccessOrder.indexOf(url);
    if (idx >= 0) this.videoAccessOrder.splice(idx, 1);
    this.videoAccessOrder.push(url);

    // Evict oldest unbound video(s) when over capacity; never destroy a texture
    // currently bound to an active slot.
    let scanIdx = 0;
    while (this.videoAccessOrder.length > this.MAX_VIDEO_ELEMENTS && scanIdx < this.videoAccessOrder.length) {
      const candidateUrl = this.videoAccessOrder[scanIdx];
      if (candidateUrl === url) {
        scanIdx++;
        continue;
      }
      const cachedTex = this.textureCache.get(candidateUrl);
      const liveTex = this.liveVideoTextures.get(candidateUrl);
      if (this.isTextureBoundToActiveSlot(cachedTex) || this.isTextureBoundToActiveSlot(liveTex)) {
        scanIdx++;
        continue;
      }

      this.videoAccessOrder.splice(scanIdx, 1);
      const video = this.videoEls.get(candidateUrl);
      if (video) {
        try { video.pause(); video.removeAttribute('src'); video.load(); } catch { /* noop */ }
        this.videoEls.delete(candidateUrl);
      }
      liveTex?.destroy(true);
      this.liveVideoTextures.delete(candidateUrl);
      if (cachedTex) {
        try { cachedTex.destroy(true); } catch { /* noop */ }
        this.textureCache.delete(candidateUrl);
      }
      const cropPrefix = `${candidateUrl}|`;
      for (const [ck, ctex] of this.croppedCache) {
        if (ck.startsWith(cropPrefix)) {
          try { ctex.destroy(false); } catch { /* noop */ }
          this.croppedCache.delete(ck);
        }
      }
      this.invalidateTracks();
    }
  }

  private async decodeTexture(url: string, kind?: string): Promise<PIXI.Texture | null> {
    const cached = this.textureCache.get(url);
    if (cached) {
      if (this.videoEls.has(url)) this.markVideoAccessed(url);
      return cached;
    }
    let createdVideo: HTMLVideoElement | null = null;
    try {
      if (isVideoSource(url, kind)) {
        const existing = this.videoEls.get(url);
        const video = existing ?? createCardVideo(url);
        if (!existing) createdVideo = video;
        this.videoEls.set(url, video);
        this.markVideoAccessed(url);
        await whenVideoReady(video); // videoWidth/height valid past here
        if (!this.ready || this.destroyed) {
          try { video.pause(); video.removeAttribute('src'); video.load(); video.remove(); } catch {}
          this.videoEls.delete(url);
          return null;
        }
        // updateFPS:0 → re-upload the frame on every render (Ticker-driven).
        const source = new PIXI.VideoSource({ resource: video, autoPlay: true, loop: true, muted: true, updateFPS: 0 });
        const tex = new PIXI.Texture({ source });
        this.textureCache.set(url, tex);
        video.play().catch(() => { /* autoplay blocked — stays on first frame */ });
        return tex;
      }
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = url;
      const decoded = await img.decode().then(() => true).catch(() => false);
      if (!decoded || !this.ready || this.destroyed || img.naturalWidth === 0) return null;
      const tex = PIXI.Texture.from(img);
      this.textureCache.set(url, tex);
      return tex;
    } catch {
      if (createdVideo && !this.textureCache.has(url)) {
        this.videoEls.delete(url);
        try { createdVideo.pause(); createdVideo.removeAttribute('src'); createdVideo.load(); createdVideo.remove(); } catch {}
      }
      return null; // unreadable/revoked URL — caller keeps the placeholder
    }
  }

  // Cover-fit a loaded texture into the template's card shape: a cropped view
  // (no stretch) anchored at the asset's focal point. Cached per url/aspect/focus.
  private croppedView(url: string, base: PIXI.Texture, aspect: number, crop?: CropFocus): PIXI.Texture {
    const key = cropKey(url, aspect, crop);
    const hit = this.croppedCache.get(key);
    if (hit) return hit;
    if (!base || !base.width || !base.height || base.width <= 0 || base.height <= 0) return base;
    const { fx, fy, fw, fh } = coverCrop(base.width, base.height, aspect, crop);
    if (fw <= 0 || fh <= 0 || isNaN(fx) || isNaN(fy) || isNaN(fw) || isNaN(fh)) return base;
    const clampFx = Math.max(0, Math.min(base.width - 1, Math.floor(fx)));
    const clampFy = Math.max(0, Math.min(base.height - 1, Math.floor(fy)));
    const clampFw = Math.max(1, Math.min(base.width - clampFx, Math.floor(fw)));
    const clampFh = Math.max(1, Math.min(base.height - clampFy, Math.floor(fh)));
    try {
      const tex = new PIXI.Texture({ source: base.source, frame: new PIXI.Rectangle(clampFx, clampFy, clampFw, clampFh) });
      this.croppedCache.set(key, tex);
      return tex;
    } catch {
      return base;
    }
  }

  private lastSyncTracksRef: unknown = null;
  private lastSyncAssetsRef: unknown = null;
  private lastSyncBgUrl: string | null = null;
  private lastSyncLogoUrl: string | null = null;
  private lastSyncDims = '';
  private lastSyncCardShape: unknown = null;

  // Reconcile the GPU track list against the store, then rebuild each track's
  // sprite pool. Container order inside `motion` is the stacking order, so a
  // track later in the array draws over the ones before it.
  syncAssets(force = false) {
    if (!this.ready) return;
    const s = useSceneStore.getState();
    const dimsKey = `${s.width}x${s.height}`;
    if (
      !force &&
      s.tracks === this.lastSyncTracksRef &&
      s.assets === this.lastSyncAssetsRef &&
      (s.background.imageUrl ?? null) === this.lastSyncBgUrl &&
      (s.logo.url ?? null) === this.lastSyncLogoUrl &&
      dimsKey === this.lastSyncDims &&
      s.cardShape === this.lastSyncCardShape
    ) {
      return;
    }
    this.lastSyncTracksRef = s.tracks;
    this.lastSyncAssetsRef = s.assets;
    this.lastSyncBgUrl = s.background.imageUrl ?? null;
    this.lastSyncLogoUrl = s.logo.url ?? null;
    this.lastSyncDims = dimsKey;
    this.lastSyncCardShape = s.cardShape;

    // drop runtimes for tracks that no longer exist
    const activeTrackIds = new Set(s.tracks.map((t) => t.id));
    for (const [id, rt] of this.trackRTs) {
      if (!activeTrackIds.has(id)) {
        rt.kineticUnits?.forEach((u) => { try { u.blurFilter?.destroy(); } catch {} });
        if (rt.maskSprite) {
          this.motion.removeChild(rt.maskSprite);
          rt.maskSprite.destroy();
          rt.maskSprite = undefined;
        }
        rt.maskTex?.destroy(true);
        rt.maskTex = undefined;
        try { rt.maskBlur?.destroy(); } catch {}
        rt.maskBlur = undefined;
        rt.container.destroy({ children: true });
        this.trackRTs.delete(id);
      }
    }

    s.tracks.forEach((track, order) => {
      let rt = this.trackRTs.get(track.id);
      if (!rt) {
        const container = new PIXI.Container();
        container.sortableChildren = true; // per-track depth sorting
        this.motion.addChild(container);
        rt = { container, slots: [], assetSig: '', countSig: -1 };
        this.trackRTs.set(track.id, rt);
      }
      rt.container.zIndex = order;
      if (track.kind === 'text') {
        while (rt.slots.length > 0) {
          const slot = rt.slots.pop()!;
          slot.captionText?.destroy();
          slot.mesh?.destroy({ children: true });
          slot.sprite.destroy({ children: true });
        }
        rt.countSig = -1;
        rt.assetSig = '';
        if (!rt.textNode) {
          rt.textNode = new PIXI.Text({
            text: track.text ?? 'Heading',
            style: {
              fill: track.color ? `#${track.color.replace(/^#/, '')}` : '#ffffff',
              fontSize: track.fontSize ?? 48,
              fontFamily: track.font ? (track.font.includes(' ') && !track.font.includes('"') ? `"${track.font}", sans-serif` : `${track.font}, sans-serif`) : 'Inter, sans-serif',
            },
          });
          rt.textNode.anchor.set(0.5);
          rt.container.addChild(rt.textNode);
        }
      } else {
        if (rt.textNode) {
          rt.textNode.destroy();
          rt.textNode = undefined;
        }
        if (rt.kineticUnits) {
          for (const u of rt.kineticUnits) {
            u.blurFilter?.destroy();
            u.node.destroy({ children: true });
          }
          rt.kineticUnits = undefined;
        }
        if (rt.kineticMask) {
          rt.kineticMask.destroy();
          rt.kineticMask = undefined;
        }
        if (rt.kineticContainer) {
          rt.kineticContainer.destroy({ children: true });
          rt.kineticContainer = undefined;
        }
        rt.kineticSig = undefined;
        if (track.kind === 'image') {
          this.syncImageTrackSlot(track, rt);
        } else if (track.kind !== 'adjustment') {
          this.syncTrackSlots(track, rt, s);
        }
      }
    });
    this.motion.sortChildren();
  }

  private syncImageTrackSlot(track: MotionTrack, rt: TrackRT) {
    const url = track.imageUrl ?? '';
    const sig = `img|${url}`;
    if (rt.countSig === 1 && rt.assetSig === sig && rt.slots.length === 1) return;
    rt.countSig = 1;
    rt.assetSig = sig;
    while (rt.slots.length > 1) {
      const slot = rt.slots.pop()!;
      slot.captionText?.destroy();
      slot.mesh?.destroy({ children: true });
      slot.sprite.destroy({ children: true });
    }
    if (rt.slots.length === 0) {
      const sprite = new PIXI.Sprite(this.placeholder);
      sprite.anchor.set(0.5);
      const mask = new PIXI.Graphics();
      sprite.addChild(mask);
      sprite.mask = mask;
      const label = new PIXI.Text({
        text: 'Image',
        style: { fill: PLACEHOLDER_LABEL, fontSize: 42, fontWeight: '600', fontFamily: 'Inter, system-ui, sans-serif' },
      });
      label.anchor.set(0.5);
      sprite.addChild(label);
      rt.container.addChild(sprite);
      rt.slots.push({
        sprite,
        mask,
        label,
        texW: 480,
        texH: 480,
        maskKey: '',
        bindKey: '',
        baseTint: 0xffffff,
        tapered: false,
        taperKey: '',
      });
    }
    const slot = rt.slots[0];
    slot.bindKey = sig;
    if (!url) {
      slot.sprite.texture = this.placeholder;
      slot.baseTint = PLACEHOLDER_FILL;
      slot.sprite.tint = PLACEHOLDER_FILL;
      slot.label.text = 'Image';
      slot.label.visible = true;
      slot.texW = 480;
      slot.texH = 480;
      slot.maskKey = '';
      return;
    }
    slot.baseTint = 0xffffff;
    slot.sprite.tint = 0xffffff;
    this.loadTexture(url).then((tex) => {
      if (!tex || slot.sprite.destroyed || slot.bindKey !== sig) return;
      slot.sprite.texture = tex;
      slot.label.visible = false;
      slot.texW = tex.width;
      slot.texH = tex.height;
      slot.maskKey = '';
      this.onDirty?.();
    }).catch(() => {});
  }

  // Rebuild one track's sprite pool to match its count; slot i binds to the
  // i-th asset OF THIS TRACK'S SLICE (positional, 1:1 with the Assets panel
  // when the track takes everything), or to i % length when the template opts
  // into repeatAssets (high-count fields). Slots past the list cycle the
  // available images; numbered placeholders appear only with zero assets.
  private syncTrackSlots(track: MotionTrack, rt: TrackRT, s: SceneState) {
    const meta = getTemplate(track.templateId).meta;
    const repeat = meta.repeatAssets === true;
    const aspect = cardAspectFor(meta, s.width, s.height, s.cardShape);
    // Asked of the template, not read off its `count` control: a lattice family
    // derives how many cells the canvas needs, so its pool has to follow the
    // canvas. `countSig` below already keys the rebuild on this number, so a
    // resize or a card-size change re-pools on its own.
    const count = layerCountFor(track.templateId, track.values,
      { width: s.width, height: s.height, cardAspect: aspect });
    // Which scene assets feed this track, in track order.
    const indices = trackAssetIndices(track, s.assets);
    const pool = indices.map((i) => s.assets[i]).filter(Boolean);

    const slotAspectFor = (asset?: SceneState['assets'][number]) =>
      asset?.cardRatio && asset.cardRatio !== 'auto' && meta.cardAspect !== 'canvas'
        ? cardAspectFor(meta, s.width, s.height, asset.cardRatio)
        : aspect;

    const assetSig = (repeat ? 'R|' : '') + 'A' + aspect.toFixed(4) + '|' +
      pool.map((a) => {
        const sa = slotAspectFor(a);
        return a.id + ':' + (a.url ?? '') + ':' + a.visible + ':' + sa.toFixed(4) + ':' + cropKey(a.url ?? '', sa, a.crop);
      }).join('|');

    if (count === rt.countSig && assetSig === rt.assetSig) return;
    rt.countSig = count;
    rt.assetSig = assetSig;

    // grow / shrink pool
    while (rt.slots.length < count) {
      const sprite = new PIXI.Sprite(this.placeholder);
      sprite.anchor.set(0.5);
      const mask = new PIXI.Graphics();
      sprite.addChild(mask);
      sprite.mask = mask;
      const label = new PIXI.Text({
        text: '',
        style: { fill: PLACEHOLDER_LABEL, fontSize: 130, fontWeight: '600', fontFamily: 'Inter, system-ui, sans-serif' },
      });
      label.anchor.set(0.5);
      sprite.addChild(label);
      rt.container.addChild(sprite);

      const captionText = new PIXI.Text({
        text: '',
        style: { fill: 0xffffff, fontSize: 24, fontFamily: 'Inter, sans-serif' },
      });
      captionText.anchor.set(0.5, 0);
      captionText.visible = false;
      rt.container.addChild(captionText);

      rt.slots.push({
        sprite,
        mask,
        label,
        captionText,
        texW: 480,
        texH: 600,
        maskKey: '',
        bindKey: '',
        baseTint: 0xffffff,
        tapered: false,
        taperKey: '',
      });
    }
    while (rt.slots.length > count) {
      const slot = rt.slots.pop()!;
      slot.captionText?.destroy();
      // The label may currently be parented to the mesh, so drop the mesh
      // first and let the sprite's own destroy take whatever is still under it.
      slot.mesh?.destroy({ children: true });
      slot.sprite.destroy({ children: true });
    }

    // assign textures — slot i ↔ pool asset i (or i % pool.length when
    // repeating); slots past the list cycle the set; hidden → placeholder
    rt.slots.forEach((slot, i) => {
      let asset = pool[assetIndexForSlot(i, pool.length, repeat)];
      if (!asset && pool.length > 0) asset = pool[i % pool.length];
      slot.assetId = asset?.id;
      slot.assetUrl = asset?.url;
      const slotAspect = slotAspectFor(asset);
      const hasUrl = Boolean(asset && asset.url && asset.url.trim().length > 0);
      const binding = (asset && hasUrl)
        ? `${asset.id}|${cropKey(asset.url, slotAspect, asset.crop)}`
        : `placeholder|${i}|${slotAspect.toFixed(4)}`;
      const bindingChanged = slot.bindKey !== binding;
      slot.bindKey = binding;
      if (!asset || !asset.visible || !hasUrl) {
        slot.sprite.texture = this.placeholder;
        slot.baseTint = PLACEHOLDER_FILL;
        slot.sprite.tint = PLACEHOLDER_FILL;
        slot.label.text = String(i + 1);
        slot.label.visible = true;
        slot.texW = 480; slot.texH = 600; slot.maskKey = '';
      } else {
        if (bindingChanged) {
          // Never leave the previous template's image visible while a new crop
          // is decoding. Local/demo files replace this again in the same tick.
          slot.sprite.texture = this.placeholder;
          slot.baseTint = PLACEHOLDER_FILL;
          slot.sprite.tint = PLACEHOLDER_FILL;
          slot.label.text = String(i + 1);
          slot.label.visible = true;
        }
        slot.baseTint = 0xffffff;
        slot.sprite.tint = 0xffffff;
        const { url, crop, kind } = asset;
        this.loadTexture(url, kind).then((base) => {
          if (!base || slot.sprite.destroyed || slot.bindKey !== binding) return;
          const tex = this.croppedView(url, base, slotAspect, crop);
          slot.sprite.texture = tex;
          slot.label.visible = false;
          slot.texW = tex.width; slot.texH = tex.height; slot.maskKey = '';
          this.onDirty?.(); // texture arrived — an idle preview must redraw
        }).catch(() => {});
      }
    });
  }

  // Force every track to rebuild its pool on the next syncAssets — used when the
  // texture cache is swapped wholesale (video export begin/end) or evicted.
  private invalidateTracks() {
    this.lastSyncTracksRef = null;
    this.lastSyncAssetsRef = null;
    this.trackRTs.forEach((rt) => { rt.assetSig = ''; rt.countSig = -1; });
  }

  // Returns whichever node should carry this frame's pose, swapping the sprite
  // for a perspective mesh (and back) only when the pose crosses into or out of
  // being tapered. The label rides along so a placeholder keeps its number, and
  // the mask cache is invalidated because the mask belongs to the other node.
  private selectNode(
    slot: Slot,
    container: PIXI.Container,
    taper: LayerTransform['taper'] | null,
  ): PIXI.Sprite | PIXI.PerspectiveMesh {
    if (!taper) {
      if (slot.tapered) {
        slot.tapered = false;
        slot.sprite.visible = true;
        if (slot.mesh) slot.mesh.visible = false;
        slot.sprite.addChild(slot.label);
        slot.maskKey = '';
      }
      return slot.sprite;
    }
    if (!slot.mesh) {
      // 10x10 vertices is far more than this needs — the projection is smooth
      // and a card is a few hundred px at most — while staying cheap enough to
      // build mid-animation.
      const mesh = new PIXI.PerspectiveMesh({
        texture: slot.sprite.texture,
        verticesX: 10, verticesY: 10,
        x0: 0, y0: 0, x1: 1, y1: 0, x2: 1, y2: 1, x3: 0, y3: 1,
      });
      const mm = new PIXI.Graphics();
      mesh.addChild(mm);
      slot.mesh = mesh;
      slot.meshMask = mm;
      container.addChild(mesh);
    }
    const mesh = slot.mesh;
    if (mesh.texture !== slot.sprite.texture) { mesh.texture = slot.sprite.texture; slot.taperKey = ''; }
    // Keyed on the texture size too: a crop arriving late changes the corners.
    const key = `${taper.edge}|${taper.ratio.toFixed(4)}|${slot.texW}x${slot.texH}`;
    if (slot.taperKey !== key) {
      slot.taperKey = key;
      const c = taperCorners(slot.texW, slot.texH, taper);
      mesh.setCorners(c[0], c[1], c[2], c[3], c[4], c[5], c[6], c[7]);
    }
    if (!slot.tapered) {
      slot.tapered = true;
      slot.sprite.visible = false;
      mesh.visible = true;
      mesh.addChild(slot.label);
      slot.maskKey = '';
    }
    return mesh;
  }

  private applyMask(
    slot: Slot,
    cornerRadiusPct: number,
    clip?: boolean | LayerTransform['clip'],
    taper?: LayerTransform['taper'] | null,
  ) {
    if (taper) {
      // Under a taper the card is a trapezoid, so a rectangular mask would
      // round the wrong outline entirely. Stencil the actual quad instead.
      // `clip` is deliberately not combined with this: nothing asks for both,
      // and guessing at the intersection would be worse than ignoring it.
      const frac = Math.max(0, Math.min(1, cornerRadiusPct / 100));
      const key = `T|${frac}|${slot.taperKey}`;
      if (slot.maskKey === key) return;
      slot.maskKey = key;
      const mesh = slot.mesh!, mm = slot.meshMask!;
      if (frac === 0) { mesh.mask = null; mm.visible = false; mm.clear(); return; }
      mesh.mask = mm;
      mm.visible = true;
      mm.clear();
      const c = taperCorners(slot.texW, slot.texH, taper);
      const r = (Math.min(slot.texW, slot.texH) / 2) * frac;
      mm.roundShape(
        [{ x: c[0], y: c[1] }, { x: c[2], y: c[3] }, { x: c[4], y: c[5] }, { x: c[6], y: c[7] }],
        r,
      ).fill(0xffffff);
      return;
    }
    return this.applySpriteMask(slot, cornerRadiusPct, clip);
  }

  private applySpriteMask(slot: Slot, cornerRadiusPct: number, clip?: boolean | LayerTransform['clip']) {
    const frac = Math.max(0, Math.min(1, cornerRadiusPct / 100));
    const clipObj = typeof clip === 'boolean' ? (clip ? { x0: 0, y0: 0, x1: 1, y1: 1 } : null) : clip;
    const c = clipObj
      ? {
        x0: Math.max(0, Math.min(1, clipObj.x0)), y0: Math.max(0, Math.min(1, clipObj.y0)),
        x1: Math.max(0, Math.min(1, clipObj.x1)), y1: Math.max(0, Math.min(1, clipObj.y1)),
      }
      : null;
    const partial = !!c && (c.x0 > 0 || c.y0 > 0 || c.x1 < 1 || c.y1 < 1);
    const key = partial ? `${frac}|${c!.x0}|${c!.y0}|${c!.x1}|${c!.y1}` : `${frac}`;
    if (slot.maskKey === key) return; // cached
    slot.maskKey = key;
    if (frac === 0 && !partial) {
      // nothing to stencil → drop the mask entirely (matters at high counts)
      slot.sprite.mask = null;
      slot.mask.visible = false;
      slot.mask.clear();
      return;
    }
    slot.sprite.mask = slot.mask;
    slot.mask.visible = true;
    const w = slot.texW, h = slot.texH;
    slot.mask.clear();
    if (!partial) {
      slot.mask.roundRect(-w / 2, -h / 2, w, h, (Math.min(w, h) / 2) * frac).fill(0xffffff);
      return;
    }
    // Only the uncovered band. Its own corner radius is capped by the band, so
    // a half-revealed rounded card does not round the wipe edge itself — the
    // radius applies to the band, which for the wipe presets (all corner
    // radius 0) is exactly a straight edge.
    const bx = -w / 2 + c!.x0 * w, by = -h / 2 + c!.y0 * h;
    const bw = Math.max(0, (c!.x1 - c!.x0) * w), bh = Math.max(0, (c!.y1 - c!.y0) * h);
    if (bw <= 0 || bh <= 0) { slot.mask.rect(0, 0, 0, 0).fill(0xffffff); return; }
    const r = Math.min((Math.min(w, h) / 2) * frac, Math.min(bw, bh) / 2);
    slot.mask.roundRect(bx, by, bw, bh, r).fill(0xffffff);
  }

  // ---- effects ----
  // Two different rates, deliberately separated.
  //
  // The FILTER LIST only changes when an effect is added, removed, reordered or
  // toggled — so it is rebuilt against a signature of exactly that, and the
  // programs behind it are compiled once and cached by effect id.
  //
  // The UNIFORMS change every frame (uTime advances even when nothing else
  // does), so they are written unconditionally, and writing them is just moving
  // floats. The old code lumped the two together and rebuilt filters whenever
  // any VALUE changed, which under the old contract cost nothing and under this
  // one would recompile a shader on every pixel of a dragged slider.
  private syncEffects(frame: number) {
    const s = useSceneStore.getState();
    const totalFrames = Math.max(1, Math.round(s.duration * s.fps));
    const active = s.effects.filter((e) => {
      if (!e.enabled) return false;
      if (e.scope?.startsWith('track:')) {
        const tid = e.scope.slice(6);
        const tr = s.tracks.find((t) => t.id === tid);
        if (!tr || !tr.visible) return false;
        return resolveTrackTime(tr, frame, totalFrames).active;
      }
      return true;
    });

    const sig = active.map((e) => `${e.instanceId}:${e.effectId}:${e.scope ?? 'scene'}`).join('|')
      + '|' + s.tracks.map((t) => `${t.id}:${t.kind}:${t.visible}`).join(',');

    const ctx = { width: s.width, height: s.height, time: frame / Math.max(1, s.fps) };
    const trackIndexById = new Map(s.tracks.map((t, idx) => [t.id, idx]));

    const resolveTargetTrackIds = (e: typeof active[number]): string[] | 'scene' => {
      if (!e.scope || e.scope === 'scene') return 'scene';
      if (e.scope === 'artwork') {
        return s.tracks
          .filter((t) => t.visible && t.kind !== 'text' && t.kind !== 'adjustment')
          .map((t) => t.id);
      }
      if (e.scope.startsWith('track:')) {
        const tid = e.scope.slice(6);
        const tr = s.tracks.find((t) => t.id === tid);
        if (!tr) return [];
        if (tr.kind === 'adjustment') {
          const adjIdx = trackIndexById.get(tid) ?? 0;
          return s.tracks
            .filter((t, idx) => idx < adjIdx && t.visible && t.kind !== 'adjustment')
            .map((t) => t.id);
        }
        return [tid];
      }
      return 'scene';
    };

    if (sig !== this.lastFxSig) {
      this.lastFxSig = sig;
      const bgShaderId = s.background?.source === 'shader' ? s.background.shaderId : null;
      const keepKeys = new Set<string>();
      if (bgShaderId) keepKeys.add(`__bg_shader__${bgShaderId}`);

      const sceneFilters: PIXI.Filter[] = [];
      const perTrackFilters = new Map<string, PIXI.Filter[]>();

      for (const e of active) {
        const def = getEffect(e.effectId);
        if (!def) continue;
        const targets = resolveTargetTrackIds(e);
        if (targets === 'scene') {
          keepKeys.add(`${e.instanceId}:${e.effectId}`);
          try {
            sceneFilters.push(...pixiFiltersFor(def, e.instanceId));
          } catch { /* shader compile guard */ }
        } else {
          for (const tid of targets) {
            const instKey = `${e.instanceId}@${tid}`;
            keepKeys.add(`${instKey}:${e.effectId}`);
            try {
              const list = perTrackFilters.get(tid) ?? [];
              list.push(...pixiFiltersFor(def, instKey));
              perTrackFilters.set(tid, list);
            } catch { /* shader compile guard */ }
          }
        }
      }

      dropPixiFilters(keepKeys);
      this.content.filters = sceneFilters.length ? sceneFilters : [];
      this.trackRTs.forEach((rt, tid) => {
        const tf = perTrackFilters.get(tid);
        rt.container.filters = tf && tf.length ? tf : [];
      });
    }

    for (const e of active) {
      const def = getEffect(e.effectId);
      if (!def) continue;
      const targets = resolveTargetTrackIds(e);
      let adjMul = 1;
      if (e.scope?.startsWith('track:')) {
        const tid = e.scope.slice(6);
        const tr = s.tracks.find((t) => t.id === tid);
        if (tr?.kind === 'adjustment') {
          const adjTime = resolveTrackTime(tr, frame, totalFrames);
          const adjKf = resolveTrackKeyframeState(tr, frame, s.fps);
          adjMul = Math.max(0, Math.min(1, adjKf.opacity * adjTime.envelope));
        }
      }
      const baseVals = { ...effectDefaults(def.meta.id), ...e.values };
      if (adjMul < 0.999) {
        baseVals.mix = Number(baseVals.mix ?? 100) * adjMul;
      }
      if (targets === 'scene') {
        try {
          applyPixiUniforms(pixiFiltersFor(def, e.instanceId), def, baseVals, ctx);
        } catch { /* bad uniform guard */ }
      } else {
        for (const tid of targets) {
          try {
            applyPixiUniforms(pixiFiltersFor(def, `${e.instanceId}@${tid}`), def, baseVals, ctx);
          } catch { /* bad uniform guard */ }
        }
      }
    }
  }

  // ---- overlays ----
  private drawOverlays(s: SceneState) {
    const { width, height } = s;
    const isTransparent = s.background.source === 'transparent';
    const rawAlpha = isTransparent ? 0 : (s.background.alpha ?? 100);
    const alphaPct = (rawAlpha > 0 && rawAlpha <= 1) ? rawAlpha * 100 : rawAlpha;
    const backgroundAlpha = Math.max(0, Math.min(1, alphaPct / 100));

    // background
    this.bg.clear();
    this.bg.alpha = backgroundAlpha;
    this.gradientSprite.alpha = backgroundAlpha;
    if (s.background.source !== 'shader') {
      this.bg.filters = [];
    }

    if (backgroundAlpha === 0 || isTransparent) {
      this.bg.visible = false;
      this.gradientSprite.visible = false;
      this.bgSprite.visible = false;
    } else if (s.background.source === 'shader') {
      this.gradientSprite.visible = false;
      this.bgSprite.visible = false;
      this.bg.visible = true;
      this.bg.rect(0, 0, width, height).fill(0x000000);
      const shaderId = s.background.shaderId || 'rb-aurora';
      const def = getEffect(shaderId);
      if (def) {
        try {
          const filters = pixiFiltersFor(def, `__bg_shader__${shaderId}`);
          this.bg.filters = filters;
          const ctx = { width, height, time: s.frame / Math.max(1, s.fps) };
          const vals = { ...effectDefaults(shaderId), ...(s.background.shaderValues ?? {}), mix: 100, blend: 'Mix', area: 'Full frame' };
          applyPixiUniforms(filters, def, vals, ctx);
        } catch {
          this.bg.filters = [];
        }
      }
    } else if (s.background.source === 'color' && (s.background.gradient || (s.background.noise ?? 0) > 0)) {
      this.bg.visible = false;
      this.bgSprite.visible = false;
      const spec = s.background.gradient
        ? normalizeGradientSpec(s.background.gradientSpec, s.background.color, s.background.color2)
        : normalizeGradientSpec(
            {
              mode: 'basic',
              shape: 'linear',
              noise: s.background.noise ?? 0,
            },
            s.background.color,
            s.background.color,
          );
      const phase = ((s.frame / Math.max(1, s.duration * s.fps)) % 1 + 1) % 1;
      const [rw, rh] = advancedRasterSize(width, height, gradientRasterMaxEdge(spec));
      const key = `${rw}x${rh}|${gradientSignature(spec, phase)}`;
      if (key !== this.gradientKey) {
        this.gradientKey = key;
        const resized = !this.gradientCanvas || this.gradientCanvas.width !== rw || this.gradientCanvas.height !== rh;
        // Texture.from(canvas) caches by the canvas object's identity. Resizing
        // that same object from a Basic full-resolution ramp to an Advanced
        // raster leaves Pixi's production texture source at the old bounds;
        // the smaller image then appears as a tile in the bottom-left corner.
        // A fresh resource identity forces Pixi to allocate matching bounds.
        let gradientCanvas = this.gradientCanvas;
        if (!gradientCanvas || resized) {
          gradientCanvas = document.createElement('canvas');
          this.gradientCanvas = gradientCanvas;
        }
        paintGradientCanvas(gradientCanvas, spec, rw, rh, phase);
        if (!this.gradientTexture || resized) {
          this.gradientTexture?.destroy(true);
          this.gradientTexture = PIXI.Texture.from(gradientCanvas);
          this.gradientSprite.texture = this.gradientTexture;
        } else {
          this.gradientTexture.source.update();
        }
      }
      this.gradientSprite.visible = true;
      this.gradientSprite.scale.set(width / rw, height / rh);
    } else if (s.background.source === 'color') {
      this.gradientSprite.visible = false;
      this.bgSprite.visible = false;
      this.bg.visible = true;
      this.bg.rect(0, 0, width, height).fill(s.background.color);
    } else {
      this.bg.visible = false;
      this.gradientSprite.visible = false;
    }

    // safe area guide
    this.safeGfx.clear();
    if (s.safeArea) {
      const mx = width * 0.05, my = height * 0.05;
      this.safeGfx
        .rect(mx, my, width - mx * 2, height - my * 2)
        .stroke({ width: 2, color: 0x00e5ff, alpha: 0.6 });
    }

    // logo
    if (s.logo.url) {
      if (!this.logoSprite) {
        this.logoSprite = new PIXI.Sprite();
        this.logoSprite.anchor.set(0.5);
        this.overlay.addChild(this.logoSprite);
      }
      if (this.logoUrl !== s.logo.url) {
        const reqUrl = s.logo.url;
        this.logoUrl = reqUrl;
        this.logoTex = null;
        this.loadTexture(reqUrl).then((tex) => {
          if (!tex || this.destroyed || this.logoUrl !== reqUrl || !this.logoSprite || this.logoSprite.destroyed) return;
          this.logoTex = tex;
          this.logoSprite.texture = tex;
          const maxDim = Math.max(1, tex.width, tex.height);
          this.logoSprite.scale.set(useSceneStore.getState().logo.size / maxDim);
          this.onDirty?.();
        }).catch(() => {});
      }
      if (this.logoTex && this.logoSprite && !this.logoSprite.destroyed) {
        const maxDim = Math.max(1, this.logoTex.width, this.logoTex.height);
        this.logoSprite.scale.set(s.logo.size / maxDim);
      }
      const pad = 32;
      const half = s.logo.size / 2;
      const px = s.logo.position.includes('r') ? width - pad - half : pad + half;
      const py = s.logo.position.startsWith('t') ? pad + half : height - pad - half;
      this.logoSprite.position.set(px, py);
      this.logoSprite.visible = Boolean(this.logoTex);
    } else if (this.logoSprite) {
      this.logoUrl = '';
      this.logoTex = null;
      this.logoSprite.visible = false;
    }

    // Light box selection and hover highlights
    this.drawLightBoxOverlays(s);
  }

  hitTestCard(x: number, y: number): CardSlotBounds | null {
    const sorted = [...this.cardSlotBoundsList].sort((a, b) => b.depth - a.depth);
    for (const box of sorted) {
      const dx = x - box.cx;
      const dy = y - box.cy;
      const cos = Math.cos(box.rotation);
      const sin = Math.sin(box.rotation);
      const localX = dx * cos + dy * sin;
      const localY = -dx * sin + dy * cos;
      if (Math.abs(localX) <= box.width / 2 && Math.abs(localY) <= box.height / 2) {
        return box;
      }
    }
    return null;
  }

  private drawLightBoxOverlays(s: SceneState) {
    this.lightboxGfx.clear();
    if (this.isExporting || !this.cardSlotBoundsList.length) return;

    const hovered = s.hoveredCardId
      ? this.cardSlotBoundsList.find((b) => b.assetId === s.hoveredCardId || `slot_${b.trackId}_${b.slotIndex}` === s.hoveredCardId)
      : null;
    const selected = s.selectedCardId
      ? this.cardSlotBoundsList.find((b) => b.assetId === s.selectedCardId || `slot_${b.trackId}_${b.slotIndex}` === s.selectedCardId)
      : null;

    if (hovered && hovered !== selected) {
      this.drawCardHighlight(hovered, true);
    }
    if (selected) {
      this.drawCardHighlight(selected, false);
    }
  }

  private drawCardHighlight(box: CardSlotBounds, isHover: boolean) {
    const pad = isHover ? 10 : 14;
    const w = box.width + pad;
    const h = box.height + pad;
    const halfW = w / 2;
    const halfH = h / 2;

    const color = isHover ? 0x38bdf8 : 0x00e5ff;
    const width = isHover ? 2 : 3;

    const cos = Math.cos(box.rotation);
    const sin = Math.sin(box.rotation);

    const corners = [
      { x: -halfW, y: -halfH },
      { x: halfW, y: -halfH },
      { x: halfW, y: halfH },
      { x: -halfW, y: halfH },
    ].map((p) => ({
      x: box.cx + p.x * cos - p.y * sin,
      y: box.cy + p.x * sin + p.y * cos,
    }));

    this.lightboxGfx.poly(corners, true);
    this.lightboxGfx.stroke({ color, width, alpha: isHover ? 0.85 : 1 });
    this.lightboxGfx.fill({ color, alpha: isHover ? 0.08 : 0.15 });

    corners.forEach((p) => {
      this.lightboxGfx.rect(p.x - 4, p.y - 4, 8, 8);
      this.lightboxGfx.fill({ color: 0xffffff });
      this.lightboxGfx.stroke({ color, width: 1.5 });
    });
  }

  // Image / card-reflected background. Called after the motion loop so the
  // 'card' source can follow the featured card's live position.
  private updateBackground(
    s: SceneState,
    featured: { tex: PIXI.Texture; x: number; y: number } | null,
  ) {
    const bg = s.background;
    const { width, height } = s;

    let tex: PIXI.Texture | null = null;
    let follow = false;
    if (bg.source === 'image') {
      if (bg.imageUrl && bg.imageUrl !== this.bgImageUrl) {
        const reqUrl = bg.imageUrl;
        this.bgImageUrl = reqUrl;
        this.bgImageTex = null;
        this.loadTexture(reqUrl).then((t) => {
          if (t && !this.destroyed && this.bgImageUrl === reqUrl) {
            this.bgImageTex = t;
            this.onDirty?.();
          }
        }).catch(() => {});
      }
      if (!bg.imageUrl) { this.bgImageUrl = ''; this.bgImageTex = null; }
      tex = this.bgImageTex;
    } else if (bg.source === 'card' && featured) {
      tex = featured.tex;
      follow = true;
    }

    const rawAlpha = bg.source === 'transparent' ? 0 : (bg.alpha ?? 100);
    const alphaPct = (rawAlpha > 0 && rawAlpha <= 1) ? rawAlpha * 100 : rawAlpha;
    const backgroundAlpha = Math.max(0, Math.min(1, alphaPct / 100));

    if (!tex || backgroundAlpha === 0 || bg.source === 'transparent') { this.bgSprite.visible = false; return; }

    this.bgSprite.visible = true;
    this.bgSprite.alpha = backgroundAlpha;
    this.bgSprite.texture = tex;
    const fitMode = bg.imageFit ?? 'fit';
    let scaleX = 1;
    let scaleY = 1;

    if (fitMode === 'fill') {
      scaleX = width / tex.width;
      scaleY = height / tex.height;
    } else if (fitMode === 'contain') {
      const scale = Math.min(width / tex.width, height / tex.height);
      scaleX = scale;
      scaleY = scale;
    } else {
      // 'fit' or 'cover'
      const scale = Math.max(width / tex.width, height / tex.height) * (follow ? 1.4 : 1.05);
      scaleX = scale;
      scaleY = scale;
    }

    this.bgSprite.scale.set(scaleX, scaleY);
    // 'card' bg drifts with the featured card so the background reacts to motion
    const k = follow ? 0.18 : 0;
    this.bgSprite.position.set(width / 2 + (featured?.x ?? 0) * k, height / 2 + (featured?.y ?? 0) * k);
    this.bgBlur.strength = Math.max(0, bg.blur);
  }

  /**
   * THE single clock. Realizes the full scene onto the stage for `frame`.
   * Both live preview and export capture call this — WYSIWYG guarantee.
   * Reads the live store every call (principle 1).
   */
  getFrameState(frame: number) {
    if (!this.ready) return;
    const s = useSceneStore.getState();

    this.syncAssets();
    // live loop/hold behaviour follows the scene setting (non-loop <video>
    // naturally freezes on its last frame when it ends)
    this.videoEls.forEach((v) => { v.loop = s.videoEnd !== 'hold'; });
    this.syncEffects(frame);
    this.drawOverlays(s);

    const totalFrames = Math.max(1, Math.round(s.duration * s.fps));
    this.cardSlotBoundsList = [];

    // Track the featured (front-most) card so a 'card' background can reflect
    // it. Later tracks draw on top, so their cards win ties — the background
    // reflects what the viewer actually sees in front.
    let featured: { tex: PIXI.Texture; x: number; y: number } | null = null;
    let featuredScore = -Infinity;

    s.tracks.forEach((track, order) => {
      const rt = this.trackRTs.get(track.id);
      if (!rt) return;

      // Map the scene frame onto this track's own window. Outside it, the whole
      // container is hidden — no per-slot work at all.
      const time = resolveTrackTime(track, frame, totalFrames);
      if (!time.active) { rt.container.visible = false; return; }

      const kfState = resolveTrackKeyframeState(track, frame, totalFrames);

      rt.container.visible = true;
      rt.container.alpha = clamp(kfState.opacity, 0, 1) * time.envelope;
      rt.container.blendMode = track.blend;
      // Track-level transform (with keyframe interpolation), on top of whatever the template poses.
      rt.container.position.set(kfState.transform.x, kfState.transform.y);
      rt.container.scale.set(kfState.transform.scale);
      rt.container.rotation = (kfState.transform.rotation * Math.PI) / 180;

      // Per-layer painted/drawn mask
      if (track.mask?.enabled && track.mask.dataUrl) {
        const mSig = `${track.mask.dataUrl}|${track.mask.invert ? 1 : 0}`;
        if (rt.maskSig !== mSig) {
          rt.maskSig = mSig;
          const img = new Image();
          img.crossOrigin = 'anonymous';
          const invertMask = !!track.mask.invert;
          img.onload = () => {
            if (this.destroyed || this.trackRTs.get(track.id) !== rt || rt.maskSig !== mSig) return;
            const mc = document.createElement('canvas');
            mc.width = img.naturalWidth || s.width;
            mc.height = img.naturalHeight || s.height;
            const mctx = mc.getContext('2d');
            if (!mctx) return;
            mctx.drawImage(img, 0, 0, mc.width, mc.height);
            const idata = mctx.getImageData(0, 0, mc.width, mc.height);
            const d = idata.data;
            for (let p = 0; p < d.length; p += 4) {
              const lum = (d[p] * 0.299 + d[p + 1] * 0.587 + d[p + 2] * 0.114);
              const a = invertMask ? 255 - lum : lum;
              d[p] = 255; d[p + 1] = 255; d[p + 2] = 255; d[p + 3] = a;
            }
            mctx.putImageData(idata, 0, 0);
            rt.maskTex?.destroy(true);
            rt.maskTex = PIXI.Texture.from(mc);
            if (!rt.maskSprite) {
              rt.maskSprite = new PIXI.Sprite(rt.maskTex);
              rt.maskSprite.anchor.set(0.5);
              this.motion.addChild(rt.maskSprite);
            } else {
              rt.maskSprite.texture = rt.maskTex;
            }
            this.onDirty?.();
          };
          img.src = track.mask.dataUrl;
        }
        if (rt.maskSprite) {
          rt.maskSprite.width = s.width;
          rt.maskSprite.height = s.height;
          rt.maskSprite.position.set(0, 0);
          if ((track.mask.feather ?? 0) > 0) {
            if (!rt.maskBlur) rt.maskBlur = new PIXI.BlurFilter({ strength: track.mask.feather, quality: 3 });
            rt.maskBlur.strength = track.mask.feather;
            rt.maskSprite.filters = [rt.maskBlur];
          } else {
            rt.maskSprite.filters = null;
          }
          rt.maskSprite.visible = true;
          rt.container.mask = rt.maskSprite;
        }
      } else {
        rt.container.mask = null;
        if (rt.maskSprite) rt.maskSprite.visible = false;
      }

      if (track.kind === 'text') {
        const kinetic = track.kinetic ?? DEFAULT_KINETIC_SETTINGS;
        const mode = kinetic.mode ?? 'none';
        const fontWeightMap: Record<string, string> = {
          Light: '300',
          Regular: '400',
          Medium: '500',
          Bold: '700',
        };
        const fontWeight = fontWeightMap[track.style ?? 'Bold'] ?? '700';
        const fontFamily = track.font ? (track.font.includes(' ') && !track.font.includes('"') ? `"${track.font}", sans-serif` : `${track.font}, sans-serif`) : 'Inter, sans-serif';
        const colorHex = '#' + (kfState.color || track.color || 'ffffff').replace(/^#/, '');
        const fontSize = kfState.fontSize ?? track.fontSize ?? 48;
        const lineHeightPct = kfState.lineHeight ?? track.lineHeight ?? 120;
        const lineHeightPx = Math.round(fontSize * (lineHeightPct / 100));
        const letterSpacingPx = kfState.letterSpacing ?? track.letterSpacing ?? 0;
        const align = track.align ?? 'center';

        let textW = 80;
        let textH = 40;

        if (mode === 'none') {
          if (rt.kineticContainer) {
            rt.kineticContainer.visible = false;
          }
          if (!rt.textNode) {
            rt.textNode = new PIXI.Text({
              text: track.text ?? 'Heading',
              style: {
                fill: colorHex,
                fontSize,
                fontFamily,
                fontWeight: fontWeight as any,
                lineHeight: lineHeightPx,
                letterSpacing: letterSpacingPx,
                align,
              },
            });
            rt.textNode.anchor.set(0.5);
            rt.container.addChild(rt.textNode);
          } else {
            rt.textNode.text = track.text ?? 'Heading';
            rt.textNode.style.fontFamily = fontFamily;
            rt.textNode.style.fontWeight = fontWeight as any;
            rt.textNode.style.fontSize = fontSize;
            rt.textNode.style.lineHeight = lineHeightPx;
            rt.textNode.style.letterSpacing = letterSpacingPx;
            rt.textNode.style.fill = colorHex;
            rt.textNode.style.align = align;
            rt.textNode.anchor.set(0.5);
            rt.textNode.position.set(0, 0);
          }
          rt.textNode.visible = true;
          textW = rt.textNode.width || 80;
          textH = rt.textNode.height || 40;
        } else {
          if (rt.textNode) {
            rt.textNode.visible = false;
          }

          // Build or reuse kinetic split (signature-based cache)
          const kineticOrder = kinetic.order ?? 'ltr';
          const kineticSig = `${track.text ?? 'Heading'}|${mode}|${kineticOrder}|${track.font ?? 'Inter'}|${track.style ?? 'Bold'}|${fontSize}|${lineHeightPct}|${letterSpacingPx}|${align}`;
          if (rt.kineticSig !== kineticSig || !rt.kineticUnits || !rt.kineticContainer) {
            if (!rt.kineticContainer) {
              rt.kineticContainer = new PIXI.Container();
              rt.container.addChild(rt.kineticContainer);
            }
            if (!rt.kineticMask) {
              rt.kineticMask = new PIXI.Graphics();
              rt.kineticContainer.addChild(rt.kineticMask);
            }
            if (rt.kineticUnits) {
              for (const u of rt.kineticUnits) {
                u.blurFilter?.destroy();
                u.node.destroy({ children: true });
              }
            }
            const layout = layoutKineticUnits(
              track.text ?? 'Heading',
              mode,
              fontFamily,
              fontWeight,
              fontSize,
              lineHeightPx,
              align,
              kineticOrder,
              letterSpacingPx
            );
            rt.kineticUnits = layout.units.map((u) => {
              const node = new PIXI.Text({
                text: u.text,
                style: {
                  fill: colorHex,
                  fontSize,
                  fontFamily,
                  fontWeight: fontWeight as any,
                  lineHeight: lineHeightPx,
                  letterSpacing: letterSpacingPx,
                  align: 'center',
                },
              });
              node.anchor.set(0.5);
              node.position.set(u.restX, u.restY);
              rt.kineticContainer!.addChild(node);
              return {
                ...u,
                node,
              };
            });
            rt.kineticTextBounds = { width: layout.width, height: layout.height };
            rt.kineticSig = kineticSig;
          }

          rt.kineticContainer.visible = true;
          const bounds = rt.kineticTextBounds || { width: 80, height: 40 };
          textW = bounds.width;
          textH = bounds.height;

          // Per-unit kinetic timing & transform update
          const delaySec = Math.max(0, kinetic.delay ?? 0);
          const localTime = Math.max(0, time.localFrame / Math.max(1, s.fps) - delaySec);
          const stagger = Math.max(0, kinetic.stagger ?? 0.04);
          const duration = Math.max(0.001, kinetic.duration ?? 0.5);
          const distance = kinetic.distance ?? 36;
          const easingFn = resolveEasing(kinetic.easing ?? { id: 'cubicOut' });
          const preset = kinetic.preset ?? 'fadeUp';

          if (preset === 'splitReveal') {
            const revealRawP = clamp(localTime / duration, 0, 1);
            const revealP = easingFn(revealRawP);
            rt.kineticMask!.clear();
            if (revealP < 1) {
              const maskW = (bounds.width + 40) * revealP;
              const maskH = bounds.height + 40;
              const maskX = -bounds.width / 2 - 20;
              const maskY = -bounds.height / 2 - 20;
              rt.kineticMask!.rect(maskX, maskY, maskW, maskH).fill(0xffffff);
              rt.kineticContainer.mask = rt.kineticMask!;
              rt.kineticMask!.visible = true;
            } else {
              rt.kineticContainer.mask = null;
              rt.kineticMask!.visible = false;
            }
            for (let i = 0; i < rt.kineticUnits.length; i++) {
              const u = rt.kineticUnits[i];
              u.node.position.set(u.restX, u.restY);
              u.node.scale.set(1);
              u.node.rotation = 0;
              u.node.alpha = 1;
              u.node.style.fill = colorHex;
              u.node.filters = null;
            }
          } else {
            rt.kineticContainer.mask = null;
            if (rt.kineticMask) {
              rt.kineticMask.visible = false;
            }
            const totalUnits = rt.kineticUnits.length;
            for (let i = 0; i < totalUnits; i++) {
              const u = rt.kineticUnits[i];
              u.node.text = u.text;
              const startTime = u.timingIndex * stagger;
              const rawProgress = (localTime - startTime) / duration;
              const p = easingFn(clamp(rawProgress, 0, 1));

              const character = sampleTextCharacter({
                preset,
                unit: u,
                index: i,
                totalUnits,
                rawProgress,
                localTime,
                fontSize,
                color: colorHex,
                accent: `#${String(kinetic.sweepColor || '00e5ff').replace(/^#/, '')}`,
                distance,
                easedProgress: p,
              });
              if (character) {
                const mod = applyKineticModifiers(
                  {
                    x: character.x,
                    y: character.y,
                    alpha: character.alpha,
                    scaleX: character.scaleX,
                    scaleY: character.scaleY,
                    rotation: character.rotation,
                  },
                  {
                    index: i,
                    totalUnits,
                    easedP: p,
                    localTime,
                    fade: kinetic.fade,
                    tracking: kinetic.tracking,
                    skew: kinetic.skew,
                    waveAmp: kinetic.waveAmp,
                    waveSpeed: kinetic.waveSpeed,
                    loopMotion: kinetic.loopMotion,
                  },
                );
                u.node.text = character.text;
                u.node.alpha = mod.alpha;
                u.node.position.set(mod.x, mod.y);
                u.node.scale.set(mod.scaleX, mod.scaleY);
                u.node.rotation = mod.rotation;
                u.node.skew.set(mod.skewX, 0);
                u.node.style.fill = character.color;
                if (character.blur > 0.05) {
                  if (!u.blurFilter) u.blurFilter = new PIXI.BlurFilter({ strength: character.blur, quality: 2 });
                  u.blurFilter.strength = character.blur;
                  u.node.filters = [u.blurFilter];
                } else {
                  u.node.filters = null;
                }
                continue;
              }

              switch (preset) {
                case 'fadeUp': {
                  u.node.alpha = clamp(p, 0, 1);
                  u.node.position.set(u.restX, u.restY + (1 - p) * distance);
                  u.node.scale.set(1);
                  u.node.rotation = 0;
                  u.node.style.fill = colorHex;
                  u.node.filters = null;
                  break;
                }
                case 'fadeDown': {
                  u.node.alpha = clamp(p, 0, 1);
                  u.node.position.set(u.restX, u.restY - (1 - p) * distance);
                  u.node.scale.set(1);
                  u.node.rotation = 0;
                  u.node.style.fill = colorHex;
                  u.node.filters = null;
                  break;
                }
                case 'slideInLeft': {
                  u.node.alpha = clamp(p, 0, 1);
                  u.node.position.set(u.restX - (1 - p) * distance, u.restY);
                  u.node.scale.set(1);
                  u.node.rotation = 0;
                  u.node.style.fill = colorHex;
                  u.node.filters = null;
                  break;
                }
                case 'slideInRight': {
                  u.node.alpha = clamp(p, 0, 1);
                  u.node.position.set(u.restX + (1 - p) * distance, u.restY);
                  u.node.scale.set(1);
                  u.node.rotation = 0;
                  u.node.style.fill = colorHex;
                  u.node.filters = null;
                  break;
                }
                case 'wave': {
                  const waveP = clamp(rawProgress, 0, 1);
                  const waveOffset = localTime >= startTime && waveP < 1 ? Math.sin(waveP * Math.PI) * -16 : 0;
                  u.node.alpha = 1;
                  u.node.position.set(u.restX, u.restY + waveOffset);
                  u.node.scale.set(1);
                  u.node.rotation = 0;
                  u.node.style.fill = colorHex;
                  u.node.filters = null;
                  break;
                }
                case 'stagger': {
                  u.node.alpha = clamp(p, 0, 1);
                  const sc = 0.8 + 0.2 * p;
                  u.node.position.set(u.restX, u.restY);
                  u.node.scale.set(sc);
                  u.node.rotation = 0;
                  u.node.style.fill = colorHex;
                  u.node.filters = null;
                  break;
                }
                case 'popIn': {
                  u.node.alpha = clamp(p, 0, 1);
                  const sc = 1.4 - 0.4 * p;
                  u.node.position.set(u.restX, u.restY);
                  u.node.scale.set(sc);
                  u.node.rotation = 0;
                  u.node.style.fill = colorHex;
                  u.node.filters = null;
                  break;
                }
                case 'bounceIn': {
                  const overshootCurve = resolveEasing({ id: 'overshoot' });
                  const pOvershoot = overshootCurve(clamp(rawProgress, 0, 1));
                  u.node.alpha = rawProgress <= 0 ? 0 : clamp(rawProgress * 2, 0, 1);
                  const sc = 1.4 - 0.4 * pOvershoot;
                  u.node.position.set(u.restX, u.restY);
                  u.node.scale.set(sc);
                  u.node.rotation = 0;
                  u.node.style.fill = colorHex;
                  u.node.filters = null;
                  break;
                }
                case 'elastic': {
                  const springCurve = resolveEasing({ id: 'spring' });
                  const pSpring = springCurve(clamp(rawProgress, 0, 1));
                  u.node.alpha = rawProgress <= 0 ? 0 : clamp(rawProgress * 3, 0, 1);
                  const sc = rawProgress <= 0 ? 0 : pSpring;
                  u.node.position.set(u.restX, u.restY);
                  u.node.scale.set(sc);
                  u.node.rotation = 0;
                  u.node.style.fill = colorHex;
                  u.node.filters = null;
                  break;
                }
                case 'rotateIn': {
                  u.node.alpha = clamp(p, 0, 1);
                  const sign = u.timingIndex % 2 === 0 ? 1 : -1;
                  const rotDeg = sign * (1 - p) * 12;
                  u.node.position.set(u.restX, u.restY);
                  u.node.scale.set(1);
                  u.node.rotation = (rotDeg * Math.PI) / 180;
                  u.node.style.fill = colorHex;
                  u.node.filters = null;
                  break;
                }
                case 'typewriter': {
                  u.node.alpha = localTime >= startTime ? 1 : 0;
                  u.node.position.set(u.restX, u.restY);
                  u.node.scale.set(1);
                  u.node.rotation = 0;
                  u.node.style.fill = colorHex;
                  u.node.filters = null;
                  break;
                }
                case 'blurIn': {
                  u.node.alpha = clamp(p, 0, 1);
                  u.node.position.set(u.restX, u.restY);
                  u.node.scale.set(1);
                  u.node.rotation = 0;
                  u.node.style.fill = colorHex;
                  const blurStrength = (1 - p) * 8;
                  if (blurStrength > 0.05) {
                    if (!u.blurFilter) {
                      u.blurFilter = new PIXI.BlurFilter({ strength: blurStrength, quality: 2 });
                    }
                    u.blurFilter.strength = blurStrength;
                    u.node.filters = [u.blurFilter];
                  } else {
                    u.node.filters = null;
                  }
                  break;
                }
                case 'flicker': {
                  u.node.position.set(u.restX, u.restY);
                  u.node.scale.set(1);
                  u.node.rotation = 0;
                  u.node.style.fill = colorHex;
                  u.node.filters = null;
                  if (localTime < startTime) {
                    u.node.alpha = 0;
                  } else if (rawProgress >= 0.6) {
                    u.node.alpha = 1;
                  } else {
                    const step = Math.floor(localTime * 24);
                    const r = hash2(u.timingIndex * 19 + 3, step);
                    u.node.alpha = 0.2 + 0.8 * r;
                  }
                  break;
                }
                case 'colorSweep': {
                  u.node.alpha = 1;
                  u.node.position.set(u.restX, u.restY);
                  u.node.scale.set(1);
                  u.node.rotation = 0;
                  u.node.filters = null;
                  const fromC = parseHexColor(kinetic.sweepColor, '00e5ff');
                  const toC = parseHexColor(track.color, 'ffffff');
                  const sweepP = localTime < startTime ? 0 : clamp(p, 0, 1);
                  const r = Math.round(lerp(fromC.r, toC.r, sweepP));
                  const g = Math.round(lerp(fromC.g, toC.g, sweepP));
                  const b = Math.round(lerp(fromC.b, toC.b, sweepP));
                  const hex = '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
                  u.node.style.fill = hex;
                  break;
                }
                case 'tracking': {
                  u.node.alpha = clamp(p, 0, 1);
                  u.node.scale.set(1);
                  u.node.rotation = 0;
                  u.node.style.fill = colorHex;
                  u.node.filters = null;
                  if (mode === 'word') {
                    u.node.position.set(u.restX, u.restY + (1 - p) * 24);
                  } else {
                    const spreadOffset = (u.timingIndex - (totalUnits - 1) / 2) * 20 * (1 - p);
                    u.node.position.set(u.restX + spreadOffset, u.restY);
                  }
                  break;
                }
                case 'scramble': {
                  const glyphs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%';
                  const step = Math.floor(frame / 2);
                  if (rawProgress < 0) {
                    u.node.alpha = 0;
                  } else if (rawProgress < 1) {
                    u.node.alpha = 1;
                    u.node.text = u.text
                      .split('')
                      .map((ch, idx) => (/\s/.test(ch) ? ch : glyphs[Math.floor(hash2(u.charIndex + idx, step) * glyphs.length) % glyphs.length]))
                      .join('');
                  } else {
                    u.node.alpha = 1;
                    u.node.text = u.text;
                  }
                  u.node.position.set(u.restX, u.restY);
                  u.node.scale.set(1);
                  u.node.rotation = 0;
                  u.node.style.fill = colorHex;
                  u.node.filters = null;
                  break;
                }
                case 'counter': {
                  u.node.alpha = rawProgress < 0 ? 0 : clamp(p * 1.4, 0, 1);
                  const numMatch = u.text.match(/-?\d+(?:\.\d+)?/);
                  if (numMatch) {
                    const targetNum = parseFloat(numMatch[0]);
                    const decimals = numMatch[0].includes('.') ? numMatch[0].split('.')[1].length : 0;
                    const curNum = (targetNum * clamp(p, 0, 1)).toFixed(decimals);
                    u.node.text = u.text.replace(numMatch[0], curNum);
                  }
                  u.node.position.set(u.restX, u.restY);
                  u.node.scale.set(1);
                  u.node.rotation = 0;
                  u.node.style.fill = colorHex;
                  u.node.filters = null;
                  break;
                }
                case 'blurText': {
                  u.node.alpha = clamp(p, 0, 1);
                  u.node.position.set(u.restX, u.restY + (1 - p) * 16);
                  u.node.scale.set(lerp(1.08, 1, p));
                  u.node.rotation = 0;
                  u.node.style.fill = colorHex;
                  const bStr = (1 - p) * 12;
                  if (bStr > 0.25) {
                    if (!u.blurFilter) u.blurFilter = new PIXI.BlurFilter({ strength: bStr, quality: 2 });
                    u.blurFilter.strength = bStr;
                    u.node.filters = [u.blurFilter];
                  } else {
                    u.node.filters = null;
                  }
                  break;
                }
                case 'splitText': {
                  u.node.alpha = clamp(p * 1.3, 0, 1);
                  u.node.position.set(u.restX, u.restY + (1 - p) * 32);
                  u.node.scale.set(1, clamp(0.4 + 0.6 * p, 0.1, 1.2));
                  u.node.rotation = 0;
                  u.node.style.fill = colorHex;
                  u.node.filters = null;
                  break;
                }
                case 'shinyText': {
                  u.node.alpha = 1;
                  u.node.position.set(u.restX, u.restY);
                  u.node.scale.set(1);
                  u.node.rotation = 0;
                  const sheenPos = ((localTime * 1.4) % 1.6) - 0.3;
                  const unitNorm = totalUnits > 1 ? i / (totalUnits - 1) : 0.5;
                  const sheen = Math.exp(-Math.pow((unitNorm - sheenPos) * 5.5, 2));
                  const baseC = parseHexColor(track.color, 'ffffff');
                  const r = Math.min(255, Math.round(lerp(baseC.r * 0.65, 255, sheen)));
                  const g = Math.min(255, Math.round(lerp(baseC.g * 0.65, 255, sheen)));
                  const b = Math.min(255, Math.round(lerp(baseC.b * 0.65, 255, sheen)));
                  u.node.style.fill = '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
                  u.node.filters = null;
                  break;
                }
                case 'gradientText': {
                  u.node.alpha = 1;
                  u.node.position.set(u.restX, u.restY);
                  u.node.scale.set(1);
                  u.node.rotation = 0;
                  const phase = localTime * 2.2 + (totalUnits > 1 ? (i / totalUnits) * 4.0 : 0);
                  const r = Math.round((0.5 + 0.5 * Math.cos(phase)) * 255);
                  const g = Math.round((0.5 + 0.5 * Math.cos(phase + 2.094)) * 255);
                  const b = Math.round((0.5 + 0.5 * Math.cos(phase + 4.188)) * 255);
                  u.node.style.fill = '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
                  u.node.filters = null;
                  break;
                }
                case 'glitchText': {
                  const j = rawProgress < 1 && rawProgress >= 0 ? (hash2(i, Math.floor(frame / 2)) - 0.5) * 18 * (1 - p) : 0;
                  const jy = rawProgress < 1 && rawProgress >= 0 ? (hash2(i + 7, Math.floor(frame / 2)) - 0.5) * 10 * (1 - p) : 0;
                  u.node.alpha = rawProgress < 0 ? 0 : 1;
                  u.node.position.set(u.restX + j, u.restY + jy);
                  u.node.scale.set(1);
                  u.node.rotation = 0;
                  u.node.style.fill = rawProgress < 0.85 && rawProgress >= 0 && hash2(i, frame) > 0.7 ? '#22d3ee' : colorHex;
                  u.node.filters = null;
                  break;
                }
                case 'decryptedText': {
                  const cipher = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*';
                  if (rawProgress < 0) {
                    u.node.alpha = 0.25;
                    u.node.text = u.text.split('').map((c, idx) => /\s/.test(c) ? c : cipher[Math.floor(hash2(u.charIndex + idx, Math.floor(frame / 2)) * cipher.length)]).join('');
                  } else if (rawProgress < 1) {
                    u.node.alpha = 0.85;
                    u.node.text = u.text.split('').map((c, idx) => /\s/.test(c) ? c : cipher[Math.floor(hash2(u.charIndex + idx, Math.floor(frame / 2)) * cipher.length)]).join('');
                  } else {
                    u.node.alpha = 1;
                    u.node.text = u.text;
                  }
                  u.node.position.set(u.restX, u.restY);
                  u.node.scale.set(1);
                  u.node.rotation = 0;
                  u.node.style.fill = rawProgress < 1 ? '#22c55e' : colorHex;
                  u.node.filters = null;
                  break;
                }
                case 'fallingText': {
                  const bounceFn = resolveEasing({ id: 'bounce' });
                  const bp = bounceFn(clamp(rawProgress, 0, 1));
                  u.node.alpha = clamp(rawProgress * 3, 0, 1);
                  u.node.position.set(u.restX, u.restY - (1 - bp) * 90);
                  u.node.scale.set(1);
                  u.node.rotation = (1 - bp) * ((i % 2 === 0 ? 1 : -1) * 0.25);
                  u.node.style.fill = colorHex;
                  u.node.filters = null;
                  break;
                }
                case 'trueFocus': {
                  const focusIdx = (localTime * 2.2) % Math.max(1, totalUnits);
                  const dist = Math.abs(i - focusIdx);
                  const focused = dist < 0.85;
                  u.node.alpha = focused ? 1 : 0.4;
                  u.node.position.set(u.restX, u.restY);
                  u.node.scale.set(focused ? 1.08 : 0.96);
                  u.node.rotation = 0;
                  u.node.style.fill = colorHex;
                  if (!focused) {
                    if (!u.blurFilter) u.blurFilter = new PIXI.BlurFilter({ strength: 4, quality: 2 });
                    u.blurFilter.strength = 4;
                    u.node.filters = [u.blurFilter];
                  } else {
                    u.node.filters = null;
                  }
                  break;
                }
                case 'fuzzyText': {
                  const fuzz = (hash2(i, frame) - 0.5) * 4.5;
                  const fuzzY = (hash2(i + 19, frame) - 0.5) * 2.0;
                  u.node.alpha = 0.92;
                  u.node.position.set(u.restX + fuzz, u.restY + fuzzY);
                  u.node.scale.set(1);
                  u.node.rotation = 0;
                  u.node.style.fill = colorHex;
                  u.node.filters = null;
                  break;
                }
                case 'curvedLoop': {
                  const normX = totalUnits > 1 ? (i / (totalUnits - 1)) * 2 - 1 : 0;
                  const arcY = (normX * normX - 0.35) * 28 + Math.sin(localTime * 2.5 + i * 0.4) * 6;
                  u.node.alpha = 1;
                  u.node.position.set(u.restX, u.restY + arcY);
                  u.node.scale.set(1);
                  u.node.rotation = normX * 0.22;
                  u.node.style.fill = colorHex;
                  u.node.filters = null;
                  break;
                }
                case 'variableProximity': {
                  const wavePos = ((localTime * 1.2) % 1.4) - 0.2;
                  const unitNorm = totalUnits > 1 ? i / (totalUnits - 1) : 0.5;
                  const prox = Math.exp(-Math.pow((unitNorm - wavePos) * 4.5, 2));
                  u.node.alpha = 1;
                  u.node.position.set(u.restX, u.restY - prox * 8);
                  u.node.scale.set(1 + prox * 0.45);
                  u.node.rotation = 0;
                  u.node.style.fill = colorHex;
                  u.node.filters = null;
                  break;
                }
                default: {
                  u.node.alpha = clamp(p, 0, 1);
                  u.node.position.set(u.restX, u.restY + (1 - p) * distance);
                  u.node.scale.set(1);
                  u.node.rotation = 0;
                  u.node.style.fill = colorHex;
                  u.node.filters = null;
                  break;
                }
              }
              const mod = applyKineticModifiers(
                {
                  x: u.node.position.x,
                  y: u.node.position.y,
                  alpha: u.node.alpha,
                  scaleX: u.node.scale.x,
                  scaleY: u.node.scale.y,
                  rotation: u.node.rotation,
                },
                {
                  index: i,
                  totalUnits,
                  easedP: p,
                  localTime,
                  fade: kinetic.fade,
                  tracking: kinetic.tracking,
                  skew: kinetic.skew,
                  waveAmp: kinetic.waveAmp,
                  waveSpeed: kinetic.waveSpeed,
                  loopMotion: kinetic.loopMotion,
                },
              );
              u.node.position.set(mod.x, mod.y);
              u.node.alpha = mod.alpha;
              u.node.scale.set(mod.scaleX, mod.scaleY);
              u.node.rotation = mod.rotation;
              u.node.skew.set(mod.skewX, 0);
            }
          }
        }

        const trackRotRad = ((kfState.transform.rotation ?? 0) * Math.PI) / 180;
        const trackScale = kfState.transform.scale ?? 1;
        const finalW = Math.max(80, textW) * trackScale;
        const finalH = Math.max(40, textH) * trackScale;
        const worldX = s.width / 2 + kfState.transform.x;
        const worldY = s.height / 2 + kfState.transform.y;

        if (rt.container.alpha > 0.05) {
          this.cardSlotBoundsList.push({
            trackId: track.id,
            slotIndex: 0,
            assetId: `text_${track.id}`,
            assetName: track.text || track.name || 'Heading',
            cx: worldX,
            cy: worldY,
            width: finalW,
            height: finalH,
            rotation: trackRotRad,
            depth: order * 1e6 + 500000,
            alpha: rt.container.alpha,
          });
        }
        return;
      }

      if (track.kind === 'image') {
        const slot = rt.slots[0];
        if (!slot) return;
        const fit = track.imageFit ?? 'contain';
        const boxW = Math.min(s.width * 0.7, 560);
        const boxH = Math.min(s.height * 0.7, 560);
        let scaleX = 1;
        let scaleY = 1;
        if (fit === 'fill') {
          scaleX = s.width / Math.max(1, slot.texW);
          scaleY = s.height / Math.max(1, slot.texH);
        } else if (fit === 'fit') {
          const sc = Math.max(s.width / Math.max(1, slot.texW), s.height / Math.max(1, slot.texH));
          scaleX = sc;
          scaleY = sc;
        } else {
          const sc = Math.min(boxW / Math.max(1, slot.texW), boxH / Math.max(1, slot.texH));
          scaleX = sc;
          scaleY = sc;
        }
        const imgTrackDurSec = time.localTotal / Math.max(1, s.fps);
        const imgTrackLinSec = (time.linearFrame ?? 0) / Math.max(1, s.fps);
        let imgT = { x: 0, y: 0, scale: 1, rotation: 0, alpha: 1, depth: 0 };
        if (track.entrance && track.entrance.preset !== 'none') {
          imgT = applyEntrance2D(imgT, track.entrance, 0, 1, imgTrackLinSec, imgTrackDurSec);
        }
        if (track.exit && track.exit.preset !== 'none') {
          imgT = applyExit2D(imgT, track.exit, 0, 1, imgTrackLinSec, imgTrackDurSec);
        }
        slot.sprite.position.set(imgT.x, imgT.y);
        slot.sprite.scale.set(scaleX * imgT.scale, scaleY * imgT.scale);
        slot.sprite.rotation = imgT.rotation;
        slot.sprite.alpha = imgT.alpha;
        this.applyMask(slot, kfState.cornerRadius ?? track.cornerRadius ?? 0, true, null);
        if (rt.container.alpha > 0.05) {
          const trackScale = kfState.transform.scale ?? 1;
          this.cardSlotBoundsList.push({
            trackId: track.id,
            slotIndex: 0,
            assetId: `image_${track.id}`,
            assetName: track.name || 'Image',
            cx: s.width / 2 + kfState.transform.x,
            cy: s.height / 2 + kfState.transform.y,
            width: Math.max(40, slot.texW * scaleX * trackScale),
            height: Math.max(40, slot.texH * scaleY * trackScale),
            rotation: ((kfState.transform.rotation ?? 0) * Math.PI) / 180,
            depth: order * 1e6 + 500000,
            alpha: rt.container.alpha,
          });
        }
        return;
      }

      if (track.kind === 'adjustment') return;

      const template = getTemplate(track.templateId);
      const count = rt.slots.length;

      // Resolve this track's easing once per frame; shape cyclic phases so each
      // unit step follows the curve while the loop stays seamless (ease(0)=0,
      // ease(1)=1 ⇒ continuous at every integer boundary).
      const ease = resolveEasing(track.easing);
      const easedPhase = (phase: number) => {
        const base = Math.floor(phase);
        return base + ease(phase - base);
      };
      const trackDurationSec = time.localTotal / Math.max(1, s.fps);
      const trackLinearSec = (time.linearFrame ?? 0) / Math.max(1, s.fps);
      const lifecycle = buildTransformLifecycle(trackLinearSec, trackDurationSec, track.entrance, track.exit);
      const ctx = {
        fps: s.fps, width: s.width, height: s.height,
        duration: trackDurationSec,
        totalFrames: time.localTotal,
        linearProgress: time.linearProgress ?? 0,
        lifecycle,
        ease, easedPhase,
        // Resolved the same way the sprites themselves are cropped, so a
        // lattice template spaces cards by the shape actually on screen.
        cardAspect: cardAspectFor(template.meta, s.width, s.height, s.cardShape),
      };

      const morph = resolveMorphWindow(track, frame, totalFrames);
      const targetTrack = morph ? s.tracks.find((tr) => tr.id === morph.targetTrackId) : undefined;
      const targetTemplate = targetTrack && targetTrack.kind !== 'text' && targetTrack.kind !== 'adjustment'
        ? getTemplate(targetTrack.templateId)
        : null;
      const targetEase = targetTrack ? resolveEasing(targetTrack.easing) : ease;
      const targetWin = targetTrack ? trackWindow(targetTrack, totalFrames) : null;
      const targetCtx = targetTemplate && targetWin
        ? {
            fps: s.fps,
            width: s.width,
            height: s.height,
            duration: targetWin.length / Math.max(1, s.fps),
            totalFrames: targetWin.length,
            linearProgress: 0,
            lifecycle: buildTransformLifecycle(0, targetWin.length / Math.max(1, s.fps), targetTrack!.entrance, targetTrack!.exit),
            ease: targetEase,
            easedPhase: (phase: number) => Math.floor(phase) + targetEase(phase - Math.floor(phase)),
            cardAspect: cardAspectFor(targetTemplate.meta, s.width, s.height, s.cardShape),
          }
        : null;

      for (let i = 0; i < count; i++) {
        const slot = rt.slots[i];
        const asset = s.assets.find((a) => a.id === slot.assetId);
        const cardOverrides = resolveCardOverrides(asset, slot.texW / Math.max(1, slot.texH));
        const cardScaleMultiplier = cardOverrides.scale / 100;
        const cornerRad = asset?.cornerRadius !== undefined ? asset.cornerRadius : (kfState.values.cornerRadius ?? track.values.cornerRadius ?? 0);

        let t = template.transform(time.localFrame, i, count, kfState.values, ctx);
        if (morph && targetTemplate && targetTrack && targetCtx) {
          const targetPose = targetTemplate.transform(0, i, count, targetTrack.values, targetCtx);
          t = morphPose2D(t, targetPose, i, count, morph.progress, morph.spec);
        }
        t = applySecondaryDynamics2D(t, i, trackLinearSec, track.dynamics);
        // Universal Entrance and Exit transitions
        if (track.entrance && track.entrance.preset !== 'none') {
          t = applyEntrance2D(t, track.entrance, i, count, trackLinearSec, trackDurationSec);
        }
        if (track.exit && track.exit.preset !== 'none') {
          t = applyExit2D(t, track.exit, i, count, trackLinearSec, trackDurationSec);
        }
        if (kfState.values.displacementMode === 'organic') {
          const tSec = trackLinearSec;
          const seed = i * 1.731;
          t = {
            ...t,
            x: t.x + Math.sin(tSec * 1.15 + seed) * 14 + Math.cos(tSec * 0.65 + seed * 2.1) * 8,
            y: t.y + Math.cos(tSec * 0.95 + seed * 1.3) * 14 + Math.sin(tSec * 0.55 + seed * 1.7) * 8,
            rotation: t.rotation + Math.sin(tSec * 0.6 + seed * 0.9) * 0.035,
          };
        }

        const isClipped = asset?.clip !== undefined ? asset.clip : t.clip;
        const norm = SPRITE_BASE / Math.max(slot.texW, slot.texH);
        // A pose only leaves the sprite path when it is actually tilting out of
        // plane; a ratio of 1 is the same picture a sprite already draws, and
        // switching for it would cost a node swap every frame of a flat card.
        const taper = t.taper && t.taper.ratio < 0.999 ? t.taper : null;
        const node = this.selectNode(slot, rt.container, taper);
        const pX = t.pivot?.x ?? 0;
        const pY = t.pivot?.y ?? 0;
        slot.sprite.anchor.set(0.5 + pX, 0.5 + pY);
        node.position.set(t.x + cardOverrides.offsetX, t.y + cardOverrides.offsetY);
        const finalScaleX = norm * t.scale * (t.scaleX ?? 1) * cardScaleMultiplier * cardOverrides.scaleX;
        const finalScaleY = norm * t.scale * (t.scaleY ?? 1) * cardScaleMultiplier * cardOverrides.scaleY;
        node.scale.set(finalScaleX, finalScaleY);
        node.rotation = t.rotation + (cardOverrides.rotation * Math.PI) / 180;
        const cardOpacity = asset?.opacity !== undefined ? clamp(asset.opacity / 100, 0, 1) : 1;
        node.alpha = t.alpha * cardOpacity;
        const cardBlend = (asset?.blendMode && asset.blendMode !== 'normal') ? asset.blendMode : 'inherit';
        node.blendMode = cardBlend as any;
        // `dim` darkens toward black rather than going see-through, so a
        // receding card occludes what is behind it instead of ghosting it.
        const dim = clamp(t.dim ?? 0, 0, 1);
        node.tint = dim > 0 ? scaleTint(slot.baseTint, 1 - dim) : slot.baseTint;
        node.skew.set(t.skewX ?? 0, t.skewY ?? 0);
        node.zIndex = t.depth * 1000 + i; // stable tiebreak
        this.applyMask(slot, cornerRad, isClipped, taper);

        const trackRotRad = ((kfState.transform.rotation ?? 0) * Math.PI) / 180;
        const trackScale = kfState.transform.scale ?? 1;
        const cosT = Math.cos(trackRotRad);
        const sinT = Math.sin(trackRotRad);
        const scaledX = (t.x + cardOverrides.offsetX) * trackScale;
        const scaledY = (t.y + cardOverrides.offsetY) * trackScale;
        const rotX = scaledX * cosT - scaledY * sinT;
        const rotY = scaledX * sinT + scaledY * cosT;
        const worldX = s.width / 2 + kfState.transform.x + rotX;
        const worldY = s.height / 2 + kfState.transform.y + rotY;
        const cardW = slot.texW * finalScaleX * trackScale;
        const cardH = slot.texH * finalScaleY * trackScale;
        const totalRot = trackRotRad + t.rotation + (cardOverrides.rotation * Math.PI) / 180;
        const slotDepth = order * 1e6 + t.depth * 1000 + i;

        if (t.alpha > 0.05 && rt.container.alpha > 0.05) {
          this.cardSlotBoundsList.push({
            trackId: track.id,
            slotIndex: i,
            assetId: slot.assetId ?? `slot_${track.id}_${i}`,
            assetName: asset?.name ?? `Media ${String(i + 1).padStart(2, '0')}`,
            assetUrl: asset?.url ?? slot.assetUrl,
            cx: worldX,
            cy: worldY,
            width: cardW,
            height: cardH,
            rotation: totalRot,
            depth: slotDepth,
            cornerRadius: cornerRad,
            alpha: t.alpha * rt.container.alpha,
          });
        }

        // Card slot caption: lives inside rt.container with zIndex = node.zIndex + 0.5
        // so it renders above its own card but behind any foreground cards, and scales
        // with the card as it moves farther away.
        if (slot.captionText) {
          const cStyle = s.captions;
          if (!cStyle?.enabled || t.alpha <= 0.05 || rt.container.alpha <= 0.05) {
            slot.captionText.visible = false;
          } else {
            const assetName = asset?.name ?? `Media ${String(i + 1).padStart(2, '0')}`;
            const fontWeightMap: Record<string, string> = {
              Light: '300',
              Regular: '400',
              Medium: '500',
              Bold: '700',
            };
            const fontWeight = fontWeightMap[cStyle.style] ?? '400';
            const fontFamily = cStyle.font ? (cStyle.font.includes(' ') && !cStyle.font.includes('"') ? `"${cStyle.font}", sans-serif` : `${cStyle.font}, sans-serif`) : 'Inter, sans-serif';
            const colorHex = '#' + (cStyle.color || 'ffffff').replace(/^#/, '');
            const opacity = Math.max(0, Math.min(100, cStyle.opacity ?? 100)) / 100;
            const baseSize = cStyle.size && cStyle.size >= 12 ? cStyle.size : (cStyle.size ? cStyle.size * 2.5 : 24);
            const padding = cStyle.padding ?? 12;
            const align = cStyle.align ?? 'center';
            const blend = cStyle.blend || 'normal';

            // Scale follows the card's animated scale factor
            const scaleFactor = Math.max(0.15, t.scale * cardScaleMultiplier);
            const scaledFontSize = Math.max(10, Math.round(baseSize * scaleFactor));
            const scaledPad = padding * scaleFactor;

            slot.captionText.text = assetName;
            slot.captionText.style.fontSize = scaledFontSize;
            slot.captionText.style.fontFamily = fontFamily;
            slot.captionText.style.fontWeight = fontWeight as any;
            slot.captionText.style.fill = colorHex;
            slot.captionText.style.align = align;

            slot.captionText.alpha = opacity * t.alpha;
            slot.captionText.blendMode = blend;
            slot.captionText.rotation = t.rotation;

            // Immediately above its own card in depth, but behind any foreground cards
            slot.captionText.zIndex = node.zIndex + 0.5;

            let anchorX = 0.5;
            let localDx = 0;
            const localCardW = slot.texW * finalScaleX;
            const localCardH = slot.texH * finalScaleY;

            if (align === 'left') {
              anchorX = 0;
              localDx = -localCardW / 2;
            } else if (align === 'right') {
              anchorX = 1;
              localDx = localCardW / 2;
            }
            slot.captionText.anchor.set(anchorX, 0);

            const cos = Math.cos(t.rotation);
            const sin = Math.sin(t.rotation);
            const localDist = localCardH / 2 + scaledPad;
            const capX = t.x + localDx * cos - sin * localDist;
            const capY = t.y + localDx * sin + cos * localDist;

            slot.captionText.position.set(capX, capY);
            slot.captionText.visible = opacity > 0.01 && t.alpha > 0.05;
          }
        }

        // Rank across tracks: stacking order dominates, card depth breaks ties.
        const score = order * 1e6 + t.depth;
        if (score > featuredScore && t.alpha > 0.15) {
          featuredScore = score;
          featured = { tex: slot.sprite?.texture, x: t.x, y: t.y };
        }
      }
    });

    this.updateBackground(s, featured);
    this.drawLightBoxOverlays(s);
  }

  // ---- video export sync ----
  async beginVideoExport() {
    if (this.videoEls.size === 0) return;
    await Promise.all([...this.videoEls.values()].map(prepareVideoForSequentialExport));

    // A live VideoSource can upload an older presented frame while repeated
    // seeks are happening. Export through canvas snapshots instead, so every
    // captured scene reads immutable pixels from the completed seek.
    this.videoEls.forEach((video, url) => {
      const live = this.textureCache.get(url);
      if (!live || !video.videoWidth || !video.videoHeight) return;
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, 0, 0);
      const texture = PIXI.Texture.from(canvas);
      this.liveVideoTextures.set(url, live);
      this.exportVideoFrames.set(url, { canvas, ctx, texture });
      this.textureCache.set(url, texture);
    });
    this.croppedCache.forEach((tex) => tex.destroy(false));
    this.croppedCache.clear();
    this.invalidateTracks();
    this.syncAssets(true);
    await Promise.resolve();
  }

  endVideoExport() {
    this.liveVideoTextures.forEach((texture, url) => this.textureCache.set(url, texture));
    this.liveVideoTextures.clear();
    this.croppedCache.forEach((tex) => tex.destroy(false));
    this.croppedCache.clear();
    this.exportVideoFrames.forEach(({ texture }) => texture.destroy(true));
    this.exportVideoFrames.clear();
    this.invalidateTracks();
    this.syncAssets(true);
  }

  // Live preview plays videos on wall-clock; export is frame-indexed. Seek every
  // video card to the export time for `frame`, wait for the frame to decode, and
  // mark its GPU texture dirty so the next render uploads exactly that frame.
  async seekVideos(frame: number) {
    if (this.videoEls.size === 0) return;
    const s = useSceneStore.getState();
    const t = frame / Math.max(1, s.fps);
    await Promise.all([...this.videoEls.values()].map((v) => advanceVideoForExport(v, t, s.fps, s.videoEnd)));
    // Copy decoded pixels before touching the renderer. This isolates export
    // from the live VideoSource callback queue and makes GPU uploads ordered.
    this.videoEls.forEach((video, url) => {
      const snapshot = this.exportVideoFrames.get(url);
      if (snapshot) {
        snapshot.ctx.drawImage(video, 0, 0);
        snapshot.texture.source.update();
      } else {
        (this.textureCache.get(url)?.source as PIXI.TextureSource | undefined)?.update();
      }
    });
  }

  // Resume live playback (export finished, or preview un-paused).
  resumeVideos() {
    this.videoEls.forEach((v) => { v.play().catch(() => { /* noop */ }); });
  }

  // Freeze video decoding while the preview is paused — no point spending CPU/GPU
  // decoding frames nothing is advancing.
  pauseVideos() {
    this.videoEls.forEach((v) => { try { v.pause(); } catch { /* noop */ } });
  }

  // Timeline wrapped to 0 — restart 'hold' videos together with the clip.
  restartVideos() {
    this.videoEls.forEach((v) => {
      // Looping videos keep their own continuous playback clock. Resetting them
      // at every scene wrap makes longer clips visibly jump backwards inside
      // otherwise smoothly looping cards.
      if (v.loop) return;
      try { v.currentTime = 0; v.play().catch(() => { /* noop */ }); } catch { /* noop */ }
    });
  }

  // Realize + render a frame synchronously (used by export).
  renderFrame(frame: number) {
    if (!this.ready || this.destroyed || !this.app?.renderer) return;
    try {
      if ((this.app.renderer as any).background) {
        (this.app.renderer as any).background.alpha = 0;
      }
      this.getFrameState(frame);
      if (!this.ready || this.destroyed || !this.app?.renderer) return;
      this.app.renderer.render(this.app.stage);
    } catch {
      // guard against renderer being destroyed mid-frame or WebGL context lost
    }
  }

  // Deterministic capture: realize frame, render, read pixels as a data URL.
  // PNG when background has transparency (alpha < 100) so the alpha channel is preserved.
  // JPEG (q0.92) when opaque: ~5–10× smaller + far faster to encode.
  captureFrame(frame: number, format?: 'png' | 'jpeg'): string {
    if (!this.ready || this.destroyed || !this.app?.renderer) return '';
    this.renderFrame(frame);
    const canvas = this.app.canvas as HTMLCanvasElement;
    const s = useSceneStore.getState();
    const isTransparent = s.background.source === 'transparent';
    const rawAlpha = isTransparent ? 0 : (s.background.alpha ?? 100);
    const alphaPct = (rawAlpha > 0 && rawAlpha <= 1) ? rawAlpha * 100 : rawAlpha;
    if (format === 'png' || isTransparent || alphaPct < 100) {
      return canvas?.toDataURL?.('image/png') ?? '';
    }
    return canvas?.toDataURL?.('image/jpeg', 0.92) ?? '';
  }

  // Multiply the backing-store resolution for export capture. Logical
  // coordinates stay at store width/height, so template layout is untouched;
  // only the pixel density of the rendered output changes.
  setCaptureScale(k: number) {
    const { width, height } = useSceneStore.getState();
    this.resize(width, height, k);
  }

  extractCanvas(): HTMLCanvasElement {
    return this.app.canvas as HTMLCanvasElement;
  }

  destroy() {
    if (!this.ready && !this.app) return; // already destroyed
    this.ready = false;
    this.destroyed = true;
    if (this.syncAssetsTimer) {
      clearTimeout(this.syncAssetsTimer);
      this.syncAssetsTimer = null;
    }
    for (const rt of this.trackRTs.values()) {
      rt.kineticUnits?.forEach((u) => { try { u.blurFilter?.destroy(); } catch {} });
      if (rt.maskSprite) {
        try { rt.maskSprite.destroy(); } catch {}
      }
      rt.maskTex?.destroy(true);
      try { rt.maskBlur?.destroy(); } catch {}
    }
    this.trackRTs.clear();
    clearPixiFilterCache();
    this.texturePromises.clear();
    const destroyedTextures = new Set<PIXI.Texture>();
    this.textureCache.forEach((t) => {
      if (!destroyedTextures.has(t)) {
        destroyedTextures.add(t);
        t.destroy(true);
      }
    });
    this.textureCache.clear();
    this.croppedCache.forEach((t) => t.destroy(false)); // false: shares a source already destroyed above
    this.croppedCache.clear();
    this.videoEls.forEach((v) => { try { v.pause(); v.removeAttribute('src'); v.load(); } catch { /* noop */ } });
    this.videoEls.clear();
    this.gradientTexture?.destroy(true);
    this.gradientTexture = null;
    this.placeholder?.destroy(true);
    this.placeholder = null as any;
    this.bgBlur?.destroy();
    this.bgBlur = null as any;
    this.exportVideoFrames.forEach((t) => {
      if (!destroyedTextures.has(t.texture)) {
        destroyedTextures.add(t.texture);
        t.texture.destroy(true);
      }
    });
    this.exportVideoFrames.clear();
    this.liveVideoTextures.forEach((t) => t.destroy(true));
    this.liveVideoTextures.clear();
    if (this.app) {
      try { this.app.destroy(true, { children: true, texture: false }); } catch { /* noop */ }
      this.app = null as any;
    }
  }
}
