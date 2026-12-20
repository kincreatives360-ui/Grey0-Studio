import type { CardSlotBounds, IRenderer } from '@/lib/rendererTypes';
import type { LayerTransform3D } from '@/lib/types';
import { getLivePreviewScale } from '@/lib/renderer3d/helpers';
import { useSceneStore } from '@/store/useSceneStore';
import type { SceneState } from '@/store/sceneTypes';
import { DEFAULT_KINETIC_SETTINGS, applyEntrance2D, applyEntrance3D, applyExit2D, applyExit3D, resolveTrackKeyframeState, resolveTrackTime, type MotionTrack } from '@/lib/tracks';
import { resolveMorphWindow } from '@/lib/morph';
import { resolveEasing } from '@/lib/easing';
import { layoutKineticUnits } from '@/lib/textLayout';
import { applyKineticModifiers, sampleTextCharacter } from '@/lib/textCharacterAnimations';
import { getEffect, effectDefaults } from '@/effects';
import { passesOf, webgl2Fragment } from '@/effects/adapters/glsl';
import { advancedRasterSize, gradientRasterMaxEdge, gradientSignature, normalizeGradientSpec, paintGradientCanvas } from '@/lib/gradient';
import { Renderer, type PostEffectPass } from './render/Renderer';
import { buildFrame } from './engine/buildFrame';
import { durationRef } from './engine/timing';
import { animationLoopDuration } from './engine/animation';
import { flareDuration } from './engine/flare';
import { defaults as alignDefaults } from './templates/params';
import { newProject } from './state/defaults';
import type { Aspect, FrameDescriptor, MediaItem, ProjectState, StyleTree } from './state/types';
import { byId, byIdOrNull } from './templates/registry';
import { applyEffectsTabToAlignStyle, isTemplateSeededEffect } from './alignEffectsSync';
import { setMediaChangeListener, setVideosPlaying, seekVideoForExport } from './media/mediaSource';
import { setUrl } from './media/objectUrls';
import { mat4 } from './engine/math';
import { parseCardShape, CARD_SHAPES } from '@/lib/crop';
import { isVideoSource } from '@/lib/videoTexture';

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
  private lastDesc: FrameDescriptor | null = null;
  private lastTrackId = '';
  private lastAssetIds: string[] = [];
  private labelCanvas: HTMLCanvasElement | null = null;
  private behindLabelCanvas: HTMLCanvasElement | null = null;
  private bgImageSig = '';
  private bgImageGen = 0;
  private bgImageCanvas: HTMLCanvasElement | null = null;
  private logoUrl = '';
  private logoImg: HTMLImageElement | null = null;
  private imageLayerCache = new Map<string, HTMLImageElement>();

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
    if (s.background.source === 'transparent') {
      state.style.bg.transparent = true;
    } else if (v.alignBgMode !== undefined) {
      state.style.bg.mode = v.alignBgMode;
    } else if (s.background.source === 'color' && s.background.color && (!tpl.style?.bg || s.background.color.toLowerCase() !== '#ffffff')) {
      state.style.bg.mode = 'solid';
      state.style.bg.c = [s.background.color, s.background.color, s.background.color, s.background.color];
    }

    // Apply Align style overrides from track values
    if (v.cardRadius !== undefined) state.style.card.radius = Number(v.cardRadius) / 100;
    if (v.cardBorder !== undefined) state.style.card.border = Number(v.cardBorder);
    if (v.cardBrightness !== undefined) state.style.card.brightness = Number(v.cardBrightness);
    if (v.cardOpacity !== undefined) state.style.card.opacity = Number(v.cardOpacity);
    if (v.cardAspectMode !== undefined) state.style.card.aspect = v.cardAspectMode;
    if (s.cardShape && s.cardShape !== 'auto') state.style.card.aspect = s.cardShape as any;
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
    applyEffectsTabToAlignStyle(state.style, s.effects, tpl, v);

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
        kind: isVideoSource(a.url, a.kind) ? 'video' : 'image',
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
    const totalFramesForActive = Math.max(1, Math.round(s.duration * s.fps));
    const mediaTracks = s.tracks.filter((t) => (t.kind === 'media' || !t.kind) && t.templateId);
    const activeMediaAtFrame = mediaTracks.filter((t) => t.visible && resolveTrackTime(t, frame, totalFramesForActive).active);
    const activeTrack = activeMediaAtFrame.find((t) => t.id === s.activeTrackId)
      ?? activeMediaAtFrame[activeMediaAtFrame.length - 1]
      ?? mediaTracks.find((t) => t.id === s.activeTrackId && t.visible)
      ?? mediaTracks.find((t) => t.visible)
      ?? mediaTracks[0]
      ?? s.tracks[0];
    if (!activeTrack) return;

    const rw = Math.max(1, Math.round(this.width * this.resolution));
    const rh = Math.max(1, Math.round(this.height * this.resolution));
    if (this.canvas.width !== rw || this.canvas.height !== rh) {
      this.canvas.width = rw;
      this.canvas.height = rh;
    }

    const { state, clipTime } = this.buildProjectState(s, activeTrack, frame);
    const seamless = state.params.seamless === true || state.params.seamless === 'on';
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

    const morph = resolveMorphWindow(activeTrack, frame, totalFramesForActive);
    const targetTrack = morph ? s.tracks.find((tr) => tr.id === morph.targetTrackId) : undefined;
    const targetAlignTpl = targetTrack ? byIdOrNull(alignTemplateIdFromKin(targetTrack.templateId)) : null;
    if (morph && targetTrack && targetAlignTpl) {
      const { state: targetState, clipTime: targetClipTime } = this.buildProjectState(s, targetTrack, targetTrack.inFrame);
      const targetDesc = buildFrame(targetState, targetClipTime, rw, rh, { rate: 1, resBoost: this.captureScale });
      const cardCount = Math.min(desc.cards.length, targetDesc.cards.length);
      const rawP = Math.max(0, Math.min(1, morph.progress));
      const easeId = morph.spec.easing === 'spring' ? 'spring' : morph.spec.easing === 'expo' ? 'expoInOut' : morph.spec.easing === 'quint' ? 'quintInOut' : 'easeInOut';
      const easeFn = resolveEasing({ id: easeId });
      const stagger = Math.max(0, Math.min(0.85, morph.spec.stagger ?? 0));
      const arc = morph.spec.arc ?? 0;

      for (let i = 0; i < cardCount; i++) {
        const delay = cardCount > 1 ? (i / (cardCount - 1)) * stagger : 0;
        const span = Math.max(0.05, 1 - stagger);
        const u = easeFn(Math.max(0, Math.min(1, (rawP - delay) / span)));
        const a = desc.cards[i];
        const b = targetDesc.cards[i];
        for (let k = 0; k < 16; k++) {
          a.m[k] = a.m[k] + (b.m[k] - a.m[k]) * u;
        }
        if (arc !== 0) {
          a.m[13] += Math.sin(u * Math.PI) * (arc * 0.004);
        }
        a.opacity = a.opacity + (b.opacity - a.opacity) * u;
      }
      const uCam = easeFn(rawP);
      for (let k = 0; k < 3; k++) {
        desc.camera.eye[k] = desc.camera.eye[k] + (targetDesc.camera.eye[k] - desc.camera.eye[k]) * uCam;
        desc.camera.target[k] = desc.camera.target[k] + (targetDesc.camera.target[k] - desc.camera.target[k]) * uCam;
      }
      desc.camera.fov = desc.camera.fov + (targetDesc.camera.fov - desc.camera.fov) * uCam;
    }

    // Apply per-card Media panel & AdjustMediaPanel overrides (crop, cardRatio, scale, offsets, rotation, cornerRadius, opacity)
    const assetById = new Map(s.assets.map((a) => [a.id, a]));
    const camDist = Math.max(0.1, Math.hypot(
      desc.camera.eye[0] - desc.camera.target[0],
      desc.camera.eye[1] - desc.camera.target[1],
      desc.camera.eye[2] - desc.camera.target[2],
    ));
    const pxToWorld = (2 * camDist * Math.tan(desc.camera.fov * 0.5)) / Math.max(1, s.height);

    const activeTime = resolveTrackTime(activeTrack, frame, Math.max(1, Math.round(s.duration * s.fps)));
    const activeKf = resolveTrackKeyframeState(activeTrack, frame, Math.max(1, Math.round(s.duration * s.fps)));
    if (!activeTime.active) {
      desc.cards = [];
    }
    const trackDurSec = activeTime.localTotal / Math.max(1, s.fps);
    const trackLinSec = (activeTime.linearFrame ?? 0) / Math.max(1, s.fps);
    const hasCardEnt = Boolean(activeTrack.entrance && activeTrack.entrance.preset !== 'none');
    const hasCardExit = Boolean(activeTrack.exit && activeTrack.exit.preset !== 'none');
    const layerOpacity = Math.max(0, Math.min(1, activeKf.opacity * activeTime.envelope));
    const layerScale = activeKf.transform.scale ?? 1;
    const layerRotRad = ((-activeKf.transform.rotation || 0) * Math.PI) / 180;
    const layerDx = (activeKf.transform.x ?? 0) * pxToWorld;
    const layerDy = -(activeKf.transform.y ?? 0) * pxToWorld;
    const totalCards = desc.cards.length;

    for (let i = 0; i < totalCards; i++) {
      const card = desc.cards[i];
      card.opacity *= layerOpacity;
      const asset = assetById.get(card.face.key);
      if (asset) {
        if (asset.crop) {
          card.face.crop = asset.crop;
        }
        if (asset.cardRatio && asset.cardRatio !== 'auto') {
          const ratio = CARD_SHAPES[asset.cardRatio] ?? parseCardShape(asset.cardRatio);
          if (ratio !== null && ratio > 0) {
            const area = card.w * card.h;
            card.h = Math.sqrt(area / ratio);
            card.w = card.h * ratio;
            card.face.aspect = ratio;
          }
        }
        if (asset.cornerRadius !== undefined) {
          card.radius = (asset.cornerRadius / 100) * Math.min(card.w, card.h);
        }
        if (asset.opacity !== undefined) {
          card.opacity *= Math.max(0, Math.min(1, asset.opacity / 100));
        }
        const cardScale = (asset.scale ?? 100) / 100;
        const cardRot = asset.rotation ?? 0;
        const ox = (asset.offsetX ?? 0) * pxToWorld;
        const oy = -(asset.offsetY ?? 0) * pxToWorld;
        if (cardScale !== 1) {
          card.m = mat4.mul(card.m, mat4.scaling(cardScale, cardScale, 1));
        }
        if (cardRot !== 0) {
          card.m = mat4.mul(card.m, mat4.rotZ((-cardRot * Math.PI) / 180));
        }
        if (ox !== 0 || oy !== 0) {
          card.m = mat4.mul(mat4.translation(ox, oy, 0), card.m);
        }
      }

      if (hasCardEnt || hasCardExit) {
        let t3d: LayerTransform3D = {
          x: 0,
          y: 0,
          z: 0,
          scale: 1,
          alpha: card.opacity,
          rotationX: 0,
          rotationY: 0,
          rotationZ: 0,
          bend: card.bend,
        };
        if (hasCardEnt) {
          t3d = applyEntrance3D(t3d, activeTrack.entrance!, i, totalCards, trackLinSec, trackDurSec);
        }
        if (hasCardExit) {
          t3d = applyExit3D(t3d, activeTrack.exit!, i, totalCards, trackLinSec, trackDurSec);
        }
        card.opacity = Math.max(0, Math.min(1, t3d.alpha));
        if (t3d.bend !== undefined) card.bend = t3d.bend;
        if (t3d.scale !== 1) {
          card.m = mat4.mul(card.m, mat4.scaling(t3d.scale, t3d.scale, 1));
        }
        if (t3d.rotationX) card.m = mat4.mul(card.m, mat4.rotX(t3d.rotationX));
        if (t3d.rotationY) card.m = mat4.mul(card.m, mat4.rotY(t3d.rotationY));
        if (t3d.rotationZ) card.m = mat4.mul(card.m, mat4.rotZ(t3d.rotationZ));
        if (t3d.x || t3d.y || t3d.z) {
          card.m = mat4.mul(mat4.translation(t3d.x * pxToWorld, -t3d.y * pxToWorld, t3d.z * pxToWorld), card.m);
        }
      }

      if (layerScale !== 1) {
        card.m = mat4.mul(mat4.scaling(layerScale, layerScale, 1), card.m);
      }
      if (layerRotRad !== 0) {
        card.m = mat4.mul(mat4.rotZ(layerRotRad), card.m);
      }
      if (layerDx !== 0 || layerDy !== 0) {
        card.m = mat4.mul(mat4.translation(layerDx, layerDy, 0), card.m);
      }
    }

    this.lastDesc = desc;
    this.lastTrackId = activeTrack.id;
    this.lastAssetIds = desc.cards.map((c) => c.face.key);

    const tpl = byId(state.templateId);
    this.syncBackgroundImage(s, frame, rw, rh);
    const hud = this.syncTextOverlay(s, frame, rw, rh, activeTrack.id);
    const hudBlendTrack = s.tracks.find((t) => t.id === s.activeTrackId && t.visible && (t.kind === 'text' || t.kind === 'image'))
      ?? s.tracks.find((t) => t.visible && (t.kind === 'text' || t.kind === 'image') && t.blend !== 'normal');
    const BLEND_MAP: Record<string, number> = {
      normal: 0, add: 1, 'linear-dodge': 1, screen: 2, multiply: 3, darken: 4, lighten: 5,
      'color-burn': 6, 'linear-burn': 7, 'color-dodge': 8, overlay: 9, 'soft-light': 10,
      'hard-light': 11, 'vivid-light': 12, 'linear-light': 13, 'pin-light': 14, 'hard-mix': 15,
      difference: 16, exclusion: 17, subtract: 18, divide: 19, saturation: 20, color: 21, luminosity: 22,
    };
    desc.post.u.uLabelBlend = { i: BLEND_MAP[hudBlendTrack?.blend ?? 'normal'] ?? 0 };
    this.renderer.setBehindLabels(hud.behind && this.behindLabelCanvas ? this.behindLabelCanvas : null);
    if (hud.front && this.labelCanvas) {
      this.renderer.setLabels(this.labelCanvas);
      desc.post.labels = true;
    } else if (!tpl.style?.labels?.on) {
      this.renderer.setLabels(null);
    }

    const totalFramesForFx = Math.max(1, Math.round(s.duration * s.fps));
    const fxCtx = { width: rw, height: rh, time: frame / Math.max(1, s.fps) };
    const bgPasses: PostEffectPass[] = [];
    if (s.background.source === 'shader') {
      const shaderId = s.background.shaderId || 'rb-aurora';
      const bgDef = getEffect(shaderId);
      if (bgDef) {
        const passes = passesOf(bgDef);
        const vals = { ...effectDefaults(shaderId), mix: 100, blend: 'Mix', area: 'Full frame', ...(s.background.shaderValues ?? {}) };
        for (let i = 0; i < passes.length; i++) {
          const pass = passes[i];
          bgPasses.push({
            key: `__bg_shader__${bgDef.meta.id}#${i}`,
            fragment: webgl2Fragment(bgDef, pass),
            time: fxCtx.time,
            uniforms: pass.uniforms(vals, fxCtx),
          });
        }
      }
    }
    const fxPasses: PostEffectPass[] = [];
    for (const active of s.effects) {
      if (!active.enabled) continue;
      if (isTemplateSeededEffect(active.instanceId)) continue;
      let scopeMixMul = 1;
      if (active.scope?.startsWith('track:')) {
        const tid = active.scope.slice(6);
        const tr = s.tracks.find((t) => t.id === tid);
        if (!tr || !tr.visible) continue;
        const trTime = resolveTrackTime(tr, frame, totalFramesForFx);
        if (!trTime.active) continue;
        if (tr.kind === 'adjustment') {
          const trKf = resolveTrackKeyframeState(tr, frame, s.fps);
          scopeMixMul = Math.max(0, Math.min(1, trKf.opacity * trTime.envelope));
        }
      }
      const def = getEffect(active.effectId);
      if (!def) continue;
      const passes = passesOf(def);
      const mergedVals = { ...effectDefaults(def.meta.id), ...active.values };
      if (scopeMixMul < 0.999) {
        mergedVals.mix = Number(mergedVals.mix ?? 100) * scopeMixMul;
      }
      for (let i = 0; i < passes.length; i++) {
        const pass = passes[i];
        fxPasses.push({
          key: `${def.meta.id}#${i}`,
          fragment: webgl2Fragment(def, pass),
          time: fxCtx.time,
          uniforms: pass.uniforms(mergedVals, fxCtx),
        });
      }
    }
    this.renderer.render(desc, null, fxPasses, bgPasses);
  }

  hitTestCard(x: number, y: number): CardSlotBounds | null {
    const desc = this.lastDesc;
    if (!desc || desc.cards.length === 0) return null;
    const cam = desc.camera;
    const proj = mat4.perspective(cam.fov, desc.W / Math.max(1, desc.H), 0.1, 100);
    const view = mat4.lookAt(cam.eye, cam.target, cam.up ?? [0, 1, 0]);
    const vp = mat4.mul(proj, view);

    // Normalize incoming stage coordinates (0..this.width, 0..this.height) to [-1..1] NDC
    const nx = (x / Math.max(1, this.width)) * 2 - 1;
    const ny = 1 - (y / Math.max(1, this.height)) * 2;

    const projectCorner = (m: Float32Array, lx: number, ly: number): [number, number, number] | null => {
      const wx = m[0] * lx + m[4] * ly + m[12];
      const wy = m[1] * lx + m[5] * ly + m[13];
      const wz = m[2] * lx + m[6] * ly + m[14];
      const ww = m[3] * lx + m[7] * ly + m[15];
      const cx = vp[0] * wx + vp[4] * wy + vp[8] * wz + vp[12] * ww;
      const cy = vp[1] * wx + vp[5] * wy + vp[9] * wz + vp[13] * ww;
      const cz = vp[2] * wx + vp[6] * wy + vp[10] * wz + vp[14] * ww;
      const cw = vp[3] * wx + vp[7] * wy + vp[11] * wz + vp[15] * ww;
      if (cw <= 1e-4) return null;
      return [cx / cw, cy / cw, cz / cw];
    };

    const pointInTri = (px: number, py: number, a: [number, number, number], b: [number, number, number], c: [number, number, number]) => {
      const s1 = (px - c[0]) * (a[1] - c[1]) - (a[0] - c[0]) * (py - c[1]);
      const s2 = (px - a[0]) * (b[1] - a[1]) - (b[0] - a[0]) * (py - a[1]);
      const s3 = (px - b[0]) * (c[1] - b[1]) - (c[0] - b[1]) * (py - b[1]);
      return (s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0);
    };

    let best: { idx: number; depth: number; bounds: [number, number, number, number] } | null = null;
    for (let i = 0; i < desc.cards.length; i++) {
      const card = desc.cards[i];
      if (card.opacity <= 0.02) continue;
      const hw = card.w * 0.5;
      const hh = card.h * 0.5;
      const p0 = projectCorner(card.m, -hw, -hh);
      const p1 = projectCorner(card.m, hw, -hh);
      const p2 = projectCorner(card.m, hw, hh);
      const p3 = projectCorner(card.m, -hw, hh);
      if (!p0 || !p1 || !p2 || !p3) continue;
      if (pointInTri(nx, ny, p0, p1, p2) || pointInTri(nx, ny, p0, p2, p3)) {
        const depth = (p0[2] + p1[2] + p2[2] + p3[2]) * 0.25;
        if (!best || depth < best.depth) {
          const minX = ((Math.min(p0[0], p1[0], p2[0], p3[0]) + 1) * 0.5) * this.width;
          const maxX = ((Math.max(p0[0], p1[0], p2[0], p3[0]) + 1) * 0.5) * this.width;
          const minY = ((1 - Math.max(p0[1], p1[1], p2[1], p3[1])) * 0.5) * this.height;
          const maxY = ((1 - Math.min(p0[1], p1[1], p2[1], p3[1])) * 0.5) * this.height;
          best = { idx: i, depth, bounds: [minX, minY, Math.max(1, maxX - minX), Math.max(1, maxY - minY)] };
        }
      }
    }

    if (!best) return null;
    const rawKey = this.lastAssetIds[best.idx];
    const assetId = rawKey && !rawKey.startsWith('ph:') ? rawKey : `slot_${this.lastTrackId}_${best.idx}`;
    return {
      trackId: this.lastTrackId,
      slotIndex: best.idx,
      assetId,
      cx: best.bounds[0] + best.bounds[2] * 0.5,
      cy: best.bounds[1] + best.bounds[3] * 0.5,
      width: best.bounds[2],
      height: best.bounds[3],
      rotation: 0,
      depth: best.depth,
    };
  }

  private syncBackgroundImage(s: SceneState, frame: number, rw: number, rh: number): void {
    if (!this.renderer) return;
    const bg = s.background;
    const rawAlpha = bg.source === 'transparent' ? 0 : (bg.alpha ?? 100);
    const alphaPct = (rawAlpha > 0 && rawAlpha <= 1) ? rawAlpha * 100 : rawAlpha;
    const bgAlpha = Math.max(0, Math.min(1, alphaPct / 100));

    if (bgAlpha === 0 || bg.source === 'transparent' || bg.source === 'shader') {
      if (this.bgImageSig !== '') {
        this.bgImageSig = '';
        this.bgImageGen++;
      }
      this.renderer.setBgImage(null);
      return;
    }

    // Color gradient or noise canvas
    if (bg.source === 'color' && (bg.gradient || (bg.noise ?? 0) > 0)) {
      const spec = bg.gradient
        ? normalizeGradientSpec(bg.gradientSpec, bg.color, bg.color2)
        : normalizeGradientSpec(
            { mode: 'basic', shape: 'linear', noise: bg.noise ?? 0 },
            bg.color,
            bg.color,
          );
      const phase = ((frame / Math.max(1, s.duration * s.fps)) % 1 + 1) % 1;
      const [gw, gh] = advancedRasterSize(rw, rh, gradientRasterMaxEdge(spec));
      const sig = `grad|${gw}x${gh}|${gradientSignature(spec, phase)}|${bgAlpha.toFixed(3)}`;
      if (sig === this.bgImageSig) return;
      this.bgImageSig = sig;
      this.bgImageGen++;
      if (!this.bgImageCanvas) this.bgImageCanvas = document.createElement('canvas');
      const canvas = this.bgImageCanvas;
      canvas.width = gw;
      canvas.height = gh;
      paintGradientCanvas(canvas, spec, gw, gh, phase);
      if (bgAlpha < 1) {
        const g = canvas.getContext('2d');
        if (g) {
          g.globalCompositeOperation = 'destination-in';
          g.fillStyle = `rgba(0,0,0,${bgAlpha})`;
          g.fillRect(0, 0, gw, gh);
          g.globalCompositeOperation = 'source-over';
        }
      }
      this.renderer.setBgImage(canvas);
      return;
    }

    let url: string | null = null;
    if (bg.source === 'image' && bg.imageUrl) {
      url = bg.imageUrl;
    } else if (bg.source === 'card') {
      const active = s.tracks.find((t) => t.id === s.activeTrackId) ?? s.tracks.find((t) => t.visible);
      const candidate = active && active.assetIds.length > 0
        ? active.assetIds.map((id) => s.assets.find((a) => a.id === id)).find((a) => a?.visible && a.url && !isVideoSource(a.url, a.kind))
        : s.assets.find((a) => a.visible && a.url && !isVideoSource(a.url, a.kind));
      url = candidate?.url ?? null;
    }

    if (!url) {
      if (this.bgImageSig !== '') {
        this.bgImageSig = '';
        this.bgImageGen++;
      }
      this.renderer.setBgImage(null);
      return;
    }

    const blur = Math.max(0, bg.blur ?? 0);
    const fitMode = bg.imageFit ?? 'fit';
    const sig = `${url}|${rw}x${rh}|${blur}|${fitMode}|${bgAlpha.toFixed(3)}`;
    if (sig === this.bgImageSig) return;
    this.bgImageSig = sig;
    const gen = ++this.bgImageGen;

    const paintBgImg = (img: HTMLImageElement) => {
      if (this.destroyed || !this.ready || !this.renderer) return;
      if (!img.naturalWidth || !img.naturalHeight) return;
      if (!this.bgImageCanvas) this.bgImageCanvas = document.createElement('canvas');
      const canvas = this.bgImageCanvas;
      canvas.width = Math.max(2, rw);
      canvas.height = Math.max(2, rh);
      const g = canvas.getContext('2d');
      if (!g) return;

      let w = canvas.width;
      let h = canvas.height;
      let x = 0;
      let y = 0;
      if (fitMode === 'fill') {
        w = canvas.width;
        h = canvas.height;
      } else if (fitMode === 'contain') {
        const scale = Math.min(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
        w = img.naturalWidth * scale;
        h = img.naturalHeight * scale;
        x = (canvas.width - w) / 2;
        y = (canvas.height - h) / 2;
      } else {
        const scale = Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight) * 1.05;
        w = img.naturalWidth * scale;
        h = img.naturalHeight * scale;
        x = (canvas.width - w) / 2;
        y = (canvas.height - h) / 2;
      }

      g.clearRect(0, 0, canvas.width, canvas.height);
      g.save();
      g.globalAlpha = bgAlpha;
      g.filter = blur > 0 ? `blur(${blur}px)` : 'none';
      g.drawImage(img, x, y, w, h);
      g.restore();

      this.renderer.setBgImage(canvas);
    };

    let cachedImg = this.imageLayerCache.get(url);
    if (!cachedImg) {
      cachedImg = new Image();
      cachedImg.crossOrigin = 'anonymous';
      cachedImg.src = url;
      this.imageLayerCache.set(url, cachedImg);
    }
    if (cachedImg.complete && cachedImg.naturalWidth > 0) {
      paintBgImg(cachedImg);
      return;
    }

    cachedImg.decode().then(() => {
      if (gen !== this.bgImageGen) return;
      paintBgImg(cachedImg!);
      this.onDirty?.();
    }).catch(() => {});
  }

  private syncTextOverlay(s: SceneState, frame: number, rw: number, rh: number, activeMediaTrackId: string): { front: boolean; behind: boolean } {
    const totalFrames = Math.max(1, Math.round(s.duration * s.fps));
    const mediaIdx = s.tracks.findIndex((t) => t.id === activeMediaTrackId);
    const activeHudTracks = s.tracks.filter(
      (t) => t.visible && (t.kind === 'text' || t.kind === 'image') && resolveTrackTime(t, frame, totalFrames).active,
    );
    const hasBehind = mediaIdx >= 0 && activeHudTracks.some((t) => s.tracks.indexOf(t) < mediaIdx);
    const hasFrontHud = activeHudTracks.some((t) => mediaIdx < 0 || s.tracks.indexOf(t) > mediaIdx);
    const hasLogo = Boolean(s.logo?.url);
    if (s.logo?.url && s.logo.url !== this.logoUrl) {
      const reqUrl = s.logo.url;
      this.logoUrl = reqUrl;
      this.logoImg = null;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = reqUrl;
      img.decode().then(() => {
        if (!this.destroyed && this.logoUrl === reqUrl && img.naturalWidth > 0) {
          this.logoImg = img;
          this.onDirty?.();
        }
      }).catch(() => {});
    } else if (!s.logo?.url && this.logoUrl) {
      this.logoUrl = '';
      this.logoImg = null;
    }

    const hasFront = hasFrontHud || s.safeArea || Boolean(hasLogo && this.logoImg);
    if (!hasFront && !hasBehind) return { front: false, behind: false };

    let frontCtx: CanvasRenderingContext2D | null = null;
    if (hasFront) {
      if (!this.labelCanvas) this.labelCanvas = document.createElement('canvas');
      if (this.labelCanvas.width !== rw || this.labelCanvas.height !== rh) {
        this.labelCanvas.width = rw;
        this.labelCanvas.height = rh;
      }
      frontCtx = this.labelCanvas.getContext('2d');
      frontCtx?.clearRect(0, 0, rw, rh);
    }

    let behindCtx: CanvasRenderingContext2D | null = null;
    if (hasBehind) {
      if (!this.behindLabelCanvas) this.behindLabelCanvas = document.createElement('canvas');
      if (this.behindLabelCanvas.width !== rw || this.behindLabelCanvas.height !== rh) {
        this.behindLabelCanvas.width = rw;
        this.behindLabelCanvas.height = rh;
      }
      behindCtx = this.behindLabelCanvas.getContext('2d');
      behindCtx?.clearRect(0, 0, rw, rh);
    }

    const sx = rw / Math.max(1, s.width);
    const sy = rh / Math.max(1, s.height);

    if (frontCtx && s.safeArea) {
      const mx = rw * 0.05;
      const my = rh * 0.05;
      frontCtx.save();
      frontCtx.strokeStyle = 'rgba(0, 229, 255, 0.6)';
      frontCtx.lineWidth = Math.max(1.5, 2 * sx);
      frontCtx.strokeRect(mx, my, rw - mx * 2, rh - my * 2);
      frontCtx.restore();
    }

    if (frontCtx && hasLogo && this.logoImg) {
      const maxDim = Math.max(1, this.logoImg.naturalWidth, this.logoImg.naturalHeight);
      const targetSize = (s.logo.size || 96) * Math.min(sx, sy);
      const lw = (this.logoImg.naturalWidth / maxDim) * targetSize;
      const lh = (this.logoImg.naturalHeight / maxDim) * targetSize;
      const pad = 32 * Math.min(sx, sy);
      const half = targetSize * 0.5;
      const lx = s.logo.position.includes('r') ? rw - pad - half - lw * 0.5 : pad + half - lw * 0.5;
      const ly = s.logo.position.startsWith('t') ? pad + half - lh * 0.5 : rh - pad - half - lh * 0.5;
      frontCtx.drawImage(this.logoImg, lx, ly, lw, lh);
    }

    for (const tr of activeHudTracks) {
      const isBehind = mediaIdx >= 0 && s.tracks.indexOf(tr) < mediaIdx;
      const ctx = isBehind ? behindCtx : frontCtx;
      if (!ctx) continue;
      const time = resolveTrackTime(tr, frame, totalFrames);
      const kf = resolveTrackKeyframeState(tr, frame, totalFrames);

      if (tr.kind === 'image') {
        const url = tr.imageUrl;
        if (!url) continue;
        let img = this.imageLayerCache.get(url);
        if (!img) {
          img = new Image();
          img.crossOrigin = 'anonymous';
          img.src = url;
          this.imageLayerCache.set(url, img);
          img.decode().then(() => {
            if (!this.destroyed) this.onDirty?.();
          }).catch(() => {});
        }
        if (!img.complete || !img.naturalWidth || !img.naturalHeight) continue;

        const fit = tr.imageFit ?? 'contain';
        const boxW = Math.min(s.width * 0.7, 560);
        const boxH = Math.min(s.height * 0.7, 560);
        let drawW = boxW * sx;
        let drawH = boxH * sy;
        if (fit === 'fill') {
          drawW = rw;
          drawH = rh;
        } else if (fit === 'fit') {
          const sc = Math.max(rw / img.naturalWidth, rh / img.naturalHeight);
          drawW = img.naturalWidth * sc;
          drawH = img.naturalHeight * sc;
        } else {
          const sc = Math.min((boxW * sx) / img.naturalWidth, (boxH * sy) / img.naturalHeight);
          drawW = img.naturalWidth * sc;
          drawH = img.naturalHeight * sc;
        }

        let imgX = rw * 0.5 + kf.transform.x * sx;
        let imgY = rh * 0.5 + kf.transform.y * sy;
        let imgScale = kf.transform.scale;
        let imgRot = (kf.transform.rotation * Math.PI) / 180;
        let imgAlpha = Math.max(0, Math.min(1, kf.opacity * time.envelope));
        const trackDurSec = time.localTotal / Math.max(1, s.fps);
        const trackLinSec = (time.linearFrame ?? 0) / Math.max(1, s.fps);
        if (tr.entrance && tr.entrance.preset !== 'none') {
          const ep = applyEntrance2D({ x: 0, y: 0, scale: imgScale, rotation: imgRot, alpha: imgAlpha, depth: 0 }, tr.entrance, 0, 1, trackLinSec, trackDurSec);
          imgX += ep.x * sx;
          imgY += ep.y * sy;
          imgScale = ep.scale;
          imgRot = ep.rotation;
          imgAlpha = ep.alpha;
        }
        if (tr.exit && tr.exit.preset !== 'none') {
          const xp = applyExit2D({ x: 0, y: 0, scale: imgScale, rotation: imgRot, alpha: imgAlpha, depth: 0 }, tr.exit, 0, 1, trackLinSec, trackDurSec);
          imgX += xp.x * sx;
          imgY += xp.y * sy;
          imgScale = xp.scale;
          imgRot = xp.rotation;
          imgAlpha = xp.alpha;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, imgAlpha));
        if (tr.blend && tr.blend !== 'normal') {
          ctx.globalCompositeOperation = tr.blend as GlobalCompositeOperation;
        }
        ctx.translate(imgX, imgY);
        ctx.rotate(imgRot);
        ctx.scale(imgScale, imgScale);
        const corner = kf.cornerRadius ?? tr.cornerRadius ?? 0;
        const r = (corner / 100) * Math.min(drawW, drawH);
        if (r > 0.5) {
          ctx.beginPath();
          ctx.roundRect(-drawW * 0.5, -drawH * 0.5, drawW, drawH, r);
          ctx.clip();
        }
        ctx.drawImage(img, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
        ctx.restore();
        continue;
      }

      const content = tr.text ?? '';
      if (!content.trim()) continue;

      const kinetic = tr.kinetic ?? DEFAULT_KINETIC_SETTINGS;
      const mode = kinetic.mode ?? 'none';
      const fontSize = Math.max(12, Math.round((kf.fontSize ?? tr.fontSize ?? 48) * sy));
      const weight = tr.style === 'Bold' ? '700' : tr.style === 'Medium' ? '500' : tr.style === 'Light' ? '300' : '400';
      const fontFamily = tr.font ? (tr.font.includes(' ') && !tr.font.includes('"') ? `"${tr.font}", sans-serif` : `${tr.font}, sans-serif`) : 'Inter, sans-serif';
      const colorHex = `#${(kf.color || tr.color || 'ffffff').replace(/^#/, '')}`;
      const lineHeightPct = kf.lineHeight ?? tr.lineHeight ?? 120;
      const lineHeightPx = fontSize * (lineHeightPct / 100);
      const letterSpacingPx = (kf.letterSpacing ?? tr.letterSpacing ?? 0) * sx;
      const align = tr.align ?? 'center';

      let baseX = rw * 0.5 + kf.transform.x * sx;
      let baseY = rh * 0.5 + kf.transform.y * sy;
      let baseScale = kf.transform.scale;
      let baseRot = (kf.transform.rotation * Math.PI) / 180;
      let baseAlpha = Math.max(0, Math.min(1, kf.opacity * time.envelope));

      const trackDurSec = time.localTotal / Math.max(1, s.fps);
      const trackLinSec = (time.linearFrame ?? 0) / Math.max(1, s.fps);
      if (tr.entrance && tr.entrance.preset !== 'none') {
        const ep = applyEntrance2D({ x: 0, y: 0, scale: baseScale, rotation: baseRot, alpha: baseAlpha, depth: 0 }, tr.entrance, 0, 1, trackLinSec, trackDurSec);
        baseX += ep.x * sx;
        baseY += ep.y * sy;
        baseScale = ep.scale;
        baseRot = ep.rotation;
        baseAlpha = ep.alpha;
      }
      if (tr.exit && tr.exit.preset !== 'none') {
        const xp = applyExit2D({ x: 0, y: 0, scale: baseScale, rotation: baseRot, alpha: baseAlpha, depth: 0 }, tr.exit, 0, 1, trackLinSec, trackDurSec);
        baseX += xp.x * sx;
        baseY += xp.y * sy;
        baseScale = xp.scale;
        baseRot = xp.rotation;
        baseAlpha = xp.alpha;
      }

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, baseAlpha));
      if (tr.blend && tr.blend !== 'normal') {
        ctx.globalCompositeOperation = tr.blend as GlobalCompositeOperation;
      }
      ctx.translate(baseX, baseY);
      ctx.rotate(baseRot);
      ctx.scale(baseScale, baseScale);
      ctx.font = `${weight} ${fontSize}px ${fontFamily}`;
      if ('letterSpacing' in ctx) (ctx as any).letterSpacing = `${letterSpacingPx}px`;
      ctx.textBaseline = 'middle';

      if (mode === 'none') {
        ctx.fillStyle = colorHex;
        ctx.textAlign = align as CanvasTextAlign;
        const lines = content.split('\n');
        const startY = -((lines.length - 1) * lineHeightPx) * 0.5;
        for (let li = 0; li < lines.length; li++) {
          ctx.fillText(lines[li], 0, startY + li * lineHeightPx);
        }
      } else {
        const layout = layoutKineticUnits(
          content,
          mode,
          fontFamily,
          weight,
          fontSize,
          lineHeightPx,
          align,
          kinetic.order ?? 'ltr',
          letterSpacingPx,
        );
        const delaySec = Math.max(0, kinetic.delay ?? 0);
        const tSec = Math.max(0, trackLinSec - delaySec);
        const stagger = Math.max(0, kinetic.stagger ?? 0.04);
        const dur = Math.max(0.001, kinetic.duration ?? 0.5);
        const dist = (kinetic.distance ?? 36) * sy;
        const easingFn = resolveEasing(kinetic.easing ?? { id: 'cubicOut' });
        const preset = kinetic.preset ?? 'fadeUp';
        const totalUnits = layout.units.length;
        const accentHex = `#${String(kinetic.sweepColor || '00e5ff').replace(/^#/, '')}`;

        for (let i = 0; i < totalUnits; i++) {
          const u = layout.units[i];
          const startTime = u.timingIndex * stagger;
          const rawProgress = (tSec - startTime) / dur;
          const p = easingFn(Math.max(0, Math.min(1, rawProgress)));
          const character = sampleTextCharacter({
            preset,
            unit: u,
            index: i,
            totalUnits,
            rawProgress,
            localTime: tSec,
            fontSize,
            color: colorHex,
            accent: accentHex,
            distance: dist,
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
                localTime: tSec,
                fade: kinetic.fade,
                tracking: kinetic.tracking,
                skew: kinetic.skew,
                waveAmp: kinetic.waveAmp,
                waveSpeed: kinetic.waveSpeed,
                loopMotion: kinetic.loopMotion,
              },
            );
            if (mod.alpha <= 0.005) continue;
            ctx.save();
            ctx.globalAlpha *= Math.max(0, Math.min(1, mod.alpha));
            ctx.translate(mod.x, mod.y);
            if (mod.rotation) ctx.rotate(mod.rotation);
            if (mod.skewX) ctx.transform(1, 0, Math.tan(mod.skewX), 1, 0, 0);
            ctx.scale(mod.scaleX, mod.scaleY);
            if (character.blur > 0.5 && 'filter' in ctx) ctx.filter = `blur(${character.blur.toFixed(1)}px)`;
            ctx.fillStyle = character.color;
            ctx.textAlign = 'center';
            ctx.fillText(character.text, 0, 0);
            ctx.restore();
            continue;
          }

          let ux = u.restX;
          let uy = u.restY;
          let uScaleX = 1;
          let uScaleY = 1;
          let uAlpha = 1;
          let uColor = colorHex;
          if (preset === 'fadeUp') { uy += (1 - p) * dist; uAlpha = p; }
          else if (preset === 'fadeDown') { uy -= (1 - p) * dist; uAlpha = p; }
          else if (preset === 'popIn' || preset === 'punchPop') { const s = 0.25 + 0.75 * p; uScaleX = s; uScaleY = s; uAlpha = p; }
          else if (preset === 'slideInLeft') { ux += (1 - p) * dist; uAlpha = p; }
          else if (preset === 'slideInRight') { ux -= (1 - p) * dist; uAlpha = p; }
          else if (preset === 'typewriter') { uAlpha = rawProgress >= 0 ? 1 : 0; }
          else if (preset === 'colorSweep') { uColor = p > 0.35 && p < 0.85 ? accentHex : colorHex; }
          else { uy += (1 - p) * dist; uAlpha = p; }

          const mod = applyKineticModifiers(
            { x: ux, y: uy, alpha: uAlpha, scaleX: uScaleX, scaleY: uScaleY, rotation: 0 },
            {
              index: i,
              totalUnits,
              easedP: p,
              localTime: tSec,
              fade: kinetic.fade,
              tracking: kinetic.tracking,
              skew: kinetic.skew,
              waveAmp: kinetic.waveAmp,
              waveSpeed: kinetic.waveSpeed,
              loopMotion: kinetic.loopMotion,
            },
          );
          if (mod.alpha <= 0.005 || mod.scaleX <= 0.005) continue;
          ctx.save();
          ctx.globalAlpha *= Math.max(0, Math.min(1, mod.alpha));
          ctx.translate(mod.x, mod.y);
          if (mod.rotation) ctx.rotate(mod.rotation);
          if (mod.skewX) ctx.transform(1, 0, Math.tan(mod.skewX), 1, 0, 0);
          ctx.scale(mod.scaleX, mod.scaleY);
          ctx.fillStyle = uColor;
          ctx.textAlign = 'center';
          ctx.fillText(u.text, 0, 0);
          ctx.restore();
        }
      }

      ctx.restore();
    }
    return { front: hasFront, behind: hasBehind };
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
