'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Trash2, X } from 'lucide-react';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import {
  DEFAULT_CUSTOM_GLSL,
  buildCustomFragmentShader,
  createCustomShaderMaterial,
  deleteCustomMaterial,
  listCustomMaterials,
  saveCustomMaterial,
  updateCardShaderUniforms,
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
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const meshRef = useRef<THREE.Mesh | null>(null);
  const uniformStateRef = useRef({ tint, roughness, metalness, iridescence, clearcoat, noiseScale });
  uniformStateRef.current = { tint, roughness, metalness, iridescence, clearcoat, noiseScale };
  useFocusTrap(modalRef, { onEscape: onClose });

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch {
      return;
    }
    renderer.setSize(320, 140, false);
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(36, 320 / 140, 0.1, 100);
    cam.position.set(0, 0, 3.2);
    const sphereGeo = new THREE.SphereGeometry(0.92, 40, 32);
    const s0 = uniformStateRef.current;
    const mat = createCustomShaderMaterial({
      id: 'preview',
      name: 'Preview',
      tint: s0.tint,
      roughness: s0.roughness,
      metalness: s0.metalness,
      iridescence: s0.iridescence,
      clearcoat: s0.clearcoat,
      noiseScale: s0.noiseScale,
      customGlsl: showGlsl ? customGlsl : undefined,
    });
    const tintColor = new THREE.Color(s0.tint);
    const mesh = new THREE.Mesh(sphereGeo, mat);
    meshRef.current = mesh;
    scene.add(mesh);

    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = (now - t0) / 1000;
      const cur = uniformStateRef.current;
      const curMat = mesh.material as THREE.ShaderMaterial;
      mesh.rotation.y = t * 0.55;
      mesh.rotation.x = Math.sin(t * 0.4) * 0.25;
      tintColor.set(cur.tint);
      updateCardShaderUniforms(curMat, {
        map: null,
        useMap: false,
        time: t,
        opacity: 1,
        dim: 0,
        scale: 1,
        tint: tintColor,
        intensity: 1,
        cornerRadius: 0,
        aspect: 1,
        isBackface: false,
      });
      if (curMat.uniforms.uRoughness) curMat.uniforms.uRoughness.value = cur.roughness;
      if (curMat.uniforms.uMetalness) curMat.uniforms.uMetalness.value = cur.metalness;
      if (curMat.uniforms.uIridescence) curMat.uniforms.uIridescence.value = cur.iridescence;
      if (curMat.uniforms.uClearcoat) curMat.uniforms.uClearcoat.value = cur.clearcoat;
      if (curMat.uniforms.uNoiseScale) curMat.uniforms.uNoiseScale.value = cur.noiseScale;
      renderer.render(scene, cam);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      meshRef.current = null;
      sphereGeo.dispose();
      (mesh.material as THREE.Material).dispose();
      renderer.dispose();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const s = uniformStateRef.current;
    const nextMat = createCustomShaderMaterial({
      id: 'preview',
      name: 'Preview',
      tint: s.tint,
      roughness: s.roughness,
      metalness: s.metalness,
      iridescence: s.iridescence,
      clearcoat: s.clearcoat,
      noiseScale: s.noiseScale,
      customGlsl: showGlsl ? customGlsl : undefined,
    });
    const prevMat = mesh.material as THREE.Material;
    mesh.material = nextMat;
    prevMat.dispose();
  }, [showGlsl, customGlsl]);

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
      gl.getExtension('WEBGL_lose_context')?.loseContext();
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
    setGlslError(null);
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
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}>
            <canvas
              ref={previewCanvasRef}
              width={320}
              height={140}
              style={{
                width: '100%',
                height: 120,
                borderRadius: 8,
                background: 'radial-gradient(circle at 50% 35%, #232634, #0d0e12)',
                border: '1px solid rgba(255,255,255,0.08)',
              }}
              aria-label="Live 3D material Look-Dev preview"
            />
          </div>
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
