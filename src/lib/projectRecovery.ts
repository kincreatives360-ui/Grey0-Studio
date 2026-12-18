import { idbDelete, idbGet, idbPut } from './assetDb';
import type { ProjectDocument } from './projectDocuments';
import { newMediaId } from './persistedMedia';

const PREFIX = 'motion-recovery-v1:';
export interface RecoveryEntry { id: string; createdAt: number }
export function listRecovery(projectId: string): RecoveryEntry[] {
  try { return JSON.parse(localStorage.getItem(PREFIX + projectId) ?? '[]') as RecoveryEntry[]; }
  catch { return []; }
}
export async function saveRecovery(projectId: string, document: ProjectDocument): Promise<void> {
  const id = 'recovery:' + newMediaId();
  await idbPut(id, new Blob([JSON.stringify(document)], { type: 'application/json' }));
  const entries = [{ id, createdAt: Date.now() }, ...listRecovery(projectId)];
  try { localStorage.setItem(PREFIX + projectId, JSON.stringify(entries.slice(0, 5))); }
  catch (error) { await idbDelete(id).catch(() => {}); throw error; }
  await Promise.all(entries.slice(5).map((entry) => idbDelete(entry.id).catch(() => {})));
}
export async function readRecovery(entry: RecoveryEntry): Promise<ProjectDocument> {
  const blob = await idbGet(entry.id);
  if (!blob) throw new Error('Recovery snapshot is unavailable.');
  return JSON.parse(await blob.text()) as ProjectDocument;
}
