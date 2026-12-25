import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, relative } from 'node:path';

const ROOT = process.cwd();
const SCAN_DIRS = ['src', 'public/presets', 'public/assets'];
const EXEMPT_FILES = new Set(['package.json', 'package-lock.json', 'bun.lock']);
const FORBIDDEN_PATTERNS: Array<{ name: string; regex: RegExp }> = [
  { name: 'aligncanvas', regex: /aligncanvas/i },
  { name: 'kin-morion', regex: /kin[-_]?morion/i },
  { name: 'holospot', regex: /\bholospot\b/i },
  { name: 'retired-align-renderer', regex: /AlignStageRenderer|HybridStageRenderer|StudioRenderer3D/ },
];

const TEXT_EXTS = new Set(['.ts', '.tsx', '.js', '.jsx', '.css', '.json', '.md', '.html']);

function isExempt(relPath: string): boolean {
  const norm = relPath.replace(/\\/g, '/');
  const base = basename(norm);
  if (EXEMPT_FILES.has(base)) return true;
  if (norm.startsWith('public/vendor/')) return true;
  if (norm === 'public/presets/materials/manifest.json') return true;
  if (/^license/i.test(base) || /^readme/i.test(base)) return true;
  return false;
}

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const violations: Array<{ file: string; rule: string }> = [];
let scanned = 0;

for (const dir of SCAN_DIRS) {
  const absDir = join(ROOT, dir);
  for (const file of walk(absDir)) {
    const rel = relative(ROOT, file);
    if (isExempt(rel)) continue;
    const ext = file.slice(file.lastIndexOf('.')).toLowerCase();
    if (!TEXT_EXTS.has(ext)) continue;
    scanned++;
    const content = readFileSync(file, 'utf8');
    for (const { name, regex } of FORBIDDEN_PATTERNS) {
      if (regex.test(content)) {
        violations.push({ file: rel.replace(/\\/g, '/'), rule: name });
      }
    }
  }
}

if (violations.length > 0) {
  console.error('❌ Grey0 naming audit failed:');
  for (const v of violations) console.error(`  - ${v.file} [${v.rule}]`);
  process.exit(1);
}

console.log(`✅ Grey0 naming audit passed (${scanned} files scanned, 0 violations; package.json, lockfiles, public/vendor/, and LICENSE files exempted).`);
