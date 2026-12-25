import type { Grey0Engine } from '../Grey0Engine';
import type { Grey0Frame } from '../ir/types';
import type { Grey0VideoClock } from '../assets/VideoClock';

export interface Grey0ExportFrameRequest {
  engine: Grey0Engine;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  evaluateFrame: (timeSec: number, frameIndex: number, totalFrames: number) => Grey0Frame;
  videoClock?: Grey0VideoClock;
  onFrame: (frameIndex: number, totalFrames: number, timeSec: number, canvas: HTMLCanvasElement) => Promise<void> | void;
  onProgress?: (progress: number) => void;
}

export async function runGrey0ExportFrames(request: Grey0ExportFrameRequest): Promise<{
  totalFrames: number;
  frameTimesMs: number[];
}> {
  const { engine, width, height, fps, durationSec, evaluateFrame, videoClock, onFrame, onProgress } = request;
  const safeFps = Math.max(1, Math.round(fps));
  const totalFrames = Math.max(1, Math.round(Math.max(0.05, durationSec) * safeFps));
  const frameTimesMs: number[] = [];

  engine.resize(width, height, 1);

  for (let i = 0; i < totalFrames; i++) {
    const timeSec = i / safeFps;
    const t0 = performance.now();
    if (videoClock) {
      await videoClock.seekAll(timeSec);
    }
    const frame = evaluateFrame(timeSec, i, totalFrames);
    engine.renderAt({ timeSec, frame });
    await onFrame(i, totalFrames, timeSec, engine.getCanvas());
    frameTimesMs.push(performance.now() - t0);
    onProgress?.((i + 1) / totalFrames);
  }

  return { totalFrames, frameTimesMs };
}
