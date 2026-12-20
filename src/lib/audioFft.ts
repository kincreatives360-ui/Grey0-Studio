import type { NodeEvalContext } from '@/lib/graph/types';

type AudioFftBands = NonNullable<NodeEvalContext['audioFft']>;

let activeAnalyser: AnalyserNode | null = null;
let freqData: Uint8Array<ArrayBuffer> | null = null;
let preanalyzedUrl: string | null = null;
let preanalyzedSampleRate = 60;
let preanalyzedFrames: AudioFftBands[] = [];

export function registerAudioAnalyser(analyser: AnalyserNode | null): void {
  activeAnalyser = analyser;
  freqData = analyser ? new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount)) : null;
}

/**
 * Decodes an uploaded audio URL into a deterministic 60Hz frame-indexed
 * bass/mid/treble/rms/peak envelope so scrubbing and offline video/GIF exports
 * match live playback frame-for-frame.
 */
export async function preanalyzeAudioUrl(url: string | null): Promise<void> {
  if (!url) {
    preanalyzedUrl = null;
    preanalyzedFrames = [];
    return;
  }
  if (url === preanalyzedUrl && preanalyzedFrames.length > 0) return;
  preanalyzedUrl = url;
  preanalyzedFrames = [];
  if (typeof window === 'undefined') return;

  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const res = await fetch(url);
    const buf = await res.arrayBuffer();
    if (preanalyzedUrl !== url) return;
    const ctx = new AudioCtx();
    let decoded: AudioBuffer;
    try {
      decoded = await ctx.decodeAudioData(buf);
    } finally {
      await ctx.close().catch(() => {});
    }
    if (preanalyzedUrl !== url) return;

    const chan = decoded.getChannelData(0);
    const sr = decoded.sampleRate || 44100;
    const hop = Math.max(1, Math.floor(sr / preanalyzedSampleRate));
    const frameCount = Math.max(1, Math.floor(chan.length / hop));
    const out: AudioFftBands[] = new Array(frameCount);

    let lp = 0;
    let bp = 0;
    let maxRms = 0.05;
    const raw: AudioFftBands[] = new Array(frameCount);
    for (let f = 0; f < frameCount; f++) {
      const start = f * hop;
      const end = Math.min(chan.length, start + hop);
      let bassSum = 0;
      let midSum = 0;
      let trebSum = 0;
      let rmsSum = 0;
      let peak = 0;
      for (let i = start; i < end; i++) {
        const x = chan[i];
        lp += 0.04 * (x - lp);
        const hp = x - lp;
        bp += 0.22 * (hp - bp);
        const treb = hp - bp;
        bassSum += lp * lp;
        midSum += bp * bp;
        trebSum += treb * treb;
        rmsSum += x * x;
        const ax = Math.abs(x);
        if (ax > peak) peak = ax;
      }
      const n = Math.max(1, end - start);
      const rms = Math.sqrt(rmsSum / n);
      if (rms > maxRms) maxRms = rms;
      raw[f] = {
        bass: Math.sqrt(bassSum / n),
        mid: Math.sqrt(midSum / n),
        treble: Math.sqrt(trebSum / n),
        rms,
        peak,
      };
    }

    const norm = 1 / Math.max(0.05, maxRms * 1.35);
    for (let f = 0; f < frameCount; f++) {
      const r = raw[f];
      out[f] = {
        bass: Math.min(1, r.bass * norm * 1.25),
        mid: Math.min(1, r.mid * norm * 1.45),
        treble: Math.min(1, r.treble * norm * 1.9),
        rms: Math.min(1, r.rms * norm),
        peak: Math.min(1, r.peak),
      };
    }
    preanalyzedFrames = out;
  } catch {
    /* keep harmonic fallback if audio decode fails */
  }
}

/**
 * Returns normalized 0..1 audio FFT bands (bass, mid, treble, rms, peak).
 * Uses pre-analyzed deterministic envelope when available, live Web Audio
 * AnalyserNode during playback, or a deterministic harmonic pulse fallback.
 */
export function getAudioFftSnapshot(timeSec: number, hasAudio: boolean): AudioFftBands {
  if (hasAudio && preanalyzedFrames.length > 0) {
    const idx = Math.floor(Math.max(0, timeSec) * preanalyzedSampleRate) % preanalyzedFrames.length;
    return preanalyzedFrames[idx];
  }

  if (activeAnalyser && freqData) {
    activeAnalyser.getByteFrequencyData(freqData);
    const len = freqData.length || 1;
    const bassEnd = Math.max(1, Math.floor(len * 0.12));
    const midEnd = Math.max(bassEnd + 1, Math.floor(len * 0.48));
    let bass = 0;
    let mid = 0;
    let treble = 0;
    let sumSq = 0;
    let peak = 0;
    for (let i = 0; i < len; i++) {
      const v = freqData[i] / 255;
      sumSq += v * v;
      if (v > peak) peak = v;
      if (i < bassEnd) bass += v;
      else if (i < midEnd) mid += v;
      else treble += v;
    }
    const avgBass = bass / bassEnd;
    const avgMid = mid / Math.max(1, midEnd - bassEnd);
    const avgTreble = treble / Math.max(1, len - midEnd);
    const rms = Math.sqrt(sumSq / len);
    if (peak > 0.001) {
      return { bass: avgBass, mid: avgMid, treble: avgTreble, rms, peak };
    }
  }

  if (!hasAudio) {
    return { bass: 0, mid: 0, treble: 0, rms: 0, peak: 0 };
  }

  // Deterministic beat-like envelope when audio is loaded & paused/scrubbed
  const beat = Math.pow(0.5 + 0.5 * Math.sin(timeSec * Math.PI * 4), 2);
  const midWave = 0.5 + 0.5 * Math.sin(timeSec * Math.PI * 2.5 + 1.1);
  const highWave = 0.5 + 0.5 * Math.cos(timeSec * Math.PI * 6.0);
  const bass = 0.25 + 0.65 * beat;
  const mid = 0.2 + 0.5 * midWave;
  const treble = 0.15 + 0.45 * highWave;
  const rms = (bass * 0.5 + mid * 0.3 + treble * 0.2);
  const peak = Math.max(bass, mid, treble);
  return { bass, mid, treble, rms, peak };
}
