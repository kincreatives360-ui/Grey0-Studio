import { useSceneStore } from '@/store/useSceneStore';
import { use3DStore } from '@/store/use3DStore';
import { useStudioStore } from '@/store/useStudioStore';
import { buildScenePartial, type ScenePartial } from './scenePersist';
import { buildThreeDPartial, type ThreeDPartial } from './three3dPersist';
import { captureWorkspace, type WorkspaceDocument } from './workspacePersist';
import { serializeMedia, newMediaId } from './persistedMedia';
import { idbDelete, idbGet, idbPut } from './assetDb';
import type { StudioComposition } from './studio/types';

export interface ProjectDocument {
  name: string;
  scene: ScenePartial;
  threeD: ThreeDPartial | null;
  studio: StudioComposition | null;
  workspace: WorkspaceDocument | null;
}
export function captureProjectDocument(name: string): ProjectDocument {
  return {
    name,
    scene: buildScenePartial(useSceneStore.getState()),
    threeD: buildThreeDPartial(use3DStore.getState()),
    studio: serializeMedia(useStudioStore.getState().composition),
    workspace: captureWorkspace(),
  };
}

const PREFIX = 'local-media:';
function visit(value: unknown, fn: (s: string) => string): unknown {
  if (typeof value === 'string') return fn(value);
  if (Array.isArray(value)) return value.map((v) => visit(v, fn));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, visit(v, fn)]));
  return value;
}
async function toDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return 'data:' + (blob.type || 'application/octet-stream') + ';base64,' + btoa(binary);
}
export interface ProjectBundle {
  format: 'grey0-project';
  version: 1;
  document: ProjectDocument;
  media: Record<string, string>;
}
export async function createProjectBundle(document: ProjectDocument): Promise<ProjectBundle> {
  const ids = new Set<string>();
  visit(document, (s) => { if (s.startsWith(PREFIX)) ids.add(s.slice(PREFIX.length)); return s; });
  for (const a of document.scene.assets) if (a.origin === 'upload') ids.add(a.blobId ?? a.id);
  const media: Record<string, string> = {};
  await Promise.all([...ids].map(async (id) => {
    const blob = await idbGet(id);
    if (!blob) throw new Error('An uploaded file is missing. Restore or replace it before exporting.');
    media[id] = await toDataUrl(blob);
  }));
  return { format: 'grey0-project', version: 1, document, media };
}

export async function importProjectBundle(raw: string): Promise<ProjectDocument> {
  const bundle = JSON.parse(raw) as ProjectBundle;
  if (bundle?.format !== 'grey0-project' || bundle.version !== 1 || typeof bundle.document?.name !== 'string' || !bundle.document.scene || !Array.isArray(bundle.document.scene.assets) || !bundle.media || typeof bundle.media !== 'object' || Array.isArray(bundle.media)) {
    throw new Error('Unsupported project bundle.');
  }
  const ids = new Map<string, string>();
  try {
  for (const [id, data] of Object.entries(bundle.media)) {
    if (typeof data !== 'string' || !/^data:[^,]*;base64,/.test(data)) throw new Error('Invalid embedded media.');
    const match = /^data:([^,]*);base64,(.*)$/s.exec(data)!;
    const bytes = Uint8Array.from(atob(match[2]), (c) => c.charCodeAt(0));
    const nextId = newMediaId();
    await idbPut(nextId, new Blob([bytes], { type: match[1] }));
    ids.set(id, nextId);
  }
  const visited = visit({ ...bundle.document, name: '' }, (s) => {
    if (!s.startsWith(PREFIX)) return s;
    const id = ids.get(s.slice(PREFIX.length));
    if (!id) throw new Error('A referenced file is missing from the bundle.');
    return PREFIX + id;
  }) as ProjectDocument;
  const document: ProjectDocument = { ...visited, name: bundle.document.name };
  document.scene.assets = document.scene.assets.map((a) => {
    if (a.origin !== 'upload') return a;
    const blobId = ids.get(a.blobId ?? a.id);
    if (!blobId) throw new Error('An uploaded asset is missing from the bundle.');
    return { ...a, blobId, url: '' };
  });
  return document;
  } catch (error) {
    await Promise.all([...ids.values()].map((id) => idbDelete(id).catch(() => {})));
    throw error;
  }
}

export function downloadProjectBundle(bundle: ProjectBundle): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(bundle)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = (bundle.document.name.replace(/[^a-z0-9_-]+/gi, '-') || 'project') + '.grey0';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
