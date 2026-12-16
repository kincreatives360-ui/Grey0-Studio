import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { SCENE_SOURCES, TEMPLATE_MANIFEST } from '../src/lib/exportSources';

const ROOT = process.cwd();
const LIB_DIR = path.join(ROOT, 'src/lib');
const TEMPLATES_DIR = path.join(ROOT, 'src/templates');

const CORE_LIB_FILES = [
  'types.ts',
  'easing.ts',
  'motion.ts',
  'cardPath.ts',
  'boardPose.ts',
  'boardCompose.ts',
  'sceneEngine.ts',
];

function collectTemplateFiles(dir: string, prefix = ''): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (entry.name === 'align') continue; // unreferenced legacy catalog
      const subPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
      results.push(...collectTemplateFiles(path.join(dir, entry.name), subPrefix));
    } else if (entry.isFile() && entry.name.endsWith('.ts') && (prefix !== '' || entry.name !== 'index.ts')) {
      results.push(prefix ? `${prefix}/${entry.name}` : entry.name);
    }
  }
  return results;
}

export async function checkExportSources(): Promise<{ passed: boolean; errors: string[] }> {
  const errors: string[] = [];

  console.log('------------------------------------------------------------');
  console.log('🔍 CHECKING EXPORT SOURCES SYNC (exportSources.ts)');
  console.log('------------------------------------------------------------\n');

  // 1. Check all expected files exist in SCENE_SOURCES
  const templateFiles = collectTemplateFiles(TEMPLATES_DIR).sort();

  const allExpectedFiles = [...CORE_LIB_FILES, ...templateFiles];

  for (const f of allExpectedFiles) {
    if (!(f in SCENE_SOURCES)) {
      errors.push(`Missing file in SCENE_SOURCES: ${f}`);
    }
  }

  for (const f of Object.keys(SCENE_SOURCES)) {
    if (!allExpectedFiles.includes(f)) {
      errors.push(`Unexpected file in SCENE_SOURCES: ${f}`);
    }
  }

  // 2. Diff each source string against live disk file
  for (const f of allExpectedFiles) {
    const isLib = CORE_LIB_FILES.includes(f);
    const diskPath = path.join(isLib ? LIB_DIR : TEMPLATES_DIR, f);

    if (!fs.existsSync(diskPath)) {
      errors.push(`File does not exist on disk: ${diskPath}`);
      continue;
    }

    const diskContent = fs.readFileSync(diskPath, 'utf-8');
    const snapshotContent = SCENE_SOURCES[f];

    if (snapshotContent === undefined) {
      continue; // already flagged in step 1
    }

    if (diskContent !== snapshotContent) {
      // Find the first mismatched line
      const diskLines = diskContent.split('\n');
      const snapLines = snapshotContent.split('\n');
      let diffLine = -1;
      const maxLen = Math.max(diskLines.length, snapLines.length);

      for (let i = 0; i < maxLen; i++) {
        if (diskLines[i] !== snapLines[i]) {
          diffLine = i + 1;
          break;
        }
      }

      errors.push(
        `Source mismatch in "${f}": line ${diffLine} differs (disk: ${diskLines.length} lines, snapshot: ${snapLines.length} lines)`
      );
    }
  }

  // 3. Check TEMPLATE_MANIFEST entries
  for (const f of templateFiles) {
    const diskPath = path.join(TEMPLATES_DIR, f);
    const mod = await import(pathToFileURL(diskPath).href);

    const idsInMod: string[] = [];
    for (const val of Object.values(mod)) {
      if (val && typeof val === 'object') {
        if ('meta' in val && typeof (val as any).meta?.id === 'string') {
          idsInMod.push((val as any).meta.id);
        } else if (Array.isArray(val) && val.length > 0 && val[0]?.meta?.id) {
          for (const item of val) {
            if (item?.meta?.id) idsInMod.push(item.meta.id);
          }
        }
      }
    }

    if (idsInMod.length > 0) {
      const manifestEntry = TEMPLATE_MANIFEST[f];
      if (!manifestEntry) {
        errors.push(`Missing TEMPLATE_MANIFEST entry for: ${f}`);
      } else {
        const manifestIds = manifestEntry.ids;
        for (const id of idsInMod) {
          if (!manifestIds.includes(id)) {
            errors.push(`TEMPLATE_MANIFEST["${f}"] is missing template ID "${id}"`);
          }
        }
      }
    }
  }

  if (errors.length > 0) {
    console.error(`❌ EXPORT SOURCES STALE: ${errors.length} issue(s) detected:`);
    errors.forEach((err) => console.error(`  - ${err}`));
    console.error('\nRun "npx tsx scripts/genExportSources.ts" to re-sync exportSources.ts.\n');
    return { passed: false, errors };
  }

  console.log('✅ ALL EXPORT SOURCES IN SYNC: 100% match with live files.');
  return { passed: true, errors: [] };
}

// Direct CLI execution
if (import.meta.url.endsWith(process.argv[1]) || process.argv[1]?.includes('check-export-sources')) {
  checkExportSources().then((result) => {
    if (!result.passed) {
      process.exit(1);
    }
    process.exit(0);
  }).catch((err) => {
    console.error('Fatal error during check-export-sources:', err);
    process.exit(1);
  });
}
