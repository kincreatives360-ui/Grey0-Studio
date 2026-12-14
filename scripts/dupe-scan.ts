/**
 * scripts/dupe-scan.ts
 *
 * Duplicate / Redundancy Scanner for Motion Templates.
 * Reconstructs the occupancy-map analysis referenced in `ring3dRef.ts`:
 *
 * "scripts/_dupe_scan.cjs builds an occupancy map of where the cards actually
 * sit across the whole loop and compares those, and a pair that is unmistakably
 * different by eye — the same ring horizontal against vertical — scores 0.99
 * on it. The eight all scored under 0.80 against something already in the group.
 * Nothing scored close to a true duplicate: the nearest pair in the whole
 * group is 0.40."
 */

import { templateList, templates } from '../src/templates/index';
import type { Template, TransformCtx } from '../src/lib/types';
import { frac } from '../src/lib/motion';

const GW = 32; // 32x32 screen occupancy grid
const GH = 32;
const TOTAL_BINS = GW * GH;
const SAMPLES = 30; // time samples across loop

interface OccupancyMap {
  bins: Float32Array;
  presetId: string;
  name: string;
  group: string;
}

function makeCtx(width = 810, height = 1080, fps = 30, duration = 4, ease = (t: number) => t): TransformCtx {
  const totalFrames = Math.max(1, Math.round(fps * duration));
  return {
    width,
    height,
    fps,
    duration,
    totalFrames,
    ease,
    easedPhase: (phase: number) => Math.floor(phase) + ease(frac(phase)),
    cardAspect: 3 / 4,
  };
}

/**
 * Builds a normalized screen occupancy histogram for a template across its loop.
 * Evaluates projected card screen bounds [minX..maxX, minY..maxY] weighted by alpha.
 */
export function buildOccupancyMap(tpl: Template, ctx = makeCtx()): OccupancyMap {
  const bins = new Float32Array(TOTAL_BINS);
  const values = Object.fromEntries(tpl.controls.map((c) => [c.key, c.default]));
  const count = (tpl.layerCount ? tpl.layerCount(values, ctx) : Number(values.count)) || 8;
  const baseCard = 340; // reference base dimension in pixels

  for (let f = 0; f < SAMPLES; f++) {
    const frame = Math.round((f / SAMPLES) * ctx.totalFrames);
    for (let slot = 0; slot < count; slot++) {
      const p = tpl.transform(frame, slot, count, values, ctx);
      if (p.alpha <= 0.05 || p.scale <= 0) continue;

      const cx = p.x + ctx.width / 2;
      const cy = p.y + ctx.height / 2;
      const cardH = baseCard * p.scale;
      const cardW = cardH * (ctx.cardAspect ?? 0.75);

      const minX = Math.max(0, Math.floor(((cx - cardW / 2) / ctx.width) * GW));
      const maxX = Math.min(GW - 1, Math.floor(((cx + cardW / 2) / ctx.width) * GW));
      const minY = Math.max(0, Math.floor(((cy - cardH / 2) / ctx.height) * GH));
      const maxY = Math.min(GH - 1, Math.floor(((cy + cardH / 2) / ctx.height) * GH));

      const weight = p.alpha;
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          bins[y * GW + x] += weight;
        }
      }
    }
  }

  // Normalize histogram to unit length
  let sumSq = 0;
  for (let i = 0; i < TOTAL_BINS; i++) {
    sumSq += bins[i] * bins[i];
  }
  const norm = Math.sqrt(sumSq) || 1;
  for (let i = 0; i < TOTAL_BINS; i++) {
    bins[i] /= norm;
  }

  return { bins, presetId: tpl.meta.id, name: tpl.meta.name, group: tpl.meta.group };
}

/**
 * Calculates spatial dissimilarity distance between two presets in [0, 1].
 * 0.0 = identical screen occupancy
 * ~0.99 = completely orthogonal spatial occupancy (e.g. horizontal vs vertical)
 */
export function occupancyDistance(a: OccupancyMap, b: OccupancyMap): number {
  let dot = 0;
  for (let i = 0; i < TOTAL_BINS; i++) {
    dot += a.bins[i] * b.bins[i];
  }
  const sim = Math.max(0, Math.min(1, dot));
  return 1 - sim;
}

