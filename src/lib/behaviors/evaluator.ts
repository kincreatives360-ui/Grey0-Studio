import type { BehaviorEvalContext, BehaviorInstance, Pose3D } from './types';
import { MOTION_BEHAVIOR_EVALUATORS } from './motionBehaviors';
import { EXTRA_BEHAVIOR_EVALUATORS } from './extraBehaviors';

const ALL_EVALUATORS = {
  ...MOTION_BEHAVIOR_EVALUATORS,
  ...EXTRA_BEHAVIOR_EVALUATORS,
};

/**
 * Evaluates an ordered stack of enabled behaviors onto a base 3D pose.
 * Zero-cost fast path when the behavior stack is empty.
 */
export function applyBehaviorStack(
  basePose: Pose3D,
  behaviors: BehaviorInstance[] | undefined,
  ctx: BehaviorEvalContext,
): Pose3D {
  if (!behaviors || behaviors.length === 0) return basePose;
  let pose = basePose;
  for (let i = 0; i < behaviors.length; i++) {
    const inst = behaviors[i];
    if (!inst.enabled) continue;
    const evalFn = ALL_EVALUATORS[inst.behaviorId];
    if (!evalFn) continue;
    pose = evalFn(pose, inst.values, ctx);
  }
  return pose;
}
