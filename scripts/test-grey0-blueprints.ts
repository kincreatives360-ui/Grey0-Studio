import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_GREY0_BRAND_KIT } from '../src/engine/assets/BrandKit';
import {
  evaluateGrey0Blueprint,
  GREY0_BLUEPRINT_FAMILIES,
  parseGrey0Blueprint,
  type Grey0BlueprintFamily,
} from '../src/engine/generators/blueprints';
import { GREY0_TEMPLATE_REGISTRY } from '../src/engine/generators/registry';

const ROOT = join(process.cwd(), 'public', 'presets', 'templates');
const families = readdirSync(ROOT).filter((name) => statSync(join(ROOT, name)).isDirectory());

assert.deepEqual(families.sort(), [...GREY0_BLUEPRINT_FAMILIES].sort(), 'All 17 blueprint families must be present.');
assert.equal(GREY0_TEMPLATE_REGISTRY.listBlueprints().length, 17);

let totalParsed = 0;
for (const family of families as Grey0BlueprintFamily[]) {
  const dir = join(ROOT, family);
  const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
  assert.ok(files.length > 0, `Family ${family} must contain at least one JSON preset.`);

  for (const file of files) {
    const raw = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    const bp = parseGrey0Blueprint(raw);
    const frame0 = evaluateGrey0Blueprint({
      family,
      presetId: file.replace(/\.json$/, ''),
      blueprint: bp,
      timeSec: 0,
      width: 1280,
      height: 720,
      brandKit: DEFAULT_GREY0_BRAND_KIT,
    });
    const frameMid = evaluateGrey0Blueprint({
      family,
      presetId: file.replace(/\.json$/, ''),
      blueprint: bp,
      timeSec: 3.0,
      width: 1280,
      height: 720,
      brandKit: DEFAULT_GREY0_BRAND_KIT,
    });
    assert.ok(frame0.nodes.length > 0, `${family}/${file} must emit nodes at t=0.`);
    assert.ok(frameMid.nodes.length > 0, `${family}/${file} must emit nodes at t=3.`);
    for (const node of frame0.nodes) {
      assert.ok(node.transform.position.every(Number.isFinite));
      assert.ok(node.transform.rotation.every(Number.isFinite));
      assert.ok(node.transform.scale.every(Number.isFinite));
    }
    totalParsed++;
  }
}

console.log(`Milestone 4A schema & evaluator check passed for ${totalParsed} blueprints across ${families.length} families.`);
