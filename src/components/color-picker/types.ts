import type { GradientShape } from '@/lib/gradient';

export interface GradientStopItem {
  id: string;
  color: string;
  position: number; // 0..1
  opacity?: number; // 0..1
}

export interface GradientValue {
  g: true;
  c1: string;
  c2: string;
  ang: number;
  shape?: GradientShape;
  noise?: number; // 0..1
  stops?: GradientStopItem[];
}

export type ColorOrGradient = string | GradientValue;

export type ColorPickerTab = 'solid' | 'gradient';

export interface ColorPickerPopoverProps {
  anchorRect: DOMRect;
  value: string;
  gradient?: GradientValue | null;
  activeTab?: ColorPickerTab;
  allowGradient?: boolean;
  swatches?: string[];
  noise?: number;
  onChangeSolid: (hex: string) => void;
  onChangeGradient?: (grad: GradientValue) => void;
  onChangeNoise?: (noise: number) => void;
  onClose: () => void;
}

export interface ColorPickerTriggerProps {
  value: string;
  gradient?: GradientValue | null;
  activeTab?: ColorPickerTab;
  allowGradient?: boolean;
  swatches?: string[];
  rainbow?: boolean;
  splitIcon?: boolean;
  title?: string;
  className?: string;
  noise?: number;
  onChangeSolid: (hex: string) => void;
  onChangeGradient?: (grad: GradientValue) => void;
  onChangeNoise?: (noise: number) => void;
}
