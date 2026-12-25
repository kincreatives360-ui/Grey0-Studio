import type { Grey0ControlDefinition } from '../state/controls';

export interface Grey0ReferenceRangeControl {
  key: string;
  label: string;
  type: 'range';
  min: number;
  max: number;
  step: number;
  def: number;
  unit?: string;
  hint?: string;
  off?: boolean;
  auto?: boolean;
  percent?: boolean;
}

export interface Grey0ReferenceSegmentControl {
  key: string;
  label: string;
  type: 'seg';
  options: Record<string, string>;
  def: string;
  hint?: string;
}

export interface Grey0ReferenceSelectControl {
  key: string;
  label: string;
  type: 'select';
  options: Record<string, string>;
  def: string;
  hint?: string;
}

export interface Grey0ReferenceToggleControl {
  key: string;
  label: string;
  type: 'toggle';
  def: boolean;
  hint?: string;
}

export interface Grey0ReferenceGroupMarker {
  group: string;
}

export type Grey0ReferenceControl =
  | Grey0ReferenceRangeControl
  | Grey0ReferenceSegmentControl
  | Grey0ReferenceSelectControl
  | Grey0ReferenceToggleControl
  | Grey0ReferenceGroupMarker;

/** Convert the archived template schema to the app's typed control schema. */
export function adaptReferenceControls(controls: Grey0ReferenceControl[]): Grey0ControlDefinition[] {
  return controls.map(control => {
    if ('group' in control) {
      return { type: 'header', label: control.group };
    }

    if (control.type === 'toggle') {
      return {
        type: 'toggle',
        path: `params.${control.key}`,
        label: control.label,
        def: control.def,
        ...(control.hint === undefined ? {} : { hint: control.hint }),
      };
    }

    if (control.type === 'seg' || control.type === 'select') {
      return {
        type: control.type === 'seg' ? 'segment' : 'select',
        path: `params.${control.key}`,
        label: control.label,
        options: Object.entries(control.options).map(([value, label]) => ({ value, label })),
        def: control.def,
        ...(control.hint === undefined ? {} : { hint: control.hint }),
      };
    }

    const strictOpacity = /\b(opacity|alpha|transparen\w*)\b/i.test(`${control.key} ${control.label}`);
    const count = /^(count|cards?|columns?|cols?|rows?|steps?|moves|shuffle|slats|pq|winds)$/i.test(control.key);
    const span = Math.max(control.max - control.min, Math.abs(control.def) * 0.5, 1);
    const snap = (v: number) => Number((Math.round(v / control.step) * control.step).toFixed(6));
    const min = strictOpacity
      ? 0
      : count
        ? Math.max(1, Math.min(control.min, control.def, Math.floor(control.min / 2) || 1))
        : snap(Math.min(control.min - span * 2, control.def - span * 3, control.min < 0 ? control.min * 4 : -span * 2));
    const max = strictOpacity
      ? 1
      : count
        ? Math.max(100, control.max * 4)
        : snap(Math.max(control.max + span * 2, control.def + span * 3, control.max * 3));

    return {
      type: 'range',
      path: `params.${control.key}`,
      label: control.label,
      min,
      max,
      step: control.step,
      def: control.def,
      ...(control.unit === undefined ? {} : { unit: control.unit }),
      ...(control.percent ? { format: 'percent' as const } : {}),
      ...(control.off ? { zeroLabel: 'off' } : control.auto ? { zeroLabel: 'auto' } : {}),
      ...(control.hint === undefined ? {} : { hint: control.hint }),
    };
  });
}



