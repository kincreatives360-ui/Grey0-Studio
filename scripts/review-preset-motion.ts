import assert from 'node:assert/strict';
import { templates } from '../src/templates';
import { resolveEasing } from '../src/lib/easing';
import type { TransformCtx } from '../src/lib/types';

const ids = ['carousel-r05', 'carousel-r17'] as const;
const poses = ids.map((id) => {
  const template = templates[id];
  assert.ok(template, `Missing preset ${id}`);
  const values = Object.fromEntries(template.controls.map((control) => [control.key, control.default]));
  const ease = resolveEasing(template.meta.defaultEasing);
  const ctx: TransformCtx = {
    width: 810, height: 1080, fps: 30, duration: 8, totalFrames: 240, cardAspect: 0.75,
    ease, easedPhase: (p) => Math.floor(p) + ease(p - Math.floor(p)),
  };
  const count = (template.layerCount?.(values, ctx) ?? Number(values.count)) || 8;
  return Array.from({ length: ctx.totalFrames }, (_, frame) =>
    Array.from({ length: count }, (_, index) => template.transform(frame, index, count, values, {
      ...ctx, linearProgress: frame / (ctx.totalFrames - 1),
    })));
});
const rotation = (frames: typeof poses[number]) => Math.max(...frames.flatMap((cards) => cards.map((p) => Math.abs(p.rotation) * 180 / Math.PI)));
let velocityDifference = 0, samples = 0;
for (let frame = 1; frame < poses[0].length; frame++) {
  for (let card = 0; card < Math.min(poses[0][frame].length, poses[1][frame].length); card++) {
    const velocity = (preset: number) => poses[preset][frame][card].y - poses[preset][frame - 1][card].y;
    velocityDifference += (velocity(0) - velocity(1)) ** 2;
    samples++;
  }
}
const maxRotationDegrees = poses.map(rotation);
const velocityRmsPixelsPerFrame = Math.sqrt(velocityDifference / samples);
assert.ok(Math.abs(maxRotationDegrees[0] - maxRotationDegrees[1]) > 1);
assert.ok(velocityRmsPixelsPerFrame > 0.1);
console.log(JSON.stringify({ ids, maxRotationDegrees, velocityRmsPixelsPerFrame, decision: 'Retain both presets because their motion and rotation differ.' }, null, 2));
