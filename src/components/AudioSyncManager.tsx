import { useEffect, useRef } from 'react';
import { useSceneStore } from '@/store/useSceneStore';
import { useUIStore } from '@/store/useUIStore';
import { preanalyzeAudioUrl } from '@/lib/audioFft';
import { registerAudioAnalyser } from '@/lib/audioFft';

/**
 * Synchronizes an HTML Audio element with the scene store timeline playback and scrubbing.
 * Handles play/pause, looping, frame scrub seek, volume, and clean teardown.
 */
export default function AudioSyncManager() {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.loop = true;
    audioRef.current = audio;

    let audioCtx: AudioContext | null = null;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        audioCtx = new Ctx();
        const src = audioCtx.createMediaElementSource(audio);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.78;
        src.connect(analyser);
        analyser.connect(audioCtx.destination);
        registerAudioAnalyser(analyser);
      }
    } catch {
      registerAudioAnalyser(null);
    }

    let lastPlaying = false;
    let lastUrl: string | null = null;
    let lastFrame = 0;
    let pendingSeekSec: number | null = null;

    const mapToAudioTime = (sceneTimeSec: number): number => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        return ((sceneTimeSec % audio.duration) + audio.duration) % audio.duration;
      }
      return Math.max(0, sceneTimeSec);
    };

    const safeSeek = (sceneTimeSec: number) => {
      if (audio.readyState >= 1) {
        pendingSeekSec = null;
        try {
          audio.currentTime = mapToAudioTime(sceneTimeSec);
        } catch { /* ignore seek before seekable */ }
      } else {
        pendingSeekSec = sceneTimeSec;
      }
    };

    const handleLoadedMetadata = () => {
      if (pendingSeekSec !== null) {
        const target = pendingSeekSec;
        pendingSeekSec = null;
        try {
          audio.currentTime = mapToAudioTime(target);
        } catch { /* noop */ }
      }
    };

    const handleAudioError = () => {
      if (useSceneStore.getState().playing) {
        useSceneStore.getState().setPlaying(false);
      }
    };
    audio.addEventListener('error', handleAudioError);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);

    const unsubUi = useUIStore.subscribe((ui) => {
      audio.volume = ui.audioVolume;
      audio.muted = ui.audioMuted;
    });
    audio.volume = useUIStore.getState().audioVolume;
    audio.muted = useUIStore.getState().audioMuted;

    const syncState = (state: ReturnType<typeof useSceneStore.getState>) => {
      const { audioUrl, playing, frame, fps, duration } = state;
      let urlChanged = false;

      // Handle audio URL change
      if (audioUrl !== lastUrl) {
        lastUrl = audioUrl;
        urlChanged = true;
        pendingSeekSec = null;
        if (audioUrl) {
          audio.src = audioUrl;
          audio.load();
          void preanalyzeAudioUrl(audioUrl);
        } else {
          audio.pause();
          audio.removeAttribute('src');
          audio.load();
          void preanalyzeAudioUrl(null);
        }
      }

      if (!audioUrl) {
        lastPlaying = playing;
        lastFrame = frame;
        return;
      }

      const totalDuration = Math.max(0.1, duration);
      const currentTimeSec = (frame / Math.max(1, fps)) % totalDuration;

      // Handle playback state transitions (or new audio URL while already playing)
      if (playing !== lastPlaying || (urlChanged && playing)) {
        lastPlaying = playing;
        if (playing) {
          if (audioCtx && audioCtx.state === 'suspended') {
            void audioCtx.resume().catch(() => {});
          }
          safeSeek(currentTimeSec);
          audio.play().catch((err: unknown) => {
            if (
              (typeof DOMException !== 'undefined' && err instanceof DOMException && err.name === 'NotAllowedError') ||
              (err instanceof Error && err.name === 'NotAllowedError')
            ) {
              useSceneStore.getState().setPlaying(false);
            }
          });
        } else {
          audio.pause();
        }
      } else if (playing) {
        // Loop wrap or drift correction (comparing modulo audio.duration so shorter tracks loop smoothly)
        const expectedTime = mapToAudioTime(currentTimeSec);
        const audioDur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : totalDuration;
        const rawDiff = Math.abs(audio.currentTime - expectedTime);
        const wrapDiff = Math.min(rawDiff, Math.abs(audioDur - rawDiff));
        if (wrapDiff > 0.25 && audio.readyState >= 1) {
          safeSeek(currentTimeSec);
        }
      } else {
        // Paused: sync audio playhead if user scrubs the timeline
        if (Math.abs(frame - lastFrame) > 0.5) {
          safeSeek(currentTimeSec);
        }
      }

      lastFrame = frame;
    };

    // Hydrate from current store state on mount in case audioUrl is already loaded
    syncState(useSceneStore.getState());
    const unsub = useSceneStore.subscribe(syncState);

    return () => {
      unsub();
      unsubUi();
      audio.removeEventListener('error', handleAudioError);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.pause();
      audio.removeAttribute('src');
      audioRef.current = null;
      registerAudioAnalyser(null);
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
    };
  }, []);

  return null;
}
