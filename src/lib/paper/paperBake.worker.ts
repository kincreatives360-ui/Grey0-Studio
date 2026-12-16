import { buildSheet } from './sheetBuilder';
import { bakePaperLayout } from './pbdSolver';
import type { PaperBakeLayout, PaperBakeRequest, PaperBakeResult } from './types';

type WorkerMessage = PaperBakeRequest | { type: 'abort'; key: string };

const abortedKeys = new Set<string>();

self.onmessage = (event: MessageEvent<WorkerMessage>) => {
  const msg = event.data;
  if ('type' in msg && msg.type === 'abort') {
    abortedKeys.add(msg.key);
    return;
  }

  const { key, sheetAspect, density, sharpness, variants } = msg as PaperBakeRequest;
  abortedKeys.delete(key);
  const count = Math.max(1, Math.min(6, Math.round(variants)));
  const baseSheet = buildSheet(sheetAspect, 60, density, 1);
  const layouts: PaperBakeLayout[] = [];
  const transfer: ArrayBuffer[] = [
    baseSheet.rest.buffer as ArrayBuffer,
    baseSheet.uvs.buffer as ArrayBuffer,
    baseSheet.indices.buffer as ArrayBuffer,
  ];

  for (let v = 0; v < count; v++) {
    if (abortedKeys.has(key)) {
      abortedKeys.delete(key);
      return;
    }
    const sheet = v === 0 ? baseSheet : buildSheet(sheetAspect, 60, density, v + 1);
    const layout = bakePaperLayout(sheet, sharpness);
    layouts.push(layout);
    transfer.push(layout.frames.buffer as ArrayBuffer, layout.creased.buffer as ArrayBuffer);
  }

  if (abortedKeys.has(key)) {
    abortedKeys.delete(key);
    return;
  }

  const result: PaperBakeResult = {
    key,
    vertexCount: baseSheet.vertexCount,
    triCount: baseSheet.triCount,
    sheetAspect: baseSheet.sheetAspect,
    rest: baseSheet.rest,
    uvs: baseSheet.uvs,
    indices: baseSheet.indices,
    layouts,
  };

  (self as unknown as Worker).postMessage(result, transfer);
};
