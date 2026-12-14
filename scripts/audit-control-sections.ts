process.stdout.on('error', (err: any) => {
  if (err.code === 'EPIPE') process.exit(0);
});

import { templateList } from '../src/templates/index';

type Section = 'Motion' | 'Depth' | 'Finish' | 'Layout';

export function guessSection(key: string): Section {
  const k = key.toLowerCase();
  // speed/direction/motion/cycles -> likely Motion
  if (
    k.includes('speed') ||
    k.includes('direction') ||
    k.includes('motion') ||
    k.includes('cycles') ||
    k.includes('cycle') ||
    k.includes('pace') ||
    k.includes('flow') ||
    k.includes('rate') ||
    k.includes('reverse') ||
    k.includes('spin') ||
    k.includes('bounce') ||
    k.includes('friction') ||
    k.includes('spring') ||
    k.includes('frequency') ||
    k.includes('interval') ||
    k.includes('pause') ||
    k.includes('travel') ||
    k.includes('easing') ||
    k.includes('drift') ||
    k.includes('loop') ||
    k.includes('hold') ||
    k.includes('delay')
  ) {
    return 'Motion';
  }
  // fade/distance/perspective/dim -> likely Depth
  if (
    k.includes('fade') ||
    k.includes('distance') ||
    k.includes('perspective') ||
    k.includes('dim') ||
    k.includes('depth') ||
    k.includes('camera') ||
    k.includes('fog') ||
    k.includes('fov') ||
    k.includes('blur') ||
    k.includes('vanish') ||
    k.includes('opacity') ||
    k.includes('zoom') ||
    k.includes('tilt') ||
    k.includes('curve')
  ) {
    return 'Depth';
  }
  // shadow/thickness/corner/stroke -> likely Finish
  if (
    k.includes('shadow') ||
    k.includes('thickness') ||
    k.includes('corner') ||
    k.includes('stroke') ||
    k.includes('radius') ||
    k.includes('border') ||
    k.includes('glare') ||
    k.includes('bevel') ||
    k.includes('shine') ||
    k.includes('sheen') ||
    k.includes('reflect') ||
    k.includes('backface') ||
    k.includes('lighting') ||
    k.includes('material') ||
    k.includes('fill') ||
    k.includes('tint')
  ) {
    return 'Finish';
  }
  // everything else -> Layout
  return 'Layout';
}

const grouped: Record<Section, string[]> = {
  Motion: [],
  Depth: [],
  Finish: [],
  Layout: [],
};

let totalControls = 0;
let missingControls = 0;
const groupStats: Record<string, { total: number; missing: number }> = {};

for (const template of templateList) {
  const g = template.meta.group || 'Other';
  if (!groupStats[g]) groupStats[g] = { total: 0, missing: 0 };

  for (const control of template.controls) {
    totalControls++;
    groupStats[g].total++;
    if (!control.section) {
      missingControls++;
      groupStats[g].missing++;
      const guess = guessSection(control.key);
      grouped[guess].push(`${template.meta.id}.${control.key}`);
    }
  }
}

console.log('=== CONTROL SECTION AUDIT REPORT ===');
console.log(`Total Controls: ${totalControls}`);
console.log(`Missing Section: ${missingControls} (${((missingControls / totalControls) * 100).toFixed(1)}%)`);
console.log(`Assigned Section: ${totalControls - missingControls} (${(((totalControls - missingControls) / totalControls) * 100).toFixed(1)}%)\n`);

const sections: Section[] = ['Motion', 'Depth', 'Finish', 'Layout'];
for (const sec of sections) {
  const items = grouped[sec];
  console.log(`\n==================================================`);
  console.log(`Likely ${sec.toUpperCase()} (${items.length} controls):`);
  console.log(`==================================================`);
  for (const item of items) {
    console.log(item);
  }
}

console.log('\n=== SUMMARY BY GROUP (RANKED BY MISSING CONTROLS) ===');
const sortedGroups = Object.entries(groupStats).sort((a, b) => b[1].missing - a[1].missing);
for (const [group, stat] of sortedGroups) {
  console.log(`  ${group.padEnd(20)}: ${stat.missing.toString().padStart(4)} missing / ${stat.total.toString().padStart(4)} total`);
}
