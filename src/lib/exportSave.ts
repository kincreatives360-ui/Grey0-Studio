// Pure export resolution, formatting, and File System Access API saving helpers.

export interface OutputFile {
  name: string;
  url: string;
  blob?: Blob;
}

export type ExportRes = '720p' | '1080p' | '1440p' | '4k' | '8k' | 'exact';

export const RES_MAX: Record<Exclude<ExportRes, 'exact'>, number> = {
  '720p': 1280,
  '1080p': 1920,
  '1440p': 2560,
  '4k': 3840,
  '8k': 7680,
};

export const RES_LABEL: Record<Exclude<ExportRes, 'exact'>, string> = {
  '720p': '720p',
  '1080p': '1080p',
  '1440p': '1440p',
  '4k': '4K',
  '8k': '8K',
};

export function targetFor(
  res: ExportRes,
  s: { width: number; height: number; customW: number; customH: number; aspect: string },
) {
  if (res === 'exact' && s.aspect !== 'custom') res = '1080p';
  let k: number;
  let tw: number, th: number;
  if (res === 'exact') {
    k = Math.max(s.customW, s.customH) / Math.max(s.width, s.height);
    tw = s.customW;
    th = s.customH;
  } else {
    const maxDim = RES_MAX[res] ?? 1920;
    k = maxDim / Math.max(s.width, s.height);
    tw = Math.round(s.width * k);
    th = Math.round(s.height * k);
  }
  const w = Math.max(2, tw - (tw % 2));
  const h = Math.max(2, th - (th % 2));
  return { k, width: w, height: h };
}

export function formatExportTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const rest = safe - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, '0')}`;
}

async function readOutputBytes(file: OutputFile): Promise<Blob> {
  if (file.blob) return file.blob;
  const resp = await fetch(file.url);
  if (!resp.ok) throw new Error(`could not read ${file.name}`);
  return resp.blob();
}

export async function saveOutputsToDirectory(outputs: OutputFile[]): Promise<string | null> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const showDir = (window as any).showDirectoryPicker;
    if (!showDir) throw new Error('showDirectoryPicker unavailable');
    const dir = await showDir({ id: 'motion-exports', mode: 'readwrite' });
    for (const file of outputs) {
      const handle = await dir.getFileHandle(file.name, { create: true });
      const writable = await handle.createWritable();
      try {
        await writable.write(await readOutputBytes(file));
        await writable.close();
      } catch (writeErr) {
        await writable.abort?.().catch(() => {});
        throw writeErr;
      }
    }
    return dir.name as string;
  } catch (e: any) {
    if (e?.name === 'AbortError') return null;
    if (e?.name !== 'NotAllowedError' && e?.name !== 'SecurityError') throw e;
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const showSave = (window as any).showSaveFilePicker;
  if (!showSave) throw new Error('showSaveFilePicker unavailable');
  try {
    for (const file of outputs) {
      const handle = await showSave({ suggestedName: file.name });
      const writable = await handle.createWritable();
      try {
        await writable.write(await readOutputBytes(file));
        await writable.close();
      } catch (writeErr) {
        await writable.abort?.().catch(() => {});
        throw writeErr;
      }
    }
  } catch (e: any) {
    if (e?.name === 'AbortError') return null;
    throw e;
  }
  return outputs.map((o) => o.name).join(', ');
}
