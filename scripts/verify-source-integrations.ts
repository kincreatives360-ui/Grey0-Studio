import assert from 'node:assert/strict';
import { templateList } from '../src/templates';
import { effectList } from '../src/effects';
import { KINETIC_PRESETS } from '../src/lib/tracks';
import { ALIGN_LOOKS } from '../src/lib/alignLooks';
import { resolveCardOverrides } from '../src/lib/cardOverrides';
import { resolveDesktopPanelState, resolveInspectorTab } from '../src/lib/editorWorkspace';
import { useSceneStore } from '../src/store/useSceneStore';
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
const headingPanel = readFileSync(new URL('../src/components/HeadingPanel.tsx', import.meta.url), 'utf8');
const scenePanel = readFileSync(new URL('../src/components/ScenePanel.tsx', import.meta.url), 'utf8');
const timeline = readFileSync(new URL('../src/components/Timeline.tsx', import.meta.url), 'utf8');
const previewStage = readFileSync(new URL('../src/components/PreviewStage.tsx', import.meta.url), 'utf8');
const templatesCard = readFileSync(new URL('../src/components/TemplatesCard.tsx', import.meta.url), 'utf8');
const trackLane = readFileSync(new URL('../src/components/TrackLane.tsx', import.meta.url), 'utf8');
const sceneStoreSource = readFileSync(new URL('../src/store/useSceneStore.ts', import.meta.url), 'utf8');
const saveStatusIndicator = readFileSync(new URL('../src/components/SaveStatusIndicator.tsx', import.meta.url), 'utf8');
assert(desktopEditor.includes('resolveDesktopPanelState('), 'Desktop editor must resolve versioned canvas-first panel defaults');
assert(desktopEditor.includes('canvas-first-layout-version'), 'Desktop editor must migrate previous expanded panel defaults once');
assert(!appTour.includes("if (!tourSeen('library')) start('library')"), 'First-run tour must not automatically expand panels');
assert(desktopEditor.includes('<AdjustMediaPanel presentation="inline" />'), 'Desktop card controls must live in the contextual Inspector');
assert(assetsPanel.includes('const displaySlots = realAssetCount > 0 ? slots : [];'), 'Empty Media state must hide unused card slots');
assert(headingInspector.includes('title="Kinetic Text" defaultOpen={false}'), 'Kinetic text controls must be collapsed until requested');
assert(projectsPanel.includes('className="pj-actions"'), 'Project row actions must remain available');
assert(projectsPanel.includes('setNaming(true)'), 'The single project creation action must open the naming flow');
assert(!projectsPanel.includes('pj-new-label'), 'The duplicate project creation tile must be removed');
assert(exportDialog.includes('className="export-more-options"'), 'Secondary export settings must be disclosed on request');
assert(exportDialog.includes("(['mp4', 'gif', 'png'] as Fmt[])"), 'Export must prioritize the common output formats');
assert(exportDialog.includes("(['webm', 'mov'] as Fmt[])"), 'Specialist video formats must remain available');
assert(headingPanel.includes('title="Heading layers"') && !headingPanel.includes('HeadingInspector'), 'Heading layer management must not duplicate the selected heading inspector');
assert(desktopEditor.includes('<HeadingPanel defaultOpen />') && scenePanel.includes('<HeadingInspector track={activeTrack} />'), 'Text layer management lives in the left panel and its inspector in the contextual motion panel');
assert(saveStatusIndicator.includes('useSyncExternalStore') && saveStatusIndicator.includes('subscribeSaveStatus'), 'The visible save indicator must subscribe to autosave status');
assert(desktopEditor.includes('<SaveStatusIndicator />'), 'Desktop editor must show the autosave status');
assert(readFileSync(new URL('../src/components/MobileEditor.tsx', import.meta.url), 'utf8').includes('<SaveStatusIndicator />'), 'Mobile editor must show the autosave status');
assert(timeline.includes('<details className="tl-add-layer-menu">'), 'Timeline Add layer must open a layer type menu');
assert(timeline.includes('addTrack();') && timeline.includes('addHeadingTrack();') && timeline.includes('setSelectedCardId(`text_${activeTrackId}`)'), 'Timeline menu must add motion and selected heading layers');
assert(templatesCard.includes("useState<'grid' | 'list'>('grid')") && templatesCard.includes('aria-label="List view"'), 'Template browser must expose both grid and list views');
assert(readFileSync(new URL('../src/globals.css', import.meta.url), 'utf8').includes('.tpl-card:not(.tpl-card-custom) .tpl-thumb { width: 40%;'), 'Template previews must be reduced to 40% of their former width');
assert(previewStage.includes('return `slot_${hit.trackId}_${hit.slotIndex}`') && previewStage.includes('const interactionTrack = hit'), 'Canvas selection must identify a unique card slot and drag its owning track');
assert(trackLane.includes('title="Remove layer"') && !trackLane.includes('disabled={trackCount <= 1}'), 'The timeline must allow removing its final layer');
assert(!sceneStoreSource.includes('if (s.tracks.length <= 1) return {};'), 'The store must support empty scenes after removing the last layer');
const sceneStateBeforeRemovalCheck = useSceneStore.getState();
const singleTrack = { ...sceneStateBeforeRemovalCheck.tracks[0], id: 'integration_single_track' };
useSceneStore.setState({ tracks: [singleTrack], activeTrackId: singleTrack.id, selectedCardId: `slot_${singleTrack.id}_0` });
useSceneStore.getState().removeTrack(singleTrack.id);
assert.equal(useSceneStore.getState().tracks.length, 0, 'Removing the last layer must leave an empty scene');
assert.equal(useSceneStore.getState().activeTrackId, '', 'Removing the last layer must clear the active track');
assert.equal(useSceneStore.getState().selectedCardId, null, 'Removing the last layer must clear stale card selection');
useSceneStore.getState().addTrack('');
assert.ok(useSceneStore.getState().tracks[0]?.templateId, 'Adding a motion layer to an empty scene must choose a valid template');
useSceneStore.setState(sceneStateBeforeRemovalCheck);
assert(readFileSync(new URL('../src/lib/renderer3d.ts', import.meta.url), 'utf8').includes('syncSelectionOverlay'), 'WebGL renderer must draw a selected heading box');
assert(readFileSync(new URL('../src/components/AdjustMediaPanel.tsx', import.meta.url), 'utf8').includes("setCaptions({ enabled: true })"), 'Editing a card caption must make captions visible');
assert(headingPanel.includes('setSelectedCardId(`text_${track.id}`)'), 'Selecting a heading layer must activate its canvas selection');
assert(readFileSync(new URL('../src/components/AssetsPanel.tsx', import.meta.url), 'utf8').includes('aria-label={`Edit ${a.name}`}'), 'Each asset must expose an individual card editor');
