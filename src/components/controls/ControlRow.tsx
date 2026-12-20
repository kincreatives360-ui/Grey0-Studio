'use client';

import type { ControlDef } from '@/lib/types';
import { CameraCustomControlRow } from './CameraCustomControlRow';
import { ColorControl } from './ColorControl';
import { DirectionControl } from './DirectionControl';
import { PillsControl } from './PillsControl';
import { SelectControl } from './SelectControl';
import { SliderControl } from './SliderControl';
import { TextControl } from './TextControl';
import { ToggleControl } from './ToggleControl';
import { UploadControl } from './UploadControl';
import { XYPadControl } from './XYPadControl';
import type { ControlRowProps } from './types';

function renderControl(def: ControlDef, value: any, onChange: (v: any) => void, extra?: Pick<ControlRowProps, 'noKeyframe' | 'studioKeyframeTarget'>) {
  switch (def.type) {
    case 'toggle': return <ToggleControl def={def} value={value} onChange={onChange} />;
    case 'pills': return <PillsControl def={def} value={value} onChange={onChange} />;
    case 'select': return <SelectControl def={def} value={value} onChange={onChange} />;
    case 'direction': return <DirectionControl def={def} value={value} onChange={onChange} />;
    case 'color': return <ColorControl value={value} onChange={onChange} />;
    case 'xypad': return <XYPadControl def={def} value={value} onChange={onChange} {...extra} />;
    case 'upload': return <UploadControl value={value} onChange={onChange} accept={def.accept} />;
    case 'text': return <TextControl value={value} onChange={onChange} />;
    default: return null;
  }
}

export function ControlRow({ def, value, onChange, propertyKey, noKeyframe, studioKeyframeTarget }: ControlRowProps) {
  if (def.type === 'slider') {
    return <SliderControl def={def} value={value} onChange={onChange} propertyKey={propertyKey} noKeyframe={noKeyframe} studioKeyframeTarget={studioKeyframeTarget} />;
  }
  if (def.key === 'cameraCustom') {
    return <CameraCustomControlRow def={def} value={value} onChange={onChange} propertyKey={propertyKey} noKeyframe={noKeyframe} />;
  }
  return (
    <div className="ctl-row" title={def.description}>
      <label className="ctl-label">{def.label}</label>
      <div className="ctl-input">{renderControl(def, value, onChange, { noKeyframe, studioKeyframeTarget })}</div>
    </div>
  );
}
