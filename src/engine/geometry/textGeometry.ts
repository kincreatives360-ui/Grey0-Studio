import { CanvasTexture, Group, LinearFilter, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { resolveEasing } from '@/lib/easing';
import { clamp } from '@/lib/motion';
import { sampleTextCharacter } from '@/lib/textCharacterAnimations';
import { layoutKineticUnits, type RawKineticUnit } from '@/lib/textLayout';
import type { KineticSettings } from '@/lib/tracks';

export interface Grey0TextStyle {
  fontFamily?: string;
  fontSize?: number;
  lineHeight?: number;
  letterSpacing?: number;
  color?: string;
  weight?: number | string;
  align?: 'left' | 'center' | 'right';
  padding?: number;
}

export interface Grey0TextGlyphLayout {
  character: string;
  index: number;
  x: number;
  y?: number;
  width: number;
  height: number;
  unit?: RawKineticUnit;
}

export function createGrey0TextGlyphGeometry(width = 1, height = 1): PlaneGeometry {
  return new PlaneGeometry(Math.max(0.01, width), Math.max(0.01, height), 1, 1);
}

export function createGrey0TextGlyphTexture(character: string, style: Grey0TextStyle = {}): CanvasTexture {
  const fontSize = Math.max(8, Math.min(512, style.fontSize ?? 96));
  const padding = Math.max(2, style.padding ?? Math.ceil(fontSize * 0.14));
  const canvas = document.createElement('canvas');
  const charCount = Math.max(1, Array.from(character || ' ').length);
  canvas.width = Math.max(8, Math.ceil(fontSize * Math.max(1.4, charCount * 0.72) + padding * 2));
  canvas.height = Math.ceil(fontSize * 1.5 + padding * 2);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Grey0 text canvas is unavailable.');
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = style.color ?? '#ffffff';
  const safeFamily = (style.fontFamily ?? 'Inter').replace(/"/g, '').trim() || 'Inter';
  context.font = `${style.weight ?? 500} ${fontSize}px "${safeFamily}", Arial, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(character || ' ', canvas.width / 2, canvas.height / 2, canvas.width - padding * 2);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

export function layoutGrey0TextGlyphs(text: string, width = Math.max(1, text.length) * 0.55, height = 1): Grey0TextGlyphLayout[] {
  const characters = Array.from(text);
  const advance = width / Math.max(1, characters.length);
  return characters.map((character, index) => ({
    character, index, x: -width / 2 + advance * (index + 0.5), y: 0, width: advance * 0.92, height,
  }));
}

export function layoutGrey0KineticTextUnits(
  text: string,
  style: Grey0TextStyle,
  mode: 'none' | 'char' | 'word' | 'line',
  order: 'ltr' | 'rtl' | 'outwards' | 'inwards' | 'random',
  pxToWorld: number,
): Grey0TextGlyphLayout[] {
  const fontSize = Math.max(8, style.fontSize ?? 48);
  const lineHeightPx = fontSize * ((style.lineHeight ?? 120) / 100);
  const weight = String(style.weight ?? '700');
  const effectiveMode = mode === 'none' ? 'line' : mode;
  const { units } = layoutKineticUnits(
    text || ' ',
    effectiveMode,
    style.fontFamily ?? 'Inter',
    weight,
    fontSize,
    lineHeightPx,
    style.align ?? 'center',
    order,
    style.letterSpacing ?? 0,
  );
  return units.map((unit, index) => ({
    character: unit.text,
    index,
    x: unit.restX * pxToWorld,
    y: -unit.restY * pxToWorld,
    width: Math.max(0.02, unit.width * pxToWorld),
    height: Math.max(0.02, unit.height * pxToWorld),
    unit,
  }));
}

export function updateGrey0KineticText(
  group: Group,
  timeSec: number,
  presetOrSettings: string | KineticSettings = 'charWave',
  pxToWorld = 2 / 720,
  baseColor = '#ffffff',
): void {
  const glyphs = group.children;
  const count = Math.max(1, glyphs.length);
  const settings: KineticSettings | null = typeof presetOrSettings === 'object' ? presetOrSettings : null;
  const preset = settings ? settings.preset : (presetOrSettings as string);
  const stagger = settings?.stagger ?? 0.04;
  const duration = Math.max(0.05, settings?.duration ?? 0.5);
  const delay = settings?.delay ?? 0;
  const distancePx = settings?.distance ?? 36;
  const fade = settings?.fade ?? 1;
  const trackingPx = settings?.tracking ?? 0;
  const skew = settings?.skew ?? 0;
  const waveAmpPx = settings?.waveAmp ?? 0;
  const waveSpeed = settings?.waveSpeed ?? 1.6;
  const loopMotion = settings?.loopMotion ?? false;
  const easeFn = settings ? resolveEasing(settings.easing) : (t: number) => t;
  const accent = settings?.sweepColor ? (settings.sweepColor.startsWith('#') ? settings.sweepColor : `#${settings.sweepColor}`) : '#00e5ff';

  const safeTime = Number.isFinite(timeSec) ? timeSec : 0;
  const phase = ((safeTime % 1) + 1) % 1;

  for (let index = 0; index < glyphs.length; index++) {
    const glyph = glyphs[index];
    const restX = Number(glyph.userData.grey0RestX ?? glyph.position.x);
    const restY = Number(glyph.userData.grey0RestY ?? glyph.position.y);
    const unit = glyph.userData.grey0Unit as RawKineticUnit | undefined;
    const timingIndex = unit?.timingIndex ?? index;
    const localTime = Math.max(0, safeTime - delay - timingIndex * stagger);
    const rawProgress = settings
      ? (settings.mode === 'none' ? 1 : clamp(localTime / duration, 0, 1))
      : clamp(phase, 0, 1);
    const progress = easeFn(rawProgress);

    glyph.position.set(restX, restY, 0);
    glyph.rotation.set(0, 0, 0);
    glyph.scale.set(1, 1, 1);
    glyph.visible = true;

    const mesh = glyph as Mesh;
    const mat = mesh.material as MeshBasicMaterial | undefined;
    if (mat && typeof mat.opacity === 'number') {
      mat.opacity = 1;
    }

    if (settings && settings.mode === 'none') {
      if (waveAmpPx > 0 || loopMotion) {
        glyph.position.y += Math.sin(safeTime * waveSpeed * 2.5 + index * 0.45) * waveAmpPx * pxToWorld;
      }
      continue;
    }

    if (unit) {
      const charSample = sampleTextCharacter({
        preset,
        unit,
        index,
        totalUnits: count,
        rawProgress,
        localTime,
        fontSize: Number(group.userData.grey0FontSize ?? 48),
        color: baseColor,
        accent,
        distance: distancePx,
        easedProgress: progress,
      });
      if (charSample) {
        glyph.position.x = charSample.x * pxToWorld;
        glyph.position.y = -charSample.y * pxToWorld;
        glyph.scale.set(Math.max(0.001, charSample.scaleX), Math.max(0.001, charSample.scaleY), 1);
        glyph.rotation.z = -charSample.rotation;
        glyph.visible = charSample.alpha > 0.01;
        if (mat) mat.opacity = charSample.alpha;
        continue;
      }
    }

    const distWorld = distancePx * pxToWorld;
    const inv = 1 - progress;
    const centerNorm = count > 1 ? index / (count - 1) - 0.5 : 0;

    if (preset === 'charWave' || preset === 'wave') {
      const amp = waveAmpPx > 0 ? waveAmpPx * pxToWorld : 0.12;
      glyph.position.y += Math.sin(safeTime * 4.2 + index * 0.55) * amp * (loopMotion ? 1 : progress);
      glyph.rotation.z = Math.cos(safeTime * 4.2 + index * 0.55) * 0.08;
      if (mat) mat.opacity = fade > 0 ? clamp(progress / Math.max(0.05, fade), 0, 1) : 1;
    } else if (preset === 'trackingSpread' || preset === 'tracking') {
      glyph.position.x += centerNorm * inv * (trackingPx !== 0 ? trackingPx * pxToWorld * 4 : 1.2);
      glyph.visible = progress > 0.02;
      if (mat) mat.opacity = clamp(progress, 0, 1);
    } else if (preset === 'lineMask' || preset === 'splitReveal') {
      glyph.position.y += inv * (distWorld || 0.4);
      glyph.visible = progress > 0.02;
      if (mat) mat.opacity = clamp(progress, 0, 1);
    } else if (preset === 'punchPop' || preset === 'popIn' || preset === 'bounceIn' || preset === 'elastic') {
      const spring = progress <= 0 ? 0 : 1 - Math.exp(-7 * progress) * Math.cos(progress * Math.PI * 2.5);
      glyph.position.y += (1 - spring) * (distWorld || 0.25);
      glyph.scale.setScalar(Math.max(0.01, 0.2 + 0.8 * spring));
      glyph.visible = progress > 0.01;
      if (mat) mat.opacity = clamp(progress * 1.5, 0, 1);
    } else if (preset === 'fadeDown') {
      glyph.position.y += inv * distWorld;
      if (mat) mat.opacity = clamp(progress, 0, 1);
    } else if (preset === 'slideInLeft') {
      glyph.position.x -= inv * distWorld;
      if (mat) mat.opacity = clamp(progress, 0, 1);
    } else if (preset === 'slideInRight') {
      glyph.position.x += inv * distWorld;
      if (mat) mat.opacity = clamp(progress, 0, 1);
    } else if (preset === 'rotateIn') {
      glyph.rotation.z = inv * 0.65;
      glyph.scale.setScalar(0.6 + 0.4 * progress);
      if (mat) mat.opacity = clamp(progress, 0, 1);
    } else if (preset === 'typewriter') {
      glyph.visible = rawProgress > 0.05;
    } else if (preset === 'flicker') {
      const flick = Math.sin(safeTime * 42 + index * 7.3) > -0.2 ? 1 : 0.2;
      if (mat) mat.opacity = rawProgress >= 1 ? 1 : progress * flick;
    } else {
      // fadeUp / stagger / blurIn / ReactBits text fallbacks
      glyph.position.y -= inv * (distWorld || 0.2);
      if (skew !== 0) glyph.rotation.z += inv * skew;
      if (mat) mat.opacity = fade > 0 ? clamp(progress / Math.max(0.05, fade), 0, 1) : 1;
    }

    if (waveAmpPx > 0 && preset !== 'charWave' && preset !== 'wave') {
      glyph.position.y += Math.sin(safeTime * waveSpeed * 2.5 + index * 0.45) * waveAmpPx * pxToWorld;
    }
  }
}
