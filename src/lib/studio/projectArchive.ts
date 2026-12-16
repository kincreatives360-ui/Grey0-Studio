import { listCustomMaterials, saveCustomMaterial, type CustomMaterialPreset } from '@/lib/materials';
import { listStudioMacros, type StudioMacro } from './macroLibrary';
import { createStudioComposition } from './defaults';
import type { StudioComposition } from './types';

export interface Grey0EmbeddedAsset {
  id: string;
  name: string;
  mime: string;
  dataUrl: string;
}

export interface Grey0ProjectArchive {
  format: 'grey0-studio-archive';
  version: 1;
  exportedAt: string;
  composition: StudioComposition;
  macros: StudioMacro[];
  customMaterials: CustomMaterialPreset[];
  embeddedAssets: Grey0EmbeddedAsset[];
}

export function serializeGrey0Archive(
  composition: StudioComposition,
  embeddedAssets: Grey0EmbeddedAsset[] = [],
): Grey0ProjectArchive {
  return {
    format: 'grey0-studio-archive',
    version: 1,
    exportedAt: new Date().toISOString(),
    composition: JSON.parse(JSON.stringify(composition)),
    macros: listStudioMacros(),
    customMaterials: listCustomMaterials(),
    embeddedAssets,
  };
}

export function buildGrey0ArchiveJson(
  composition: StudioComposition,
  embeddedAssets: Grey0EmbeddedAsset[] = [],
): string {
  return JSON.stringify(serializeGrey0Archive(composition, embeddedAssets), null, 2);
}

export function parseGrey0Archive(rawText: string): Grey0ProjectArchive {
  let parsed: any;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Invalid .grey0 archive: file is not valid JSON.');
  }

  if (!parsed || parsed.format !== 'grey0-studio-archive' || !parsed.composition) {
    throw new Error('Unsupported file: expected a .grey0 Studio project archive.');
  }

  const base = createStudioComposition();
  const comp: StudioComposition = {
    ...base,
    ...parsed.composition,
    shots: Array.isArray(parsed.composition.shots) && parsed.composition.shots.length > 0
      ? parsed.composition.shots
      : base.shots,
    morphs: Array.isArray(parsed.composition.morphs) ? parsed.composition.morphs : [],
  };
  if (!comp.shots.some((s) => s.id === comp.activeShotId)) {
    comp.activeShotId = comp.shots[0].id;
  }

  return {
    format: 'grey0-studio-archive',
    version: 1,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    composition: comp,
    macros: Array.isArray(parsed.macros) ? parsed.macros : [],
    customMaterials: Array.isArray(parsed.customMaterials) ? parsed.customMaterials : [],
    embeddedAssets: Array.isArray(parsed.embeddedAssets) ? parsed.embeddedAssets : [],
  };
}

/**
 * Restores custom materials embedded inside an imported .grey0 archive into localStorage.
 */
export function hydrateArchiveExtras(archive: Grey0ProjectArchive): void {
  for (const mat of archive.customMaterials) {
    if (mat && mat.name) saveCustomMaterial(mat);
  }
}

export function downloadGrey0Archive(composition: StudioComposition): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const json = buildGrey0ArchiveJson(composition);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const safeName = (composition.name || 'grey0-project')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'grey0-project';
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.grey0`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
