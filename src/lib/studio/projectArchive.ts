import { listCustomMaterials, saveCustomMaterial, type CustomMaterialPreset } from '@/lib/materials';
import { listStudioMacros, saveStudioMacro, type StudioMacro } from './macroLibrary';
import { createStudioComposition, createStudioShot } from './defaults';
import type { StudioComposition, StudioShot } from './types';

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

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    parsed.format !== 'grey0-studio-archive' ||
    !parsed.composition ||
    typeof parsed.composition !== 'object' ||
    Array.isArray(parsed.composition)
  ) {
    throw new Error('Unsupported file: expected a .grey0 Studio project archive.');
  }

  const base = createStudioComposition();
  const rawComp = parsed.composition as Record<string, unknown>;
  const rawShots = Array.isArray(rawComp.shots) ? rawComp.shots : [];
  const validShots: StudioShot[] = rawShots
    .filter((s): s is Record<string, unknown> => Boolean(s) && typeof s === 'object' && !Array.isArray(s))
    .map((s, idx) => {
      const defShot = createStudioShot(typeof s.name === 'string' && s.name ? s.name : `Shot ${idx + 1}`);
      const dur = Number(s.durationSec);
      return {
        ...defShot,
        ...(s as Partial<StudioShot>),
        id: typeof s.id === 'string' && s.id ? s.id : defShot.id,
        durationSec: Number.isFinite(dur) && dur > 0 ? Math.min(600, dur) : defShot.durationSec,
        layers: Array.isArray(s.layers) ? (s.layers as StudioShot['layers']).filter((l) => Boolean(l) && typeof l === 'object') : defShot.layers,
      };
    });

  const rawFps = Number(rawComp.fps);
  const rawW = Number(rawComp.width);
  const rawH = Number(rawComp.height);
  const comp: StudioComposition = {
    ...base,
    ...(rawComp as Partial<StudioComposition>),
    fps: Number.isFinite(rawFps) && rawFps > 0 ? Math.max(1, Math.min(120, Math.round(rawFps))) : base.fps,
    width: Number.isFinite(rawW) && rawW >= 16 ? Math.min(8192, Math.round(rawW)) : base.width,
    height: Number.isFinite(rawH) && rawH >= 16 ? Math.min(8192, Math.round(rawH)) : base.height,
    shots: validShots.length > 0 ? validShots : base.shots,
    morphs: Array.isArray(rawComp.morphs) ? (rawComp.morphs as StudioComposition['morphs']) : [],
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
 * Restores custom materials and macros embedded inside an imported .grey0 archive into localStorage.
 */
export function hydrateArchiveExtras(archive: Grey0ProjectArchive): void {
  for (const mat of archive.customMaterials) {
    if (mat && typeof mat.name === 'string' && typeof mat.tint === 'string') {
      saveCustomMaterial(mat);
    }
  }
  for (const macro of archive.macros) {
    if (macro && typeof macro.name === 'string' && macro.layerSnapshot && typeof macro.layerSnapshot === 'object') {
      saveStudioMacro(macro);
    }
  }
}

export function downloadGrey0Archive(
  composition: StudioComposition,
  embeddedAssets: Grey0EmbeddedAsset[] = [],
): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const json = buildGrey0ArchiveJson(composition, embeddedAssets);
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
