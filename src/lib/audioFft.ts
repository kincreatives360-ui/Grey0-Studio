import type { NodeEvalContext } from '@/lib/graph/types';

type AudioFftBands = NonNullable<NodeEvalContext['audioFft']>;

let activeAnalyser: AnalyserNode | null = null;
let freqData: Uint8Array<ArrayBuffer> | null = null;

export function registerAudioAnalyser(analyser: AnalyserNode | null): void {
  activeAnalyser = analyser;
  freqData = analyser ? new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount)) : null;
}

/**
 * Returns normalized 0..1 audio FFT bands (bass, mid, treble, rms, peak).
 * Uses live Web Audio AnalyserNode when available; otherwise returns a
 * deterministic harmonic pulse when an audio track is loaded so scrubbing and
 * offline exports stay deterministic.
 */
export function getAudioFftSnapshot(timeSec: number, hasAudio: boolean): AudioFftBands {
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
