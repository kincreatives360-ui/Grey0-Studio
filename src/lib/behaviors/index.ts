export type {
  BehaviorCategory,
  BehaviorDef,
  BehaviorInstance,
  Pose3D,
  BehaviorEvalContext,
} from './types';
export {
  BEHAVIOR_CATALOG,
  getBehaviorDef,
  searchBehaviors,
  createBehaviorInstance,
} from './catalog';
export { applyBehaviorStack } from './evaluator';
export { MOTION_BEHAVIOR_EVALUATORS, type BehaviorEvalFn } from './motionBehaviors';
