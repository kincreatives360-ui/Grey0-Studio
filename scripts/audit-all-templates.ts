import assert from 'node:assert/strict';
import { templateList, defaultsFor, easingFor } from '../src/templates';
import { evaluateGrey0SceneFrame } from '../src/engine/Grey0StageAdapter';
import { initialSceneState, makeTrack } from '../src/store/sceneDefaults';

const baseState = initialSceneState();
const width = 1080;
const height = 1440;
const fps = 30;

const failures: Array<{ id: string; group: string; reason: string }> = [];
const warnings: Array<{ id: string; group: string; reason: string }> = [];
const groupStats = new Map<string, { total: number; passed: number }>();

function checkFiniteVec(vec: number[], label: string, id: string): string | null {
  for (let i = 0; i < vec.length; i++) {
    if (!Number.isFinite(vec[i])) return `${id}: non-finite ${label}[${i}] = ${vec[i]}`;
  }
  return null;
}

for (const tpl of templateList) {
  const id = tpl.meta.id;
  const group = tpl.meta.group || 'Uncategorized';
  const stat = groupStats.get(group) ?? { total: 0, passed: 0 };
  stat.total += 1;
  groupStats.set(group, stat);

  try {
    const track = makeTrack(id, tpl.meta.name);
    const state = {
      ...baseState,
      width,
      height,
      fps,
      duration: 8,
      tracks: [track],
      activeTrackId: track.id,
      activeTemplateId: id,
      values: defaultsFor(id),
      easing: easingFor(id),
    } as typeof baseState;

    const totalFrames = Math.max(1, Math.round(state.duration * fps));
    const f0 = evaluateGrey0SceneFrame(state as any, 0, width, height);
    const fMid = evaluateGrey0SceneFrame(state as any, Math.floor(totalFrames * 0.5), width, height);

    for (const [label, frame] of [['f0', f0], ['fMid', fMid]] as const) {
      const camErr =
        checkFiniteVec(frame.camera.position, `${label}.camera.position`, id) ||
        checkFiniteVec(frame.camera.target, `${label}.camera.target`, id) ||
        (!Number.isFinite(frame.camera.fovRadians) || frame.camera.fovRadians <= 0 ? `${id}: bad fovRadians` : null);
      if (camErr) {
        failures.push({ id, group, reason: camErr });
        throw new Error(camErr);
      }

      for (const node of frame.nodes) {
        const nodeErr =
          checkFiniteVec(node.transform.position, `${label}.${node.id}.pos`, id) ||
          checkFiniteVec(node.transform.rotation, `${label}.${node.id}.rot`, id) ||
          checkFiniteVec(node.transform.scale, `${label}.${node.id}.scale`, id) ||
          (!Number.isFinite(node.geometry.width) || !Number.isFinite(node.geometry.height)
            ? `${id}: non-finite geometry on ${node.id}`
            : null) ||
          (!Number.isFinite(node.opacity) ? `${id}: non-finite opacity on ${node.id}` : null);
        if (nodeErr) {
          failures.push({ id, group, reason: nodeErr });
          throw new Error(nodeErr);
        }
      }
    }

    const visibleMid = fMid.nodes.filter((n) => n.opacity > 0.01).length;
    const visibleStart = f0.nodes.filter((n) => n.opacity > 0.01).length;
    if (id !== 'blank' && !id.includes('flare') && visibleStart === 0 && visibleMid === 0) {
      warnings.push({ id, group, reason: `0 visible nodes at f0 and fMid (total nodes fMid=${fMid.nodes.length})` });
    }

    stat.passed += 1;
  } catch (err) {
    if (!failures.some((f) => f.id === id)) {
      failures.push({ id, group, reason: err instanceof Error ? err.message : String(err) });
    }
  }
}

console.log(`Audited ${templateList.length} templates across ${groupStats.size} groups:`);
for (const [group, stat] of groupStats) {
  console.log(`  [${stat.passed === stat.total ? 'OK' : 'FAIL'}] ${group}: ${stat.passed}/${stat.total}`);
}
if (warnings.length > 0) {
  console.log(`\nWarnings (${warnings.length}):`);
  for (const w of warnings.slice(0, 30)) {
    console.log(`  WARN [${w.group}] ${w.id}: ${w.reason}`);
  }
}
if (failures.length > 0) {
  console.error(`\nFailures (${failures.length}):`);
  for (const f of failures.slice(0, 30)) {
    console.error(`  FAIL [${f.group}] ${f.id}: ${f.reason}`);
  }
  process.exit(1);
}
assert.equal(failures.length, 0);
console.log(`\n✅ All ${templateList.length} templates evaluated with 0 errors and 0 NaN/Infinity values.`);
