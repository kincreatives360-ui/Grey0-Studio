'use client';

import { useRef } from 'react';
import * as THREE from 'three';
import { use3DStore, defaultModelFor } from '@/store/use3DStore';
import { ControlRow } from './Controls';
import RotationBall from './RotationBall';
import type { ControlDef } from '@/lib/types';
import { cancelProjectMediaUpload, uploadProjectMedia } from '@/lib/uploadMedia';
import CollapsibleSection from './CollapsibleSection';

const scaleDef: ControlDef = { key: 'scale', label: 'Scale', type: 'slider', min: 0.1, max: 4, step: 0.05, default: 1 };
const offXDef: ControlDef = { key: 'offsetX', label: 'Offset X', type: 'slider', min: -2, max: 2, step: 0.02, default: 0 };
const offYDef: ControlDef = { key: 'offsetY', label: 'Offset Y', type: 'slider', min: -2, max: 2, step: 0.02, default: 0 };
// MODEL CONTROL — top block of the right sidebar in 3D mode. Transforms the 3D
// object (center / scale / rotate) and uploads a .glb to run the effect on.

export default function ModelControl() {
  const effectId = use3DStore((s) => s.effectId);
  const storedModel = use3DStore((s) => s.models[s.effectId]);
  const model = storedModel ?? defaultModelFor(effectId);
  const setModelScale = use3DStore((s) => s.setModelScale);
  const setModelOffset = use3DStore((s) => s.setModelOffset);
  const setModelRotation = use3DStore((s) => s.setModelRotation);
  const storeCenterModel = use3DStore((s) => s.centerModel);
  const setModelUrl = use3DStore((s) => s.setModelUrl);
  const fileRef = useRef<HTMLInputElement>(null);

  const centerModel = () => storeCenterModel();

  const onFile = (f: File | undefined) => {
    if (!f) return;
    void uploadProjectMedia(f, (url) => {
      if (use3DStore.getState().effectId !== effectId) { URL.revokeObjectURL(url); return; }
      setModelUrl(url, f.name);
    }, 'model:' + effectId);
  };

  return (
    <CollapsibleSection title="Model Control">
      <div className="mc-body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--gap-row, 16px)' }}>
        <button type="button" className="btn full" onClick={() => centerModel()}>Center model</button>

        <ControlRow def={scaleDef} value={model.scale} onChange={(v) => setModelScale(v)} />
        <ControlRow def={offXDef} value={model.offsetX} onChange={(v) => setModelOffset(v, model.offsetY)} />
        <ControlRow def={offYDef} value={model.offsetY} onChange={(v) => setModelOffset(model.offsetX, v)} />

        <div className="mc-field-label">Rotate</div>
        <RotationBall
          value={{
            x: Math.round(THREE.MathUtils.radToDeg(model.rotX)),
            y: Math.round(THREE.MathUtils.radToDeg(model.rotY)),
            z: Math.round(THREE.MathUtils.radToDeg(model.rotZ)),
          }}
          onChange={(r) => setModelRotation(
            THREE.MathUtils.degToRad(r.x),
            THREE.MathUtils.degToRad(r.y),
            THREE.MathUtils.degToRad(r.z),
          )}
        />

        <div className="mc-field-label">Model</div>
        <input
          ref={fileRef}
          type="file"
          accept=".glb,.gltf,model/gltf-binary"
          style={{ display: 'none' }}
          onChange={(e) => {
            onFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <button type="button" className="btn full" onClick={() => fileRef.current?.click()}>
          {model.name ? `↑ ${model.name}` : 'Upload .glb…'}
        </button>
        {model.url && (
          <button type="button" className="mc-reset-model" onClick={() => { cancelProjectMediaUpload('model:' + effectId); setModelUrl(null, null); }}>Use default model</button>
        )}
      </div>
    </CollapsibleSection>
  );
}
