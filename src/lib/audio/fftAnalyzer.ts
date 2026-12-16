// Real-time and offline Audio FFT analyzer for reactive Studio Node Graph inputs.
// Extracts normalized energy bands (bass, mid, treble, rms, peak) in [0, 1].

export interface AudioFFTFrame {
  bass: number;   // ~20–250 Hz
  mid: number;    // ~250–2000 Hz
  treble: number; // ~2000–16000 Hz
  rms: number;    // overall normalized energy
  peak: number;   // max bin amplitude
}

export const SILENT_FFT_FRAME: AudioFFTFrame = {
  bass: 0,
  mid: 0,
  treble: 0,
  rms: 0,
  peak: 0,
};

/**
 * Pure band extractor from raw 0..255 FFT magnitude bins (compatible with
 * AnalyserNode.getByteFrequencyData and offline precomputed spectra).
 */
export function extractFFTBands(
  bins: ArrayLike<number>,
  sampleRate = 44100,
): AudioFFTFrame {
  const n = bins.length;
  if (n === 0) return SILENT_FFT_FRAME;
  const nyquist = sampleRate / 2;
  const hzPerBin = nyquist / n;

  let bassSum = 0, bassCnt = 0;
  let midSum = 0, midCnt = 0;
  let trebleSum = 0, trebleCnt = 0;
  let sqSum = 0;
  let peak = 0;

  for (let i = 0; i < n; i++) {
    const v = Math.max(0, Math.min(1, bins[i] / 255));
    const hz = i * hzPerBin;
    sqSum += v * v;
    if (v > peak) peak = v;
    if (i > 0 && hz >= 20 && hz < 250) { bassSum += v; bassCnt++; }
    else if (hz >= 250 && hz < 2000) { midSum += v; midCnt++; }
    else if (hz >= 2000 && hz <= 16000) { trebleSum += v; trebleCnt++; }
  }

  return {
    bass: bassCnt > 0 ? bassSum / bassCnt : 0,
    mid: midCnt > 0 ? midSum / midCnt : 0,
    treble: trebleCnt > 0 ? trebleSum / trebleCnt : 0,
    rms: Math.sqrt(sqSum / n),
    peak,
  };
}

// An HTMLMediaElement can only be bound to one MediaElementAudioSourceNode for
// its entire lifetime. Cache the context + source per element so re-attaching
// never throws InvalidStateError and silently mutes playback.
const mediaElementCache = new WeakMap<
  HTMLMediaElement,
  { ctx: AudioContext; sourceNode: MediaElementAudioSourceNode }
>();

/**
 * Live Web Audio AnalyserNode wrapper that attaches to an HTMLAudioElement
 * or AudioNode and samples frequency bands on demand.
 */
export class LiveAudioFFTAnalyzer {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private bins: Uint8Array<ArrayBuffer> | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private ownedContext = false;
  private smoothing = 0.78;
  private lastFrame: AudioFFTFrame = SILENT_FFT_FRAME;

  attachMediaElement(el: HTMLMediaElement, fftSize = 512): boolean {
    if (typeof window === 'undefined') return false;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      this.dispose();
      let cached = mediaElementCache.get(el);
      if (!cached || cached.ctx.state === 'closed') {
        const ctx = new AudioCtx();
        const sourceNode = ctx.createMediaElementSource(el);
        cached = { ctx, sourceNode };
        mediaElementCache.set(el, cached);
      }
      this.ctx = cached.ctx;
      this.sourceNode = cached.sourceNode;
      this.ownedContext = false;
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = fftSize;
      this.analyser.smoothingTimeConstant = this.smoothing;
      this.sourceNode.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      this.bins = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      return true;
    } catch {
      this.dispose();
      return false;
    }
  }

  sample(): AudioFFTFrame {
    if (!this.analyser || !this.bins || !this.ctx) return this.lastFrame;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    this.analyser.getByteFrequencyData(this.bins);
    this.lastFrame = extractFFTBands(this.bins, this.ctx.sampleRate);
    return this.lastFrame;
  }

  dispose(): void {
    try {
      if (this.sourceNode && this.analyser) {
        this.sourceNode.disconnect(this.analyser);
      }
    } catch { /* noop */ }
    try { this.analyser?.disconnect(); } catch { /* noop */ }
    if (this.ownedContext && this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => {});
    }
    this.sourceNode = null;
    this.analyser = null;
    this.ctx = null;
    this.bins = null;
    this.ownedContext = false;
    this.lastFrame = SILENT_FFT_FRAME;
  }
}
