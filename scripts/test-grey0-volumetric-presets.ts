import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseGrey0VolumetricPreset } from '../src/engine/materials/volumetricPresets';

const DIR = join(process.cwd(), 'public', 'presets', 'materials');
assert.ok(existsSync(join(DIR, 'LICENSE')), 'LICENSE file must be preserved.');

const files = readdirSync(DIR).filter((f) => f.endsWith('.json') && f !== 'manifest.json');
assert.ok(files.length >= 30, 'Expected all volumetric preset JSON files.');

for (const file of files) {
  const raw = JSON.parse(readFileSync(join(DIR, file), 'utf8'));
  const mapped = parseGrey0VolumetricPreset(raw);
  assert.ok(mapped.materialId.startsWith('grey0-volumetric-'), `${file} must map to a Grey0 volumetric material.`);
  assert.ok(Number.isFinite(Number(mapped.parameters.bumpStrength)));
}

console.log(`Milestone 5B volumetric preset check passed for ${files.length} presets (LICENSE preserved).`);
