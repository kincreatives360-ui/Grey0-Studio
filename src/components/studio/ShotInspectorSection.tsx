'use client';

import { Crosshair, RotateCcw } from 'lucide-react';
import { useStudioStore } from '@/store/useStudioStore';
import type { StudioComposition, StudioShot } from '@/lib/studio';
import { ControlRow } from '@/components/Controls';
import CollapsibleSection from '@/components/CollapsibleSection';
import AppDropdown from '@/components/AppDropdown';
import { ColorPickerTrigger } from '@/components/color-picker';

export default function ShotInspectorSection({
  shot,
  composition,
}: {
  shot: StudioShot;
  composition: StudioComposition;
}) {
  const updateShotCamera = useStudioStore((s) => s.updateShotCamera);
  const updateShotLighting = useStudioStore((s) => s.updateShotLighting);
  const setShotDuration = useStudioStore((s) => s.setShotDuration);
  const dofPickMode = useStudioStore((s) => s.dofPickMode);
  const setDofPickMode = useStudioStore((s) => s.setDofPickMode);
  const setShotCameraKeyframe = useStudioStore((s) => s.setShotCameraKeyframe);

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
        <ControlRow
          def={{ key: '_lint', label: 'Light Power', type: 'slider', min: 0, max: 200, step: 5, default: 100, unit: '%' }}
          value={Math.round((shot.lighting.intensity ?? 1) * 100)}
          onChange={(v) => updateShotLighting(shot.id, { intensity: Number(v) / 100 })}
        />
        <ControlRow
          def={{ key: '_lang', label: 'Light Angle', type: 'slider', min: 0, max: 360, step: 5, default: 35, unit: '°' }}
          value={shot.lighting.angle ?? 35}
          onChange={(v) => updateShotLighting(shot.id, { angle: Number(v) })}
        />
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
        <div className="ctl-row">
          <label className="ctl-label">Atmosphere</label>
          <AppDropdown
            ariaLabel="Atmospheric particles"
            value={shot.lighting.particles ?? 'none'}
            options={[
              { value: 'none', label: 'Off' },
              { value: 'dust', label: 'Dust Motes' },
              { value: 'bokeh', label: 'Bokeh Orbs' },
              { value: 'streaks', label: 'Light Streaks' },
            ]}
            onChange={(val) => updateShotLighting(shot.id, { particles: val as any })}
          />
        </div>
        {(shot.lighting.particles ?? 'none') !== 'none' && (
          <ControlRow
            def={{ key: '_partOp', label: 'Particle Opacity', type: 'slider', min: 5, max: 100, step: 5, default: 45, unit: '%' }}
            value={Math.round((shot.lighting.particleOpacity ?? 0.45) * 100)}
            onChange={(v) => updateShotLighting(shot.id, { particleOpacity: Number(v) / 100 })}
          />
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
                      <div key={l.id} style={{ display: 'inline-flex', gap: 3 }}>
                        <button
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
                        <button
                          type="button"
                          className="st-dof-target-chip"
                          title={`Animate rack focus pull to ${l.name}`}
                          onClick={() => {
                            const targetDist = Math.max(100, Math.min(4000, Math.round(Math.abs(camZ - l.transform.z))));
                            const endF = Math.max(1, Math.round(shot.durationSec * composition.fps) - 1);
                            updateShotCamera(shot.id, { dofEnabled: true, focusLayerId: l.id, mode: 'keyframed' });
                            setShotCameraKeyframe(shot.id, 'focusDistance', 0, Math.round(shot.camera.focusDistance));
                            setShotCameraKeyframe(shot.id, 'focusDistance', endF, targetDist);
                          }}
                        >
                          Pull
                        </button>
                      </div>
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
