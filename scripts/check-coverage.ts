import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { controlCoverage, sharedCoverage } from '../tests/coverage/checklist';

const entries = [
  ...Object.values(controlCoverage).map(({ source, tests }) => ({ source: `src/components/controls/${source}.tsx`, tests })),
  ...sharedCoverage,
];
for (const entry of entries) {
  assert.ok(existsSync(entry.source), `Missing component ${entry.source}`);
  assert.ok(entry.tests.length > 0, `No tests listed for ${entry.source}`);
  for (const test of entry.tests) assert.ok(existsSync(test), `Missing test ${test}`);
}
const mapped = new Set(entries.map((entry) => entry.source));
for (const name of readdirSync('src/components/controls').filter((name) => name.endsWith('.tsx'))) {
  const source = `src/components/controls/${name}`;
  assert.ok(mapped.has(source), `Add ${source} to the coverage checklist`);
}
console.log(`Coverage checklist references ${entries.length} components and primitives.`);
