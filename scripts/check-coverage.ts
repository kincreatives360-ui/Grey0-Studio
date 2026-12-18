import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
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
function componentFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((item) => {
    const path = `${directory}/${item.name}`;
    return item.isDirectory() ? componentFiles(path) : item.name.endsWith('.tsx') ? [path] : [];
  });
}
const files = componentFiles('src/components').sort();
const testsBySource = new Map(entries.map((entry) => [entry.source, entry.tests]));
const lines = [
  '# Component coverage checklist', '',
  'Checked entries have representative automated checks listed in `checklist.ts`. Unchecked entries need a dedicated coverage mapping and review.', '',
  'Regenerate with `npm run check:coverage -- --write` after updating the mapping.', '',
  ...files.map((file) => {
    const tests = testsBySource.get(file);
    return tests ? `- [x] \`${file}\` — ${tests.map((test) => `\`${test}\``).join(', ')}` : `- [ ] \`${file}\` — coverage mapping needed`;
  }), '',
];
const report = lines.join('\n');
const reportPath = 'tests/coverage/COMPONENTS.md';
if (process.argv.includes('--write')) writeFileSync(reportPath, report);
else assert.equal(readFileSync(reportPath, 'utf8').replace(/\r\n/g, '\n'), report, 'Component checklist is stale. Regenerate with npm run check:coverage -- --write');
console.log(`Coverage checklist maps ${entries.length} of ${files.length} components and primitives.`);
