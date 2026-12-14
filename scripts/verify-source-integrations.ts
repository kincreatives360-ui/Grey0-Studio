import assert from 'node:assert/strict';
import { templateList } from '../src/templates';
import { effectList } from '../src/effects';
import { KINETIC_PRESETS } from '../src/lib/tracks';
import { ALIGN_LOOKS } from '../src/lib/alignLooks';
import { resolveCardOverrides } from '../src/lib/cardOverrides';
import { resolveDesktopPanelState, resolveInspectorTab } from '../src/lib/editorWorkspace';
import { readFileSync } from 'node:fs';

const ids = new Set(templateList.map((template) => template.meta.id));
const effectIds = new Set(effectList.map((effect) => effect.meta.id));
const characterAnimations = [
  'cursorScramble', 'proofread', 'telegram', 'loupe', 'overtype', 'autocomplete',
  'multiCursor', 'swipe', 't9', 'findAll', 'collaborators', 'liveCaptions',
  'voiceNote', 'speedReader', 'screenReader', 'filament', 'photocopy', 'photon', 'caustics',
];

for (const preset of characterAnimations) {
  assert(KINETIC_PRESETS.includes(preset as (typeof KINETIC_PRESETS)[number]), `${preset} is missing from the heading animation registry`);
}

assert(ids.has('cloth-slide'), 'Cloth Slide must be available as a separate WebGL template');
assert(ids.has('cloth-carousel'), 'Cloth Carousel must remain available');
for (const id of ['align-card-glass', 'align-edge-glass', 'align-liquid-lens', 'align-color-fx', 'align-backdrop']) {
  assert(effectIds.has(id), `${id} is missing from the effects registry`);
}
assert(ALIGN_LOOKS.length >= 9, 'The Align one-click looks must be available');
assert.deepEqual(resolveCardOverrides({ cardRatio: '1:1', scale: 100 }, 0.8), {
  scale: 100, scaleX: Math.sqrt(1 / 0.8), scaleY: Math.sqrt(0.8), offsetX: 0, offsetY: 0, rotation: 0,
});
assert.deepEqual(resolveDesktopPanelState(null, { templates: false, right: false }), {
  rail: false, templates: true, right: true, timeline: false,
});
assert.deepEqual(resolveDesktopPanelState('canvas-first-v1', { templates: false, right: false, timeline: true }), {
  rail: false, templates: false, right: false, timeline: true,
});
assert.equal(resolveInspectorTab({ selectedCardId: 'asset-1', activeTrackKind: 'motion' }), 'media');
assert.equal(resolveInspectorTab({ selectedCardId: 'text_heading-1', activeTrackKind: 'text' }), 'motion');
assert.equal(resolveInspectorTab({ selectedCardId: null, activeTrackKind: 'adjustment' }), 'style');
assert.equal(resolveInspectorTab({ selectedCardId: null, activeTrackKind: 'media' }), 'media');
const desktopEditor = readFileSync(new URL('../src/components/DesktopEditor.tsx', import.meta.url), 'utf8');
const appTour = readFileSync(new URL('../src/components/AppTour.tsx', import.meta.url), 'utf8');
const headingInspector = readFileSync(new URL('../src/components/HeadingInspector.tsx', import.meta.url), 'utf8');
const assetsPanel = readFileSync(new URL('../src/components/AssetsPanel.tsx', import.meta.url), 'utf8');
const projectsPanel = readFileSync(new URL('../src/components/ProjectsPanel.tsx', import.meta.url), 'utf8');
const exportDialog = readFileSync(new URL('../src/components/ExportDialog.tsx', import.meta.url), 'utf8');
assert(desktopEditor.includes('resolveDesktopPanelState('), 'Desktop editor must resolve versioned canvas-first panel defaults');
assert(desktopEditor.includes('canvas-first-layout-version'), 'Desktop editor must migrate previous expanded panel defaults once');
assert(!appTour.includes("if (!tourSeen('library')) start('library')"), 'First-run tour must not automatically expand panels');
assert(desktopEditor.includes('<AdjustMediaPanel presentation="inline" />'), 'Desktop card controls must live in the contextual Inspector');
assert(assetsPanel.includes('const displaySlots = realAssetCount > 0 ? slots : [];'), 'Empty Media state must hide unused card slots');
assert(headingInspector.includes('title="Kinetic Text" defaultOpen={false}'), 'Kinetic text controls must be collapsed until requested');
assert(projectsPanel.includes('<details className="prj-actions">'), 'Project row actions must be grouped under overflow');
assert(exportDialog.includes('className="export-more-options"'), 'Secondary export settings must be disclosed on request');
assert(readFileSync(new URL('../src/lib/renderer3d.ts', import.meta.url), 'utf8').includes('syncSelectionOverlay'), 'WebGL renderer must draw a selected heading box');
assert(readFileSync(new URL('../src/components/AdjustMediaPanel.tsx', import.meta.url), 'utf8').includes("setCaptions({ enabled: true })"), 'Editing a card caption must make captions visible');
assert(readFileSync(new URL('../src/components/HeadingPanel.tsx', import.meta.url), 'utf8').includes('setSelectedCardId(`text_${t.id}`)'), 'Selecting a heading layer must activate its canvas selection');
assert(readFileSync(new URL('../src/components/AssetsPanel.tsx', import.meta.url), 'utf8').includes('aria-label={`Edit ${a.name}`}'), 'Each asset must expose an individual card editor');
