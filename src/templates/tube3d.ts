import type { Template } from '@/lib/types';
import { TAU, clamp, frac, lerp, loopCycles, smooth } from '@/lib/motion';
import { quaternionFromEuler, wrapEnvelope } from '@/lib/tilt3d';

const BASE = 340;

const centerpieceControls = [
  { key: 'centerpiece', label: 'Centerpiece', type: 'pills' as const, options: ['logo-crystal', 'glass-gem', 'none'], default: 'logo-crystal', section: 'Finish' as const,
    description: 'Central 3D physical glass crystal that refracts orbiting cards.' },
  { key: 'logoFile', label: 'Logo (PNG/SVG)', type: 'upload' as const, default: '', section: 'Finish' as const,
    visibleWhen: { key: 'centerpiece', equals: 'logo-crystal' },
    description: 'Upload a PNG or SVG logo to transform it into a 3D glass crystal.' },
  { key: 'crystalShape', label: 'Crystal Style', type: 'pills' as const, options: ['auto', 'extruded', 'faceted-gem', 'crystal-slab'], default: 'auto', section: 'Finish' as const,
    visibleWhen: { key: 'centerpiece', equals: 'logo-crystal' },
    description: 'Extruded 3D vector shape or faceted refractive crystal prism.' },
  { key: 'crystalSize', label: 'Crystal Size', type: 'slider' as const, min: 50, max: 250, step: 5, default: 130, section: 'Finish' as const, unit: 'px' as const, advanced: true },
  { key: 'crystalThickness', label: 'Glass Depth', type: 'slider' as const, min: 6, max: 64, step: 2, default: 26, section: 'Finish' as const, unit: 'px' as const, advanced: true },
  { key: 'crystalIor', label: 'Refraction (IOR)', type: 'slider' as const, min: 1.0, max: 2.4, step: 0.05, default: 1.68, section: 'Finish' as const, precision: 2, advanced: true,
    description: 'Index of refraction: higher values create stronger lens distortion.' },
  { key: 'crystalDispersion', label: 'Dispersion', type: 'slider' as const, min: 0, max: 2.0, step: 0.05, default: 0.9, section: 'Finish' as const, precision: 2, advanced: true,
    description: 'Chromatic dispersion splitting light into rainbow facets.' },
  { key: 'crystalRoughness', label: 'Glass Polish', type: 'slider' as const, min: 0, max: 0.3, step: 0.01, default: 0.03, section: 'Finish' as const, precision: 2, advanced: true },
  { key: 'crystalTint', label: 'Crystal Tint', type: 'color' as const, default: '#ffffff', section: 'Finish' as const, advanced: true },
  { key: 'crystalSpinSpeed', label: 'Crystal Spin', type: 'slider' as const, min: -2, max: 2, step: 0.1, default: 0.35, section: 'Finish' as const, unit: '×' as const, precision: 1, advanced: true },
];

