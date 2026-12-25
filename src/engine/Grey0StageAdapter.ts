import { Grey0Engine } from './Grey0Engine';
import { evaluateGrey0Choreography, GREY0_DEFAULT_STYLE } from './generators/choreography/Grey0ChoreographyGenerator';
import { generateGrey0StudioFrame } from './generators/studio';
import type { IRenderer } from '@/lib/rendererTypes';
import { useSceneStore } from '@/store/useSceneStore';
import type { StudioComposition, StudioShot, StudioTransform3D } from '@/lib/studio/types';

export type Grey0GizmoMode = 'off' | 'translate' | 'rotate' | 'scale';

export class Grey0StageAdapter implements IRenderer {
  private engine: Grey0Engine | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ready = false;
  private captureScale = 1;
  private width = 1280;
  private height = 720;
  onDirty?: () => void;

  async init(canvas: HTMLCanvasElement): Promise<void> {
    this.canvas = canvas;
    this.engine = new Grey0Engine(canvas);
    await this.engine.initialize();
    this.ready = true;
    this.onDirty?.();
  }

  resize(width: number, height: number, resolution?: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.engine?.resize(this.width, this.height, (resolution ?? 1) * this.captureScale);
  }

  getFrameState(_frame: number): void {
    // Frame evaluation happens deterministically in renderFrame.
  }

  renderFrame(frameIndex: number): void {
    if (!this.engine || !this.ready) return;
    const state = useSceneStore.getState();
    const fps = Math.max(1, state.fps || 30);
    const timeSec = frameIndex / fps;
    const width = Math.max(1, state.width || this.width);
    const height = Math.max(1, state.height || this.height);
    const activeTrack = state.tracks.find((t) => t.visible !== false) ?? state.tracks[0];
    const rawId = activeTrack?.templateId || 'placeholder';
    const templateId = rawId.startsWith('grey0-') ? rawId : `grey0-${rawId}`;

    let frame;
    try {
      frame = evaluateGrey0Choreography({
        project: {
          templateId,
          params: activeTrack?.values ?? {},
          animation: {
            duration: state.duration || 0,
            alternate: false,
            movement: 'continuous',
            direction: 'forward',
            speed: 1,
            window: 0.65,
            tilt: false,
            easingIntensity: 1,
            easingCurve: 'default',
            inOut: false,
          },
          composition: {
            padding: 0,
            displacement: 'normal',
            distribution: { enabled: false, axis: 'horizontal', fill: false, gap: 0.12, columns: 3, symmetry: 1, fade: 0, x: 0, y: 0, z: 0 },
          },
          media: { seed: 4201 },
          style: GREY0_DEFAULT_STYLE,
          frame: { aspect: `${width}:${height}` },
        },
        timeSec,
        width,
        height,
      });
    } catch {
      frame = generateGrey0StudioFrame({
        timeSec,
        width,
        height,
        layers: [{ id: 'fallback-card', kind: 'card', position: [0, 0, 0] }],
      });
    }

    this.engine.renderAt({ timeSec, frame });
  }

  captureFrame(frameIndex: number, format: 'png' | 'jpeg' = 'png'): string {
    this.renderFrame(frameIndex);
    if (!this.canvas) return '';
    return this.canvas.toDataURL(format === 'jpeg' ? 'image/jpeg' : 'image/png');
  }

  setCaptureScale(k: number): void {
    this.captureScale = Math.max(0.25, Number.isFinite(k) ? k : 1);
    this.engine?.resize(this.width, this.height, this.captureScale);
  }

  extractCanvas(): HTMLCanvasElement {
    return this.engine?.getCanvas() ?? this.canvas!;
  }

  syncAssets(): void {
    this.onDirty?.();
  }

  getEngine(): Grey0Engine | null {
    return this.engine;
  }

  destroy(): void {
    this.ready = false;
    this.engine?.dispose();
    this.engine = null;
    this.canvas = null;
  }
}

