import { idbDelete, idbGet, idbPut } from './assetDb';
import { markSaveError } from './saveStatus';

const PREFIX = 'local-media:';
const mediaIds = new Map<string, string>();
export const isStoredMedia = (url: string) => mediaIds.has(url);
export function deleteStoredMediaByUrl(url: string): void {
  const id = mediaIds.get(url);
  if (!id) return;
  mediaIds.delete(url);
  void idbDelete(id).catch(() => {});
}
export const newMediaId = () => `media-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;

/** Store bytes before exposing a replacement URL to the editor. */
export async function storeMedia(file: Blob): Promise<string | null> {
  try {
    const id = newMediaId();
    await idbPut(id, file);
    const url = URL.createObjectURL(file);
    mediaIds.set(url, id);
    return url;
  } catch {
    markSaveError('Could not store the uploaded file. Check available browser storage and try again.', false);
    return null;
  }
}

/** Replace registered object URLs with durable references in a document snapshot. */
export function serializeMedia<T>(value: T): T {
  return mapStrings(value, (s) => mediaIds.has(s) ? `${PREFIX}${mediaIds.get(s)}` : s);
}

function mapStrings<T>(value: T, map: (s: string) => string): T {
  if (typeof value === 'string') return map(value) as T;
  if (Array.isArray(value)) {
    const next = value.map((v) => mapStrings(v, map));
    return (next.every((v, i) => v === value[i]) ? value : next) as T;
  }
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    let changed = false;
    const next = Object.fromEntries(Object.entries(value).map(([k, v]) => {
      const n = mapStrings(v, map);
      if (n !== v) changed = true;
      return [k, n];
    }));
    return (changed ? next : value) as T;
  }
  return value;
}

/** Resolve only references still present when the asynchronous reads finish. */
export async function resolveMedia<T>(snapshot: T): Promise<(current: T) => T> {
  const refs = new Set<string>();
  mapStrings(snapshot, (s) => { if (s.startsWith(PREFIX)) refs.add(s); return s; });
  const urls = new Map<string, string>();
  await Promise.all([...refs].map(async (ref) => {
    try {
      const blob = await idbGet(ref.slice(PREFIX.length));
      if (!blob) throw new Error('Missing media');
      const url = URL.createObjectURL(blob);
      mediaIds.set(url, ref.slice(PREFIX.length));
      urls.set(ref, url);
    } catch {
      markSaveError('An uploaded file could not be restored from browser storage.', false);
    }
  }));
  return (current) => {
    const used = new Set<string>();
    const next = mapStrings(current, (s) => {
      const url = urls.get(s);
      if (url) { used.add(s); return url; }
      return s;
    });
    for (const [ref, url] of urls) {
      if (!used.has(ref)) {
        mediaIds.delete(url);
        try { URL.revokeObjectURL(url); } catch {}
      }
    }
    return next;
  };
}
