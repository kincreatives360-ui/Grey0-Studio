import type { IRenderer } from '@/lib/rendererTypes';
import { getLivePreviewScale } from '@/lib/renderer3d/helpers';
import { useSceneStore } from '@/store/useSceneStore';
import type { SceneState } from '@/store/sceneTypes';
import { resolveTrackKeyframeState, type MotionTrack } from '@/lib/tracks';
import { Renderer } from './render/Renderer';
import { buildFrame } from './engine/buildFrame';
import { durationRef } from './engine/timing';
import { animationLoopDuration } from './engine/animation';
import { flareDuration } from './engine/flare';
import { defaults as alignDefaults } from './templates/params';
import { newProject } from './state/defaults';
import type { Aspect, MediaItem, ProjectState, StyleTree } from './state/types';
import { byId } from './templates/registry';
import { setMediaChangeListener, setVideosPlaying, seekVideoForExport } from './media/mediaSource';
import { setUrl } from './media/objectUrls';

function mergeStyle(base: StyleTree, patch?: any): StyleTree {
  const out = structuredClone(base);
  if (!patch) return out;
  for (const key of Object.keys(patch) as (keyof StyleTree)[]) {
    const val = patch[key];
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      (out as any)[key] = { ...(out as any)[key], ...val };
    } else if (val !== undefined) {
      (out as any)[key] = val;
    }
  }
  return out;
}

function mapFrameAspect(width: number, height: number): Aspect {
  const ratio = width / Math.max(1, height);
  if (Math.abs(ratio - 16 / 9) < 0.05) return '16:9';
  if (Math.abs(ratio - 9 / 16) < 0.05) return '9:16';
  if (Math.abs(ratio - 1) < 0.05) return '1:1';
  if (Math.abs(ratio - 4 / 5) < 0.05) return '4:5';
  if (Math.abs(ratio - 5 / 4) < 0.05) return '5:4';
  if (Math.abs(ratio - 4 / 3) < 0.05) return '4:3';
  if (Math.abs(ratio - 3 / 4) < 0.05) return '3:4';
  return '5:4';
}

export function alignTemplateIdFromKin(kinTemplateId: string): string {
  return kinTemplateId.startsWith('align:') ? kinTemplateId.slice(6) : kinTemplateId;
}

export class AlignStageRenderer implements IRenderer {
  onDirty?: () => void;
  private canvas!: HTMLCanvasElement;
  private renderer: Renderer | null = null;
  private width = 810;
  private height = 1080;
  private resolution = 1;
  private captureScale = 1;
  private ready = false;
  private destroyed = false;

  async init(canvas: HTMLCanvasElement): Promise<void> {
    if (this.destroyed) return;
    this.canvas = canvas;
    this.renderer = new Renderer(canvas);
    setMediaChangeListener(() => this.onDirty?.());
    const s = useSceneStore.getState();
    this.resize(s.width, s.height, getLivePreviewScale());
    this.syncAssets();
    this.ready = true;
  }

