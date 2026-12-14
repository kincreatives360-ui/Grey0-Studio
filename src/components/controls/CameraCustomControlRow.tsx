'use client';

import { RotateCcw } from 'lucide-react';
import { useSceneStore } from '@/store/useSceneStore';
import { ToggleControl } from './ToggleControl';
import type { ControlRowProps } from './types';

export function CameraCustomControlRow({ def, value, onChange }: ControlRowProps) {
  const isCustomOn = value === 'on' || value === true;
  const resetCamera = useSceneStore((s) => s.resetCamera);

  return (
    <div className="ctl-row ctl-row-camera-custom" title={def.description}>
      <div className="ctl-slider-header">
        <label className="ctl-label">{def.label}</label>
        {isCustomOn && (
          <button
            type="button"
            id="btn-reset-custom-camera"
            className="ctl-camera-reset-btn"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              resetCamera(undefined, true);
            }}
            title="Reset all camera parameters, angles & presets to default"
          >
            <RotateCcw size={11} />
            <span>Reset</span>
          </button>
        )}
      </div>
      <div className="ctl-input">
        <ToggleControl def={def} value={value} onChange={onChange} />
      </div>
    </div>
  );
}
