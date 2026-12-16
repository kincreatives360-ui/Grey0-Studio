// Shared helpers for in-browser WebCodecs video exporters (MP4, MOV, WebM).

export interface VideoFramePumpOpts {
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  renderFrame: (f: number) => Promise<HTMLCanvasElement>;
  onProgress?: (done: number) => void;
  signal?: AbortSignal;
}

/**
 * Fetch, decode, and loop-fit an audio file onto a Mediabunny Output track.
 * Registers the AudioBufferSource on `output` before `output.start()`, and
 * returns an async callback that feeds the decoded AudioBuffer *after*
 * `output.start()` (Mediabunny requires `source.add()` to run after start).
 * Failures are non-fatal so video export still succeeds without audio.
 */
export async function attachLoopedAudioTrack(opts: {
  audioUrl: string;
  totalFrames: number;
  fps: number;
  codec: 'aac' | 'opus';
  AudioBufferSource: any;
  output: { addAudioTrack: (source: any) => void };
  label: string;
  signal?: AbortSignal;
}): Promise<(() => Promise<void>) | null> {
  const { audioUrl, totalFrames, fps, codec, AudioBufferSource, output, label, signal } = opts;
  try {
    const res = await fetch(audioUrl, { signal });
    if (!res.ok) throw new Error(`Audio fetch failed (${res.status})`);
    const ab = await res.arrayBuffer();
    if (signal?.aborted) return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const actx = new AudioCtx();
    let fittedBuffer: AudioBuffer;
    try {
      const decodedBuffer = await actx.decodeAudioData(ab);
      if (decodedBuffer.length === 0 || decodedBuffer.numberOfChannels === 0) return null;
      const targetDuration = totalFrames / Math.max(1, fps);
      const targetSamples = Math.max(1, Math.round(targetDuration * decodedBuffer.sampleRate));
      fittedBuffer = actx.createBuffer(
        decodedBuffer.numberOfChannels,
        targetSamples,
        decodedBuffer.sampleRate,
      );
      for (let ch = 0; ch < decodedBuffer.numberOfChannels; ch++) {
        const srcData = decodedBuffer.getChannelData(ch);
        const dstData = fittedBuffer.getChannelData(ch);
        const srcLen = srcData.length;
        for (let i = 0; i < targetSamples; i++) {
          dstData[i] = srcData[i % srcLen];
        }
      }
    } finally {
      await actx.close().catch(() => {});
    }
    const audioBufferSource = new AudioBufferSource({ codec, bitrate: 128_000 });
    output.addAudioTrack(audioBufferSource);
    return async () => {
      try {
        await audioBufferSource.add(fittedBuffer);
      } catch (e) {
        console.warn(`Could not feed audio samples to ${label} export:`, e);
      }
    };
  } catch (e) {
    console.warn(`Could not attach audio track to ${label} export:`, e);
    return null;
  }
}

/**
 * Render each frame into the staging canvas and feed it to Mediabunny's CanvasSource.
 */
export async function pumpFramesToCanvasSource(
  opts: VideoFramePumpOpts,
  stagingCtx: CanvasRenderingContext2D,
  source: { add: (timestamp: number, duration: number, opts?: { keyFrame?: boolean }) => Promise<void> },
): Promise<void> {
  const { width, height, fps, totalFrames, renderFrame, onProgress, signal } = opts;
  const frameDuration = 1 / fps;
  const keyInt = Math.max(1, Math.round(fps * 2));
  const progressStep = Math.max(1, Math.round(fps / 6));

  for (let f = 0; f < totalFrames; f++) {
    if (signal?.aborted) {
      throw new DOMException('Export cancelled', 'AbortError');
    }
    const src = await renderFrame(f);
    if (signal?.aborted) {
      throw new DOMException('Export cancelled', 'AbortError');
    }
    // clearRect prevents transparent pixels from retaining the previous frame.
    stagingCtx.clearRect(0, 0, width, height);
    stagingCtx.drawImage(src, 0, 0, width, height);
    await source.add(f * frameDuration, frameDuration, { keyFrame: f % keyInt === 0 });
    if (f === totalFrames - 1 || f % progressStep === 0) {
      onProgress?.(f + 1);
    }
    if (f % 10 === 0) await new Promise((r) => setTimeout(r, 0));
  }
}
