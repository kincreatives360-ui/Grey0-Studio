import { adaptReferenceControls } from '../referenceControls';
import type {
  ReferenceControl,
  ReferenceRangeControl,
  ReferenceSegmentControl,
  ReferenceSelectControl,
} from '../referenceControls';
import type { Env, P } from '../types';

export type DynamicEnv = Env & Record<string, any>;
export type DynamicP = Record<string, any>;

export const E = (env: Env): DynamicEnv => env as DynamicEnv;
export const nP = (paramsObj: P): DynamicP => paramsObj as DynamicP;

export const range = (
  key: string,
  label: string,
  min: number,
  max: number,
  def: number,
  step = 0.01,
  extra: Partial<ReferenceRangeControl> = {},
): ReferenceRangeControl => ({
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
  extra: Partial<ReferenceRangeControl> = {},
): ReferenceRangeControl => range(key, label, min, max, def, 1, extra);

export const off = (
  key: string,
  label: string,
  max: number,
  extra: Partial<ReferenceRangeControl> = {},
): ReferenceRangeControl => range(key, label, 0, max, 0, 0.01, { off: true, ...extra });

export const seg = (
  key: string,
  label: string,
  options: Record<string, string>,
  def: string,
): ReferenceSegmentControl => ({ key, label, type: 'seg', options, def });

export const select = (
  key: string,
  label: string,
  options: Record<string, string>,
  def: string,
): ReferenceSelectControl => ({ key, label, type: 'select', options, def });

export const G = (group: string): ReferenceControl => ({ group });

export const params = (controls: ReferenceControl[]) => adaptReferenceControls(controls);

export const LIT = { shade: { on: true, amount: 0, glare: 1 } } as const;
