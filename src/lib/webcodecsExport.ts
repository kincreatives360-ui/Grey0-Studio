// In-browser MP4 export via WebCodecs: each rendered frame goes straight into a
// hardware H.264 encoder (NVENC/QuickSync/AMF through the OS media stack) and
// mediabunny boxes the compressed chunks into an .mp4 Blob — no JPEG per frame,
// no base64, no per-frame HTTP, no server ffmpeg re-encode. The ffmpeg pipeline
// remains as the fallback (GIF, unsupported browsers).
//
// WebCodecs types may lag in lib.dom depending on the TS version, so the API is
// reached through narrow local typings rather than the global ambient ones.

import { attachLoopedAudioTrack, pumpFramesToCanvasSource } from './videoExportShared';

interface WCEncoder {
  configure(config: Record<string, unknown>): void;
}
interface WCEncoderCtor {
  new (init: { output: (chunk: unknown, meta: unknown) => void; error: (e: Error) => void }): WCEncoder;
  isConfigSupported(config: Record<string, unknown>): Promise<{ supported?: boolean }>;
}
interface WCFrameCtor {
  new (source: CanvasImageSource, init: { timestamp: number; duration?: number }): unknown;
}

const getWC = () => {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { VideoEncoder?: WCEncoderCtor; VideoFrame?: WCFrameCtor };
  return w.VideoEncoder && w.VideoFrame ? { VideoEncoder: w.VideoEncoder, VideoFrame: w.VideoFrame } : null;
};

let cachedWebCodecsSupport: boolean | null = null;

export function supportsWebCodecs(): boolean {
  if (typeof window === 'undefined') return false;
  if (cachedWebCodecsSupport === null) {
    cachedWebCodecsSupport = getWC() !== null;
  }
  return cachedWebCodecsSupport;
}

// H.264 / VP9 / AV1 profiles in descending preference. Hardware first; encoders
// vary per machine, so fall back across profile levels and software encoder before
// giving up (still far faster than the JPEG+ffmpeg round trip).
interface PickedEncoderConfig {
  codec: string;
  family: 'avc' | 'vp9' | 'av1';
  width: number;
  height: number;
  framerate: number;
  bitrate: number;
  hardwareAcceleration: 'prefer-hardware' | 'no-preference' | 'prefer-software';
  avc?: { format: 'avc' };
}

async function pickConfig(
  VideoEncoder: WCEncoderCtor,
  width: number,
  height: number,
  fps: number,
): Promise<PickedEncoderConfig | null> {
  const targetBitrate = Math.min(40_000_000, Math.max(2_000_000, Math.round(width * height * fps * 0.15)));
  const bitrates = [targetBitrate, 6_000_000, 2_000_000];
  const candidateGroups = [
    {
      family: 'avc' as const,
      codecs: [
        'avc1.640034', 'avc1.640033', 'avc1.640032', 'avc1.64002a', 'avc1.640029', 'avc1.640028', 'avc1.64001f',
        'avc1.4d0032', 'avc1.4d002a', 'avc1.4d0029', 'avc1.4d0028', 'avc1.4d001f',
        'avc1.42e032', 'avc1.42e028', 'avc1.42e01f', 'avc1.42e01e',
        'avc1.420032', 'avc1.420028', 'avc1.42001f', 'avc1.42001e', 'avc1'
      ],
    },
    {
      family: 'vp9' as const,
      codecs: ['vp09.00.41.08', 'vp09.00.10.08', 'vp9'],
    },
    {
      family: 'av1' as const,
      codecs: ['av01.0.04M.08', 'av01.0.01M.08', 'av1'],
    },
  ];
  const hwOptions = ['prefer-hardware', 'no-preference', 'prefer-software'] as const;

  for (const group of candidateGroups) {
    const avcModes = group.family === 'avc' ? [true, false] : [false];
    for (const bitrate of bitrates) {
      for (const codec of group.codecs) {
        for (const hw of hwOptions) {
          for (const useAvcField of avcModes) {
            const config: PickedEncoderConfig = {
              codec,
              family: group.family,
              width,
              height,
              framerate: fps,
              bitrate,
              hardwareAcceleration: hw,
            };
            if (useAvcField) {
              config.avc = { format: 'avc' };
            }
            try {
              const res = await VideoEncoder.isConfigSupported(config as unknown as Record<string, unknown>);
              if (res.supported) return config;
            } catch { /* try next */ }
          }
        }
      }
    }
  }

  return null;
}

export interface WcExportOpts {
  width: number;          // final output px (even, from targetFor)
  height: number;
  fps: number;
  totalFrames: number;
  // Realize + draw frame f and hand back the live canvas to copy from.
  renderFrame: (f: number) => Promise<HTMLCanvasElement>;
  onProgress?: (done: number) => void;
  audioUrl?: string | null;
  signal?: AbortSignal;
}

