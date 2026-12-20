'use client';

import { useEffect, useRef, useState } from 'react';

interface AudioWaveformProps {
  audioUrl: string | null;
  progress: number; // 0 to 100
  duration: number;
  onBeatsDetected?: (beats: number[]) => void;
}

const PEAK_COUNT = 100;
const MAX_PEAK_CACHE = 24;
const peakCache = new Map<string, number[]>();

function cachePeaks(key: string, value: number[]) {
  if (peakCache.has(key)) peakCache.delete(key);
  peakCache.set(key, value);
  if (peakCache.size > MAX_PEAK_CACHE) {
    const oldest = peakCache.keys().next().value;
    if (oldest !== undefined) peakCache.delete(oldest);
  }
}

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
  const onBeatsRef = useRef(onBeatsDetected);
  onBeatsRef.current = onBeatsDetected;

  useEffect(() => {
    if (!audioUrl) {
      setPeaks(null);
      onBeatsRef.current?.([]);
      return;
    }

    const totalDuration = Math.max(0.1, duration);
    const cacheKey = `${audioUrl}::${totalDuration.toFixed(2)}`;

    if (peakCache.has(cacheKey)) {
      const cached = peakCache.get(cacheKey)!;
      setPeaks(cached);
      onBeatsRef.current?.(detectBeatTimes(cached, totalDuration));
      return;
    }

    const controller = new AbortController();
    let active = true;
    setPeaks(null);
    onBeatsRef.current?.([]);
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
        const srcLen = rawData.length;
        // Sample across the full scene duration, looping if audio is shorter
        const targetSamples = Math.max(PEAK_COUNT, Math.floor(totalDuration * audioBuffer.sampleRate));
        const blockSize = Math.max(1, Math.floor(targetSamples / PEAK_COUNT));
        const extracted: number[] = [];

        for (let i = 0; i < PEAK_COUNT; i++) {
          const start = i * blockSize;
          let max = 0;
          if (srcLen > 0) {
            for (let j = 0; j < blockSize; j++) {
              const val = Math.abs(rawData[(start + j) % srcLen]);
              if (val > max) max = val;
            }
          }
          // Min height so silent parts still show a gentle rhythm
          extracted.push(Math.max(0.08, Math.min(1, max)));
        }

        cachePeaks(cacheKey, extracted);
        if (active) {
          setPeaks(extracted);
          setLoading(false);
          onBeatsRef.current?.(detectBeatTimes(extracted, totalDuration));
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
  }, [audioUrl, duration]);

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
