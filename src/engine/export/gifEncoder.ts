import { applyPalette, GIFEncoder, quantize } from 'gifenc';
import type { Grey0Engine } from '../Grey0Engine';
import type { Grey0Frame } from '../ir/types';
import type { Grey0VideoClock } from '../assets/VideoClock';
import { runGrey0ExportFrames } from './ExportPipeline';

export interface Grey0GifExportOptions {
  engine: Grey0Engine;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  evaluateFrame: (timeSec: number, frameIndex: number, totalFrames: number) => Grey0Frame;
  videoClock?: Grey0VideoClock;
  onProgress?: (progress: number) => void;
}

export async function exportGrey0Gif(options: Grey0GifExportOptions): Promise<{ blob: Blob; totalFrames: number }> {
  const { width, height, fps } = options;
  const safeFps = Math.max(1, Math.min(30, Math.round(fps)));
  const delayMs = Math.round(1000 / safeFps);
  const gif = GIFEncoder();

  const readCanvas = document.createElement('canvas');
  readCanvas.width = width;
  readCanvas.height = height;
  const ctx = readCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2D canvas context unavailable for GIF export.');

  const { totalFrames } = await runGrey0ExportFrames({
    engine: options.engine,
    width,
    height,
    fps: safeFps,
    durationSec: options.durationSec,
    evaluateFrame: options.evaluateFrame,
    videoClock: options.videoClock,
    onProgress: options.onProgress,
    onFrame: (_idx, _total, _timeSec, canvas) => {
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(canvas, 0, 0, width, height);
      const { data } = ctx.getImageData(0, 0, width, height);
      const palette = quantize(data, 256);
      const index = applyPalette(data, palette);
      gif.writeFrame(index, width, height, { palette, delay: delayMs });
    },
  });

  gif.finish();
  return {
    blob: new Blob([new Uint8Array(gif.bytes())], { type: 'image/gif' }),
    totalFrames,
  };
}