  resize(width: number, height: number, resolution = 1): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.resolution = Math.max(0.25, resolution);
    if (!this.canvas) return;
    const rw = Math.max(1, Math.round(this.width * this.resolution));
    const rh = Math.max(1, Math.round(this.height * this.resolution));
    if (this.canvas.width !== rw || this.canvas.height !== rh) {
      this.canvas.width = rw;
      this.canvas.height = rh;
    }
  }

  setCaptureScale(k: number): void {
    this.captureScale = k;
    const s = useSceneStore.getState();
    this.resize(s.width, s.height, k === 1 ? getLivePreviewScale() : k);
  }

  extractCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  syncAssets(): void {
    const s = useSceneStore.getState();
    for (const a of s.assets) {
      if (a.url) setUrl(a.id, a.url);
    }
  }

  private buildProjectState(s: SceneState, track: MotionTrack, frame: number): { state: ProjectState; clipTime: number } {
    const sceneTotal = Math.max(1, Math.round(s.duration * s.fps));
    const kfState = resolveTrackKeyframeState(track, frame, sceneTotal);
    const v = kfState.values || {};

    const rawId = alignTemplateIdFromKin(track.templateId);
    const tpl = byId(rawId);

    const state = newProject();
    state.name = 'Align';
    state.templateId = rawId;
    // Convert Kin-Morion 'on'/'off' toggle strings back to booleans for Align template params
    const cleanParams: Record<string, any> = {};
    for (const [k, val] of Object.entries(v)) {
      if (val === 'on') cleanParams[k] = true;
      else if (val === 'off') cleanParams[k] = false;
      else cleanParams[k] = val;
    }
    state.params = cleanParams;
    state.style = mergeStyle(state.style, tpl.style);

    // Apply scene background if template doesn't force its own
    if (v.alignBgMode !== undefined) {
      state.style.bg.mode = v.alignBgMode;
    } else if (!tpl.style?.bg) {
      if (s.background.source === 'transparent') {
        state.style.bg.transparent = true;
      } else if (s.background.source === 'color' && s.background.color) {
        state.style.bg.mode = 'solid';
        state.style.bg.c = [s.background.color, s.background.color, s.background.color, s.background.color];
      }
    }

    // Apply Align style overrides from track values
    if (v.cardRadius !== undefined) state.style.card.radius = Number(v.cardRadius) / 100;
    if (v.cardBorder !== undefined) state.style.card.border = Number(v.cardBorder);
    if (v.cardBrightness !== undefined) state.style.card.brightness = Number(v.cardBrightness);
    if (v.cardOpacity !== undefined) state.style.card.opacity = Number(v.cardOpacity);
    if (v.cardAspectMode !== undefined) state.style.card.aspect = v.cardAspectMode;
    if (v.cardBack !== undefined) state.style.card.back = v.cardBack;
    if (v.cardBackColor !== undefined) state.style.card.backColor = String(v.cardBackColor);

    if (v.shadowOn !== undefined) state.style.shadow.on = v.shadowOn === true || v.shadowOn === 'on';
    if (v.shadowAlpha !== undefined) state.style.shadow.alpha = Number(v.shadowAlpha);
    if (v.shadowSoft !== undefined) state.style.shadow.soft = Number(v.shadowSoft);
    if (v.shadowOffset !== undefined) state.style.shadow.offset = Number(v.shadowOffset);

    if (v.shadeOn !== undefined) state.style.shade.on = v.shadeOn === true || v.shadeOn === 'on';
    if (v.shadeAmount !== undefined) state.style.shade.amount = Number(v.shadeAmount);
    if (v.shadeGlare !== undefined) state.style.shade.glare = Number(v.shadeGlare);
    if (v.shadeSweep !== undefined) state.style.shade.sweep = v.shadeSweep === true || v.shadeSweep === 'on';

    if (v.blurOn !== undefined) state.style.blur.on = v.blurOn === true || v.blurOn === 'on';
    if (v.blurDepth !== undefined) state.style.blur.depth = Number(v.blurDepth);
    if (v.blurFocus !== undefined) state.style.blur.focus = Number(v.blurFocus);
    if (v.blurEdge !== undefined) state.style.blur.edge = Number(v.blurEdge);

    if (v.glassOn !== undefined) state.style.glass.on = v.glassOn === true || v.glassOn === 'on';
    if (v.glassMode !== undefined) state.style.glass.mode = v.glassMode;
    if (v.glassAmount !== undefined) state.style.glass.amount = Number(v.glassAmount);
    if (v.glassTop !== undefined) state.style.glass.top = Number(v.glassTop);
    if (v.glassBottom !== undefined) state.style.glass.bottom = Number(v.glassBottom);
    if (v.glassLeft !== undefined) state.style.glass.left = Number(v.glassLeft);
    if (v.glassRight !== undefined) state.style.glass.right = Number(v.glassRight);
    if (v.glassWidth !== undefined) state.style.glass.width = Number(v.glassWidth);
    if (v.glassRefraction !== undefined) state.style.glass.refraction = Number(v.glassRefraction);
    if (v.glassBulge !== undefined) state.style.glass.bulge = Number(v.glassBulge);
    if (v.glassDispersion !== undefined) state.style.glass.dispersion = Number(v.glassDispersion);
    if (v.glassCurve !== undefined) state.style.glass.curve = v.glassCurve;
    if (v.glassSoften !== undefined) state.style.glass.soften = Number(v.glassSoften);
    if (v.glassFeather !== undefined) state.style.glass.feather = Number(v.glassFeather);
    if (v.glassHighlight !== undefined) state.style.glass.highlight = Number(v.glassHighlight);
    if (v.glassStretch !== undefined) state.style.glass.stretch = Number(v.glassStretch);

    if (v.cardGlassOn !== undefined) state.style.cardGlass.on = v.cardGlassOn === true || v.cardGlassOn === 'on';
    if (v.cardGlassWidth !== undefined) state.style.cardGlass.width = Number(v.cardGlassWidth);
    if (v.cardGlassRefraction !== undefined) state.style.cardGlass.refraction = Number(v.cardGlassRefraction);
    if (v.cardGlassDispersion !== undefined) state.style.cardGlass.dispersion = Number(v.cardGlassDispersion);

    if (v.lensOn !== undefined) state.style.lens.on = v.lensOn === true || v.lensOn === 'on';
    if (v.lensMode !== undefined) state.style.lens.mode = v.lensMode;
    if (v.lensShape !== undefined) state.style.lens.shape = v.lensShape;
    if (v.lensMotion !== undefined) state.style.lens.motion = v.lensMotion;
    if (v.lensX !== undefined) state.style.lens.x = Number(v.lensX);
    if (v.lensY !== undefined) state.style.lens.y = Number(v.lensY);
    if (v.lensW !== undefined) state.style.lens.w = Number(v.lensW);
    if (v.lensH !== undefined) state.style.lens.h = Number(v.lensH);
    if (v.lensRefraction !== undefined) state.style.lens.refraction = Number(v.lensRefraction);
    if (v.lensFrost !== undefined) state.style.lens.frost = Number(v.lensFrost);
    if (v.lensDispersion !== undefined) state.style.lens.dispersion = Number(v.lensDispersion);
    if (v.lensBevel !== undefined) state.style.lens.bevel = Number(v.lensBevel);
    if (v.lensMagnify !== undefined) state.style.lens.magnify = Number(v.lensMagnify);
    if (v.lensHighlight !== undefined) state.style.lens.highlight = Number(v.lensHighlight);
    if (v.lensShadow !== undefined) state.style.lens.shadow = Number(v.lensShadow);

    if (v.camFov !== undefined) state.style.camera.fov = Number(v.camFov);
    if (v.camZoom !== undefined) state.style.camera.zoom = Number(v.camZoom);
    if (v.camOrbit !== undefined) state.style.camera.orbit = Number(v.camOrbit);
    if (v.camTilt !== undefined) state.style.camera.tilt = Number(v.camTilt);
    if (v.camDrift !== undefined) state.style.camera.drift = Number(v.camDrift);

    if (v.fxGrain !== undefined) state.style.fx.grain = Number(v.fxGrain);
    if (v.fxVignette !== undefined) state.style.fx.vignette = Number(v.fxVignette);
    if (v.fxBloom !== undefined) state.style.fx.bloom = Number(v.fxBloom);
    if (v.fxChroma !== undefined) state.style.fx.chroma = Number(v.fxChroma);
    if (v.fxContrast !== undefined) state.style.fx.contrast = Number(v.fxContrast);
    if (v.fxSaturation !== undefined) state.style.fx.saturation = Number(v.fxSaturation);
    if (v.fxExposure !== undefined) state.style.fx.exposure = Number(v.fxExposure);

    if (v.cardTint !== undefined) state.style.card.tint = String(v.cardTint);
    if (v.cardTintA !== undefined) state.style.card.tintA = Number(v.cardTintA);

    state.frame.aspect = mapFrameAspect(s.width, s.height);
    // Keep animation.duration = 0 so Align templates run at their native durationRef(template, P) speed
    state.animation.duration = 0;
    state.animation.speed = 1;
    state.animation.direction = String(v.dir ?? '1') === '-1' ? 'reverse' : 'forward';
    if (v.animAlternate !== undefined) state.animation.alternate = v.animAlternate === true || v.animAlternate === 'on';
    if (v.animMovement !== undefined) state.animation.movement = v.animMovement;
    if (v.animWindow !== undefined) state.animation.window = Number(v.animWindow);
    if (v.animEasingIntensity !== undefined) state.animation.easingIntensity = Number(v.animEasingIntensity);
    if (v.animEasingCurve !== undefined) state.animation.easingCurve = String(v.animEasingCurve);
    if (v.animInOut !== undefined) state.animation.inOut = v.animInOut === true || v.animInOut === 'on';
    if (v.compPadding !== undefined) state.composition.padding = Number(v.compPadding);
    if (v.compDisplacement !== undefined) state.composition.displacement = v.compDisplacement;
    if (v.distEnabled !== undefined) state.composition.distribution.enabled = v.distEnabled === true || v.distEnabled === 'on';
    if (v.distAxis !== undefined) state.composition.distribution.axis = v.distAxis;
    if (v.distFill !== undefined) state.composition.distribution.fill = v.distFill === true || v.distFill === 'on';
    if (v.distGap !== undefined) state.composition.distribution.gap = Number(v.distGap);
    if (v.distColumns !== undefined) state.composition.distribution.columns = Number(v.distColumns);
    if (v.distSymmetry !== undefined) state.composition.distribution.symmetry = Number(v.distSymmetry);
    if (v.distFade !== undefined) state.composition.distribution.fade = Number(v.distFade);
    state.export.fps = s.fps;
    state.export.duration = s.duration;
    state.export.transparent = s.background.source === 'transparent';

    const poolAssets = track.assetIds.length > 0
      ? track.assetIds.map((id) => s.assets.find((a) => a.id === id)).filter((a): a is NonNullable<typeof a> => Boolean(a && a.visible))
      : s.assets.filter((a) => a.visible);

    const images: MediaItem[] = poolAssets.map((a) => {
      if (a.url) setUrl(a.id, a.url);
      return {
        id: a.id,
        kind: a.kind === 'video' ? 'video' : 'image',
        name: a.name,
        width: 1280,
        height: 960,
        libraryPath: a.url,
      };
    });
    state.media.images = images;

    const clipTime = frame / Math.max(1, s.fps);
    return { state, clipTime };
  }

  getFrameState(_frame: number): void {
    this.syncAssets();
  }

  renderFrame(frame: number): void {
    if (!this.ready || this.destroyed || !this.renderer) return;
    const s = useSceneStore.getState();
    this.syncAssets();
    const activeTrack = s.tracks.find((t) => t.visible && t.kind !== 'text' && t.templateId) ?? s.tracks[0];
    if (!activeTrack) return;

    const rw = Math.max(1, Math.round(this.width * this.resolution));
    const rh = Math.max(1, Math.round(this.height * this.resolution));
    if (this.canvas.width !== rw || this.canvas.height !== rh) {
      this.canvas.width = rw;
      this.canvas.height = rh;
    }

    const { state, clipTime } = this.buildProjectState(s, activeTrack, frame);
    const seamless = state.params.seamless !== false;
    state.export.seamless = seamless;
    state.export.duration = s.duration;

    let rate = 1;
    if (seamless) {
      const tpl = byId(state.templateId);
      const P = { ...alignDefaults(tpl), ...state.params, ...(tpl.mods ?? {}) };
      const absSpeed = Math.max(0.05, Math.abs(Number(P.speed ?? 1)));
      const n = tpl.fixedN ? tpl.n : Math.max(1, Math.round(Number(P.count ?? tpl.n) || tpl.n));
      const baseLoop = tpl.kind === 'flare'
        ? flareDuration(P, n)
        : animationLoopDuration(durationRef(tpl, P), state.animation);
      const clip = Math.max(0.5, s.duration);
      const loops = Math.max(1, Math.round((clip * absSpeed) / Math.max(0.05, baseLoop)));
      rate = (loops * baseLoop) / (clip * absSpeed);
    }

    const desc = buildFrame(state, clipTime, rw, rh, { rate, resBoost: this.captureScale });
    this.renderer.render(desc);
  }

  captureFrame(frame: number, format: 'png' | 'jpeg' = 'png'): string {
    this.renderFrame(frame);
    return this.canvas.toDataURL(format === 'jpeg' ? 'image/jpeg' : 'image/png');
  }

  async seekVideos(frame: number): Promise<void> {
    const s = useSceneStore.getState();
    const time = frame / Math.max(1, s.fps);
    await Promise.all(
      s.assets
        .filter((a) => a.kind === 'video')
        .map((a) =>
          seekVideoForExport(
            { id: a.id, kind: 'video', name: a.name, width: 1280, height: 720, libraryPath: a.url },
            time
          )
        )
    );
  }

  resumeVideos(): void {
    setVideosPlaying(true);
  }

  pauseVideos(): void {
    setVideosPlaying(false);
  }

  restartVideos(): void {
    setVideosPlaying(true);
  }

  async beginVideoExport(): Promise<void> {
    setVideosPlaying(false);
  }

  endVideoExport(): void {
    setVideosPlaying(false);
  }

  destroy(): void {
    this.destroyed = true;
    this.ready = false;
    setMediaChangeListener(() => {});
    this.renderer?.dispose();
    this.renderer = null;
  }
}
