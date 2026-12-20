import type { CardSlotBounds, IRenderer } from '@/lib/rendererTypes';
import { getLivePreviewScale } from '@/lib/renderer3d/helpers';
import { resolveMorphWindow } from '@/lib/morph';
import { resolveTrackTime } from '@/lib/tracks';
import { useSceneStore } from '@/store/useSceneStore';
import { getTemplate } from '@/templates';
import { AlignStageRenderer } from '@/align/AlignStageRenderer';
import { SceneRenderer3D } from '@/lib/renderer3d';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-5, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Dual-engine Option B wrapper: keeps AlignStageRenderer and SceneRenderer3D
 * completely untouched on their own clips, and bridges cross-engine morph
 * windows with a windowed per-card 3D morph handoff + smooth edge crossfade.
 */
export class HybridStageRenderer implements IRenderer {
  onDirty?: () => void;

  private canvas!: HTMLCanvasElement;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private alignCanvas!: HTMLCanvasElement;
  private scene3dCanvas!: HTMLCanvasElement;
  private alignRenderer = new AlignStageRenderer();
  private scene3dRenderer = new SceneRenderer3D();

  private width = 810;
  private height = 1080;
  private resolution = 1;
  private captureScale = 1;
  private ready = false;
  private destroyed = false;
  private lastActiveEngine: 'align' | 'webgl' = 'align';

  async init(canvas: HTMLCanvasElement): Promise<void> {
    if (this.destroyed) return;
    this.canvas = canvas;
    this.ctx2d = canvas.getContext('2d', { alpha: true });

    const s = useSceneStore.getState();
    this.width = s.width;
    this.height = s.height;
    this.resolution = getLivePreviewScale();

    this.alignCanvas = document.createElement('canvas');
    this.scene3dCanvas = document.createElement('canvas');

    this.alignRenderer.onDirty = () => {
      if (!this.destroyed) this.onDirty?.();
    };
    this.scene3dRenderer.onDirty = () => {
      if (!this.destroyed) this.onDirty?.();
    };

    await Promise.all([
      this.alignRenderer.init(this.alignCanvas),
      this.scene3dRenderer.init(this.scene3dCanvas),
    ]);
    if (this.destroyed) return;

    this.resize(this.width, this.height, this.resolution);
    this.ready = true;
  }

  resize(width: number, height: number, resolution?: number): void {
    this.width = width;
    this.height = height;
    if (resolution !== undefined) this.resolution = resolution;
    const effRes = this.captureScale > 1 ? this.captureScale : this.resolution;
    const rw = Math.max(1, Math.round(width * effRes));
    const rh = Math.max(1, Math.round(height * effRes));
    if (this.canvas && (this.canvas.width !== rw || this.canvas.height !== rh)) {
      this.canvas.width = rw;
      this.canvas.height = rh;
    }
    if (this.ready) {
      this.alignRenderer.resize(width, height, resolution);
      this.scene3dRenderer.resize(width, height, resolution);
    }
  }

  setCaptureScale(k: number): void {
    this.captureScale = k;
    this.alignRenderer.setCaptureScale(k);
    this.scene3dRenderer.setCaptureScale(k);
    const s = useSceneStore.getState();
    this.resize(s.width, s.height, k === 1 ? getLivePreviewScale() : k);
  }

  setExporting(exporting: boolean): void {
    (this.alignRenderer as any).setExporting?.(exporting);
    this.scene3dRenderer.setExporting(exporting);
  }

  extractCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  syncAssets(): void {
    this.alignRenderer.syncAssets();
    this.scene3dRenderer.syncAssets();
  }

  getFrameState(frame: number): void {
    this.alignRenderer.getFrameState(frame);
    this.scene3dRenderer.getFrameState(frame);
  }

  private resolveEngineAtFrame(frame: number): {
    primary: 'align' | 'webgl';
    crossMorph: { fromAlign: boolean; progress: number; targetInFrame: number } | null;
  } {
    const s = useSceneStore.getState();
    const totalFrames = Math.max(1, Math.round(s.duration * s.fps));
    const mediaTracks = s.tracks.filter(
      (t) => t.visible && t.kind !== 'text' && t.kind !== 'adjustment' && t.templateId,
    );
    const activeMedia = mediaTracks.filter((t) => resolveTrackTime(t, frame, totalFrames).active);
    const activeTrack =
      activeMedia.find((t) => t.id === s.activeTrackId)
      ?? activeMedia[activeMedia.length - 1]
      ?? mediaTracks.find((t) => t.id === s.activeTrackId)
      ?? mediaTracks[mediaTracks.length - 1];

    if (!activeTrack) {
      return { primary: 'webgl', crossMorph: null };
    }

    const isAlign = getTemplate(activeTrack.templateId).meta.engine === 'align';
    const morph = resolveMorphWindow(activeTrack, frame, totalFrames);
    if (morph) {
      const targetTrack = s.tracks.find((t) => t.id === morph.targetTrackId);
      if (targetTrack && targetTrack.kind !== 'text' && targetTrack.kind !== 'adjustment' && targetTrack.templateId) {
        const targetIsAlign = getTemplate(targetTrack.templateId).meta.engine === 'align';
        if (isAlign !== targetIsAlign) {
          return {
            primary: 'webgl',
            crossMorph: { fromAlign: isAlign, progress: morph.progress, targetInFrame: targetTrack.inFrame },
          };
        }
      }
    }

    return { primary: isAlign ? 'align' : 'webgl', crossMorph: null };
  }

