import { useEffect, useRef } from 'react';
import { useSceneStore } from '@/store/useSceneStore';
import { useUIStore } from '@/store/useUIStore';

/**
 * Synchronizes an HTML Audio element with the scene store timeline playback and scrubbing.
 * Handles play/pause, looping, frame scrub seek, volume, and clean teardown.
 */
export default function AudioSyncManager() {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'auto';
    audioRef.current = audio;

    let lastPlaying = false;
    let lastUrl: string | null = null;
    let lastFrame = 0;

    const handleAudioError = () => {
      if (useSceneStore.getState().playing) {
        useSceneStore.getState().setPlaying(false);
      }
    };
    audio.addEventListener('error', handleAudioError);

    const unsubUi = useUIStore.subscribe((ui) => {
      audio.volume = ui.audioVolume;
      audio.muted = ui.audioMuted;
    });
    audio.volume = useUIStore.getState().audioVolume;
    audio.muted = useUIStore.getState().audioMuted;

    const unsub = useSceneStore.subscribe((state) => {
      const { audioUrl, playing, frame, fps, duration } = state;
      let urlChanged = false;

      // Handle audio URL change
      if (audioUrl !== lastUrl) {
        lastUrl = audioUrl;
        urlChanged = true;
        if (audioUrl) {
          audio.src = audioUrl;
          audio.load();
        } else {
          audio.pause();
          audio.removeAttribute('src');
          audio.load();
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
          audio.currentTime = currentTimeSec;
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
        // Loop wrap or drift correction
        if (Math.abs(audio.currentTime - currentTimeSec) > 0.25) {
          audio.currentTime = currentTimeSec;
        }
      } else {
        // Paused: sync audio playhead if user scrubs the timeline
        if (Math.abs(frame - lastFrame) > 0.5) {
          audio.currentTime = currentTimeSec;
        }
      }

      lastFrame = frame;
    });

    return () => {
      unsub();
      unsubUi();
      audio.removeEventListener('error', handleAudioError);
      audio.pause();
      audio.removeAttribute('src');
      audioRef.current = null;
    };
  }, []);

  return null;
}
