export interface Grey0VideoBinding {
  id: string;
  element: HTMLVideoElement;
  offsetSec?: number;
  loop?: boolean;
}

export class Grey0VideoClock {
  private readonly bindings = new Map<string, Grey0VideoBinding>();
  private readonly rvfcHandles = new Map<string, number>();

  register(id: string, element: HTMLVideoElement, offsetSec = 0, loop = true): void {
    this.unregister(id);
    this.bindings.set(id, { id, element, offsetSec, loop });
  }

  unregister(id: string): void {
    const handle = this.rvfcHandles.get(id);
    const binding = this.bindings.get(id);
    if (handle !== undefined && binding && 'cancelVideoFrameCallback' in binding.element) {
      (binding.element as HTMLVideoElement & { cancelVideoFrameCallback: (h: number) => void }).cancelVideoFrameCallback(handle);
    }
    this.rvfcHandles.delete(id);
    this.bindings.delete(id);
  }

  startLive(onFrame: (id: string, mediaTimeSec: number) => void): void {
    for (const [id, binding] of this.bindings) {
      const video = binding.element as HTMLVideoElement & {
        requestVideoFrameCallback?: (cb: (now: number, meta: { mediaTime: number }) => void) => number;
      };
      if (typeof video.requestVideoFrameCallback === 'function') {
        const tick = (_now: number, meta: { mediaTime: number }) => {
          if (!this.bindings.has(id)) return;
          onFrame(id, meta.mediaTime);
          this.rvfcHandles.set(id, video.requestVideoFrameCallback!(tick));
        };
        this.rvfcHandles.set(id, video.requestVideoFrameCallback(tick));
      }
    }
  }

  async seekAll(timeSec: number): Promise<void> {
    const tasks: Promise<void>[] = [];
    for (const binding of this.bindings.values()) {
      tasks.push(this.seekElement(binding, timeSec));
    }
    await Promise.all(tasks);
  }

  private async seekElement(binding: Grey0VideoBinding, timeSec: number): Promise<void> {
    const video = binding.element;
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
    const raw = timeSec + (binding.offsetSec ?? 0);
    const targetTime = binding.loop !== false
      ? ((raw % duration) + duration) % duration
      : Math.max(0, Math.min(duration, raw));

    if (Math.abs(video.currentTime - targetTime) < 1e-4 && video.readyState >= 2) {
      return;
    }

    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        video.removeEventListener('seeked', done);
        video.removeEventListener('error', done);
        resolve();
      };
      video.addEventListener('seeked', done, { once: true });
      video.addEventListener('error', done, { once: true });
      video.currentTime = targetTime;
      window.setTimeout(done, 1500);
    });
  }

  dispose(): void {
    for (const id of [...this.bindings.keys()]) this.unregister(id);
  }
}
