import type { ControlDef, Template } from '@/lib/types';

export const CAMERA_CONTROL_DEFS: ControlDef[] = [
  {
    key: 'cameraCustom',
    label: 'Custom Camera',
    type: 'toggle',
    options: ['off', 'on'],
    default: 'off',
    section: 'Depth',
    description: 'Enable custom 3D camera controls (Pan, Tilt, Dolly, Zoom, DoF)',
  },
  {
    key: 'viewPreset',
    label: 'View Preset',
    type: 'select',
    options: ['custom', 'hero', 'topdown', 'lowangle', 'isometric', 'side'],
    optionLabels: {
      custom: 'Custom Angle',
      hero: 'Hero Focus (Angled Up)',
      topdown: 'Top-Down Over-Head',
      lowangle: 'Low Angle Dramatic',
      isometric: 'Isometric 3/4',
      side: 'Side Profile',
    },
    default: 'custom',
    section: 'Depth',
    visibleWhen: { key: 'cameraCustom', equals: true },
  },
  {
    key: 'fov',
    label: 'Camera Zoom (FOV)',
    type: 'slider',
    min: 5,
    max: 140,
    step: 0.5,
    default: 50,
    unit: '°',
    section: 'Depth',
    visibleWhen: { key: 'cameraCustom', equals: true },
  },
  {
    key: 'cameraZoom',
    label: 'Distance Zoom',
    type: 'slider',
    min: 0.1,
    max: 5,
    step: 0.02,
    default: 1,
    unit: '×',
    section: 'Depth',
    visibleWhen: { key: 'cameraCustom', equals: true },
  },
  {
    key: 'cameraOrbit',
    label: 'Orbit Azimuth',
    type: 'slider',
    min: -180,
    max: 180,
    step: 1,
    default: 0,
    unit: '°',
    section: 'Depth',
    visibleWhen: { key: 'cameraCustom', equals: true },
  },
  {
    key: 'cameraElevation',
    label: 'Orbit Elevation',
    type: 'slider',
    min: -89,
    max: 89,
    step: 1,
    default: 0,
    unit: '°',
    section: 'Depth',
    visibleWhen: { key: 'cameraCustom', equals: true },
  },
  {
    key: 'cameraDrift',
    label: 'Camera Drift',
    type: 'slider',
    min: 0,
    max: 2,
    step: 0.02,
    default: 0,
    section: 'Depth',
    visibleWhen: { key: 'cameraCustom', equals: true },
  },
  {
    key: 'dollyX',
    label: 'Dolly X (Pan Left/Right)',
    type: 'slider',
    min: -4000,
    max: 4000,
    step: 10,
    default: 0,
    unit: 'px',
    section: 'Depth',
    visibleWhen: { key: 'cameraCustom', equals: true },
  },
  {
    key: 'dollyY',
    label: 'Dolly Y (Pan Up/Down)',
    type: 'slider',
    min: -4000,
    max: 4000,
    step: 10,
    default: 0,
    unit: 'px',
    section: 'Depth',
    visibleWhen: { key: 'cameraCustom', equals: true },
  },
  {
    key: 'dollyZ',
    label: 'Dolly Z (Push In/Out)',
    type: 'slider',
    min: -8000,
    max: 8000,
    step: 20,
    default: 0,
    unit: 'px',
    section: 'Depth',
    visibleWhen: { key: 'cameraCustom', equals: true },
  },
  {
    key: 'cameraTilt',
    label: 'Tilt (Pitch Up/Down)',
    type: 'slider',
    min: -180,
    max: 180,
    step: 1,
    default: 0,
    unit: '°',
    section: 'Depth',
    visibleWhen: { key: 'cameraCustom', equals: true },
  },
  {
    key: 'cameraPan',
    label: 'Pan (Yaw Left/Right)',
    type: 'slider',
    min: -180,
    max: 180,
    step: 1,
    default: 0,
    unit: '°',
    section: 'Depth',
    visibleWhen: { key: 'cameraCustom', equals: true },
  },
  {
    key: 'cameraRoll',
    label: 'Roll (Dutch Angle)',
    type: 'slider',
    min: -180,
    max: 180,
    step: 1,
    default: 0,
    unit: '°',
    section: 'Depth',
    visibleWhen: { key: 'cameraCustom', equals: true },
  },
  {
    key: 'trackCard',
    label: 'Auto Card Tracking',
    type: 'toggle',
    options: ['off', 'on'],
    default: 'off',
    section: 'Depth',
    description: 'Lock camera focus target to active card',
    visibleWhen: { key: 'cameraCustom', equals: true },
  },
  {
    key: 'cameraShake',
    label: 'Camera Shake',
    type: 'slider',
    min: 0,
    max: 100,
    step: 1,
    default: 0,
    unit: '%',
    section: 'Depth',
    description: 'Handheld organic breathing motion',
    visibleWhen: { key: 'cameraCustom', equals: true },
  },
  {
    key: 'enableDoF',
    label: 'Depth of Field',
    type: 'toggle',
    options: ['off', 'on'],
    default: 'off',
    section: 'Depth',
    description: 'Optical lens blur based on scene depth and focal distance',
    visibleWhen: { key: 'cameraCustom', equals: true },
  },
  {
    key: 'pickFocus',
    label: 'Click to Focus',
    type: 'toggle',
    options: ['off', 'on'],
    default: 'off',
    section: 'Depth',
    description: 'Enable point-and-click focus targeting on preview stage',
    visibleWhen: { key: 'enableDoF', equals: true },
  },
  {
    key: 'focusDist',
    label: 'Focus Distance',
    type: 'slider',
    min: 50,
    max: 5000,
    step: 10,
    default: 1100,
    unit: 'px',
    section: 'Depth',
    description: 'Distance to the sharp focal plane (objects in front or behind blur)',
    visibleWhen: { key: 'enableDoF', equals: true },
  },
  {
    key: 'focusBlur',
    label: 'Focus Blur',
    type: 'slider',
    min: 0,
    max: 100,
    step: 1,
    default: 45,
    unit: '%',
    section: 'Depth',
    description: 'Defocus blur amount for out-of-focus scene elements',
    visibleWhen: { key: 'enableDoF', equals: true },
  },
  {
    key: 'aperture',
    label: 'Aperture (Falloff)',
    type: 'slider',
    min: 1,
    max: 100,
    step: 1,
    default: 35,
    unit: '%',
    section: 'Depth',
    description: 'Lens aperture opening width (higher = narrower focus depth, stronger falloff)',
    visibleWhen: { key: 'enableDoF', equals: true },
  },
];