export class Grey0StudioAdapter {
  private engine: Grey0Engine | null = null;
  private ready = false;
  private width = 1280;
  private height = 720;
  renderPass: 'beauty' | 'alpha' | 'depth' = 'beauty';
  fxBypass = false;
  fxSplitX: number | null = null;
  directorAzimuth = 0.46;
  directorElevation = 0.18;
  directorZoom = 1.15;
  directorPanX = 0;
  directorPanY = 0;
  directorPanZ = 0;
  onDirty?: () => void;

  init(canvas: HTMLCanvasElement, width = 1280, height = 720): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.engine = new Grey0Engine(canvas);
    void this.engine.initialize().then(() => {
      if (!this.engine) return;
      this.ready = true;
      this.engine.resize(this.width, this.height);
      this.onDirty?.();
    });
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.engine?.resize(this.width, this.height);
  }

  syncGizmo(_mode: Grey0GizmoMode, _target: Partial<StudioTransform3D> | null, _onChange: ((next: Partial<StudioTransform3D>) => void) | null): void {
    // Gizmo overlay state is tracked by the viewport UI.
  }

  isDraggingGizmo(): boolean {
    return false;
  }

  getSceneFocusCenter(): { x: number; y: number; z: number } {
    return { x: 0, y: 0, z: 0 };
  }

  panDirector(dx: number, dy: number): void {
    this.directorPanX -= dx * 0.005;
    this.directorPanY += dy * 0.005;
  }

  hitTest(_ndcX: number, _ndcY: number): { layerId: string; cardIndex: number | null; distance: number } | null {
    return null;
  }

  pickDof(_ndcX: number, _ndcY: number): number | null {
    return null;
  }

  renderMorph(
    comp: StudioComposition,
    fromShot: StudioShot,
    _toShot: StudioShot,
    _bridge: unknown,
    _progress: number,
    fromFrame: number,
    _toFrame: number,
    assets: unknown,
    cameraView?: unknown,
    bgColor?: string,
    effects?: unknown,
    background?: unknown,
  ): void {
    this.render(comp, fromShot, fromFrame, assets, cameraView, bgColor, effects, background);
  }

  render(
    comp: StudioComposition,
    shot: StudioShot,
    frameIndex: number,
    _assets: unknown,
    _cameraView?: unknown,
    _bgColor?: string,
    _effects?: unknown,
    _background?: unknown,
  ): void {
    if (!this.engine || !this.ready) return;
    const fps = Math.max(1, comp.fps || 30);
    const timeSec = frameIndex / fps;
    const layers = shot.layers
      .filter((l) => l.visible !== false)
      .map((l) => ({
        id: l.id,
        kind: (l.kind === 'model3d' ? 'mesh' : l.kind === 'text' ? 'text' : 'card') as 'card' | 'mesh' | 'text',
        position: [l.transform.x * 0.01, l.transform.y * 0.01, l.transform.z * 0.01] as [number, number, number],
        rotationEuler: [
          (l.transform.rx * Math.PI) / 180,
          (l.transform.ry * Math.PI) / 180,
          (l.transform.rz * Math.PI) / 180,
        ] as [number, number, number],
        scale: [l.transform.scale, l.transform.scale, l.transform.scale] as [number, number, number],
        opacity: l.transform.opacity,
        materialParams: l.textConfig ? { text: l.textConfig.content, color: l.textConfig.color, fontSize: l.textConfig.fontSize } : undefined,
      }));

    const frame = generateGrey0StudioFrame({
      timeSec,
      width: this.width,
      height: this.height,
      layers: layers.length > 0 ? layers : [{ id: 'studio-default', kind: 'card', position: [0, 0, 0] }],
    });
    this.engine.renderAt({ timeSec, frame });
  }

  getEngine(): Grey0Engine | null {
    return this.engine;
  }

  destroy(): void {
    this.ready = false;
    this.engine?.dispose();
    this.engine = null;
  }
}
