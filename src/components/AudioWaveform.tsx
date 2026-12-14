'use client';

import { useEffect, useState } from 'react';

interface AudioWaveformProps {
  audioUrl: string | null;
  progress: number; // 0 to 100
  duration: number;
  onBeatsDetected?: (beats: number[]) => void;
}

const PEAK_COUNT = 100;
const peakCache = new Map<string, number[]>();

export function detectBeatTimes(peaks: number[], duration: number): number[] {
  if (peaks.length < 5) return [];
  const avg = peaks.reduce((a, b) => a + b, 0) / peaks.length;
  const threshold = Math.max(0.22, avg * 1.3);
  const beats: number[] = [];
  const minDistanceSec = 0.22;
  const minIndexGap = Math.max(2, Math.round((minDistanceSec / Math.max(0.1, duration)) * peaks.length));

  let lastBeatIdx = -999;
  for (let i = 1; i < peaks.length - 1; i++) {
    if (peaks[i] > threshold && peaks[i] >= peaks[i - 1] && peaks[i] >= peaks[i + 1]) {
      if (i - lastBeatIdx >= minIndexGap) {
        const timeSec = (i / peaks.length) * duration;
        beats.push(Number(timeSec.toFixed(2)));
        lastBeatIdx = i;
      }
    }
  }
  return beats;
}

export default function AudioWaveform({ audioUrl, progress, duration, onBeatsDetected }: AudioWaveformProps) {
  const [peaks, setPeaks] = useState<number[] | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!audioUrl) {
      setPeaks(null);
      onBeatsDetected?.([]);
      return;
    }

    if (peakCache.has(audioUrl)) {
      const cached = peakCache.get(audioUrl)!;
      setPeaks(cached);
      onBeatsDetected?.(detectBeatTimes(cached, duration));
      return;
    }

    const controller = new AbortController();
    let active = true;
    setLoading(true);

    async function extractPeaks() {
      let actx: AudioContext | null = null;
      try {
        const res = await fetch(audioUrl!, { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const arrayBuffer = await res.arrayBuffer();
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        actx = new AudioCtx();
        const audioBuffer = await actx.decodeAudioData(arrayBuffer);

        if (!active) return;

        const rawData = audioBuffer.getChannelData(0);
        const totalDuration = Math.max(0.1, duration);
        // Only sample up to scene duration if audio is longer, or loop if shorter
        const sampleLimit = Math.min(rawData.length, Math.floor(totalDuration * audioBuffer.sampleRate));
        const blockSize = Math.max(1, Math.floor(sampleLimit / PEAK_COUNT));
        const extracted: number[] = [];

        for (let i = 0; i < PEAK_COUNT; i++) {
          const start = i * blockSize;
          let max = 0;
          for (let j = 0; j < blockSize && start + j < rawData.length; j++) {
            const val = Math.abs(rawData[start + j]);
            if (val > max) max = val;
          }
          // Min height so silent parts still show a gentle rhythm
          extracted.push(Math.max(0.08, Math.min(1, max)));
        }

        peakCache.set(audioUrl!, extracted);
        if (active) {
          setPeaks(extracted);
          setLoading(false);
          onBeatsDetected?.(detectBeatTimes(extracted, duration));
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        console.warn('Could not extract waveform peaks:', err);
        if (active) setLoading(false);
      } finally {
        if (actx) await actx.close().catch(() => {});
      }
    }

    extractPeaks();

    return () => {
      active = false;
      controller.abort();
    };
  }, [audioUrl, duration, onBeatsDetected]);

  if (!audioUrl || (!peaks && !loading)) return null;

  return (
    <div className="audio-waveform-track" aria-hidden="true">
      {loading ? (
        <div className="waveform-loading">
          {Array.from({ length: 48 }).map((_, i) => (
            <span
              key={i}
              className="waveform-bar skeleton"
              style={{
                height: `${20 + Math.sin(i * 0.4) * 15}%`,
                animationDelay: `${i * 20}ms`,
              }}
            />
          ))}
        </div>
      ) : peaks ? (
        <div className="waveform-bars">
          {peaks.map((val, idx) => {
            const barProgress = (idx / (peaks.length - 1)) * 100;
            const isPlayed = barProgress <= progress;
            return (
              <span
                key={idx}
                className={`waveform-bar ${isPlayed ? 'is-played' : ''} ${val > 0.75 ? 'is-beat' : ''}`}
                style={{
                  height: `${Math.round(val * 88)}%`,
                }}
              />
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