export const DISPLACEMENT_CONTROL_DEF: ControlDef = {
  key: 'displacementMode',
  label: 'Mode',
  type: 'toggle',
  options: ['normal', 'organic'],
  optionLabels: { normal: 'Normal', organic: 'Organic' },
  default: 'normal',
  section: 'Motion',
  description: 'Organic adds subtle floating displacement to each card',
};

export const SHADOW_CONTROL_DEF: ControlDef = {
  key: 'shadow',
  label: 'Shadow',
  type: 'toggle',
  options: ['off', 'on'],
  default: 'off',
  section: 'Depth',
  description: 'Enable soft 3D cast and receive shadows',
};

export const SEAMLESS_CONTROL_DEF: ControlDef = {
  key: 'seamless',
  label: 'Seamless Loop',
  type: 'toggle',
  options: ['off', 'on'],
  default: 'on',
  section: 'Motion',
  description: 'Lock start and finish frames so the animation loops seamlessly with no visible jump',
};

export function enrichTemplateWithCameraControls(template: Template): Template {
  const is3D = template.meta.engine === 'webgl';
  const existingKeys = new Set(template.controls.map((c) => c.key));
  const extraControls: ControlDef[] = [];

  if (!existingKeys.has(SEAMLESS_CONTROL_DEF.key)) {
    extraControls.push(SEAMLESS_CONTROL_DEF);
  }

  if (!existingKeys.has(DISPLACEMENT_CONTROL_DEF.key)) {
    extraControls.push(DISPLACEMENT_CONTROL_DEF);
  }

  if (is3D) {
    for (const c of CAMERA_CONTROL_DEFS) {
      if (!existingKeys.has(c.key)) extraControls.push(c);
    }
    if (!existingKeys.has(SHADOW_CONTROL_DEF.key)) {
      extraControls.push(SHADOW_CONTROL_DEF);
    }
  }

  if (extraControls.length === 0) return template;

  return {
    ...template,
    controls: [...template.controls, ...extraControls],
  };
}
