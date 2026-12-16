export interface VideoProxyEntry {
  sourceUrl: string;
  proxyUrl: string;
  width: number;
  height: number;
  isProxied: boolean;
  createdAt: number;
}

const proxyCache = new Map<string, VideoProxyEntry>();
const pendingProxies = new Map<string, Promise<VideoProxyEntry>>();

/** Thresholds above which a video asset benefits from a lightweight 540p proxy. */
export const PROXY_MAX_EDGE = 540;
export const PROXY_SIZE_THRESHOLD_BYTES = 12 * 1024 * 1024; // 12 MB
export const PROXY_DIM_THRESHOLD_PX = 1080;

export function shouldGenerateVideoProxy(meta: {
  width?: number;
  height?: number;
  fileSizeBytes?: number;
}): boolean {
  if ((meta.fileSizeBytes ?? 0) >= PROXY_SIZE_THRESHOLD_BYTES) return true;
  if (Math.max(meta.width ?? 0, meta.height ?? 0) > PROXY_DIM_THRESHOLD_PX) return true;
  return false;
}

export function computeProxyDimensions(
  srcWidth: number,
  srcHeight: number,
  maxEdge = PROXY_MAX_EDGE,
): { width: number; height: number } {
  const w = Math.max(2, srcWidth);
  const h = Math.max(2, srcHeight);
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  // Even dimensions for codec compatibility
  return {
    width: Math.max(2, Math.round((w * scale) / 2) * 2),
    height: Math.max(2, Math.round((h * scale) / 2) * 2),
  };
}

export function getCachedVideoProxy(sourceUrl: string): VideoProxyEntry | undefined {
  return proxyCache.get(sourceUrl);
}

/**
 * Generates a lightweight 540p WebM preview proxy for large local video files
 * using an offscreen canvas + MediaRecorder. Falls back cleanly to sourceUrl
 * when MediaRecorder or canvas capture is unavailable.
 */
export async function ensureVideoProxy(
  sourceUrl: string,
  meta?: { width?: number; height?: number; fileSizeBytes?: number },
): Promise<VideoProxyEntry> {
  const existing = proxyCache.get(sourceUrl);
  if (existing) return existing;
  const inflight = pendingProxies.get(sourceUrl);
  if (inflight) return inflight;

  const fallback: VideoProxyEntry = {
    sourceUrl,
    proxyUrl: sourceUrl,
    width: meta?.width ?? 0,
    height: meta?.height ?? 0,
    isProxied: false,
    createdAt: Date.now(),
  };

  if (
    typeof document === 'undefined' ||
    typeof MediaRecorder === 'undefined' ||
    (meta && !shouldGenerateVideoProxy(meta))
  ) {
    proxyCache.set(sourceUrl, fallback);
    return fallback;
  }

  const job = (async (): Promise<VideoProxyEntry> => {
    let video: HTMLVideoElement | null = null;
    let stream: MediaStream | null = null;
    let recorder: MediaRecorder | null = null;
    let rafId = 0;
    try {
      video = document.createElement('video');
      video.src = sourceUrl;
      video.muted = true;
      video.playsInline = true;
      video.crossOrigin = 'anonymous';

      await new Promise<void>((resolve, reject) => {
        video!.onloadedmetadata = () => resolve();
        video!.onerror = () => reject(new Error('Video metadata failed'));
      });

      const dims = computeProxyDimensions(video.videoWidth || 1280, video.videoHeight || 720);
      if (!shouldGenerateVideoProxy({ width: video.videoWidth, height: video.videoHeight, fileSizeBytes: meta?.fileSizeBytes })) {
        const direct: VideoProxyEntry = {
          ...fallback,
          width: video.videoWidth,
          height: video.videoHeight,
        };
        proxyCache.set(sourceUrl, direct);
        return direct;
      }

      const canvas = document.createElement('canvas');
      canvas.width = dims.width;
      canvas.height = dims.height;
      const ctx = canvas.getContext('2d');
      if (!ctx || typeof canvas.captureStream !== 'function') {
        proxyCache.set(sourceUrl, fallback);
        return fallback;
      }

      const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
        ? 'video/webm;codecs=vp8'
        : MediaRecorder.isTypeSupported('video/webm')
          ? 'video/webm'
          : '';
      if (!mime) {
        proxyCache.set(sourceUrl, fallback);
        return fallback;
      }

      stream = canvas.captureStream(24);
      recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 1_200_000 });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const done = new Promise<Blob>((resolve, reject) => {
        recorder!.onstop = () => resolve(new Blob(chunks, { type: mime }));
        recorder!.onerror = () => reject(new Error('MediaRecorder error'));
      });

      const maxPreviewSec = Math.min(video.duration || 6, 12);
      const maxWallMs = Math.max(4000, (maxPreviewSec + 5) * 1000);
      const startWall = performance.now();
      recorder.start();
      await video.play();

      await new Promise<void>((resolve) => {
        const finish = () => {
          if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
          try { video?.pause(); } catch {}
          if (recorder && recorder.state !== 'inactive') {
            try { recorder.stop(); } catch {}
          }
          resolve();
        };
        const draw = () => {
          if (
            !video ||
            video.ended ||
            video.error ||
            video.paused ||
            video.currentTime >= maxPreviewSec ||
            performance.now() - startWall > maxWallMs
          ) {
            finish();
            return;
          }
          ctx.drawImage(video, 0, 0, dims.width, dims.height);
          rafId = requestAnimationFrame(draw);
        };
        rafId = requestAnimationFrame(draw);
      });

      const blob = await done;
      const proxyUrl = URL.createObjectURL(blob);
      const entry: VideoProxyEntry = {
        sourceUrl,
        proxyUrl,
        width: dims.width,
        height: dims.height,
        isProxied: true,
        createdAt: Date.now(),
      };
      proxyCache.set(sourceUrl, entry);
      return entry;
    } catch {
      proxyCache.set(sourceUrl, fallback);
      return fallback;
    } finally {
      if (rafId) cancelAnimationFrame(rafId);
      if (recorder && recorder.state !== 'inactive') {
        try { recorder.stop(); } catch {}
      }
      if (stream) {
        stream.getTracks().forEach((t) => { try { t.stop(); } catch {} });
      }
      if (video) {
        try { video.pause(); video.removeAttribute('src'); video.load(); } catch {}
      }
      pendingProxies.delete(sourceUrl);
    }
  })();

  pendingProxies.set(sourceUrl, job);
  return job;
}

export function clearVideoProxies(): void {
  for (const entry of proxyCache.values()) {
    if (entry.isProxied && entry.proxyUrl.startsWith('blob:')) {
      try { URL.revokeObjectURL(entry.proxyUrl); } catch { /* noop */ }
    }
  }
  proxyCache.clear();
}
