'use client';

import { useRef, useState } from 'react';
import { Plus, Trash2, Eye, EyeOff, BookmarkPlus, Sparkles, Crosshair, RotateCcw } from 'lucide-react';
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

export default function StudioInspector() {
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
                  window.setTimeout(() => setMacroSavedNotice(false), 1800);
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

        {/* Entity-Level Displacement (moves/spreads/twists the entire template as one entity) */}
        {layer.kind === 'card-array' && (
          <>
            <CollapsibleSection title="Entity Displacement" defaultOpen={false}>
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
        <CollapsibleSection title="Surface Material" defaultOpen={false}>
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

        <div className="hairline" />

        {/* Robust Masking Suite (Shape / Text-as-Mask / 3D Portal Slice) */}
        <StudioMaskSection layer={layer} />

        {/* Modular '+' Behavior Stack */}
        <CollapsibleSection
          title="Behaviors"
          defaultOpen
          headerAction={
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

        {behPickerOpen && (
          <BehaviorPickerPopover
            anchorEl={addBehBtnRef.current}
            onSelect={(behaviorId) => addBehaviorToLayer(layer.id, behaviorId)}
            onClose={() => setBehPickerOpen(false)}
          />
        )}
      </aside>
    );
  }

  // 4. Shot Camera & Lighting Inspector (when no layer is selected)
  if (!shot) return null;
  return (
    <aside className="st-inspector" aria-label="Shot Inspector">
      <CollapsibleSection
        title={`${shot.name} · Camera & Stage`}
        defaultOpen
        headerAction={
          <button
            type="button"
            className="st-tree-act"
            title="Reset Camera Position & Angles"
            aria-label="Reset camera"
            onClick={(e) => {
              e.stopPropagation();
              updateShotCamera(shot.id, { fov: 45, distance: 1, x: 0, y: 0, z: 0, pan: 0, tilt: 0, roll: 0 });
            }}
          >
            <RotateCcw size={12} />
          </button>
        }
      >
        <ControlRow
          def={{ key: '_sdur', label: 'Duration', type: 'slider', min: 1, max: 30, step: 0.5, default: 6, unit: 's' }}
          value={shot.durationSec}
          onChange={(v) => setShotDuration(shot.id, Number(v))}
        />
        <div className="ctl-row">
          <label className="ctl-label">Camera Rig</label>
          <AppDropdown
            ariaLabel="Camera rig mode"
            value={shot.camera.mode}
            options={[
              { value: 'static', label: 'Static' },
              { value: 'sway', label: 'Gentle Parallax Sway' },
              { value: 'dolly', label: 'Slow Dolly' },
              { value: 'orbit', label: '3D Orbit' },
              { value: 'handheld', label: 'Handheld' },
              { value: 'keyframed', label: 'Keyframed' },
            ]}
            onChange={(val) => updateShotCamera(shot.id, { mode: val as any })}
          />
        </div>
        <ControlRow
          def={{ key: '_cfov', label: 'FOV', type: 'slider', min: 15, max: 110, step: 1, default: 45, unit: '°' }}
          value={shot.camera.fov}
          studioKeyframeTarget={{ kind: 'camera', id: shot.id, prop: 'fov' }}
          onChange={(v) => updateShotCamera(shot.id, { fov: Number(v) })}
        />
        <ControlRow
          def={{ key: '_cdist', label: 'Zoom', type: 'slider', min: 0.35, max: 3, step: 0.05, default: 1 }}
          value={shot.camera.distance}
          studioKeyframeTarget={{ kind: 'camera', id: shot.id, prop: 'distance' }}
          onChange={(v) => updateShotCamera(shot.id, { distance: Number(v) })}
        />
        <ControlRow
          def={{ key: '_cx', label: 'Camera X', type: 'slider', min: -1500, max: 1500, step: 5, default: 0, unit: 'px' }}
          value={shot.camera.x}
          studioKeyframeTarget={{ kind: 'camera', id: shot.id, prop: 'x' }}
          onChange={(v) => updateShotCamera(shot.id, { x: Number(v) })}
        />
        <ControlRow
          def={{ key: '_cy', label: 'Camera Y', type: 'slider', min: -1500, max: 1500, step: 5, default: 0, unit: 'px' }}
          value={shot.camera.y}
          studioKeyframeTarget={{ kind: 'camera', id: shot.id, prop: 'y' }}
          onChange={(v) => updateShotCamera(shot.id, { y: Number(v) })}
        />
        <ControlRow
          def={{ key: '_cz', label: 'Camera Z', type: 'slider', min: -1500, max: 1500, step: 5, default: 0, unit: 'px' }}
          value={shot.camera.z}
          studioKeyframeTarget={{ kind: 'camera', id: shot.id, prop: 'z' }}
          onChange={(v) => updateShotCamera(shot.id, { z: Number(v) })}
        />
        <ControlRow
          def={{ key: '_cpan', label: 'Pan (Yaw)', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°' }}
          value={shot.camera.pan}
          studioKeyframeTarget={{ kind: 'camera', id: shot.id, prop: 'pan' }}
          onChange={(v) => updateShotCamera(shot.id, { pan: Number(v) })}
        />
        <ControlRow
          def={{ key: '_ctilt', label: 'Tilt (Pitch)', type: 'slider', min: -85, max: 85, step: 1, default: 0, unit: '°' }}
          value={shot.camera.tilt}
          studioKeyframeTarget={{ kind: 'camera', id: shot.id, prop: 'tilt' }}
          onChange={(v) => updateShotCamera(shot.id, { tilt: Number(v) })}
        />
        <ControlRow
          def={{ key: '_croll', label: 'Roll', type: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°' }}
          value={shot.camera.roll}
          studioKeyframeTarget={{ kind: 'camera', id: shot.id, prop: 'roll' }}
          onChange={(v) => updateShotCamera(shot.id, { roll: Number(v) })}
        />
        <div className="ctl-row">
          <label className="ctl-label">Lighting</label>
          <AppDropdown
            ariaLabel="Studio lighting preset"
            value={shot.lighting.preset}
            options={[
              { value: 'softbox', label: 'Studio Softbox' },
              { value: 'twilight', label: 'Neon Twilight' },
              { value: 'warm', label: 'Golden Warm' },
              { value: 'dramatic', label: 'Dramatic Top' },
              { value: 'neon', label: 'Cyber Neon' },
            ]}
            onChange={(val) => updateShotLighting(shot.id, { preset: val as any })}
          />
        </div>
        <div className="ctl-row">
          <label className="ctl-label">Stage Floor</label>
          <AppDropdown
            ariaLabel="Reflective floor"
            value={shot.lighting.reflectiveFloor ? 'on' : 'off'}
            options={[
              { value: 'off', label: 'Off' },
              { value: 'on', label: 'Reflective Floor' },
            ]}
            onChange={(val) => updateShotLighting(shot.id, { reflectiveFloor: val === 'on' })}
          />
        </div>
        {shot.lighting.reflectiveFloor && (
          <>
            <ControlRow
              def={{ key: '_flrOp', label: 'Reflection', type: 'slider', min: 10, max: 95, step: 1, default: 55, unit: '%' }}
              value={Math.round((shot.lighting.floorOpacity ?? 0.55) * 100)}
              onChange={(v) => updateShotLighting(shot.id, { floorOpacity: Number(v) / 100 })}
            />
            <ControlRow
              def={{ key: '_flrY', label: 'Floor Y', type: 'slider', min: -400, max: 250, step: 5, default: 0, unit: 'px' }}
              value={shot.lighting.floorOffsetY ?? 0}
              onChange={(v) => updateShotLighting(shot.id, { floorOffsetY: Number(v) })}
            />
            <div className="ctl-row">
              <label className="ctl-label">Floor Tint</label>
              <ColorPickerTrigger
                value={shot.lighting.floorTint ?? '#101116'}
                onChangeSolid={(hex) => updateShotLighting(shot.id, { floorTint: hex })}
              />
            </div>
          </>
        )}
      </CollapsibleSection>

      <div className="hairline" />

      <CollapsibleSection title="Depth of Field (Bokeh)" defaultOpen={shot.camera.dofEnabled}>
        <div className="ctl-row">
          <label className="ctl-label">Bokeh DoF</label>
          <AppDropdown
            ariaLabel="Depth of field"
            value={shot.camera.dofEnabled ? 'on' : 'off'}
            options={[
              { value: 'off', label: 'Off' },
              { value: 'on', label: 'On (Optical Bokeh)' },
            ]}
            onChange={(val) => updateShotCamera(shot.id, { dofEnabled: val === 'on' })}
          />
        </div>
        {shot.camera.dofEnabled && (() => {
          const focusPct = Math.max(2, Math.min(98, ((shot.camera.focusDistance - 100) / (4000 - 100)) * 100));
          const zoneHalf = Math.max(4, Math.min(28, (shot.camera.aperture / 16) * 26));
          const baseDist = (composition.height / 2) / Math.tan(((shot.camera.fov || 45) * Math.PI / 180) / 2);
          const camZ = shot.camera.z + baseDist * (shot.camera.distance || 1);
          const visibleLayers = shot.layers.filter((l) => l.visible);
          return (
            <>
              <div className="st-dof-rack">
                <div className="st-dof-rack-head">
                  <button
                    type="button"
                    className={`st-dof-pick-btn ${dofPickMode ? 'is-active' : ''}`}
                    onClick={() => setDofPickMode(!dofPickMode)}
                    aria-pressed={dofPickMode}
                  >
                    <Crosshair size={12} />
                    <span>{dofPickMode ? 'Click object on canvas…' : 'Pick Focus on Canvas'}</span>
                  </button>
                  <span className="ctl-value">f/{shot.camera.aperture.toFixed(1)}</span>
                </div>
                <div className="st-dof-meter" aria-hidden="true">
                  <div
                    className="st-dof-meter-zone"
                    style={{
                      left: `${Math.max(0, focusPct - zoneHalf)}%`,
                      width: `${Math.min(100, zoneHalf * 2)}%`,
                    }}
                  />
                  <div className="st-dof-meter-pin" style={{ left: `${focusPct}%` }} />
                </div>
                <div className="st-dof-meter-labels">
                  <span>Near</span>
                  <span>Focal Plane · {Math.round(shot.camera.focusDistance)}px</span>
                  <span>Far</span>
                </div>
                {visibleLayers.length > 0 && (
                  <div className="st-dof-targets">
                    {visibleLayers.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        className="st-dof-target-chip"
                        title={`Snap focal plane onto ${l.name}`}
                        onClick={() => {
                          const targetDist = Math.max(100, Math.min(4000, Math.round(Math.abs(camZ - l.transform.z))));
                          updateShotCamera(shot.id, { dofEnabled: true, focusDistance: targetDist, focusLayerId: l.id });
                          setDofPickMode(false);
                        }}
                      >
                        Focus: {l.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <ControlRow
                def={{ key: '_fd', label: 'Focus Dist', type: 'slider', min: 100, max: 4000, step: 10, default: 800, unit: 'px' }}
                value={shot.camera.focusDistance}
                studioKeyframeTarget={{ kind: 'camera', id: shot.id, prop: 'focusDistance' }}
                onChange={(v) => updateShotCamera(shot.id, { focusDistance: Number(v) })}
              />
              <ControlRow
                def={{ key: '_ap', label: 'Aperture', type: 'slider', min: 1.4, max: 16, step: 0.2, default: 2.8 }}
                value={shot.camera.aperture}
                studioKeyframeTarget={{ kind: 'camera', id: shot.id, prop: 'aperture' }}
                onChange={(v) => updateShotCamera(shot.id, { aperture: Number(v) })}
              />
              <div className="ctl-row">
                <label className="ctl-label">Bokeh Shape</label>
                <AppDropdown
                  ariaLabel="Bokeh shape"
                  value={shot.camera.bokehShape}
                  options={[
                    { value: 'circle', label: 'Circular' },
                    { value: 'hex', label: 'Hexagonal' },
                    { value: 'anamorphic', label: 'Anamorphic Oval' },
                  ]}
                  onChange={(val) => updateShotCamera(shot.id, { bokehShape: val as any })}
                />
              </div>
            </>
          );
        })()}
      </CollapsibleSection>
    </aside>
  );
}