// Encode the whole clip and return the finished MP4. Throws if WebCodecs or the
// H.264 config is unavailable — callers catch and use the ffmpeg pipeline.
export async function encodeMp4WebCodecs(opts: WcExportOpts): Promise<Blob> {
  const wc = getWC();
  if (!wc) throw new Error('WebCodecs unavailable');
  const { width, height, fps, totalFrames, renderFrame, onProgress, audioUrl, signal } = opts;

  const config = await pickConfig(wc.VideoEncoder, width, height, fps);
  if (!config) throw new Error('No supported video encoder config');

  // Dynamic so mediabunny stays out of the initial bundle
  const { Output, Mp4OutputFormat, BufferTarget, CanvasSource, AudioBufferSource } =
    await import('mediabunny');

  const target = new BufferTarget();
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
    target,
  });

  const staging = document.createElement('canvas');
  staging.width = width;
  staging.height = height;
  const stagingCtx = staging.getContext('2d');
  if (!stagingCtx) throw new Error('2D staging canvas context unavailable');

  const source = new CanvasSource(staging, {
    codec: (config.family || 'avc') as any,
    bitrate: Number(config.bitrate),
    keyFrameInterval: 2,
    hardwareAcceleration: (config.hardwareAcceleration as 'prefer-hardware' | 'no-preference' | 'prefer-software') ?? 'no-preference',
  });
  output.addVideoTrack(source, { frameRate: fps });

  let feedAudio: (() => Promise<void>) | null = null;
  if (audioUrl) {
    feedAudio = await attachLoopedAudioTrack({
      audioUrl,
      totalFrames,
      fps,
      codec: 'aac',
      AudioBufferSource,
      output,
      label: 'MP4',
      signal,
    });
  }

  try {
    await output.start();
    if (feedAudio) await feedAudio();
    await pumpFramesToCanvasSource({ width, height, fps, totalFrames, renderFrame, onProgress, signal }, stagingCtx, source);
    await output.finalize();
    const buffer = (output.target as { buffer: ArrayBuffer | null }).buffer;
    if (!buffer) throw new Error('MP4 muxer produced no output');
    return new Blob([buffer], { type: 'video/mp4' });
  } catch (err) {
    await output.cancel().catch(() => {});
    throw err;
  } finally {
    staging.width = 0;
    staging.height = 0;
  }
}

export interface MovExportOpts extends WcExportOpts {
  codec?: 'prores' | 'hevc' | 'avc';
  transparent?: boolean;
}

// Encode the whole clip and return a genuine QuickTime MOV container via Mediabunny MovOutputFormat.
// Supports Apple ProRes, HEVC, or H.264, with optional alpha transparency for NLE workflows.
export async function encodeMovWebCodecs(opts: MovExportOpts): Promise<Blob> {
  const wc = getWC();
  if (!wc) throw new Error('WebCodecs unavailable');
  const { width, height, fps, totalFrames, renderFrame, onProgress, audioUrl, codec = 'avc', transparent = false, signal } = opts;

  const { Output, MovOutputFormat, BufferTarget, CanvasSource, AudioBufferSource, canEncodeVideo } =
    await import('mediabunny');

  // Check if requested codec (prores / hevc) is encodable by this browser, otherwise fall back to avc
  let chosenCodec = codec;
  if (chosenCodec !== 'avc') {
    const isSupported = await canEncodeVideo(chosenCodec, { width, height }).catch(() => false);
    if (!isSupported) {
      console.warn(`MOV codec '${chosenCodec}' is not supported by this browser, falling back to 'avc'.`);
      chosenCodec = 'avc';
    }
  }

  const config = chosenCodec === 'avc'
    ? await pickConfig(wc.VideoEncoder, width, height, fps)
    : null;
  if (!config && chosenCodec === 'avc') throw new Error('No supported H.264 encoder config');

  const target = new BufferTarget();
  const output = new Output({
    format: new MovOutputFormat({ fastStart: 'in-memory' }),
    target,
  });

  const staging = document.createElement('canvas');
  staging.width = width;
  staging.height = height;
  const stagingCtx = staging.getContext('2d', { alpha: transparent });
  if (!stagingCtx) throw new Error('2D staging canvas context unavailable');

  const source = new CanvasSource(staging, {
    codec: chosenCodec as any,
    bitrate: Number(config?.bitrate ?? 20_000_000),
    keyFrameInterval: 2,
    alpha: chosenCodec === 'avc' ? 'discard' : (transparent ? 'keep' : 'discard'),
    hardwareAcceleration: (config?.hardwareAcceleration as 'prefer-hardware' | 'no-preference' | 'prefer-software') ?? 'no-preference',
  });
  output.addVideoTrack(source, { frameRate: fps });

  let feedAudio: (() => Promise<void>) | null = null;
  if (audioUrl) {
    feedAudio = await attachLoopedAudioTrack({
      audioUrl,
      totalFrames,
      fps,
      codec: 'aac',
      AudioBufferSource,
      output,
      label: 'MOV',
      signal,
    });
  }

  try {
    await output.start();
    if (feedAudio) await feedAudio();
    await pumpFramesToCanvasSource({ width, height, fps, totalFrames, renderFrame, onProgress, signal }, stagingCtx, source);
    await output.finalize();
    const buffer = (output.target as { buffer: ArrayBuffer | null }).buffer;
    if (!buffer) throw new Error('MOV muxer produced no output');
    return new Blob([buffer], { type: 'video/quicktime' });
  } catch (err) {
    await output.cancel().catch(() => {});
    throw err;
  } finally {
    staging.width = 0;
    staging.height = 0;
  }
}
