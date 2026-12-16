import { clamp } from '@/lib/motion';
import { buildSheet } from './sheetBuilder';
import { bakePaperLayout } from './pbdSolver';
import type { PaperBakeLayout, PaperBakeRequest, PaperBakeResult } from './types';

const DEFAULT_MAX_CACHE_ENTRIES = 12;
const WORKER_TIMEOUT_MS = 15_000;

let maxCacheEntries = DEFAULT_MAX_CACHE_ENTRIES;
const lruCache = new Map<string, PaperBakeResult>();
const pendingKeys = new Set<string>();
const pendingRequests = new Map<string, PaperBakeRequest>();
const pendingTimers = new Map<string, ReturnType<typeof setTimeout>>();
const abortCleanups = new Map<string, () => void>();
const listeners = new Set<() => void>();
let worker: Worker | null = null;
let workerFailed = false;

export function setMaxPaperBakeCacheEntries(limit: number): void {
  maxCacheEntries = Math.max(2, Math.min(64, Math.round(limit)));
  while (lruCache.size > maxCacheEntries) {
    const oldest = lruCache.keys().next().value;
    if (oldest !== undefined) lruCache.delete(oldest);
    else break;
  }
}

function clearPendingKey(key: string): void {
  pendingKeys.delete(key);
  pendingRequests.delete(key);
  const timer = pendingTimers.get(key);
  if (timer !== undefined) {
    clearTimeout(timer);
    pendingTimers.delete(key);
  }
  const cleanup = abortCleanups.get(key);
  if (cleanup) {
    cleanup();
    abortCleanups.delete(key);
  }
}

function clearAllPending(): void {
  for (const timer of pendingTimers.values()) clearTimeout(timer);
  pendingTimers.clear();
  for (const cleanup of abortCleanups.values()) cleanup();
  abortCleanups.clear();
  pendingKeys.clear();
  pendingRequests.clear();
}

export function paperBakeKey(sheetAspect: number, density: number, sharpness: number, variants: number): string {
  const a = Math.round(clamp(sheetAspect, 0.35, 3.0) * 100) / 100;
  const d = Math.round(clamp(density, 3, 20));
  const s = Math.round(clamp(sharpness, 0, 1) * 20) / 20;
  const v = Math.round(clamp(variants, 1, 6));
  return `${a.toFixed(2)}|${d}|${s.toFixed(2)}|${v}`;
}

function storeResult(res: PaperBakeResult): void {
  if (lruCache.has(res.key)) lruCache.delete(res.key);
  lruCache.set(res.key, res);
  while (lruCache.size > maxCacheEntries) {
    const oldest = lruCache.keys().next().value;
    if (oldest !== undefined) lruCache.delete(oldest);
    else break;
  }
}

function getWorker(): Worker | null {
  if (workerFailed || typeof window === 'undefined' || typeof Worker === 'undefined') return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./paperBake.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<PaperBakeResult>) => {
      const res = event.data;
      clearPendingKey(res.key);
      storeResult(res);
      listeners.forEach((fn) => fn());
    };
    worker.onmessageerror = () => {
      clearAllPending();
    };
    worker.onerror = () => {
      workerFailed = true;
      worker?.terminate();
      worker = null;
      clearAllPending();
    };
    return worker;
  } catch {
    workerFailed = true;
    return null;
  }
}

export function cancelPaperBake(key: string): void {
  if (!pendingKeys.has(key)) return;
  clearPendingKey(key);
  worker?.postMessage({ type: 'abort', key });
}

/** Synchronous bake (used as fallback when Web Workers are unavailable). */
export function bakePaperSync(req: PaperBakeRequest): PaperBakeResult {
  const count = Math.max(1, Math.min(6, Math.round(req.variants)));
  const baseSheet = buildSheet(req.sheetAspect, 60, req.density, 1);
  const layouts: PaperBakeLayout[] = [];
  for (let v = 0; v < count; v++) {
    const sheet = v === 0 ? baseSheet : buildSheet(req.sheetAspect, 60, req.density, v + 1);
    layouts.push(bakePaperLayout(sheet, req.sharpness));
  }
  const result: PaperBakeResult = {
    key: req.key,
    vertexCount: baseSheet.vertexCount,
    triCount: baseSheet.triCount,
    sheetAspect: baseSheet.sheetAspect,
    rest: baseSheet.rest,
    uvs: baseSheet.uvs,
    indices: baseSheet.indices,
    layouts,
  };
  storeResult(result);
  return result;
}

export function peekPaperBake(key: string): PaperBakeResult | undefined {
  const hit = lruCache.get(key);
  if (hit) {
    lruCache.delete(key);
    lruCache.set(key, hit);
  }
  return hit;
}

export function requestPaperBake(
  sheetAspect: number,
  density: number,
  sharpness: number,
  variants: number,
  onReady?: () => void,
  signal?: AbortSignal,
): PaperBakeResult | undefined {
  if (signal?.aborted) return undefined;
  const key = paperBakeKey(sheetAspect, density, sharpness, variants);
  const cached = peekPaperBake(key);
  if (cached) return cached;

  if (onReady) listeners.add(onReady);
  if (pendingKeys.has(key)) return undefined;

  const req: PaperBakeRequest = { key, sheetAspect, density, sharpness, variants };
  const w = getWorker();
  if (w) {
    pendingKeys.add(key);
    pendingRequests.set(key, req);
    const armTimer = (targetKey: string) => {
      const timer = setTimeout(() => {
        if (!pendingKeys.has(targetKey)) return;
        // Timed-out key is dropped; restart worker and re-dispatch any other queued requests
        clearPendingKey(targetKey);
        const remaining = Array.from(pendingRequests.values());
        worker?.terminate();
        worker = null;
        if (remaining.length > 0) {
          const fresh = getWorker();
          if (fresh) {
            for (const r of remaining) {
              const oldTimer = pendingTimers.get(r.key);
              if (oldTimer !== undefined) clearTimeout(oldTimer);
              pendingTimers.set(r.key, armTimer(r.key));
              fresh.postMessage(r);
            }
          } else {
            clearAllPending();
          }
        }
      }, WORKER_TIMEOUT_MS);
      return timer;
    };
    pendingTimers.set(key, armTimer(key));

    if (signal) {
      const onAbort = () => cancelPaperBake(key);
      signal.addEventListener('abort', onAbort, { once: true });
      abortCleanups.set(key, () => signal.removeEventListener('abort', onAbort));
    }
    w.postMessage(req);
    return undefined;
  }

  return bakePaperSync(req);
}

export function unsubscribePaperBake(onReady: () => void): void {
  listeners.delete(onReady);
}