export const imageTube01: Template = {
  meta: {
    id: 'tube-01',
    name: 'Image Tube 01',
    group: '3D & Perspective',
    isNew: true,
    engine: 'webgl',
    catalog3d: true,
    repeatAssets: true,
    cardAspect: 16 / 9,
    defaultEasing: { id: 'linear' },
  },
  controls: [
    { key: 'direction', label: 'Direction', type: 'toggle', options: ['forward', 'backward'], default: 'forward', section: 'Motion' },
    { key: 'spinSpeed', label: 'Orbit Spin', type: 'slider', min: -1.5, max: 1.5, step: 0.05, default: 0.38, section: 'Motion', unit: '×', precision: 2 },
    { key: 'scrollSpeed', label: 'Vertical Scroll', type: 'slider', min: -1.5, max: 1.5, step: 0.05, default: 0.22, section: 'Motion', unit: '×', precision: 2 },
    { key: 'radius', label: 'Tube Radius', type: 'slider', min: 280, max: 950, step: 10, default: 540, section: 'Layout', unit: 'px' },
    { key: 'rows', label: 'Tube Rows', type: 'slider', min: 2, max: 7, step: 1, default: 4, section: 'Layout', advanced: true },
    { key: 'cols', label: 'Cards per Ring', type: 'slider', min: 4, max: 14, step: 1, default: 8, section: 'Layout', advanced: true },
    { key: 'stagger', label: 'Brick Stagger', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Layout' },
    { key: 'cardScale', label: 'Card Scale', type: 'slider', min: 35, max: 110, step: 2, default: 62, section: 'Layout', unit: '%' },
    { key: 'heightSpan', label: 'Tube Height', type: 'slider', min: 600, max: 2200, step: 25, default: 1150, section: 'Depth', unit: 'px', advanced: true },
    { key: 'perspective', label: 'Perspective', type: 'slider', min: 10, max: 95, step: 1, default: 52, section: 'Depth', unit: '%', advanced: true },
    { key: 'camDistance', label: 'Camera Distance', type: 'slider', min: 0.6, max: 2.2, step: 0.05, default: 1.12, section: 'Depth', unit: '×', precision: 2, advanced: true },
    { key: 'cardTilt', label: 'Card Tilt', type: 'slider', min: -45, max: 45, step: 1, default: 0, section: 'Layout', unit: '°', advanced: true },
    { key: 'meshBend', label: 'Mesh Bend', type: 'slider', min: -100, max: 100, step: 5, default: 100, section: 'Depth', unit: '%',
      description: 'Curves cards along the cylinder tube radius arc.' },
    { key: 'focusMagnify', label: 'Focus Magnify', type: 'slider', min: 1.0, max: 2.5, step: 0.05, default: 1.25, unit: '×', precision: 2, section: 'Depth',
      description: 'Center focal card scale and elevation boost.' },
    { key: 'apertureBlur', label: 'Aperture Blur', type: 'slider', min: 0, max: 20, step: 0.5, default: 0, unit: 'px', section: 'Finish',
      description: 'Depth-of-field optical lens blur for deep/distant cards in the tunnel.' },
    { key: 'depthFade', label: 'Depth Fade', type: 'slider', min: 0, max: 100, step: 5, default: 35, section: 'Finish', unit: '%' },
    { key: 'cornerRadius', label: 'Corner Radius', type: 'slider', min: 0, max: 14, step: 0.5, default: 2.5, section: 'Finish', unit: '%' },
    { key: 'thickness', label: 'Card Thickness', type: 'slider', min: 0, max: 24, step: 1, default: 8, section: 'Finish', unit: 'px', advanced: true },
    { key: 'shadow', label: 'Shadow', type: 'toggle', options: ['on', 'off'], default: 'on', section: 'Finish', advanced: true },
    ...centerpieceControls,
  ],
  camera: (v) => ({
    fov: 34 + clamp((v.perspective ?? 52) / 100, 0, 1) * 36,
    near: 1,
    far: 7000,
    distance: v.camDistance ?? 1.12,
  }),
  transform3d: (frame, index, count, v, ctx) => {
    const dir = v.direction === 'backward' ? -1 : 1;
    const rows = Math.max(2, Math.round(v.rows ?? 4));
    const cols = Math.max(4, Math.round(v.cols ?? 8));
    const totalSlots = rows * cols;
    const slotIdx = index % totalSlots;

    const row = Math.floor(slotIdx / cols);
    const col = slotIdx % cols;

    const staggerOffset = v.stagger !== 'off' && row % 2 === 1 ? Math.PI / cols : 0;
    const scrollCycles = loopCycles(Math.abs(v.scrollSpeed ?? 0.22), ctx.duration, rows);
    const scrollSign = (v.scrollSpeed ?? 0.22) >= 0 ? 1 : -1;
    const scrollU = (frame / ctx.totalFrames) * scrollCycles * scrollSign * dir;
    const uY = frac(row / rows - scrollU);

    const spinCycles = loopCycles(Math.abs(v.spinSpeed ?? 0.38), ctx.duration, 1);
    const spinSign = (v.spinSpeed ?? 0.38) >= 0 ? 1 : -1;
    const spinTheta = (frame / ctx.totalFrames) * spinCycles * TAU * spinSign * dir;

    const theta = (col / cols) * TAU + staggerOffset + spinTheta;
    const radius = v.radius ?? 540;
    const heightSpan = v.heightSpan ?? 1150;

    const x = radius * Math.sin(theta);
    const z = radius * Math.cos(theta);
    const y = (uY - 0.5) * heightSpan;

    // Card normal faces inward toward center axis (or slightly tilted)
    const ry = -theta;
    const rx = ((v.cardTilt ?? 0) * Math.PI) / 180;
    const quaternion = quaternionFromEuler(rx, ry, 0);

    const edge = wrapEnvelope(uY, 0.1);
    // Darken distant back cards slightly to establish deep perspective
    const depthRatio = (z + radius) / (2 * radius);
    const farFade = 1 - (v.depthFade / 100) * smooth(clamp(1 - depthRatio, 0, 1));
    const focusBoost = 1 + ((v.focusMagnify ?? 1.25) - 1.0) * Math.pow(clamp(depthRatio, 0, 1), 2);
    const cardPx = Math.min(ctx.width, ctx.height) * ((v.cardScale ?? 62) / 100) * focusBoost;

    // Curved card warping along the cylinder contour
    const cardAngle = Math.min(Math.PI * 0.8, cardPx / Math.max(1, radius));
    const cardSag = clamp((radius * (1 - Math.cos(cardAngle / 2))) / cardPx, 0, 0.45);
    const bendPct = (v.meshBend ?? 100) / 100;
    const bend = -cardSag * bendPct;

    const blur = (v.apertureBlur ?? 0) * (1 - depthRatio);

    const speedY = -(scrollCycles / rows) * heightSpan / Math.max(0.001, ctx.duration) * dir;
    const speedAngle = (spinCycles * TAU) / Math.max(0.001, ctx.duration) * dir;

    return {
      x,
      y,
      z,
      quaternion,
      scale: cardPx / BASE,
      alpha: edge * farFade,
      bend,
      blur,
      thickness: v.thickness ?? 8,
      shadowStrength: v.shadow === 'on' ? 0.8 : 0,
      materialExposure: 0.72 + depthRatio * 0.36,
      velocity: { x: -z * speedAngle, y: speedY, z: x * speedAngle },
    };
  },
  transform: (frame, index, count, v, ctx) => {
    const dir = v.direction === 'backward' ? -1 : 1;
    const rows = Math.max(2, Math.round(v.rows ?? 4));
    const cols = Math.max(4, Math.round(v.cols ?? 8));
    const totalSlots = rows * cols;
    const slotIdx = index % totalSlots;

    const row = Math.floor(slotIdx / cols);
    const col = slotIdx % cols;
    const staggerOffset = v.stagger !== 'off' && row % 2 === 1 ? Math.PI / cols : 0;
    const scrollU = (frame / ctx.totalFrames) * loopCycles(Math.abs(v.scrollSpeed ?? 0.22), ctx.duration, rows) * dir;
    const uY = frac(row / rows - scrollU);

    const spinTheta = (frame / ctx.totalFrames) * loopCycles(Math.abs(v.spinSpeed ?? 0.38), ctx.duration, 1) * TAU * dir;
    const theta = (col / cols) * TAU + staggerOffset + spinTheta;
    const radius = (v.radius ?? 540) * 0.55;
    const heightSpan = (v.heightSpan ?? 1150) * 0.5;

    const x = radius * Math.sin(theta);
    const z = radius * Math.cos(theta);
    const y = (uY - 0.5) * heightSpan;

    const zNorm = (z + radius) / (2 * radius);
    const scaleFactor = lerp(0.45, 1.0, zNorm);

    return {
      x: x * scaleFactor,
      y: y * scaleFactor,
      scale: (Math.min(ctx.width, ctx.height) * ((v.cardScale ?? 62) / 100) / BASE) * scaleFactor,
      rotation: 0,
      alpha: wrapEnvelope(uY, 0.1) * lerp(0.35, 1.0, zNorm),
      depth: zNorm,
    };
  },
};

export const imageTube02: Template = {
  meta: {
    id: 'tube-02',
    name: 'Image Tube 02',
    group: '3D & Perspective',
    isNew: true,
    engine: 'webgl',
    catalog3d: true,
    repeatAssets: true,
    cardAspect: 16 / 9,
    defaultEasing: { id: 'linear' },
  },
  controls: [
    ...imageTube01.controls.filter((c) => c.key !== 'spinSpeed' && c.key !== 'crystalIor'),
    { key: 'spinSpeed', label: 'Orbit Spin', type: 'slider', min: -2, max: 2, step: 0.05, default: 0.55, section: 'Motion', unit: '×', precision: 2 },
    { key: 'crystalIor', label: 'Refraction (IOR)', type: 'slider', min: 1.0, max: 2.5, step: 0.05, default: 1.95, section: 'Finish', precision: 2, advanced: true },
  ],
  camera: imageTube01.camera,
  transform3d: (frame, index, count, v, ctx) => {
    // Alternate row angular velocity for parallax shearing
    const rows = Math.max(2, Math.round(v.rows ?? 4));
    const cols = Math.max(4, Math.round(v.cols ?? 8));
    const slotIdx = index % (rows * cols);
    const row = Math.floor(slotIdx / cols);
    const speedMult = 1 + (row % 2 === 0 ? 0.25 : -0.2);
    return imageTube01.transform3d!(frame, index, count, { ...v, spinSpeed: (v.spinSpeed ?? 0.55) * speedMult }, ctx);
  },
  transform: imageTube01.transform,
};

export const fibonacciSphere01: Template = {
  meta: {
    id: 'sphere-fibonacci-01',
    name: 'Fibonacci Sphere',
    group: 'Sphere',
    isNew: true,
    engine: 'webgl',
    catalog3d: true,
    repeatAssets: true,
    cardAspect: 16 / 9,
    defaultEasing: { id: 'smooth' },
  },
  controls: [
    { key: 'direction', label: 'Direction', type: 'toggle', options: ['forward', 'backward'], default: 'forward', section: 'Motion' },
    { key: 'spinSpeed', label: 'Spin Speed', type: 'slider', min: 0, max: 2, step: 0.05, default: 0.35, section: 'Motion', unit: '×', precision: 2 },
    { key: 'radius', label: 'Sphere Radius', type: 'slider', min: 300, max: 1000, step: 10, default: 560, section: 'Layout', unit: 'px' },
    { key: 'count', label: 'Card Count', type: 'slider', min: 12, max: 48, step: 2, default: 28, section: 'Layout' },
    { key: 'cardScale', label: 'Card Scale', type: 'slider', min: 30, max: 90, step: 2, default: 52, section: 'Layout', unit: '%' },
    { key: 'perspective', label: 'Perspective', type: 'slider', min: 10, max: 95, step: 1, default: 50, section: 'Depth', unit: '%', advanced: true },
    { key: 'camDistance', label: 'Camera Distance', type: 'slider', min: 0.6, max: 2.4, step: 0.05, default: 1.15, section: 'Depth', unit: '×', precision: 2, advanced: true },
    { key: 'meshBend', label: 'Mesh Bend', type: 'slider', min: -100, max: 100, step: 5, default: 40, section: 'Depth', unit: '%',
      description: 'Curves cards along the spherical contour shell.' },
    { key: 'focusMagnify', label: 'Focus Magnify', type: 'slider', min: 1.0, max: 2.5, step: 0.05, default: 1.2, unit: '×', precision: 2, section: 'Depth',
      description: 'Center focal card scale and elevation boost.' },
    { key: 'apertureBlur', label: 'Aperture Blur', type: 'slider', min: 0, max: 20, step: 0.5, default: 0, unit: 'px', section: 'Finish',
      description: 'Optical lens depth-of-field blur on rear cards.' },
    { key: 'depthFade', label: 'Depth Fade', type: 'slider', min: 0, max: 100, step: 5, default: 40, section: 'Finish', unit: '%' },
    { key: 'thickness', label: 'Card Thickness', type: 'slider', min: 0, max: 24, step: 1, default: 8, section: 'Finish', unit: 'px', advanced: true },
    ...centerpieceControls,
  ],
  camera: (v) => ({
    fov: 34 + clamp((v.perspective ?? 50) / 100, 0, 1) * 36,
    near: 1,
    far: 7000,
    distance: v.camDistance ?? 1.15,
  }),
  transform3d: (frame, index, count, v, ctx) => {
    const dir = v.direction === 'backward' ? -1 : 1;
    const total = Math.max(1, count);
    const phi = Math.acos(1 - (2 * (index + 0.5)) / total);
    // Golden angle
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const spinCycles = loopCycles(v.spinSpeed ?? 0.35, ctx.duration, 1);
    const spinPhase = (frame / ctx.totalFrames) * spinCycles * TAU * dir;
    const theta = index * goldenAngle + spinPhase;

    const radius = v.radius ?? 560;
    const x = radius * Math.sin(phi) * Math.sin(theta);
    const y = radius * Math.cos(phi);
    const z = radius * Math.sin(phi) * Math.cos(theta);

    // Face inward toward origin
    const ry = -theta;
    const rx = phi - Math.PI / 2;
    const quaternion = quaternionFromEuler(rx, ry, 0);

    const depthRatio = (z + radius) / (2 * radius);
    const farFade = 1 - ((v.depthFade ?? 40) / 100) * smooth(clamp(1 - depthRatio, 0, 1));
    const focusBoost = 1 + ((v.focusMagnify ?? 1.2) - 1.0) * Math.pow(clamp(depthRatio, 0, 1), 2);
    const cardPx = Math.min(ctx.width, ctx.height) * ((v.cardScale ?? 52) / 100) * focusBoost;

    // Curved card warping along spherical shell
    const cardAngle = Math.min(Math.PI * 0.8, cardPx / Math.max(1, radius));
    const cardSag = clamp((radius * (1 - Math.cos(cardAngle / 2))) / cardPx, 0, 0.45);
    const bendPct = (v.meshBend ?? 40) / 100;
    const bend = -cardSag * bendPct;

    const blur = (v.apertureBlur ?? 0) * (1 - depthRatio);

    return {
      x,
      y,
      z,
      quaternion,
      scale: cardPx / BASE,
      alpha: farFade,
      bend,
      blur,
      thickness: v.thickness ?? 8,
      shadowStrength: 0.7,
      materialExposure: 0.75 + depthRatio * 0.35,
    };
  },
  transform: (frame, index, count, v, ctx) => {
    const total = Math.max(1, count);
    const phi = Math.acos(1 - (2 * (index + 0.5)) / total);
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const dir = v.direction === 'backward' ? -1 : 1;
    const spinTheta = (frame / ctx.totalFrames) * loopCycles(v.spinSpeed ?? 0.35, ctx.duration, 1) * TAU * dir;
    const theta = index * goldenAngle + spinTheta;

    const radius = (v.radius ?? 560) * 0.5;
    const x = radius * Math.sin(phi) * Math.sin(theta);
    const y = radius * Math.cos(phi);
    const z = radius * Math.sin(phi) * Math.cos(theta);

    const zNorm = (z + radius) / (2 * radius);
    const scaleFactor = lerp(0.5, 1.0, zNorm);

    return {
      x: x * scaleFactor,
      y: y * scaleFactor,
      scale: (Math.min(ctx.width, ctx.height) * ((v.cardScale ?? 52) / 100) / BASE) * scaleFactor,
      rotation: 0,
      alpha: lerp(0.4, 1.0, zNorm),
      depth: zNorm,
    };
  },
};

export const tubeVariants = [imageTube01, imageTube02, fibonacciSphere01];
