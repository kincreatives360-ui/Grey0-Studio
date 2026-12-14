'use client';

import { useState } from 'react';
import { useSceneStore } from '@/store/useSceneStore';
import { catalogTemplateList, getTemplate } from '@/templates';
import type { ControlDef } from '@/lib/types';
import { ControlRow, controlVisible } from './Controls';
import EasingPanel from './EasingPanel';
import TrackInspector from './TrackInspector';
import HeadingInspector from './HeadingInspector';
import TransitionsInspector from './TransitionsInspector';
import CollapsibleSection from './CollapsibleSection';

function resolveSection(def: ControlDef): 'Layout' | 'Motion' | 'Depth' | 'Finish' {
  if (def.section) return def.section;
  const k = def.key.toLowerCase();
  const label = (def.label || '').toLowerCase();
  if (/speed|direction|flow|stagger|step|motion|hold|spin|turn|loop|drift|velocity|rate|sweep|wave|freq|cycle|bob|wiggle|pace/.test(k) ||
      /speed|direction|flow|stagger|motion|spin|velocity|rate/.test(label)) {
    return 'Motion';
  }
  if (/depth|fade|tilt|perspective|z|orbit|camera|curve|lift|shear|recede|pitch|yaw|roll|slant|squash|fov|distort|elev|climb|dive/.test(k) ||
      /depth|fade|tilt|perspective|camera|curve|elevation|angle/.test(label)) {
    return 'Depth';
  }
  if (/corner|radius|shadow|color|opacity|blur|tint|shade|finish|stroke|border|ring|glow|fill|mat|roughness|metal|reflect/.test(k) ||
      /corner|radius|shadow|color|opacity|blur|tint|shade|finish|border/.test(label)) {
    return 'Finish';
  }
  return 'Layout';
}

// Renders the SCENE + TIMING sections (no card wrapper — the page composes cards).
export default function ScenePanel() {
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const activeTemplateId = useSceneStore((s) => s.activeTemplateId);
  const values = useSceneStore((s) => s.values);
  const setValue = useSceneStore((s) => s.setValue);
  const setActiveTemplate = useSceneStore((s) => s.setActiveTemplate);
  const duration = useSceneStore((s) => s.duration);
  const setDuration = useSceneStore((s) => s.setDuration);
  const trackCount = useSceneStore((s) => s.tracks.length);
  const activeTrack = useSceneStore((s) => s.tracks.find((t) => t.id === s.activeTrackId));
  const activeTrackName = activeTrack?.name ?? '';

  const template = getTemplate(activeTemplateId);
  const visibleControls = template.controls.filter((def) => controlVisible(def, values, template.controls));
  const primaryControls = visibleControls.filter((def) => !def.advanced);
  const advancedControls = visibleControls.filter((def) => def.advanced);
  const sections = ['Layout', 'Motion', 'Depth', 'Finish'] as const;
  const hasSections = primaryControls.length > 3 || primaryControls.some((def) => def.section);

  const addTrack = useSceneStore((s) => s.addTrack);
  const addHeadingTrack = useSceneStore((s) => s.addHeadingTrack);
  const addAdjustmentTrack = useSceneStore((s) => s.addAdjustmentTrack);

  if (trackCount === 0) {
    return (
      <CollapsibleSection title="Scene" defaultOpen>
        <div className="ctl-hint">
          This scene has no layers yet. Pick a template from the Library or add a starting layer below.
        </div>
        <div className="flex flex-col gap-1.5">
          <button type="button" className="btn full" onClick={() => addTrack(activeTemplateId)}>
            + Add Motion Layer
          </button>
          <button type="button" className="btn full" onClick={() => addHeadingTrack()}>
            + Add Heading Layer
          </button>
          <button type="button" className="btn full" onClick={() => addAdjustmentTrack()}>
            + Add Adjustment Layer
          </button>
        </div>
      </CollapsibleSection>
    );
  }

  if (activeTrack?.kind === 'text') {
    return (
      <>
        <HeadingInspector track={activeTrack} />
        <div className="hairline" />
        <CollapsibleSection title="Timing" defaultOpen={false}>
          <ControlRow
            def={{ key: '_duration', label: 'Duration', type: 'slider', min: 1, max: 60, step: 1, default: 8 }}
            value={duration}
            onChange={(v) => setDuration(Math.max(1, Number(v)))}
          />
        </CollapsibleSection>
      </>
    );
  }

  if (activeTrack?.kind === 'adjustment') {
    return (
      <>
        <CollapsibleSection title="Adjustment Layer" defaultOpen>
          <div className="ctl-hint">
            Applies effects and color grading from the <b>Style</b> tab to all layers below it.
          </div>
        </CollapsibleSection>
        <div className="hairline" />
        <TrackInspector />
      </>
    );
  }

  return (
    <>
      <CollapsibleSection
        title="Scene"
        headerAction={
          <select
            className="badge"
            value={activeTemplateId}
            onChange={(e) => setActiveTemplate(e.target.value)}
            style={{ paddingRight: 22 }}
          >
            {template.meta.catalogHidden && (
              <option value={template.meta.id}>{template.meta.name} (hidden)</option>
            )}
            {catalogTemplateList.map((t) => <option key={t.meta.id} value={t.meta.id}>{t.meta.name}</option>)}
          </select>
        }
      >
        {/* With more than one layer, make it explicit that these controls edit
            the SELECTED layer's motion, not the whole scene's. */}
        {trackCount > 1 && (
          <div className="ctl-hint">Editing the motion of <b>{activeTrackName}</b>.</div>
        )}
        {hasSections ? sections.map((section) => {
          const controls = primaryControls.filter((def) => resolveSection(def) === section);
          if (!controls.length) return null;
          return <div className="ctl-section" key={section}>
            <div className="ctl-section-title">
              <span>{section}</span>
            </div>
            {controls.map((def) => <ControlRow key={def.key} def={def} value={values[def.key]} onChange={(val) => setValue(def.key, val)} />)}
          </div>;
        }) : primaryControls.map((def) => (
          <ControlRow key={def.key} def={def} value={values[def.key]} onChange={(val) => setValue(def.key, val)} />
        ))}
        {advancedControls.length > 0 && (
          <div className="ctl-advanced">
            <button
              type="button"
              className="ctl-advanced-toggle"
              aria-expanded={advancedOpen}
              onClick={() => setAdvancedOpen((open) => !open)}
            >
              Advanced settings <span>{advancedOpen ? '−' : '+'}</span>
            </button>
            {advancedOpen && advancedControls.map((def) => (
              <ControlRow key={def.key} def={def} value={values[def.key]} onChange={(val) => setValue(def.key, val)} />
            ))}
          </div>
        )}
      </CollapsibleSection>

      <div className="hairline" />

      <TrackInspector />
      <div className="hairline" />

      <TransitionsInspector />

      <div className="hairline" />

      <CollapsibleSection title="Timing" defaultOpen={false}>
        <ControlRow
          def={{ key: '_duration', label: 'Duration', type: 'slider', min: 1, max: 60, step: 1, default: 8 }}
          value={duration}
          onChange={(v) => setDuration(Math.max(1, Number(v)))}
        />
      </CollapsibleSection>

      <div className="hairline" />

      <EasingPanel />
    </>
  );
}

