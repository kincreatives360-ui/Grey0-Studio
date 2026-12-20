/**
 * scripts/verify-app.ts
 *
 * Runtime verification for persistence, project asset ref-counting,
 * undo/redo history, and webCompile source classification/compilation.
 */
import * as React from 'react';
import { useSceneStore } from '../src/store/useSceneStore';
import { useHistoryStore } from '../src/store/useHistoryStore';
import { buildScenePartial, CURRENT_SCENE_SCHEMA_VERSION, migrateScenePartial, setAutosaveTarget, startSceneAutosave } from '../src/lib/scenePersist';
import { getSaveStatus, markSaveError, resetSaveStatus } from '../src/lib/saveStatus';
import { sanitizeHtml } from '../src/lib/sanitizeHtml';
import { layoutKineticUnits } from '../src/lib/textLayout';
import { evaluateEasing } from '../src/lib/keyframeInterpolation';
import { resolveReferencePresetLayout } from '../src/templates/referenceDurations';
import { createProject, deleteProject, duplicateProject, isAssetReferencedInOtherProjects, readProjectScene } from '../src/lib/projects';
import { compileSource, detectKind, validateWebSourceSecurity } from '../src/lib/webCompile';
import { resolveCenterpieceFinish } from '../src/lib/crystalGeometry';
import { getTemplate } from '../src/templates';
import { applySecondaryDynamics3D, morphPose2D, morphPose3D, resolveMorphWindow } from '../src/lib/morph';
import { applyKineticModifiers, sampleTextCharacter } from '../src/lib/textCharacterAnimations';

// Minimal in-memory localStorage mock for Node test execution
function installMockLocalStorage() {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, String(v)); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => { store.clear(); },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() { return store.size; },
  };
  (globalThis as any).localStorage = mockStorage;
  if (typeof (globalThis as any).window === 'undefined') {
    (globalThis as any).window = globalThis;
  }
  return mockStorage;
}

let passed = 0;
let failed = 0;

function assert(cond: boolean, msg: string) {
  if (cond) {
    passed++;
  } else {
    failed++;
    console.error(`❌ FAIL: ${msg}`);
  }
}