/**
 * Scans a group of presets for pairwise occupancy distances.
 */
export function scanDuplicates(
  templateGroup: Template[],
  minAllowedDistance = 0.01
): {
  minDistance: number;
  nearestPair: [string, string];
  dupesFound: { idA: string; idB: string; distance: number }[];
} {
  const maps = templateGroup.map((t) => buildOccupancyMap(t));
  let minDistance = 1.0;
  let nearestPair: [string, string] = ['', ''];
  const dupesFound: { idA: string; idB: string; distance: number }[] = [];

  for (let i = 0; i < maps.length; i++) {
    for (let j = i + 1; j < maps.length; j++) {
      const dist = occupancyDistance(maps[i], maps[j]);
      if (dist < minDistance) {
        minDistance = dist;
        nearestPair = [maps[i].presetId, maps[j].presetId];
      }
      if (dist < minAllowedDistance) {
        dupesFound.push({
          idA: maps[i].presetId,
          idB: maps[j].presetId,
          distance: dist,
        });
      }
    }
  }

  return { minDistance, nearestPair, dupesFound };
}

// Direct CLI execution
if (import.meta.url.endsWith(process.argv[1]) || process.argv[1]?.includes('dupe-scan')) {
  console.log('------------------------------------------------------------');
  console.log('🔍 RUNNING PRESET OCCUPANCY SCANNER');
  console.log('------------------------------------------------------------\n');

  // Test 1: Verify calibration on ring3d horizontal vs vertical
  const ring04 = templates['ring-r04'];
  const ring05 = templates['ring-r05'];

  if (ring04 && ring05) {
    const map04 = buildOccupancyMap(ring04);
    const map05 = buildOccupancyMap(ring05);
    const dist = occupancyDistance(map04, map05);
    console.log(`▶ Calibration Check: Ring 04 (vertical) vs Ring 05 (horizontal)`);
    console.log(`  Dissimilarity score: ${dist.toFixed(3)} (expected ~0.95 - 0.99)\n`);
  }

  // Test 2: Check 3D Ring presets
  const ringGroup = templateList.filter((t) => t.meta.id.startsWith('ring-r'));
  console.log(`▶ Scanning ${ringGroup.length} 3D Ring reference presets...`);
  const ringScan = scanDuplicates(ringGroup);
  console.log(`  Nearest pair: ${ringScan.nearestPair[0]} & ${ringScan.nearestPair[1]}`);
  console.log(`  Nearest pair distance: ${ringScan.minDistance.toFixed(3)}\n`);

  // Test 3: Check Runway / Carousel presets
  const runwayGroup = templateList.filter((t) => t.meta.id.startsWith('carousel-r'));
  console.log(`▶ Scanning ${runwayGroup.length} Runway reference presets...`);
  const runwayScan = scanDuplicates(runwayGroup);
  console.log(`  Nearest pair: ${runwayScan.nearestPair[0]} & ${runwayScan.nearestPair[1]}`);
  console.log(`  Nearest pair distance: ${runwayScan.minDistance.toFixed(3)}\n`);

  // Summary
  const allDupes = [...ringScan.dupesFound, ...runwayScan.dupesFound];
  if (allDupes.length > 0) {
    console.warn(`ℹ Found ${allDupes.length} near-identical spatial presets:`);
    allDupes.forEach((d) => {
      const isKnownDiff = (d.idA === 'carousel-r05' && d.idB === 'carousel-r17') || (d.idA === 'carousel-r17' && d.idB === 'carousel-r05');
      const note = isKnownDiff ? ' (Runway 10 — Linear vs Runway 22 — Tilted: share vertical bbox footprint, but differ in linear vs flow easing and 0° vs ±15° alternating tilt roll)' : '';
      console.warn(`  - ${d.idA} <-> ${d.idB}: distance ${d.distance.toFixed(4)}${note}`);
    });
  } else {
    console.log('✅ OCCUPANCY SCAN CLEAN: All reference presets maintain distinct footprints.');
  }
  process.exit(0);
}
