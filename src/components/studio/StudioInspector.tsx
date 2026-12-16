'use client';

import { useRef, useState } from 'react';
import { Plus, Trash2, Eye, EyeOff, BookmarkPlus, Sparkles } from 'lucide-react';
import { useStudioStore } from '@/store/useStudioStore';
import { useSceneStore } from '@/store/useSceneStore';
import { getBehaviorDef } from '@/lib/behaviors';
import { saveLayerAsMacro } from '@/lib/studio';
import { CARD_MATERIAL_OPTIONS, type CardMaterialId } from '@/lib/materials';
import { ControlRow } from '@/components/Controls';
import CollapsibleSection from '@/components/CollapsibleSection';
import AppDropdown from '@/components/AppDropdown';
import { ColorPickerTrigger } from '@/components/color-picker';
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
  const upsertMorphBridge = useStudioStore((s) => s.upsertMorphBridge);
  const removeMorphBridge = useStudioStore((s) => s.removeMorphBridge);

  const updateLayer = useStudioStore((s) => s.updateLayer);
  const updateLayerTransform = useStudioStore((s) => s.updateLayerTransform);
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
            style={{ color: '#ef4444', marginTop: 6 }}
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
                <BookmarkPlus size={13} style={macroSavedNotice ? { color: '#34d399' } : undefined} />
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
          <ControlRow
            def={{ key: '_lx', label: 'X', type: 'slider', min: -900, max: 900, step: 2, default: 0, unit: 'px' }}
            value={layer.transform.x}
            onChange={(v) => updateLayerTransform(layer.id, { x: Number(v) })}
          />
          <ControlRow
            def={{ key: '_ly', label: 'Y', type: 'slider', min: -900, max: 900, step: 2, default: 0, unit: 'px' }}
            value={layer.transform.y}
            onChange={(v) => updateLayerTransform(layer.id, { y: Number(v) })}
          />
          <ControlRow
            def={{ key: '_lz', label: 'Z Depth', type: 'slider', min: -1200, max: 1200, step: 5, default: 0, unit: 'px' }}
            value={layer.transform.z}
            onChange={(v) => updateLayerTransform(layer.id, { z: Number(v) })}
          />
          <ControlRow
            def={{ key: '_lsc', label: 'Scale', type: 'slider', min: 0.1, max: 3, step: 0.05, default: 1 }}
            value={layer.transform.scale}
            onChange={(v) => updateLayerTransform(layer.id, { scale: Number(v) })}
          />
          <ControlRow
            def={{ key: '_lop', label: 'Opacity', type: 'slider', min: 0, max: 100, step: 1, default: 100, unit: '%' }}
            value={Math.round(layer.transform.opacity * 100)}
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
                        const fontName = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9 _-]/g, '');
                        const buf = await file.arrayBuffer();
                        const face = new FontFace(fontName, buf);
                        const loaded = await face.load();
                        document.fonts.add(loaded);
                        updateLayer(layer.id, { textConfig: { ...layer.textConfig!, font: fontName } });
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
              className="st-btn st-btn-sm"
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
  return (
    <aside className="st-inspector" aria-label="Shot Inspector">
      <CollapsibleSection title={`${shot.name} · Camera & Stage`} defaultOpen>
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
            ]}
            onChange={(val) => updateShotCamera(shot.id, { mode: val as any })}
          />
        </div>
        <ControlRow
          def={{ key: '_cfov', label: 'FOV', type: 'slider', min: 18, max: 95, step: 1, default: 45, unit: '°' }}
          value={shot.camera.fov}
          onChange={(v) => updateShotCamera(shot.id, { fov: Number(v) })}
        />
        <ControlRow
          def={{ key: '_cdist', label: 'Zoom', type: 'slider', min: 0.4, max: 2.5, step: 0.05, default: 1 }}
          value={shot.camera.distance}
          onChange={(v) => updateShotCamera(shot.id, { distance: Number(v) })}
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
        {shot.camera.dofEnabled && (
          <>
            <ControlRow
              def={{ key: '_fd', label: 'Focus Dist', type: 'slider', min: 100, max: 4000, step: 10, default: 800, unit: 'px' }}
              value={shot.camera.focusDistance}
              onChange={(v) => updateShotCamera(shot.id, { focusDistance: Number(v) })}
            />
            <ControlRow
              def={{ key: '_ap', label: 'Aperture', type: 'slider', min: 1.4, max: 16, step: 0.2, default: 2.8 }}
              value={shot.camera.aperture}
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
            <div className="ctl-hint">Tip: Click the Crosshair icon in the Viewport toolbar, then click any object to rack focus directly onto it.</div>
          </>
        )}
      </CollapsibleSection>
    </aside>
  );
}
