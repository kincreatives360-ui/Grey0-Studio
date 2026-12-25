import { adaptReferenceControls } from '../referenceControls';
import type {
  Grey0ReferenceControl,
  Grey0ReferenceRangeControl,
  Grey0ReferenceSegmentControl,
  Grey0ReferenceSelectControl,
} from '../referenceControls';
import type { Grey0TemplateEnvironment, Grey0TemplateParameters } from '../types';

export type Grey0DynamicEnv = Grey0TemplateEnvironment & Record<string, any>;
export type Grey0DynamicP = Record<string, any>;

export const E = (env: Grey0TemplateEnvironment): Grey0DynamicEnv => env as Grey0DynamicEnv;
export const nP = (paramsObj: Grey0TemplateParameters): Grey0DynamicP => paramsObj as Grey0DynamicP;

export const range = (
  key: string,
  label: string,
  min: number,
  max: number,
  def: number,
  step = 0.01,
  extra: Partial<Grey0ReferenceRangeControl> = {},
): Grey0ReferenceRangeControl => ({
  key,
  label,
  type: 'range',
  min,
  max,
  step,
  def,
  ...extra,
});

export const whole = (
  key: string,
  label: string,
  min: number,
  max: number,
  def: number,
  extra: Partial<Grey0ReferenceRangeControl> = {},
): Grey0ReferenceRangeControl => range(key, label, min, max, def, 1, extra);

export const off = (
  key: string,
  label: string,
  max: number,
  extra: Partial<Grey0ReferenceRangeControl> = {},
): Grey0ReferenceRangeControl => range(key, label, 0, max, 0, 0.01, { off: true, ...extra });

export const seg = (
  key: string,
  label: string,
  options: Record<string, string>,
  def: string,
): Grey0ReferenceSegmentControl => ({ key, label, type: 'seg', options, def });

export const select = (
  key: string,
  label: string,
  options: Record<string, string>,
  def: string,
): Grey0ReferenceSelectControl => ({ key, label, type: 'select', options, def });

export const G = (group: string): Grey0ReferenceControl => ({ group });

export const params = (controls: Grey0ReferenceControl[]) => adaptReferenceControls(controls);

export const LIT = { shade: { on: true, amount: 0, glare: 1 } } as const;