async function run() {
  installMockLocalStorage();

  // 1. scenePersist: safeZoneMode & studioLighting are preserved, and frame churn does not schedule saves
  useSceneStore.getState().resetScene();
  useSceneStore.getState().setSafeZoneMode('social');
  useSceneStore.getState().setStudioLighting('warm');
  const partial = buildScenePartial(useSceneStore.getState());
  assert(partial.safeZoneMode === 'social', 'buildScenePartial preserves safeZoneMode');
  assert(partial.studioLighting === 'warm', 'buildScenePartial preserves studioLighting');

  const projA = createProject('Test A', '2d', partial);
  setAutosaveTarget(projA.id, partial);
  const stopAutosave = startSceneAutosave();
  useSceneStore.getState().setFrame(12);
  await new Promise((r) => setTimeout(r, 600));
  const savedAfterFrameOnly = readProjectScene(projA.id);
  assert(savedAfterFrameOnly?.safeZoneMode === 'social', 'autosave preserved project state');
  stopAutosave();

  // 2. projects: asset ref-counting across duplicated projects
  const uploadAsset = {
    id: 'asset_upload_1',
    name: 'clip.mp4',
    url: '',
    kind: 'video' as const,
    visible: true,
    origin: 'upload' as const,
  };
  const partialWithAsset = { ...partial, assets: [uploadAsset] };
  const projB = createProject('Test B', '2d', partialWithAsset);
  const projBCopy = duplicateProject(projB.id)!;
  assert(
    isAssetReferencedInOtherProjects('asset_upload_1', projB.id) === true,
    'isAssetReferencedInOtherProjects detects shared asset in duplicated project',
  );
  deleteProject(projBCopy.id);
  assert(
    isAssetReferencedInOtherProjects('asset_upload_1', projB.id) === false,
    'isAssetReferencedInOtherProjects returns false once duplicate is deleted',
  );

  // 3. useHistoryStore: coalesced undo/redo
  useHistoryStore.getState().reset();
  const stopHistory = useHistoryStore.getState().start();
  const prevDuration = useSceneStore.getState().duration;
  useSceneStore.getState().setDuration(prevDuration + 2);
  await new Promise((r) => setTimeout(r, 550));
  assert(useHistoryStore.getState().canUndo === true, 'history recorded duration change');
  useHistoryStore.getState().undo();
  assert(useSceneStore.getState().duration === prevDuration, 'undo restored previous duration');
  useHistoryStore.getState().redo();
  assert(useSceneStore.getState().duration === prevDuration + 2, 'redo re-applied duration');
  stopHistory();

  // 4. webCompile: detectKind & compileSource
  assert(detectKind('<div class="box">hi</div>') === 'html', 'detectKind identifies plain HTML');
  assert(detectKind('<div className="p-4">{1 + 1}</div>') === 'expression', 'detectKind identifies JSX expression');
  assert(detectKind('export default function Card() { return <div />; }') === 'module', 'detectKind identifies module');

  const htmlRes = compileSource('<div>Hello</div>', React);
  assert(htmlRes.ok && htmlRes.kind === 'html', 'compileSource passes through plain HTML');

  const jsxRes = compileSource('export default function Card() { return React.createElement("div", null, "ok"); }', React);
  assert(jsxRes.ok && typeof jsxRes.Component === 'function', 'compileSource compiles React module');

  const badImport = compileSource('import x from "evil-pkg"; export default function A() { return <div>{x}</div>; }', React);
  assert(!badImport.ok && 'error' in badImport && badImport.error.includes('not supported'), 'compileSource blocks unsupported imports');

  // 5. Template morphing & side-by-side tracks
  useSceneStore.getState().resetScene();
  const baseTrack = useSceneStore.getState().tracks[0];
  useSceneStore.getState().addSideBySideTrack(baseTrack.id, 'ring-01');
  const tracksAfterMorph = useSceneStore.getState().tracks;
  assert(tracksAfterMorph.length === 2, 'addSideBySideTrack creates a side-by-side clip');
  assert(
    tracksAfterMorph[0].laneId === tracksAfterMorph[1].laneId &&
    tracksAfterMorph[0].morphTo?.targetTrackId === tracksAfterMorph[1].id,
    'side-by-side clips share laneId and wire morphTo',
  );
  const mw = resolveMorphWindow(tracksAfterMorph[0], tracksAfterMorph[0].outFrame - 1, 240);
  assert(mw !== null && mw.progress > 0.5, 'resolveMorphWindow activates near clip end');

  const m2 = morphPose2D(
    { x: 0, y: 0, scale: 1, rotation: 0, alpha: 1, depth: 0 },
    { x: 100, y: 50, scale: 2, rotation: Math.PI / 2, alpha: 0.5, depth: 10 },
    0,
    1,
    1,
    { targetTrackId: 'b', durationFrames: 20, stagger: 0.25, arc: 100, easing: 'quint' },
  );
  assert(Math.abs(m2.x - 100) < 1e-4 && Math.abs(m2.y - 50) < 1e-4 && Math.abs(m2.scale - 2) < 1e-4, 'morphPose2D lands exactly at target at progress=1');

  const m3 = morphPose3D(
    { x: 0, y: 0, z: 0, scale: 1, alpha: 1, rotationY: 0 },
    { x: 200, y: -40, z: 80, scale: 1.5, alpha: 1, rotationY: Math.PI },
    0,
    1,
    0.5,
    { targetTrackId: 'b', durationFrames: 20, stagger: 0, arc: 100, easing: 'quint' },
  );
  assert(Math.abs(m3.x - 100) < 1e-4 && m3.y < -20 && m3.quaternion !== undefined, 'morphPose3D applies arc lift and quaternion slerp');

  const dyn3 = applySecondaryDynamics3D(
    { x: 0, y: 0, z: 0, scale: 1, alpha: 1, bend: 0 },
    0,
    1.0,
    { velocityBend: 1, waveDepth: 0.5 },
    { dx: 30, dy: 0, dz: 0 },
  );
  assert(Math.abs(dyn3.bend ?? 0) > 0.01, 'applySecondaryDynamics3D computes velocity bend and wave');

  // 6. Kinetic text presets & modifiers
  const blurSample = sampleTextCharacter({
    preset: 'blurReveal',
    unit: { text: 'A', charIndex: 0, timingIndex: 0, restX: 10, restY: 20, width: 12, height: 24 },
    index: 0,
    totalUnits: 4,
    rawProgress: 0.5,
    localTime: 0.25,
    fontSize: 48,
    color: '#ffffff',
    accent: '#00e5ff',
    distance: 40,
    easedProgress: 0.5,
  });
  assert(blurSample !== null && blurSample.blur > 0, 'blurReveal produces smooth blur');

  const modOut = applyKineticModifiers(
    { x: 10, y: 20, alpha: 1, scaleX: 1, scaleY: 1, rotation: 0 },
    { index: 0, totalUnits: 4, easedP: 0.5, localTime: 0.25, tracking: 20, skew: 0.3, waveAmp: 10, waveSpeed: 2, loopMotion: true },
  );
  assert(modOut.x !== 10 && Math.abs(modOut.skewX - 0.15) < 1e-5, 'applyKineticModifiers applies tracking, skew, and wave');

  // 7. HTML sanitization (XSS protection)
  const cleanHtml = sanitizeHtml('<div onclick="alert(1)"><script>evil()</script><img src="x" onerror="steal()"><a href="javascript:alert(2)">hi</a></div>');
  assert(!cleanHtml.includes('<script') && !cleanHtml.includes('onerror') && !cleanHtml.includes('onclick') && !cleanHtml.includes('javascript:'), 'sanitizeHtml strips script, event handlers, and javascript: URLs');

  // 8. Scene schema versioning & migration + save error reporting
  const legacyMigrated = migrateScenePartial({ fps: 30, duration: 8, tracks: [] });
  assert(
    legacyMigrated?.schemaVersion === CURRENT_SCENE_SCHEMA_VERSION &&
    legacyMigrated.safeZoneMode === 'social' &&
    legacyMigrated.studioLighting === 'softbox',
    'migrateScenePartial upgrades v1 payloads to current schema with defaults',
  );
  resetSaveStatus();
  markSaveError('Storage full');
  assert(getSaveStatus().error === 'Storage full', 'saveStatus surfaces storage quota errors');
  resetSaveStatus();

  // 9. O(n) textLayout word indexing, deduplicated easing, and extracted referenceDurations
  const laid = layoutKineticUnits('Hello world test', 'char', 'Inter', '700', 48, 56, 'center');
  assert(laid.units.length === 14 && laid.units[0].wordIndex === 0 && laid.units[5].wordIndex === 1 && laid.units[10].wordIndex === 2, 'layoutKineticUnits assigns accurate linear word indices');
  assert(Math.abs(evaluateEasing(0, 'spring')) < 1e-5 && Math.abs(evaluateEasing(1, 'spring') - 1) < 1e-5, 'evaluateEasing delegates spring/bounce/overshoot cleanly');
  const refOrbit = resolveReferencePresetLayout('orbit-3d-04');
  assert(refOrbit.duration === 20 && refOrbit.aspect === '1:1' && refOrbit.autoCardShape === true, 'resolveReferencePresetLayout returns co-located duration and aspect');

  // 10. Centerpiece surface finishes, Web Mode sandbox checks, and unified controls
  const trueImg = resolveCenterpieceFinish('auto', 'auto', true);
  assert(trueImg.metalness === 0 && trueImg.envMapIntensity <= 0.4, 'resolveCenterpieceFinish preserves true image colors without metalness shift');
  const holo = resolveCenterpieceFinish('holo', 'chrome-rose', false);
  assert(holo.iridescence === 1 && holo.metalness > 0.5, 'resolveCenterpieceFinish configures holographic foil iridescence');
  const gold = resolveCenterpieceFinish('gold', 'chrome-rose', false);
  assert(gold.defaultColor === '#f5c451' && gold.metalness === 1, 'resolveCenterpieceFinish configures 24k gold finish');
  assert(validateWebSourceSecurity('Reflect.get(x, "y")') !== null, 'validateWebSourceSecurity blocks Reflect escape');
  assert(validateWebSourceSecurity('import("https://evil.test/x.js")') !== null, 'validateWebSourceSecurity blocks dynamic import');
  assert(validateWebSourceSecurity('export default () => <div>Hello</div>') === null, 'validateWebSourceSecurity allows clean JSX');
  const k95 = getTemplate('k95-rings-01');
  const tube = getTemplate('tube-01');
  assert(
    k95.controls.some((c) => c.key === 'crystalFinish') && tube.controls.some((c) => c.key === 'crystalFinish'),
    'k95-rings-01 and tube-01 share unified crystalFinish controls',
  );

  console.log(`\nApp verification complete: ${passed}/${passed + failed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
