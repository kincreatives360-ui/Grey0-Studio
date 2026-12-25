import type { Grey0Node } from '../ir/types';
import { GREY0_VOLUMETRIC_KINDS, type Grey0VolumetricKind } from './volumetricHolo';

export interface Grey0VolumetricPresetMapping {
  materialId: Grey0VolumetricKind;
  entity: string;
  nodeKind: Grey0Node['kind'];
  solver?: 'paper-pbd' | 'cloth' | 'flag-wave';
  parameters: Record<string, number | string | boolean | number[]>;
  diagnostics: string[];
}

export function parseGrey0VolumetricPreset(raw: unknown): Grey0VolumetricPresetMapping {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid Grey0 volumetric preset: expected JSON object.');
  }
  const obj = raw as Record<string, unknown>;
  const entity = String(obj.entity ?? 'card');
  const matRaw = String(obj.material ?? 'prism').toLowerCase();
  const candidateId = `grey0-volumetric-${matRaw}` as Grey0VolumetricKind;
  const materialId: Grey0VolumetricKind = (GREY0_VOLUMETRIC_KINDS as readonly string[]).includes(candidateId)
    ? candidateId
    : 'grey0-volumetric-prism';

  const values = (obj.values && typeof obj.values === 'object' ? obj.values : {}) as Record<string, unknown>;
  const diagnostics: string[] = [];
  if (candidateId !== materialId) {
    diagnostics.push(`Unsupported volumetric mode "${matRaw}", falling back to ${materialId}.`);
  }

  let nodeKind: Grey0Node['kind'] = 'card';
  let solver: 'paper-pbd' | 'cloth' | 'flag-wave' | undefined;
  if (entity === 'flag') {
    nodeKind = 'deformable-sheet';
    solver = 'flag-wave';
  } else if (entity === 'cloth') {
    nodeKind = 'deformable-sheet';
    solver = 'cloth';
  } else if (entity === 'object') {
    nodeKind = 'mesh';
  }

  if (values['scene.wall']) {
    diagnostics.push('Preset sticker wall layout mapped to Grey0 sticker layer bounds.');
  }

  const parameters: Record<string, number | string | boolean | number[]> = {
    bumpStrength: Number(values['bump.strength'] ?? 0.35),
    bumpTiling: Number(values['bump.tiling'] ?? 2.5),
    embossPitch: Number(values['card.embossPitch'] ?? 0.25),
    embossDepth: Number(values['emboss.depth'] ?? (entity === 'image' ? 0.55 : 0.35)),
    prismPitch: Number(values['prism.pitch'] ?? 1200),
    windSpeed: Number(values['object.flagWind'] ?? 20) * 0.16,
    flutter: Number(values['object.flagFlutter'] ?? 0.5) * 0.1,
    seed: Number(values['object.flagSeed'] ?? values['prism.seed'] ?? 1),
  };

  if (entity === 'stickers') {
    parameters.stickerBounds = [0.18, 0.18, 0.64, 0.64];
  }

  return { materialId, entity, nodeKind, solver, parameters, diagnostics };
}

export async function loadGrey0VolumetricPreset(url: string): Promise<Grey0VolumetricPresetMapping> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to fetch Grey0 volumetric preset (${response.status}): ${url}`);
  return parseGrey0VolumetricPreset(await response.json());
}
