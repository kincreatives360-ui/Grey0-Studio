import * as PIXI from 'pixi.js';
import type { LayerTransform } from '@/lib/types';

export const SPRITE_BASE = 340;
export const PLACEHOLDER_FILL = 0x242424;
export const PLACEHOLDER_LABEL = 0x6a6a6a;

export interface Slot {
  sprite: PIXI.Sprite;
  mask: PIXI.Graphics;
  label: PIXI.Text;
  captionText?: PIXI.Text;
  texW: number;
  texH: number;
  maskKey: string;
  bindKey: string;
  baseTint: number;
  mesh?: PIXI.PerspectiveMesh;
  meshMask?: PIXI.Graphics;
  tapered: boolean;
  taperKey: string;
  assetId?: string;
  assetUrl?: string;
}

export function taperCorners(w: number, h: number, taper: NonNullable<LayerTransform['taper']>) {
  const r = Math.max(0.02, Math.min(1, taper.ratio));
  const hw = w / 2, hh = h / 2;
  const ix = hw * (1 - r), iy = hh * (1 - r);
  switch (taper.edge) {
    case 'top': return [-hw + ix, -hh, hw - ix, -hh, hw, hh, -hw, hh];
    case 'bottom': return [-hw, -hh, hw, -hh, hw - ix, hh, -hw + ix, hh];
    case 'left': return [-hw, -hh + iy, hw, -hh, hw, hh, -hw, hh - iy];
    default: return [-hw, -hh, hw, -hh + iy, hw, hh - iy, -hw, hh];
  }
}

export interface KineticUnitRT {
  text: string;
  charIndex: number;
  timingIndex: number;
  node: PIXI.Text;
  restX: number;
  restY: number;
  width: number;
  height: number;
  blurFilter?: PIXI.BlurFilter;
}

export interface TrackRT {
  container: PIXI.Container;
  slots: Slot[];
  assetSig: string;
  countSig: number;
  textNode?: PIXI.Text;
  kineticSig?: string;
  kineticContainer?: PIXI.Container;
  kineticUnits?: KineticUnitRT[];
  kineticMask?: PIXI.Graphics;
  kineticTextBounds?: { width: number; height: number };
  maskSig?: string;
  maskSprite?: PIXI.Sprite;
  maskBlur?: PIXI.BlurFilter;
  maskTex?: PIXI.Texture;
}

let offscreenMeasureCanvas: HTMLCanvasElement | null = null;
let offscreenMeasureCtx: CanvasRenderingContext2D | null = null;

export function getMeasureCtx(): CanvasRenderingContext2D | null {
  if (!offscreenMeasureCtx && typeof document !== 'undefined') {
    offscreenMeasureCanvas = document.createElement('canvas');
    offscreenMeasureCtx = offscreenMeasureCanvas.getContext('2d');
  }
  return offscreenMeasureCtx;
}

export function scaleTint(tint: number, k: number): number {
  const r = Math.round(((tint >> 16) & 0xff) * k);
  const g = Math.round(((tint >> 8) & 0xff) * k);
  const b = Math.round((tint & 0xff) * k);
  return (r << 16) | (g << 8) | b;
}

export function makePlaceholderTexture(app: PIXI.Application): PIXI.Texture | null {
  if (!app.renderer) return null;
  const g = new PIXI.Graphics();
  g.roundRect(0, 0, 480, 600, 8).fill(0xffffff);
  return app.renderer.generateTexture(g);
}
