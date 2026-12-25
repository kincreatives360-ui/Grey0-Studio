import assert from 'node:assert/strict';
import { evaluateGrey0Choreography, GREY0_DEFAULT_STYLE } from '../src/engine/generators/choreography/Grey0ChoreographyGenerator';
import { GREY0_CHOREOGRAPHY_TEMPLATES } from '../src/engine/generators/choreography/templates/registry';

const GREY0_TEST_PROJECT = {
  templateId: 'grey0-placeholder',
  params: {},
  animation: {
    duration: 0,
    alternate: false,
    movement: 'continuous' as const,
    direction: 'forward' as const,
    speed: 1,
    window: 0.65,
    tilt: false,
    easingIntensity: 1,
    easingCurve: 'default',
    inOut: false,
  },
  composition: {
    padding: 0,
    displacement: 'normal' as const,
    distribution: { enabled: false, axis: 'horizontal' as const, fill: false, gap: 0.12, columns: 3, symmetry: 1, fade: 0, x: 0, y: 0, z: 0 },
  },
  media: { seed: 4201 },
  style: GREY0_DEFAULT_STYLE,
  frame: { aspect: '16:9' },
};

assert.ok(GREY0_CHOREOGRAPHY_TEMPLATES.length >= 100, 'Grey0 template catalog must include the complete choreography set.');
assert.ok(GREY0_CHOREOGRAPHY_TEMPLATES.every((template) => template.id.startsWith('grey0-')));

for (const template of GREY0_CHOREOGRAPHY_TEMPLATES) {
  const request = { project: { ...GREY0_TEST_PROJECT, templateId: template.id }, timeSec: 2.75, width: 1280, height: 720, assetIds: ['grey0-asset-a', 'grey0-asset-b'] };
  const frame = evaluateGrey0Choreography(request);
  const repeated = evaluateGrey0Choreography(request);
  assert.equal(frame.loopProgress >= 0 && frame.loopProgress < 1, true, `${template.id} loop phase must be normalized.`);
  assert.equal(frame.nodes.every((node) => node.id.startsWith('grey0-') && node.kind === 'card'), true, `${template.id} nodes must use canonical Grey0 cards.`);
  assert.equal(JSON.stringify(frame), JSON.stringify(repeated), `${template.id} must evaluate deterministically.`);
  for (const node of frame.nodes) {
    assert.ok(node.transform.position.every(Number.isFinite), `${template.id} position must be finite.`);
    assert.ok(node.transform.rotation.every(Number.isFinite), `${template.id} rotation must be finite.`);
    assert.ok(node.transform.scale.every(Number.isFinite), `${template.id} scale must be finite.`);
  }
}

console.log(`Grey0 choreography evaluation passed for ${GREY0_CHOREOGRAPHY_TEMPLATES.length} templates.`);
