import assert from 'node:assert/strict';
import { clampControlValue } from '../src/lib/controlValues';
import { createMorphBridge, createStudioComposition, createStudioShot } from '../src/lib/studio/defaults';
import { posterFrameIndex } from '../src/lib/studio/renderQueue';
import { resolveCompositionFrame, resolveCompositionTimeline } from '../src/lib/studio/shotSequencer';

assert.equal(clampControlValue(-500, -100, 100), -100);
assert.equal(clampControlValue(500, -100, 100), 100);
assert.equal(clampControlValue(12, -100, 100), 12);
assert.equal(clampControlValue(NaN, -100, 100), -100);

const comp = createStudioComposition();
const second = createStudioShot('Second', { durationSec: 2 });
comp.shots.push(second);
comp.morphs.push(createMorphBridge(comp.shots[0].id, second.id));
const timeline = resolveCompositionTimeline(comp);
const morph = timeline.segments.find((s) => s.kind === 'morph')!;
assert.equal(posterFrameIndex(comp, 'sequence', morph.startFrame), morph.startFrame);
assert.equal(resolveCompositionFrame(comp, posterFrameIndex(comp, 'sequence', morph.startFrame)).kind, 'morph');
assert.equal(posterFrameIndex(comp, 'sequence', Infinity), 0);
assert.equal(posterFrameIndex(comp, 'sequence', timeline.totalFrames + 10), timeline.totalFrames - 1);
assert.equal(posterFrameIndex(comp, 'shot', 9999, second.id), 59);
assert.equal(posterFrameIndex(comp, 'shot', -10, second.id), 0);
assert.equal(posterFrameIndex(comp, 'shot', 15, second.id), 15);
console.log('Editor control and poster frame checks passed.');
