'use client';

import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2, Eye, EyeOff, BookmarkPlus, Sparkles, Crosshair } from 'lucide-react';
import { useStudioStore } from '@/store/useStudioStore';
import { useSceneStore } from '@/store/useSceneStore';
import { getBehaviorDef } from '@/lib/behaviors';
import { saveLayerAsMacro } from '@/lib/studio';
import { CARD_MATERIAL_OPTIONS, type CardMaterialId } from '@/lib/materials';
import { ControlRow } from '@/components/Controls';
import CollapsibleSection from '@/components/CollapsibleSection';
import AppDropdown from '@/components/AppDropdown';
import { ColorPickerTrigger } from '@/components/color-picker';
import RotationBall from '@/components/RotationBall';
import BehaviorPickerPopover from './BehaviorPickerPopover';
import StudioCardOverrideInspector from './StudioCardOverrideInspector';
import StudioLayoutSection from './StudioLayoutSection';
import StudioMaskSection from './StudioMaskSection';
import StudioCustomMaterialModal from './StudioCustomMaterialModal';
import LayerTransitionsSection from './LayerTransitionsSection';
import ShotInspectorSection from './ShotInspectorSection';
import EffectsPanel from '@/components/EffectsPanel';

type StudioLayerToolId = 'displacement' | 'material' | 'mask' | 'transitions' | 'behaviors';

