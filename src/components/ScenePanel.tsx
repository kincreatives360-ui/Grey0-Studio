'use client';

import { useEffect, useRef, useState } from 'react';
import { useSceneStore } from '@/store/useSceneStore';
import { catalogTemplateList, getTemplate } from '@/templates';
import type { ControlDef } from '@/lib/types';
import { ControlRow, controlVisible } from './Controls';
import EasingPanel from './EasingPanel';
import TrackInspector from './TrackInspector';
import HeadingInspector from './HeadingInspector';
import TransitionsInspector from './TransitionsInspector';
import CollapsibleSection from './CollapsibleSection';
import RotationBall from './RotationBall';
import SurfaceMaterialSection from './SurfaceMaterialSection';
import AppDropdown from './AppDropdown';
import { uploadProjectMedia, cancelProjectMediaUpload } from '@/lib/uploadMedia';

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
  const [cameraAdvancedOpen, setCameraAdvancedOpen] = useState(false);
  const cameraSectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onFocusCam = () => {
      setCameraAdvancedOpen(true);
      requestAnimationFrame(() => {
        cameraSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    };
    window.addEventListener('stage:focus-camera', onFocusCam);
    return () => window.removeEventListener('stage:focus-camera', onFocusCam);
  }, []);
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
  const hasCameraControls = template.controls.some((def) => def.key === 'cameraCustom');
  const displacementDef = template.controls.find((def) => def.key === 'displacementMode');
  const cameraPanelKeys = new Set([
    'cameraCustom',
    'viewPreset',
    'fov',
    'dollyX',
    'dollyY',
    'dollyZ',
    'cameraTilt',
    'cameraPan',
    'cameraRoll',
    'trackCard',
    'cameraShake',
    'enableDoF',
    'pickFocus',
    'focusDist',
    'focusBlur',
    'aperture',
    ...(hasCameraControls ? ['zoom', 'perspective', 'shadow'] : []),
  ]);
  const primaryControls = visibleControls.filter(
    (def) => !def.advanced && def.key !== 'displacementMode' && !(hasCameraControls && cameraPanelKeys.has(def.key))
  );
  const advancedControls = visibleControls.filter(
    (def) => def.advanced && def.key !== 'displacementMode' && !(hasCameraControls && cameraPanelKeys.has(def.key))
  );
  const sections = ['Layout', 'Motion', 'Depth', 'Finish'] as const;
  const hasSections = primaryControls.length > 3 || primaryControls.some((def) => def.section);

  const zoomDef = template.controls.find((d) => d.key === 'zoom') ?? template.controls.find((d) => d.key === 'dollyZ');
  const perspectiveDef = template.controls.find((d) => d.key === 'perspective') ?? template.controls.find((d) => d.key === 'fov');
  const shadowDef = template.controls.find((d) => d.key === 'shadow');
  const extraCameraControls = visibleControls.filter(
    (def) =>
      cameraPanelKeys.has(def.key) &&
      def.key !== 'cameraTilt' &&
      def.key !== 'cameraPan' &&
      def.key !== 'cameraRoll' &&
      def.key !== zoomDef?.key &&
      def.key !== perspectiveDef?.key &&
      def.key !== shadowDef?.key
  );

  const addTrack = useSceneStore((s) => s.addTrack);
  const addHeadingTrack = useSceneStore((s) => s.addHeadingTrack);
  const addImageTrack = useSceneStore((s) => s.addImageTrack);
  const addAdjustmentTrack = useSceneStore((s) => s.addAdjustmentTrack);
  const patchTrack = useSceneStore((s) => s.patchTrack);
  const renameTrack = useSceneStore((s) => s.renameTrack);
  const removeTrack = useSceneStore((s) => s.removeTrack);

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
          <button type="button" className="btn full" onClick={() => addImageTrack()}>
            + Add Image Layer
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
        <CollapsibleSection title="Scene duration" defaultOpen={false}>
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

  if (activeTrack?.kind === 'image') {
    const patchImg = (p: Parameters<typeof patchTrack>[1]) => patchTrack(activeTrack.id, p);
    return (
      <>
        <CollapsibleSection
          title="Image Layer"
          defaultOpen
          headerAction={
            <input
              className="badge trk-name"
              value={activeTrack.name}
              onChange={(e) => renameTrack(activeTrack.id, e.target.value)}
              aria-label="Layer name"
              onClick={(e) => e.stopPropagation()}
            />
          }
        >
          <div className="ctl-row">
            <label className="ctl-label">Image</label>
            <div className="flex items-center gap-1.5 flex-1 justify-end">
              <label className="upload">
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) void uploadProjectMedia(f, (imageUrl) => patchImg({ imageUrl }), `image-layer-${activeTrack.id}`);
                  }}
                />
                <span>{activeTrack.imageUrl ? 'Replace…' : 'Upload…'}</span>
              </label>
              {activeTrack.imageUrl && (
                <button
                  type="button"
                  className="btn-icon"
                  title="Clear image"
                  onClick={() => {
                    cancelProjectMediaUpload(`image-layer-${activeTrack.id}`);
                    patchImg({ imageUrl: null });
                  }}
                  style={{ width: 26, height: 26, padding: 0 }}
                >
                  ✕
                </button>
              )}
            </div>
          </div>
          <div className="ctl-row">
            <label className="ctl-label">Fit</label>
            <div className="segmented">
              {(['contain', 'fit', 'fill'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`seg ${(activeTrack.imageFit ?? 'contain') === m ? 'active' : ''}`}
                  onClick={() => patchImg({ imageFit: m })}
                >
                  {m === 'contain' ? 'Contain' : m === 'fit' ? 'Cover' : 'Fill'}
                </button>
              ))}
            </div>
          </div>
          <ControlRow
            def={{ key: '_imgCorner', label: 'Corner Radius', type: 'slider', min: 0, max: 50, step: 1, default: 0, unit: '%' }}
            propertyKey="cornerRadius"
            value={activeTrack.cornerRadius ?? 0}
            onChange={(v) => patchImg({ cornerRadius: Number(v) })}
          />
          <button
            type="button"
            className="btn full"
            style={{ color: '#ef4444', marginTop: 4 }}
            onClick={() => removeTrack(activeTrack.id)}
          >
            Remove Image Layer
          </button>
        </CollapsibleSection>
        <div className="hairline" />
        <TrackInspector />
        <div className="hairline" />
        <TransitionsInspector />
      </>
    );
  }

  return (
    <>
      <CollapsibleSection
        title="Scene"
        headerAction={
          <AppDropdown
            compact
            align="right"
            ariaLabel="Template"
            value={activeTemplateId}
            options={[
              ...(template.meta.catalogHidden
                ? [{ value: template.meta.id, label: `${template.meta.name} (hidden)` }]
                : []),
              ...catalogTemplateList.map((t) => ({ value: t.meta.id, label: t.meta.name })),
            ]}
            onChange={setActiveTemplate}
          />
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

      {hasCameraControls && (
        <>
          <div className="ctl-section" style={{ padding: '10px 12px' }}>
            <RotationBall
              value={{
                x: Number(values.cameraTilt ?? 0),
                y: Number(values.cameraPan ?? 0),
                z: Number(values.cameraRoll ?? 0),
              }}
              onChange={(rot) => {
                if (values.cameraCustom !== 'on' && values.cameraCustom !== true) {
                  setValue('cameraCustom', 'on');
                }
                setValue('cameraTilt', rot.x);
                setValue('cameraPan', rot.y);
                setValue('cameraRoll', rot.z);
              }}
            />
          </div>
          <div className="hairline" />
        </>
      )}

      {template.meta.engine === 'webgl' && (
        <>
          <SurfaceMaterialSection
            values={values}
            onChange={setValue}
            showBackFaceControls={!template.controls.some((d) => d.key === 'backSide' || d.key === 'faces')}
          />
          <div className="hairline" />
        </>
      )}

      {displacementDef && (
        <>
          <CollapsibleSection title="Displacement" defaultOpen={hasCameraControls}>
            <ControlRow
              def={displacementDef}
              value={values[displacementDef.key]}
              onChange={(val) => setValue(displacementDef.key, val)}
            />
          </CollapsibleSection>
          <div className="hairline" />
        </>
      )}

      {hasCameraControls && (
        <div ref={cameraSectionRef}>
          <CollapsibleSection title="Camera" defaultOpen>
            {zoomDef && (
              <ControlRow
                def={zoomDef.key === 'dollyZ' ? { ...zoomDef, label: 'Zoom' } : zoomDef}
                value={values[zoomDef.key]}
                onChange={(val) => {
                  if (zoomDef.key === 'dollyZ' && values.cameraCustom !== 'on' && values.cameraCustom !== true) {
                    setValue('cameraCustom', 'on');
                  }
                  setValue(zoomDef.key, val);
                }}
              />
            )}
            {perspectiveDef && (
              <ControlRow
                def={perspectiveDef.key === 'fov' ? { ...perspectiveDef, label: 'Perspective' } : perspectiveDef}
                value={values[perspectiveDef.key]}
                onChange={(val) => {
                  if (perspectiveDef.key === 'fov' && values.cameraCustom !== 'on' && values.cameraCustom !== true) {
                    setValue('cameraCustom', 'on');
                  }
                  setValue(perspectiveDef.key, val);
                }}
              />
            )}
            {shadowDef && (
              <ControlRow
                def={shadowDef}
                value={values[shadowDef.key]}
                onChange={(val) => setValue(shadowDef.key, val)}
              />
            )}
            {extraCameraControls.length > 0 && (
              <div className="ctl-advanced">
                <button
                  type="button"
                  className="ctl-advanced-toggle"
                  aria-expanded={cameraAdvancedOpen}
                  onClick={() => setCameraAdvancedOpen((open) => !open)}
                >
                  Advanced camera <span>{cameraAdvancedOpen ? '−' : '+'}</span>
                </button>
                {cameraAdvancedOpen && extraCameraControls.map((def) => (
                  <ControlRow key={def.key} def={def} value={values[def.key]} onChange={(val) => setValue(def.key, val)} />
                ))}
              </div>
            )}
          </CollapsibleSection>
          <div className="hairline" />
        </div>
      )}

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

