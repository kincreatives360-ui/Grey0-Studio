import { Euler, Quaternion } from 'three';
import { applyBehaviorStack } from '../../lib/behaviors/evaluator';
import type { BehaviorInstance, Pose3D } from '../../lib/behaviors/types';
import type { Grey0Frame } from '../ir/types';

export type Grey0BehaviorInstance = BehaviorInstance;

export interface Grey0BehaviorBinding {
  nodeId?: string;
  behaviors: Grey0BehaviorInstance[];
  durationSec?: number;
}

export function applyGrey0Behaviors(
  frame: Grey0Frame,
  bindings: Grey0BehaviorBinding[],
  timeSec: number,
): Grey0Frame {
  const safeTime = Number.isFinite(timeSec) ? timeSec : 0;
  const totalCount = Math.max(1, frame.nodes.length);

  for (const binding of bindings) {
    if (!binding.behaviors.length) continue;
    const duration = Math.max(0.1, binding.durationSec ?? 6);
    for (let i = 0; i < frame.nodes.length; i++) {
      const node = frame.nodes[i];
      if (binding.nodeId && node.id !== binding.nodeId) continue;

      const euler = new Euler().setFromQuaternion(new Quaternion(...node.transform.rotation), 'XYZ');
      const basePose: Pose3D = {
        x: node.transform.position[0],
        y: node.transform.position[1],
        z: node.transform.position[2],
        rx: euler.x,
        ry: euler.y,
        rz: euler.z,
        scale: node.transform.scale[0],
        scaleX: node.transform.scale[0],
        scaleY: node.transform.scale[1],
        alpha: node.opacity,
        dim: 0,
        bend: 0,
        curl: 0,
      };

      const nextPose = applyBehaviorStack(basePose, binding.behaviors, {
        timeSec: safeTime,
        durationSec: duration,
        frame: Math.round(safeTime * 30),
        fps: 30,
        index: i,
        count: totalCount,
        width: frame.viewport.width,
        height: frame.viewport.height,
      });

      node.transform.position = [nextPose.x, nextPose.y, nextPose.z];
      const nextQuat = new Quaternion().setFromEuler(new Euler(nextPose.rx, nextPose.ry, nextPose.rz, 'XYZ'));
      node.transform.rotation = [nextQuat.x, nextQuat.y, nextQuat.z, nextQuat.w];
      const scaleRatio = basePose.scale !== 0 ? nextPose.scale / basePose.scale : 1;
      node.transform.scale = [
        node.transform.scale[0] * scaleRatio,
        node.transform.scale[1] * scaleRatio,
        node.transform.scale[2] * scaleRatio,
      ];
      node.opacity = Math.max(0, Math.min(1, nextPose.alpha));
    }
  }
  return frame;
}
