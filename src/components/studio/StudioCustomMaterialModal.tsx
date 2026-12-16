'use client';

import { useRef, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import {
  DEFAULT_CUSTOM_GLSL,
  buildCustomFragmentShader,
  deleteCustomMaterial,
  listCustomMaterials,
  saveCustomMaterial,
  type CustomMaterialPreset,
} from '@/lib/materials';
import { ControlRow } from '@/components/Controls';
import { ColorPickerTrigger } from '@/components/color-picker';

interface StudioCustomMaterialModalProps {
  initial?: CustomMaterialPreset;
  onApply: (preset: CustomMaterialPreset | undefined) => void;
  onClose: () => void;
}

export default function StudioCustomMaterialModal({
  initial,
  onApply,
  onClose,
}: StudioCustomMaterialModalProps) {
  const [saved, setSaved] = useState<CustomMaterialPreset[]>(() => listCustomMaterials());
  const [id, setId] = useState<string | undefined>(initial?.id);
  const [name, setName] = useState(initial?.name ?? 'Iridescent Silk');
  const [tint, setTint] = useState(initial?.tint ?? '#a5b4fc');
  const [roughness, setRoughness] = useState(initial?.roughness ?? 0.25);
  const [metalness, setMetalness] = useState(initial?.metalness ?? 0.45);
  const [iridescence, setIridescence] = useState(initial?.iridescence ?? 0.65);
  const [clearcoat, setClearcoat] = useState(initial?.clearcoat ?? 0.4);
  const [noiseScale, setNoiseScale] = useState(initial?.noiseScale ?? 0.35);
  const [customGlsl, setCustomGlsl] = useState(initial?.customGlsl ?? DEFAULT_CUSTOM_GLSL);
  const [showGlsl, setShowGlsl] = useState(Boolean(initial?.customGlsl));
  const [glslError, setGlslError] = useState<string | null>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  useFocusTrap(modalRef, { onEscape: onClose });

  const buildPreset = (): CustomMaterialPreset => ({
    id: id || `cmat_${Date.now().toString(36)}`,
    name: name.trim() || 'Custom Shader',
    tint,
    roughness,
    metalness,
    iridescence,
    clearcoat,
    noiseScale,
    customGlsl: showGlsl ? customGlsl : '',
  });

  const validateGlsl = (preset: CustomMaterialPreset): string | null => {
    if (!showGlsl || !preset.customGlsl?.trim()) return null;
    try {
      const c = document.createElement('canvas');
      c.width = 1;
      c.height = 1;
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return null;
      const sh = gl.createShader(gl.FRAGMENT_SHADER);
      if (!sh) return null;
      const src = `precision highp float;\n${buildCustomFragmentShader(preset)}`;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      const ok = gl.getShaderParameter(sh, gl.COMPILE_STATUS);
      const log = ok ? null : (gl.getShaderInfoLog(sh) || 'GLSL compilation error');
      gl.deleteShader(sh);
      return log;
    } catch {
      return null;
    }
  };

  const handleSaveAndApply = () => {
    const preset = buildPreset();
    const err = validateGlsl(preset);
    if (err) {
      setGlslError(err);
      return;
    }
    setGlslError(null);
    const savedPreset = saveCustomMaterial(preset);
    setSaved(listCustomMaterials());
    setId(savedPreset.id);
    onApply(savedPreset);
    onClose();
  };

  const handleSelectSaved = (p: CustomMaterialPreset) => {
    setId(p.id);
    setName(p.name);
    setTint(p.tint);
    setRoughness(p.roughness);
    setMetalness(p.metalness);
    setIridescence(p.iridescence);
    setClearcoat(p.clearcoat);
    setNoiseScale(p.noiseScale);
    setCustomGlsl(p.customGlsl ?? DEFAULT_CUSTOM_GLSL);
    setShowGlsl(Boolean(p.customGlsl));
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={modalRef}
        tabIndex={-1}
        className="modal st-cmat-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="st-cmat-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <span id="st-cmat-title">Custom Surface Material &amp; Shader</span>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close material editor">
            <X size={15} />
          </button>
        </div>

        <div className="st-cmat-body">
          {saved.length > 0 && (
            <div className="st-cmat-presets">
              <span className="st-cmat-sub">Saved Shaders</span>
              <div className="st-cmat-chips">
                {saved.map((p) => (
                  <div key={p.id} className={`st-cmat-chip ${id === p.id ? 'is-active' : ''}`}>
                    <button type="button" onClick={() => handleSelectSaved(p)}>
                      <span className="st-cmat-swatch" style={{ background: p.tint }} />
                      {p.name}
                    </button>
                    <button
                      type="button"
                      className="st-cmat-del"
                      aria-label={`Delete ${p.name}`}
                      onClick={() => setSaved(deleteCustomMaterial(p.id))}
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="ctl-row">
            <label className="ctl-label">Name</label>
            <input
              type="text"
              className="st-text-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Shader name"
            />
          </div>

          <div className="ctl-row">
            <label className="ctl-label">Tint</label>
            <ColorPickerTrigger value={tint} onChangeSolid={setTint} />
          </div>

          <ControlRow
            def={{ key: '_r', label: 'Roughness', type: 'slider', min: 5, max: 100, step: 1, default: 25, unit: '%' }}
            value={Math.round(roughness * 100)}
            onChange={(v) => setRoughness(Number(v) / 100)}
          />
          <ControlRow
            def={{ key: '_m', label: 'Metalness', type: 'slider', min: 0, max: 100, step: 1, default: 45, unit: '%' }}
            value={Math.round(metalness * 100)}
            onChange={(v) => setMetalness(Number(v) / 100)}
          />
          <ControlRow
            def={{ key: '_i', label: 'Iridescence', type: 'slider', min: 0, max: 100, step: 1, default: 65, unit: '%' }}
            value={Math.round(iridescence * 100)}
            onChange={(v) => setIridescence(Number(v) / 100)}
          />
          <ControlRow
            def={{ key: '_c', label: 'Clearcoat', type: 'slider', min: 0, max: 100, step: 1, default: 40, unit: '%' }}
            value={Math.round(clearcoat * 100)}
            onChange={(v) => setClearcoat(Number(v) / 100)}
          />
          <ControlRow
            def={{ key: '_n', label: 'Surface Noise', type: 'slider', min: 0, max: 100, step: 1, default: 35, unit: '%' }}
            value={Math.round(noiseScale * 100)}
            onChange={(v) => setNoiseScale(Number(v) / 100)}
          />

          <div className="st-cmat-glsl-wrap">
            <label className="st-cmat-check">
              <input
                type="checkbox"
                checked={showGlsl}
                onChange={(e) => setShowGlsl(e.target.checked)}
              />
              <span>Custom GLSL Fragment Snippet (Advanced)</span>
            </label>
            {showGlsl && (
              <>
                <textarea
                  className="st-cmat-glsl"
                  rows={4}
                  spellCheck={false}
                  value={customGlsl}
                  onChange={(e) => {
                    setCustomGlsl(e.target.value);
                    if (glslError) setGlslError(null);
                  }}
                />
                {glslError && (
                  <div
                    role="alert"
                    style={{
                      marginTop: 6,
                      padding: '6px 8px',
                      borderRadius: 6,
                      fontSize: 11,
                      lineHeight: 1.4,
                      color: '#fca5a5',
                      background: 'rgba(239, 68, 68, 0.12)',
                      border: '1px solid rgba(239, 68, 68, 0.35)',
                      whiteSpace: 'pre-wrap',
                      fontFamily: 'monospace',
                    }}
                  >
                    {glslError}
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        <div className="st-cmat-foot">
          {initial && (
            <button
              type="button"
              className="btn"
              style={{ color: 'var(--error)' }}
              onClick={() => {
                onApply(undefined);
                onClose();
              }}
            >
              Clear Custom
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn primary" onClick={handleSaveAndApply}>
            Save &amp; Apply
          </button>
        </div>
      </div>
    </div>
  );
}