  renderFrame(frame: number): void {
    if (!this.ready || this.destroyed || !this.ctx2d) return;

    const effRes = this.captureScale > 1 ? this.captureScale : this.resolution;
    const rw = Math.max(1, Math.round(this.width * effRes));
    const rh = Math.max(1, Math.round(this.height * effRes));
    if (this.canvas.width !== rw || this.canvas.height !== rh) {
      this.canvas.width = rw;
      this.canvas.height = rh;
    }

    const { primary, crossMorph } = this.resolveEngineAtFrame(frame);
    this.lastActiveEngine = primary;

    const ctx = this.ctx2d;
    ctx.clearRect(0, 0, rw, rh);

    if (crossMorph) {
      this.scene3dRenderer.renderFrame(frame);
      if (crossMorph.fromAlign) {
        if (crossMorph.progress < 0.25) {
          const fade = smoothstep(0, 0.25, crossMorph.progress);
          this.alignRenderer.renderFrame(frame);
          ctx.globalAlpha = 1;
          ctx.drawImage(this.alignCanvas, 0, 0, rw, rh);
          ctx.globalAlpha = fade;
          ctx.drawImage(this.scene3dCanvas, 0, 0, rw, rh);
          ctx.globalAlpha = 1;
        } else {
          ctx.globalAlpha = 1;
          ctx.drawImage(this.scene3dCanvas, 0, 0, rw, rh);
        }
      } else {
        if (crossMorph.progress > 0.75) {
          const fade = smoothstep(0.75, 1.0, crossMorph.progress);
          this.alignRenderer.renderFrame(crossMorph.targetInFrame);
          ctx.globalAlpha = 1;
          ctx.drawImage(this.scene3dCanvas, 0, 0, rw, rh);
          ctx.globalAlpha = fade;
          ctx.drawImage(this.alignCanvas, 0, 0, rw, rh);
          ctx.globalAlpha = 1;
        } else {
          ctx.globalAlpha = 1;
          ctx.drawImage(this.scene3dCanvas, 0, 0, rw, rh);
        }
      }
      return;
    }

    if (primary === 'align') {
      this.alignRenderer.renderFrame(frame);
      ctx.globalAlpha = 1;
      ctx.drawImage(this.alignCanvas, 0, 0, rw, rh);
    } else {
      this.scene3dRenderer.renderFrame(frame);
      ctx.globalAlpha = 1;
      ctx.drawImage(this.scene3dCanvas, 0, 0, rw, rh);
    }
  }

  captureFrame(frame: number, format: 'png' | 'jpeg' = 'png'): string {
    this.renderFrame(frame);
    return this.canvas.toDataURL(format === 'jpeg' ? 'image/jpeg' : 'image/png');
  }

  hitTestCard(x: number, y: number): CardSlotBounds | null {
    return this.lastActiveEngine === 'align'
      ? this.alignRenderer.hitTestCard?.(x, y) ?? null
      : this.scene3dRenderer.hitTestCard(x, y);
  }

  pickFocusDistance(x: number, y: number) {
    return this.lastActiveEngine === 'align'
      ? null
      : this.scene3dRenderer.pickFocusDistance(x, y);
  }

  async seekVideos(frame: number): Promise<void> {
    await Promise.all([
      this.alignRenderer.seekVideos(frame),
      this.scene3dRenderer.seekVideos(frame),
    ]);
  }

  resumeVideos(): void {
    this.alignRenderer.resumeVideos();
    this.scene3dRenderer.resumeVideos();
  }

  pauseVideos(): void {
    this.alignRenderer.pauseVideos();
    this.scene3dRenderer.pauseVideos();
  }

  restartVideos(): void {
    this.alignRenderer.restartVideos();
    this.scene3dRenderer.restartVideos();
  }

  async beginVideoExport(): Promise<void> {
    await Promise.all([
      this.alignRenderer.beginVideoExport?.(),
      this.scene3dRenderer.beginVideoExport(),
    ]);
  }

  endVideoExport(): void {
    this.alignRenderer.endVideoExport?.();
    this.scene3dRenderer.endVideoExport();
  }

  destroy(): void {
    this.destroyed = true;
    this.ready = false;
    this.alignRenderer.destroy();
    this.scene3dRenderer.destroy();
  }
}
