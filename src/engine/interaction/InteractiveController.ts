import type { Grey0Engine } from '../Grey0Engine';
import type { Grey0Frame } from '../ir/types';

export interface Grey0InteractiveOptions {
  enablePointerTilt?: boolean;
  enableDragOrbit?: boolean;
  enableScrollScrub?: boolean;
  enableClickUrls?: boolean;
  tiltStrength?: number;
  orbitSensitivity?: number;
  onClickNode?: (hit: { id: string; clickUrl?: string }) => void;
}

export class Grey0InteractiveController {
  private pointerX = 0;
  private pointerY = 0;
  private targetPointerX = 0;
  private targetPointerY = 0;
  private orbitYaw = 0;
  private orbitPitch = 0;
  private velYaw = 0;
  private velPitch = 0;
  private dragging = false;
  private movedDuringDrag = false;
  private lastX = 0;
  private lastY = 0;
  private scrollProgress = 0;
  private disposed = false;

  private readonly onPointerMoveBound: (e: PointerEvent) => void;
  private readonly onPointerDownBound: (e: PointerEvent) => void;
  private readonly onPointerUpBound: (e: PointerEvent) => void;
  private readonly onScrollBound: () => void;
  private readonly onMessageBound: (e: MessageEvent) => void;

  constructor(
    private readonly engine: Grey0Engine,
    private readonly options: Grey0InteractiveOptions = {},
  ) {
    const canvas = engine.getCanvas();

    this.onPointerMoveBound = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this.targetPointerX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.targetPointerY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      }
      if (this.dragging && this.options.enableDragOrbit !== false) {
        const dx = e.clientX - this.lastX;
        const dy = e.clientY - this.lastY;
        if (Math.abs(dx) + Math.abs(dy) > 2) this.movedDuringDrag = true;
        const sens = this.options.orbitSensitivity ?? 0.006;
        this.velYaw = -dx * sens;
        this.velPitch = dy * sens;
        this.orbitYaw += this.velYaw;
        this.orbitPitch = Math.max(-1.1, Math.min(1.1, this.orbitPitch + this.velPitch));
        this.lastX = e.clientX;
        this.lastY = e.clientY;
      }
    };

    this.onPointerDownBound = (e: PointerEvent) => {
      this.dragging = true;
      this.movedDuringDrag = false;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    };

    this.onPointerUpBound = (e: PointerEvent) => {
      const wasClick = this.dragging && !this.movedDuringDrag;
      this.dragging = false;
      if (wasClick && this.options.enableClickUrls !== false) {
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          const ndcY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
          const hit = this.engine.pickNode(ndcX, ndcY);
          if (hit) {
            this.options.onClickNode?.(hit);
            if (hit.clickUrl && /^https?:\/\//i.test(hit.clickUrl)) {
              window.open(hit.clickUrl, '_blank', 'noopener,noreferrer');
            }
          }
        }
      }
    };

    this.onScrollBound = () => {
      if (this.options.enableScrollScrub === false) return;
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      this.scrollProgress = Math.max(0, Math.min(1, window.scrollY / maxScroll));
    };

    this.onMessageBound = (e: MessageEvent) => {
      if (this.options.enableScrollScrub === false) return;
      if (e.data && typeof e.data === 'object' && e.data.type === 'grey0-scroll') {
        const p = Number(e.data.progress);
        if (Number.isFinite(p)) this.scrollProgress = Math.max(0, Math.min(1, p));
      }
    };

    canvas.addEventListener('pointermove', this.onPointerMoveBound);
    canvas.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    window.addEventListener('scroll', this.onScrollBound, { passive: true });
    window.addEventListener('message', this.onMessageBound);
  }

  getState() {
    return {
      pointerX: this.pointerX,
      pointerY: this.pointerY,
      orbitYaw: this.orbitYaw,
      orbitPitch: this.orbitPitch,
      scrollProgress: this.scrollProgress,
    };
  }

  stepAndApply(frame: Grey0Frame): Grey0Frame {
    if (this.disposed) return frame;
    this.pointerX += (this.targetPointerX - this.pointerX) * 0.18;
    this.pointerY += (this.targetPointerY - this.pointerY) * 0.18;

    if (!this.dragging) {
      this.orbitYaw += this.velYaw;
      this.orbitPitch = Math.max(-1.1, Math.min(1.1, this.orbitPitch + this.velPitch));
      this.velYaw *= 0.9;
      this.velPitch *= 0.9;
    }

    const tilt = this.options.enablePointerTilt !== false ? (this.options.tiltStrength ?? 0.35) : 0;
    const baseDist = Math.hypot(...frame.camera.position);
    const totalYaw = this.orbitYaw + this.pointerX * tilt;
    const totalPitch = Math.max(-1.2, Math.min(1.2, this.orbitPitch + this.pointerY * tilt * 0.6));

    frame.camera.position = [
      Math.sin(totalYaw) * Math.cos(totalPitch) * baseDist,
      Math.sin(totalPitch) * baseDist,
      Math.cos(totalYaw) * Math.cos(totalPitch) * baseDist,
    ];
    return frame;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const canvas = this.engine.getCanvas();
    canvas.removeEventListener('pointermove', this.onPointerMoveBound);
    canvas.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    window.removeEventListener('scroll', this.onScrollBound);
    window.removeEventListener('message', this.onMessageBound);
  }
}