export default function StudioInspector() {
  const [addedToolsByLayer, setAddedToolsByLayer] = useState<Record<string, StudioLayerToolId[]>>({});
  const macroTimerRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (macroTimerRef.current !== null) window.clearTimeout(macroTimerRef.current);
  }, []);
  const composition = useStudioStore((s) => s.composition);
  const selectedLayerId = useStudioStore((s) => s.selectedLayerId);
  const selectedCardIndex = useStudioStore((s) => s.selectedCardIndex);
  const selectedMorphId = useStudioStore((s) => s.selectedMorphId);

  const updateShotCamera = useStudioStore((s) => s.updateShotCamera);
  const updateShotLighting = useStudioStore((s) => s.updateShotLighting);
  const setShotDuration = useStudioStore((s) => s.setShotDuration);
  const dofPickMode = useStudioStore((s) => s.dofPickMode);
  const setDofPickMode = useStudioStore((s) => s.setDofPickMode);
  const upsertMorphBridge = useStudioStore((s) => s.upsertMorphBridge);
  const removeMorphBridge = useStudioStore((s) => s.removeMorphBridge);

  const updateLayer = useStudioStore((s) => s.updateLayer);
  const updateLayerTransform = useStudioStore((s) => s.updateLayerTransform);
  const updateLayerDisplacement = useStudioStore((s) => s.updateLayerDisplacement);
  const removeLayer = useStudioStore((s) => s.removeLayer);

  const addBehaviorToLayer = useStudioStore((s) => s.addBehaviorToLayer);
  const updateBehaviorParam = useStudioStore((s) => s.updateBehaviorParam);
  const toggleBehavior = useStudioStore((s) => s.toggleBehavior);
  const removeBehaviorFromLayer = useStudioStore((s) => s.removeBehaviorFromLayer);

  const assets = useSceneStore((s) => s.assets);
  const realAssets = assets.filter((a) => a.origin !== 'demo' && a.url);

  const [behPickerOpen, setBehPickerOpen] = useState(false);
  const [customMatOpen, setCustomMatOpen] = useState(false);
  const [macroSavedNotice, setMacroSavedNotice] = useState(false);
  const addBehBtnRef = useRef<HTMLButtonElement>(null);

  const shot = composition.shots.find((s) => s.id === composition.activeShotId) ?? composition.shots[0];
  const morph = selectedMorphId ? composition.morphs.find((m) => m.id === selectedMorphId) : null;
  const layer = shot?.layers.find((l) => l.id === selectedLayerId) ?? null;

  // 1. Morph Bridge Inspector
  if (morph) {
    return (
      <aside className="st-inspector" aria-label="Morph Inspector">
        <CollapsibleSection title="Shot Morph Transition" defaultOpen>
          <div className="ctl-row">
            <label className="ctl-label">Style</label>
            <AppDropdown
              ariaLabel="Morph style"
              value={morph.style}
              options={[
                { value: 'direct', label: 'Direct' },
                { value: 'arc', label: 'Arc Lift' },
                { value: 'swirl', label: '3D Swirl' },
                { value: 'cascade', label: 'Cascade' },
              ]}
              onChange={(val) => upsertMorphBridge(morph.fromShotId, morph.toShotId, { style: val as any })}
            />
          </div>
          <ControlRow
            def={{ key: '_mdur', label: 'Duration', type: 'slider', min: 0.2, max: 3, step: 0.05, default: 0.75, unit: 's' }}
            value={morph.durationSec}
            onChange={(v) => upsertMorphBridge(morph.fromShotId, morph.toShotId, { durationSec: Number(v) })}
          />
          <ControlRow
            def={{ key: '_marc', label: 'Arc Lift', type: 'slider', min: -250, max: 250, step: 5, default: 90, unit: 'px' }}
            value={morph.arcLift}
            onChange={(v) => upsertMorphBridge(morph.fromShotId, morph.toShotId, { arcLift: Number(v) })}
          />
          <ControlRow
            def={{ key: '_mstag', label: 'Stagger', type: 'slider', min: 0, max: 0.8, step: 0.02, default: 0.28 }}
            value={morph.stagger}
            onChange={(v) => upsertMorphBridge(morph.fromShotId, morph.toShotId, { stagger: Number(v) })}
          />
          <button
            type="button"
            className="btn full"
            style={{ color: 'var(--error)', marginTop: 6 }}
            onClick={() => removeMorphBridge(morph.id)}
          >
            Remove Morph Bridge
          </button>
        </CollapsibleSection>
      </aside>
    );
  }

  // 2. Individual Card Override Inspector (with per-card '+' Behaviors)
  if (layer && layer.kind === 'card-array' && selectedCardIndex !== null) {
    return <StudioCardOverrideInspector layer={layer} cardIndex={selectedCardIndex} />;
  }

  // 3. Selected Layer Inspector (Card Array / Standalone Media / Text / Shape)
  if (layer && layer.kind === 'adjustment') {
    return (
      <aside className="st-inspector" aria-label="Effect Layer Inspector">
        <CollapsibleSection
          title={layer.name}
          defaultOpen
          headerAction={
            <button
              type="button"
              className="st-tree-act danger"
              title="Delete Effect Layer"
              onClick={() => removeLayer(layer.id)}
            >
              <Trash2 size={13} />
            </button>
          }
        >
          <div className="ctl-hint">
            Applies post-processing effects across <b>{shot?.name ?? 'this shot'}</b>. Add or adjust effects below.
          </div>
        </CollapsibleSection>
        <div className="hairline" />
        <EffectsPanel />
      </aside>
    );
  }

  if (layer) {
    return (
      <aside className="st-inspector" aria-label="Layer Inspector">
        {/* Layer Essentials & 3D Depth */}
        <CollapsibleSection
          title={layer.name}
          defaultOpen
          headerAction={
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              {shot && (
                <button
                  type="button"
                  className={`st-tree-act ${shot.camera.dofEnabled && shot.camera.focusLayerId === layer.id ? 'is-active' : ''}`}
                  title="Rack Depth-of-Field Bokeh Focus onto this layer"
                  aria-label={`Rack Depth-of-Field focus onto ${layer.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    const baseDist = (composition.height / 2) / Math.tan(((shot.camera.fov || 45) * Math.PI / 180) / 2);
                    const camZ = shot.camera.z + baseDist * (shot.camera.distance || 1);
                    const targetDist = Math.max(100, Math.min(4000, Math.round(Math.abs(camZ - layer.transform.z))));
                    updateShotCamera(shot.id, { dofEnabled: true, focusDistance: targetDist, focusLayerId: layer.id });
                  }}
                >
                  <Crosshair size={13} />
                </button>
              )}
              <button
                type="button"
                className="st-tree-act"
                title={macroSavedNotice ? 'Saved to My Macros!' : 'Save Layer as Reusable Template Macro'}
                aria-label={`Save ${layer.name} as Macro`}
                onClick={(e) => {
                  e.stopPropagation();
                  saveLayerAsMacro(layer.name, layer);
                  setMacroSavedNotice(true);
                  if (macroTimerRef.current !== null) window.clearTimeout(macroTimerRef.current);
                  macroTimerRef.current = window.setTimeout(() => {
                    macroTimerRef.current = null;
                    setMacroSavedNotice(false);
                  }, 1800);
                }}
              >
                <BookmarkPlus size={13} style={macroSavedNotice ? { color: 'var(--success)' } : undefined} />
              </button>
              <button
                type="button"
                className="st-tree-act danger"
                aria-label={`Remove ${layer.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  removeLayer(layer.id);
                }}
              >
                <Trash2 size={13} />
              </button>
            </div>
          }
        >
          {/* Direct-manipulation 2D XY spatial pad + 3-axis 3D Rotation Trackball */}
          <ControlRow
            def={{ key: '_lxy', label: 'Position', type: 'xypad', min: -900, max: 900, step: 2, default: { x: 0, y: 0 } }}
            value={{ x: layer.transform.x, y: layer.transform.y }}
            studioKeyframeTarget={{ kind: 'layer', id: layer.id, prop: 'x' }}
            onChange={(v) => {
              if (v && typeof v === 'object' && 'x' in v && 'y' in v) {
                updateLayerTransform(layer.id, {
                  x: Math.round(Number((v as { x: number; y: number }).x) || 0),
                  y: Math.round(Number((v as { x: number; y: number }).y) || 0),
                });
              }
            }}
          />
          <div className="ctl-row" style={{ alignItems: 'flex-start', marginTop: 6, marginBottom: 6 }}>
            <label className="ctl-label" style={{ paddingTop: 4 }}>3D Rotate</label>
            <RotationBall
              value={{ x: layer.transform.rx ?? 0, y: layer.transform.ry ?? 0, z: layer.transform.rz ?? 0 }}
              onChange={(rot) => updateLayerTransform(layer.id, { rx: rot.x, ry: rot.y, rz: rot.z })}
            />
          </div>
          <ControlRow
            def={{ key: '_lz', label: 'Z Depth', type: 'slider', min: -1200, max: 1200, step: 5, default: 0, unit: 'px' }}
            value={layer.transform.z}
            studioKeyframeTarget={{ kind: 'layer', id: layer.id, prop: 'z' }}
            onChange={(v) => updateLayerTransform(layer.id, { z: Number(v) })}
          />
          <ControlRow
            def={{ key: '_lsc', label: 'Scale', type: 'slider', min: 0.1, max: 3, step: 0.05, default: 1 }}
            value={layer.transform.scale}
            studioKeyframeTarget={{ kind: 'layer', id: layer.id, prop: 'scale' }}
            onChange={(v) => updateLayerTransform(layer.id, { scale: Number(v) })}
          />
          <ControlRow
            def={{ key: '_lop', label: 'Opacity', type: 'slider', min: 0, max: 100, step: 1, default: 100, unit: '%' }}
            value={Math.round(layer.transform.opacity * 100)}
            studioKeyframeTarget={{ kind: 'layer', id: layer.id, prop: 'opacity' }}
            onChange={(v) => updateLayerTransform(layer.id, { opacity: Number(v) / 100 })}
          />
          <div className="ctl-row">
            <label className="ctl-label">Depth Mode</label>
            <AppDropdown
              ariaLabel="Layer depth mode"
              value={layer.keep2DOverlay ? '2d' : '3d'}
              options={[
                { value: '3d', label: 'Shared 3D Depth' },
                { value: '2d', label: '2D Overlay (Always Front)' },
              ]}
              onChange={(val) => updateLayer(layer.id, { keep2DOverlay: val === '2d' })}
            />
          </div>
          <div className="ctl-row">
            <label className="ctl-label">Blend Mode</label>
            <AppDropdown
              ariaLabel="Layer blend mode"
              value={layer.blend ?? 'normal'}
              options={[
                { value: 'normal', label: 'Normal' },
                { value: 'screen', label: 'Screen' },
                { value: 'multiply', label: 'Multiply' },
                { value: 'overlay', label: 'Overlay' },
                { value: 'add', label: 'Add (Glow)' },
              ]}
              onChange={(val) => updateLayer(layer.id, { blend: val as any })}
            />
          </div>
          <ControlRow
            def={{ key: '_lin', label: 'In Frame', type: 'slider', min: 0, max: Math.max(1, Math.round((shot?.durationSec ?? 6) * (composition.fps || 30)) - 1), step: 1, default: 0, unit: '' }}
            value={layer.inFrame ?? 0}
            onChange={(v) => {
              const inF = Math.max(0, Math.round(Number(v)));
              updateLayer(layer.id, { inFrame: inF, outFrame: Math.max(inF + 1, layer.outFrame) });
            }}
          />
          <ControlRow
            def={{ key: '_lout', label: 'Out Frame', type: 'slider', min: 1, max: Math.max(1, Math.round((shot?.durationSec ?? 6) * (composition.fps || 30))), step: 1, default: Math.round((shot?.durationSec ?? 6) * (composition.fps || 30)), unit: '' }}
            value={layer.outFrame ?? Math.round((shot?.durationSec ?? 6) * (composition.fps || 30))}
            onChange={(v) => {
              const outF = Math.max((layer.inFrame ?? 0) + 1, Math.round(Number(v)));
              updateLayer(layer.id, { outFrame: outF });
            }}
          />
        </CollapsibleSection>

        <div className="hairline" />

        {/* Standalone Media Source Picker (no re-import needed) */}
        {layer.kind === 'media' && (
          <>
            <CollapsibleSection title="Media Source" defaultOpen>
              <div className="ctl-row">
                <label className="ctl-label">Asset</label>
                <AppDropdown
                  ariaLabel="Media asset"
                  value={layer.mediaAssetId ?? ''}
                  options={[
                    { value: '', label: 'Placeholder' },
                    ...realAssets.map((a) => ({ value: a.id, label: a.name })),
                  ]}
                  onChange={(val) => updateLayer(layer.id, { mediaAssetId: val || undefined })}
                />
              </div>
            </CollapsibleSection>
            <div className="hairline" />
          </>
        )}

        {/* Text Layer Settings */}
        {layer.kind === 'text' && layer.textConfig && (
          <>
            <CollapsibleSection title="Typography" defaultOpen>
              <textarea
                className="field"
                style={{ height: 64, padding: '8px 10px', resize: 'vertical' }}
                value={layer.textConfig.content}
                onChange={(e) =>
                  updateLayer(layer.id, { textConfig: { ...layer.textConfig!, content: e.target.value } })
                }
              />
              <ControlRow
                def={{ key: '_tsize', label: 'Size', type: 'slider', min: 16, max: 220, step: 2, default: 64, unit: 'px' }}
                value={layer.textConfig.fontSize}
                onChange={(v) =>
                  updateLayer(layer.id, { textConfig: { ...layer.textConfig!, fontSize: Number(v) } })
                }
              />
              <div className="ctl-row">
                <label className="ctl-label">Color</label>
                <ColorPickerTrigger
                  value={layer.textConfig.color}
                  onChangeSolid={(hex) =>
                    updateLayer(layer.id, { textConfig: { ...layer.textConfig!, color: hex } })
                  }
                />
              </div>
              <ControlRow
                def={{ key: '_tstrk', label: 'Stroke', type: 'slider', min: 0, max: 14, step: 0.5, default: 0, unit: 'px' }}
                value={layer.textConfig.strokeWidth ?? 0}
                onChange={(v) =>
                  updateLayer(layer.id, { textConfig: { ...layer.textConfig!, strokeWidth: Number(v) } })
                }
              />
              <ControlRow
                def={{ key: '_tshd', label: 'Shadow', type: 'slider', min: 0, max: 32, step: 1, default: 0, unit: 'px' }}
                value={layer.textConfig.shadowBlur ?? 0}
                onChange={(v) =>
                  updateLayer(layer.id, { textConfig: { ...layer.textConfig!, shadowBlur: Number(v) } })
                }
              />
              <div className="ctl-row">
                <label className="ctl-label">Custom Font</label>
                <label className="upload" style={{ flex: 1, textAlign: 'center' }}>
                  <input
                    type="file"
                    accept=".woff2,.woff,.ttf,.otf"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const cleaned = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9 _-]/g, '').trim();
                        const fontName = cleaned || 'CustomFont';
                        const buf = await file.arrayBuffer();
                        const face = new FontFace(fontName, buf);
                        const loaded = await face.load();
                        document.fonts.add(loaded);
                        const freshComp = useStudioStore.getState().composition;
                        const freshShot = freshComp.shots.find((s) => s.id === freshComp.activeShotId) ?? freshComp.shots[0];
                        const freshLayer = freshShot?.layers.find((l) => l.id === layer.id);
                        if (freshLayer?.textConfig) {
                          updateLayer(layer.id, { textConfig: { ...freshLayer.textConfig, font: fontName } });
                        }
                      } catch (err) {
                        console.warn('Custom font load failed:', err);
                      }
                      e.target.value = '';
                    }}
                  />
                  <span>{layer.textConfig.font} · Upload…</span>
                </label>
              </div>
            </CollapsibleSection>
            <div className="hairline" />
          </>
        )}

        {/* Shape Layer Settings */}
        {layer.kind === 'shape' && layer.shapeConfig && (
          <>
            <CollapsibleSection title="Shape" defaultOpen>
              <div className="ctl-row">
                <label className="ctl-label">Type</label>
                <AppDropdown
                  ariaLabel="Shape type"
                  value={layer.shapeConfig.shape}
                  options={[
                    { value: 'pill', label: 'Pill' },
                    { value: 'rect', label: 'Rectangle' },
                    { value: 'circle', label: 'Circle' },
                    { value: 'arch', label: 'Arch' },
                    { value: 'line', label: 'Line' },
                    { value: 'orb', label: 'Glow Orb' },
                  ]}
                  onChange={(val) =>
                    updateLayer(layer.id, { shapeConfig: { ...layer.shapeConfig!, shape: val as any } })
                  }
                />
              </div>
              <ControlRow
                def={{ key: '_sw', label: 'Width', type: 'slider', min: 40, max: 900, step: 4, default: 280, unit: 'px' }}
                value={layer.shapeConfig.width}
                onChange={(v) =>
                  updateLayer(layer.id, { shapeConfig: { ...layer.shapeConfig!, width: Number(v) } })
                }
              />
              <ControlRow
                def={{ key: '_sh', label: 'Height', type: 'slider', min: 40, max: 900, step: 4, default: 120, unit: 'px' }}
                value={layer.shapeConfig.height}
                onChange={(v) =>
                  updateLayer(layer.id, { shapeConfig: { ...layer.shapeConfig!, height: Number(v) } })
                }
              />
              <div className="ctl-row">
                <label className="ctl-label">Fill</label>
                <ColorPickerTrigger
                  value={layer.shapeConfig.fill}
                  onChangeSolid={(hex) =>
                    updateLayer(layer.id, { shapeConfig: { ...layer.shapeConfig!, fill: hex } })
                  }
                />
              </div>
            </CollapsibleSection>
            <div className="hairline" />
          </>
        )}

        {/* Procedural Layout Builder OR Full Deconstructed Template Parameters */}
        <StudioLayoutSection layer={layer} />

        {(() => {
          const added = addedToolsByLayer[layer.id] ?? [];
          const hasDisp =
            layer.kind === 'card-array' &&
            Boolean(
              layer.displacement &&
                (layer.displacement.x !== 0 ||
                  layer.displacement.y !== 0 ||
                  layer.displacement.z !== 0 ||
                  layer.displacement.spread !== 1 ||
                  layer.displacement.twist !== 0)
            );
          const hasMat = Boolean((layer.material && layer.material.id !== 'none') || layer.customMaterial);
          const hasMask = Boolean(layer.mask?.enabled || (layer.mask?.kind && layer.mask.kind !== 'none'));
          const hasTrans = Boolean(
            (layer.entrance?.preset && layer.entrance.preset !== 'none') ||
              (layer.exit?.preset && layer.exit.preset !== 'none')
          );
          const hasBeh = layer.behaviors.length > 0;

          const showDisp = layer.kind === 'card-array' && (hasDisp || added.includes('displacement'));
          const showMat = hasMat || added.includes('material');
          const showMask = hasMask || added.includes('mask');
          const showTrans = hasTrans || added.includes('transitions');
          const showBeh = hasBeh || added.includes('behaviors');

          const addTool = (id: StudioLayerToolId) => {
            setAddedToolsByLayer((prev) => ({
              ...prev,
              [layer.id]: prev[layer.id]?.includes(id) ? prev[layer.id] : [...(prev[layer.id] ?? []), id],
            }));
          };

          const removeTool = (id: StudioLayerToolId) => {
            setAddedToolsByLayer((prev) => ({
              ...prev,
              [layer.id]: (prev[layer.id] ?? []).filter((t) => t !== id),
            }));
            if (id === 'displacement') {
              updateLayer(layer.id, { displacement: { x: 0, y: 0, z: 0, spread: 1, twist: 0 } });
            } else if (id === 'material') {
              updateLayer(layer.id, { material: undefined, customMaterial: undefined });
            } else if (id === 'mask') {
              updateLayer(layer.id, { mask: undefined });
            } else if (id === 'transitions') {
              updateLayer(layer.id, { entrance: undefined, exit: undefined });
            } else if (id === 'behaviors') {
              updateLayer(layer.id, { behaviors: [] });
            }
          };

          const availableTools: { id: StudioLayerToolId; label: string }[] = [
            ...(layer.kind === 'card-array' && !showDisp
              ? [{ id: 'displacement' as const, label: 'Entity Displacement' }]
              : []),
            ...(!showMat ? [{ id: 'material' as const, label: 'Surface Material' }] : []),
            ...(!showMask ? [{ id: 'mask' as const, label: 'Masking' }] : []),
            ...(!showTrans ? [{ id: 'transitions' as const, label: 'Entrance & Exit' }] : []),
            ...(!showBeh ? [{ id: 'behaviors' as const, label: 'Behaviors' }] : []),
          ];

          return (
            <>
              {/* Entity-Level Displacement (moves/spreads/twists the entire template as one entity) */}
              {showDisp && (
                <>
                  <CollapsibleSection
                    title="Entity Displacement"
                    defaultOpen
                    headerAction={
                      <button
                        type="button"
                        className="st-tree-act danger"
                        title="Remove Entity Displacement tool"
                        aria-label="Remove Entity Displacement tool"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeTool('displacement');
                        }}
                      >
                        <Trash2 size={12} />
                      </button>
                    }
                  >
                    <ControlRow
                      def={{ key: '_dx', label: 'Displace X', type: 'slider', min: -900, max: 900, step: 2, default: 0, unit: 'px' }}
                      value={layer.displacement?.x ?? 0}
                      studioKeyframeTarget={{ kind: 'layer', id: layer.id, prop: 'disp.x' }}
                      onChange={(v) => updateLayerDisplacement(layer.id, { x: Number(v) })}
                    />
                    <ControlRow
                      def={{ key: '_dy', label: 'Displace Y', type: 'slider', min: -900, max: 900, step: 2, default: 0, unit: 'px' }}
                      value={layer.displacement?.y ?? 0}
                      studioKeyframeTarget={{ kind: 'layer', id: layer.id, prop: 'disp.y' }}
                      onChange={(v) => updateLayerDisplacement(layer.id, { y: Number(v) })}
                    />
                    <ControlRow
                      def={{ key: '_dz', label: 'Displace Z', type: 'slider', min: -1200, max: 1200, step: 5, default: 0, unit: 'px' }}
                      value={layer.displacement?.z ?? 0}
                      studioKeyframeTarget={{ kind: 'layer', id: layer.id, prop: 'disp.z' }}
                      onChange={(v) => updateLayerDisplacement(layer.id, { z: Number(v) })}
                    />
                    <ControlRow
                      def={{ key: '_dspr', label: 'Spread', type: 'slider', min: 0.2, max: 3, step: 0.05, default: 1 }}
                      value={layer.displacement?.spread ?? 1}
                      studioKeyframeTarget={{ kind: 'layer', id: layer.id, prop: 'disp.spread' }}
                      onChange={(v) => updateLayerDisplacement(layer.id, { spread: Number(v) })}
                    />
                    <ControlRow
                      def={{ key: '_dtw', label: 'Twist', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°' }}
                      value={layer.displacement?.twist ?? 0}
                      studioKeyframeTarget={{ kind: 'layer', id: layer.id, prop: 'disp.twist' }}
                      onChange={(v) => updateLayerDisplacement(layer.id, { twist: Number(v) })}
                    />
                  </CollapsibleSection>
                  <div className="hairline" />
                </>
              )}

              {/* Surface Material */}
              {showMat && (
                <>
                  <CollapsibleSection
                    title="Surface Material"
                    defaultOpen
                    headerAction={
                      <button
                        type="button"
                        className="st-tree-act danger"
                        title="Remove Surface Material tool"
                        aria-label="Remove Surface Material tool"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeTool('material');
                        }}
                      >
                        <Trash2 size={12} />
                      </button>
                    }
                  >
                    <div className="ctl-row">
                      <label className="ctl-label">Material</label>
                      <AppDropdown
                        ariaLabel="Layer surface material"
                        value={layer.material?.id ?? 'none'}
                        options={CARD_MATERIAL_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
                        onChange={(val) =>
                          updateLayer(layer.id, {
                            material: val === 'none' ? undefined : { id: val as CardMaterialId, intensity: 0.75, scale: 0.5 },
                            customMaterial: undefined,
                          })
                        }
                      />
                    </div>
                    {layer.material && layer.material.id !== 'none' && !layer.customMaterial && (
                      <ControlRow
                        def={{ key: '_mi', label: 'Strength', type: 'slider', min: 0, max: 100, step: 1, default: 75, unit: '%' }}
                        value={Math.round((layer.material.intensity ?? 0.75) * 100)}
                        onChange={(v) =>
                          updateLayer(layer.id, { material: { ...layer.material!, intensity: Number(v) / 100 } })
                        }
                      />
                    )}
                    <div className="ctl-row" style={{ marginTop: 4 }}>
                      <label className="ctl-label">Shader</label>
                      <button
                        type="button"
                        className="btn"
                        style={{ flex: 1, justifyContent: 'center' }}
                        onClick={() => setCustomMatOpen(true)}
                      >
                        <Sparkles size={12} />
                        {layer.customMaterial ? `Custom: ${layer.customMaterial.name}` : 'Custom Shader…'}
                      </button>
                    </div>
                  </CollapsibleSection>
                  <div className="hairline" />
                </>
              )}

              {customMatOpen && (
                <StudioCustomMaterialModal
                  initial={layer.customMaterial}
                  onApply={(preset) =>
                    updateLayer(layer.id, {
                      customMaterial: preset,
                      material: preset ? undefined : layer.material,
                    })
                  }
                  onClose={() => setCustomMatOpen(false)}
                />
              )}

              {/* Robust Masking Suite (Shape / Text-as-Mask / 3D Portal Slice) */}
              {showMask && <StudioMaskSection layer={layer} onRemove={() => removeTool('mask')} />}

              {/* Entrance & Exit Animations (deletable) */}
              {showTrans && <LayerTransitionsSection layer={layer} onRemove={() => removeTool('transitions')} />}

              {/* Modular '+' Behavior Stack */}
              {showBeh && (
                <>
                  <CollapsibleSection
                    title="Behaviors"
                    defaultOpen
                    headerAction={
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <button
                          ref={addBehBtnRef}
                          type="button"
                          className="st-plus-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            setBehPickerOpen((v) => !v);
                          }}
                          title="Add Behavior or Parameter Module"
                          aria-label="Add Behavior"
                        >
                          <Plus size={13} />
                          <span>Add</span>
                        </button>
                        <button
                          type="button"
                          className="st-tree-act danger"
                          title="Remove Behaviors tool"
                          aria-label="Remove Behaviors tool"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeTool('behaviors');
                          }}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    }
                  >
                    {layer.behaviors.length === 0 ? (
                      <div className="ctl-hint">
                        Click <b>+ Add</b> to stack Rotate, Wave, Float, Orbit, Parallax, Depth Fade, or Deform behaviors.
                      </div>
                    ) : (
                      layer.behaviors.map((inst) => {
                        const def = getBehaviorDef(inst.behaviorId);
                        if (!def) return null;
                        return (
                          <div key={inst.instanceId} className={`st-beh-card ${!inst.enabled ? 'is-muted' : ''}`}>
                            <div className="st-beh-card-head">
                              <span>{def.label}</span>
                              <div className="st-beh-card-acts">
                                <button
                                  type="button"
                                  className="st-tree-act"
                                  aria-label={inst.enabled ? 'Disable behavior' : 'Enable behavior'}
                                  onClick={() => toggleBehavior(layer.id, inst.instanceId)}
                                >
                                  {inst.enabled ? <Eye size={12} /> : <EyeOff size={12} />}
                                </button>
                                <button
                                  type="button"
                                  className="st-tree-act danger"
                                  aria-label={`Remove ${def.label}`}
                                  onClick={() => removeBehaviorFromLayer(layer.id, inst.instanceId)}
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </div>
                            {inst.enabled && def.params.map((p) => (
                              <ControlRow
                                key={p.key}
                                def={p}
                                value={inst.values[p.key]}
                                studioKeyframeTarget={{ kind: 'layer', id: layer.id, prop: `beh.${inst.instanceId}.${p.key}` }}
                                onChange={(val) => updateBehaviorParam(layer.id, inst.instanceId, p.key, val)}
                              />
                            ))}
                          </div>
                        );
                      })
                    )}
                  </CollapsibleSection>
                  <div className="hairline" />
                </>
              )}

              {behPickerOpen && (
                <BehaviorPickerPopover
                  anchorEl={addBehBtnRef.current}
                  onSelect={(behaviorId) => addBehaviorToLayer(layer.id, behaviorId)}
                  onClose={() => setBehPickerOpen(false)}
                />
              )}

              {/* Tools Section to include removable parameter modules */}
              <CollapsibleSection title="Tools" defaultOpen>
                {availableTools.length === 0 ? (
                  <div className="ctl-hint">All tools are active on this layer.</div>
                ) : (
                  <div className="st-tools-grid">
                    {availableTools.map((tool) => (
                      <button
                        key={tool.id}
                        type="button"
                        className="st-tool-chip"
                        onClick={() => addTool(tool.id)}
                      >
                        <Plus size={11} />
                        <span>{tool.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </CollapsibleSection>
            </>
          );
        })()}
      </aside>
    );
  }

  // 4. Shot Camera & Lighting Inspector (when no layer is selected)
  if (!shot) return null;
  return <ShotInspectorSection shot={shot} composition={composition} />;
}
