import type { Grey0Engine } from '../Grey0Engine';
import type { Grey0Frame } from '../ir/types';
import type { Grey0VideoClock } from '../assets/VideoClock';
import { runGrey0ExportFrames } from './ExportPipeline';

export interface Grey0WebCodecsExportOptions {
  engine: Grey0Engine;
  format: 'mp4' | 'webm';
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  bitrate?: number;
  evaluateFrame: (timeSec: number, frameIndex: number, totalFrames: number) => Grey0Frame;
  videoClock?: Grey0VideoClock;
  onProgress?: (progress: number) => void;
}

export interface Grey0VideoExportResult {
  blob: Blob;
  format: 'mp4' | 'webm';
  totalFrames: number;
  encodeTimeMs: number;
  avgFrameTimeMs: number;
}

async function loadVendorMuxer(format: 'mp4' | 'webm'): Promise<any> {
  const globalName = format === 'mp4' ? 'Mp4Muxer' : 'WebMMuxer';
  const win = globalThis as Record<string, any>;
  if (win[globalName]) return win[globalName];

  const src = format === 'mp4' ? '/vendor/mp4-muxer.js' : '/vendor/webm-muxer.js';
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load vendor muxer script: ${src}`));
    document.head.appendChild(script);
  });
  if (!win[globalName]) throw new Error(`Vendor muxer ${globalName} did not initialize.`);
  return win[globalName];
}

export async function exportGrey0Video(options: Grey0WebCodecsExportOptions): Promise<Grey0VideoExportResult> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    throw new Error('WebCodecs VideoEncoder is not available in this browser.');
  }
  const { format, width, height, fps } = options;
  const safeW = Math.max(2, Math.floor(width / 2) * 2);
  const safeH = Math.max(2, Math.floor(height / 2) * 2);
  const safeFps = Math.max(1, Math.round(fps));
  const bitrate = options.bitrate ?? (safeW >= 3840 ? 24_000_000 : 8_000_000);

  const muxerMod = await loadVendorMuxer(format);
  const target = new muxerMod.ArrayBufferTarget();
  const muxer = format === 'mp4'
    ? new muxerMod.Muxer({
        target,
        video: { codec: 'avc', width: safeW, height: safeH },
        fastStart: 'in-memory',
      })
    : new muxerMod.Muxer({
        target,
        video: { codec: 'V_VP8', width: safeW, height: safeH, frameRate: safeFps },
      });

  let encodeError: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => { encodeError = err instanceof Error ? err : new Error(String(err)); },
  });

  encoder.configure({
    codec: format === 'mp4' ? 'avc1.420028' : 'vp8',
    width: safeW,
    height: safeH,
    bitrate,
    framerate: safeFps,
  });

  const startMs = performance.now();
  const frameDurationUs = Math.round(1_000_000 / safeFps);

  const { totalFrames, frameTimesMs } = await runGrey0ExportFrames({
    engine: options.engine,
    width: safeW,
    height: safeH,
    fps: safeFps,
    durationSec: options.durationSec,
    evaluateFrame: options.evaluateFrame,
    videoClock: options.videoClock,
    onProgress: options.onProgress,
    onFrame: async (frameIndex, _total, _timeSec, canvas) => {
      if (encodeError) throw encodeError;
      const vf = new VideoFrame(canvas, {
        timestamp: frameIndex * frameDurationUs,
        duration: frameDurationUs,
      });
      encoder.encode(vf, { keyFrame: frameIndex % safeFps === 0 });
      vf.close();
      if (encoder.encodeQueueSize > 8) {
        await encoder.flush();
      }
    },
  });

  await encoder.flush();
  if (encodeError) throw encodeError;
  encoder.close();
  muxer.finalize();

  const encodeTimeMs = performance.now() - startMs;
  const avgFrameTimeMs = frameTimesMs.reduce((a, b) => a + b, 0) / Math.max(1, frameTimesMs.length);
  return {
    blob: new Blob([target.buffer], { type: format === 'mp4' ? 'video/mp4' : 'video/webm' }),
    format,
    totalFrames,
    encodeTimeMs,
    avgFrameTimeMs,
  };
}
