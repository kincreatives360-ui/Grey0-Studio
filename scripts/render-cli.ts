#!/usr/bin/env tsx
/**
 * Grey0 Studio Headless CLI Renderer
 *
 * Usage:
 *   npm run render -- --input project.grey0.json --aspects 16:9,9:16 --out ./render-out
 *   npm run render -- --demo --out ./render-out
 *
 * Resolves a Studio composition's timeline, evaluates keyframed layer transforms
 * and morph bridges frame-by-frame, and emits deterministic batch render manifests.
 */

import fs from 'node:fs';
import path from 'node:path';
import { evaluateGrey0Choreography, GREY0_DEFAULT_STYLE } from '../src/engine/generators/choreography/Grey0ChoreographyGenerator';
import {
  createBatchRenderJobs,
  createStudioComposition,
  deconstructTemplateToShotFrame,
  evaluateLayerTransformAtFrame,
  parseGrey0Archive,
  resolveCompositionFrame,
  resolveCompositionTimeline,
  type StudioComposition,
  type StudioExportAspectId,
} from '../src/lib/studio';

interface CliOptions {
  input?: string;
  demo: boolean;
  outDir: string;
  aspects: StudioExportAspectId[];
  fpsOverride?: number;
  dryRun: boolean;
}

const VALID_ASPECTS = new Set<StudioExportAspectId>(['16:9', '9:16', '1:1', '4:5']);

function parseArgs(argv: string[]): CliOptions {
  const opts: CliOptions = {
    demo: false,
    outDir: 'dist/render-manifest',
    aspects: ['16:9'],
    dryRun: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--input' && argv[i + 1]) opts.input = argv[++i];
    else if (arg === '--demo') opts.demo = true;
    else if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--out' && argv[i + 1]) opts.outDir = argv[++i];
    else if (arg === '--fps' && argv[i + 1]) opts.fpsOverride = Math.max(1, parseInt(argv[++i], 10) || 30);
    else if (arg === '--aspects' && argv[i + 1]) {
      const list = argv[++i]
        .split(',')
        .map((s) => s.trim() as StudioExportAspectId)
        .filter((s) => VALID_ASPECTS.has(s));
      if (list.length > 0) opts.aspects = list;
    }
  }
  return opts;
}

function loadComposition(opts: CliOptions): StudioComposition {
  if (opts.input) {
    const raw = fs.readFileSync(path.resolve(opts.input), 'utf8');
    const archive = parseGrey0Archive(raw);
    return archive.composition;
  }
  const comp = createStudioComposition();
  const shot = comp.shots[0];
  const { frame, layers } = deconstructTemplateToShotFrame('orbit-01');
  shot.frames.push(frame);
  shot.layers.push(...layers);
  return comp;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.input && !opts.demo) {
    console.log('Grey0 Studio Headless CLI Renderer');
    console.log('Usage: npm run render -- --input <file.grey0.json> [--aspects 16:9,9:16] [--fps 30] [--out <dir>]');
    console.log('       npm run render -- --demo [--dry-run]');
    process.exit(0);
  }

  const comp = loadComposition(opts);
  if (opts.fpsOverride) comp.fps = opts.fpsOverride;

  const timeline = resolveCompositionTimeline(comp);
  const jobs = createBatchRenderJobs(comp.name, opts.aspects, 'webm', 'sequence', comp.fps);

  const frameSamples = [];
  for (let f = 0; f < timeline.totalFrames; f++) {
    const resolved = resolveCompositionFrame(comp, f);
    if (resolved.kind === 'morph') {
      frameSamples.push({
        frame: f,
        kind: 'morph',
        bridgeId: resolved.bridge.id,
        progress: Number(resolved.progress.toFixed(4)),
      });
    } else {
      frameSamples.push({
        frame: f,
        kind: 'shot',
        shotId: resolved.shot.id,
        localFrame: resolved.localFrame,
        layers: resolved.shot.layers.map((l) => ({
          id: l.id,
          transform: evaluateLayerTransformAtFrame(l, resolved.localFrame),
        })),
      });
    }
  }

  const grey0Frame = evaluateGrey0Choreography({
    project: {
      templateId: 'grey0-placeholder',
      params: {},
      animation: { duration: 0, alternate: false, movement: 'continuous', direction: 'forward', speed: 1, window: 0.65, tilt: false, easingIntensity: 1, easingCurve: 'default', inOut: false },
      composition: { padding: 0, displacement: 'normal', distribution: { enabled: false, axis: 'horizontal', fill: false, gap: 0.12, columns: 3, symmetry: 1, fade: 0, x: 0, y: 0, z: 0 } },
      media: { seed: 4201 },
      style: GREY0_DEFAULT_STYLE,
    },
    timeSec: 0,
    width: comp.width,
    height: comp.height,
  });

  const manifest = {
    generator: 'grey0-headless-cli',
    engine: 'Grey0Engine',
    compositionId: comp.id,
    name: comp.name,
    fps: comp.fps,
    totalFrames: timeline.totalFrames,
    durationSec: Number((timeline.totalFrames / Math.max(1, comp.fps)).toFixed(3)),
    grey0NodeCount: grey0Frame.nodes.length,
    jobs: jobs.map(({ id, label, aspect, width, height, fps, format }) => ({
      id, label, aspect, width, height, fps, format,
    })),
    framesEvaluated: frameSamples.length,
    sampleFirstFrame: frameSamples[0] ?? null,
    sampleLastFrame: frameSamples[frameSamples.length - 1] ?? null,
  };

  if (!opts.dryRun) {
    const outAbs = path.resolve(opts.outDir);
    fs.mkdirSync(outAbs, { recursive: true });
    const outFile = path.join(outAbs, 'render-manifest.json');
    fs.writeFileSync(outFile, JSON.stringify(manifest, null, 2), 'utf8');
    console.log(`✅ Evaluated ${frameSamples.length} frames across ${jobs.length} aspect job(s) → ${outFile}`);
  } else {
    console.log(`✅ [dry-run] Evaluated ${frameSamples.length} frames across ${jobs.length} aspect job(s) (${comp.name} @ ${comp.fps}fps)`);
  }
}

main();
