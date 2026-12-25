import JSZip from 'jszip';
import type { Grey0Engine } from '../Grey0Engine';
import type { Grey0Frame } from '../ir/types';
import type { Grey0VideoClock } from '../assets/VideoClock';
import { runGrey0ExportFrames } from './ExportPipeline';

export interface Grey0StillExportOptions {
  engine: Grey0Engine;
  width: number;
  height: number;
  timeSec: number;
  format?: 'png' | 'jpeg' | 'webp';
  quality?: number;
  frame: Grey0Frame;
  videoClock?: Grey0VideoClock;
}

export async function exportGrey0Still(options: Grey0StillExportOptions): Promise<Blob> {
  const { engine, width, height, timeSec, frame, videoClock, format = 'png', quality = 0.94 } = options;
  engine.resize(width, height, 1);
  if (videoClock) await videoClock.seekAll(timeSec);
  engine.renderAt({ timeSec, frame });

  const mime = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
  return new Promise<Blob>((resolve, reject) => {
    engine.getCanvas().toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error(`Failed to encode ${mime} still.`))),
      mime,
      quality,
    );
  });
}

export async function exportGrey0PngSequence(options: {
  engine: Grey0Engine;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  evaluateFrame: (timeSec: number, frameIndex: number, totalFrames: number) => Grey0Frame;
  videoClock?: Grey0VideoClock;
  onProgress?: (progress: number) => void;
}): Promise<{ blob: Blob; totalFrames: number }> {
  const zip = new JSZip();
  const { totalFrames } = await runGrey0ExportFrames({
    ...options,
    onFrame: async (frameIndex, _total, _timeSec, canvas) => {
      const frameBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to encode PNG sequence frame.'))), 'image/png');
      });
      zip.file(`frame-${String(frameIndex).padStart(5, '0')}.png`, frameBlob);
    },
  });
  const blob = await zip.generateAsync({ type: 'blob' });
  return { blob, totalFrames };
}
