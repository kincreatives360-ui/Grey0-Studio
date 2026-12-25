import { extractFFTBands, LiveAudioFFTAnalyzer, SILENT_FFT_FRAME, type AudioFFTFrame } from '../../lib/audio/fftAnalyzer';
import type { Grey0Frame } from '../ir/types';

export interface Grey0AudioBands {
  bass: number;
  mid: number;
  treble: number;
  rms: number;
  peak?: number;
}

export interface Grey0AudioBinding {
  band: 'bass' | 'mid' | 'treble' | 'rms' | 'peak';
  target: 'node' | 'postPass';
  targetId?: string;
  property: 'scale' | 'positionY' | 'opacity' | string;
  amount: number;
  base?: number;
}

export const GREY0_SILENT_AUDIO_BANDS: Grey0AudioBands = SILENT_FFT_FRAME;
export { LiveAudioFFTAnalyzer as Grey0LiveAudioAnalyzer };

export function extractGrey0FFTBands(bins: ArrayLike<number>, sampleRate = 44100): AudioFFTFrame {
  return extractFFTBands(bins, sampleRate);
}

export function applyGrey0AudioBands(
  frame: Grey0Frame,
  bands: Grey0AudioBands | undefined,
  bindings: Grey0AudioBinding[],
): Grey0Frame {
  if (!bands || !bindings.length) return frame;

  for (const binding of bindings) {
    const raw = binding.band === 'peak' ? (bands.peak ?? bands.rms) : bands[binding.band];
    const level = Math.max(0, Math.min(1, Number.isFinite(raw) ? raw : 0));
    const delta = level * binding.amount;

    if (binding.target === 'node') {
      for (const node of frame.nodes) {
        if (binding.targetId && node.id !== binding.targetId) continue;
        if (binding.property === 'scale') {
          const factor = (binding.base ?? 1) + delta;
          node.transform.scale = [
            node.transform.scale[0] * factor,
            node.transform.scale[1] * factor,
            node.transform.scale[2] * factor,
          ];
        } else if (binding.property === 'positionY') {
          node.transform.position[1] += delta;
        } else if (binding.property === 'opacity') {
          node.opacity = Math.max(0, Math.min(1, (binding.base ?? node.opacity) + delta));
        } else {
          node.material.parameters[binding.property] = (binding.base ?? 0) + delta;
        }
      }
    } else if (binding.target === 'postPass' && binding.targetId) {
      const pass = frame.postPasses?.find((p) => p.id === binding.targetId);
      if (pass) {
        pass.parameters = pass.parameters ?? {};
        const baseVal = Number(binding.base ?? pass.parameters[binding.property] ?? 0);
        pass.parameters[binding.property] = baseVal + delta;
      }
    }
  }
  return frame;
}
