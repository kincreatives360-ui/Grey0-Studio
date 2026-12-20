import type { ControlType } from '../../src/lib/types';

// Each entry points to executable checks. The TypeScript record requires every
// ControlType to be included when the vocabulary changes.
export const controlCoverage = {
  slider: { source: 'SliderControl', tests: ['tests/browser/primitives.spec.ts', 'tests/browser/accessibility.spec.ts'] },
  toggle: { source: 'ToggleControl', tests: ['tests/browser/primitives.spec.ts'] },
  pills: { source: 'PillsControl', tests: ['tests/browser/primitives.spec.ts'] },
  select: { source: 'SelectControl', tests: ['tests/browser/primitives.spec.ts'] },
  direction: { source: 'DirectionControl', tests: ['tests/browser/primitives.spec.ts'] },
  color: { source: 'ColorControl', tests: ['tests/browser/primitives.spec.ts'] },
  xypad: { source: 'XYPadControl', tests: ['tests/browser/primitives.spec.ts', 'tests/browser/accessibility.spec.ts'] },
  upload: { source: 'UploadControl', tests: ['tests/browser/primitives.spec.ts', 'tests/browser/roundtrip.spec.ts'] },
  text: { source: 'TextControl', tests: ['tests/browser/primitives.spec.ts'] },
} satisfies Record<ControlType, { source: string; tests: string[] }>;

export const sharedCoverage = [
  { source: 'src/components/controls/ControlRow.tsx', tests: ['tests/browser/primitives.spec.ts'] },
  { source: 'src/components/controls/CameraCustomControlRow.tsx', tests: ['tests/browser/primitives.spec.ts'] },
  { source: 'src/components/AppDropdown.tsx', tests: ['tests/browser/primitives.spec.ts', 'tests/browser/accessibility.spec.ts'] },
  { source: 'src/components/color-picker/ColorPickerTrigger.tsx', tests: ['tests/browser/primitives.spec.ts'] },
  { source: 'src/components/KeyframeToggleBtn.tsx', tests: ['scripts/test-keyframes.ts', 'tests/browser/accessibility.spec.ts'] },
  { source: 'src/components/DockedPanel.tsx', tests: ['tests/browser/workflow.spec.ts', 'tests/browser/accessibility.spec.ts'] },
  { source: 'src/components/ExportDialog.tsx', tests: ['tests/browser/export.spec.ts', 'tests/browser/accessibility.spec.ts'] },
  { source: 'src/components/ProjectsPanel.tsx', tests: ['tests/browser/workflow.spec.ts', 'tests/browser/recovery.spec.ts', 'tests/browser/roundtrip.spec.ts'] },
  { source: 'src/components/SaveStatusIndicator.tsx', tests: ['tests/browser/recovery.spec.ts'] },
  { source: 'src/components/studio/StudioViewport.tsx', tests: ['tests/browser/workflow.spec.ts', 'tests/browser/rendering.spec.ts'] },
  { source: 'src/components/studio/StudioOutliner.tsx', tests: ['tests/browser/workflow.spec.ts', 'tests/browser/roundtrip.spec.ts'] },
] as const;
