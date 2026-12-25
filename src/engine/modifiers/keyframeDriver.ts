import { Euler, Quaternion } from 'three';
import {
  evaluateColorKeyframes,
  evaluateEasing,
  evaluateNumericKeyframes,
  type Keyframe,
  type KeyframeEasing,
} from '../../lib/keyframeInterpolation';
import type { Grey0Frame, Grey0Node } from '../ir/types';

export type Grey0KeyframeEasing = KeyframeEasing;
export type Grey0Keyframe<T = number | string> = Keyframe<T>;

export interface Grey0KeyframeTrack {
  id: string;
  target: 'node' | 'camera' | 'postPass';
  targetId?: string;
  property: string;
  keyframes: Grey0Keyframe<number | string>[];
}

export function evaluateGrey0Easing(
  t: number,
  easing: Grey0KeyframeEasing = 'easeInOut',
  customBezier?: [number, number, number, number],
): number {
  return evaluateEasing(t, easing, customBezier);
}

export function evaluateGrey0KeyframeTrack(
  track: Grey0KeyframeTrack,
  frameIndex: number,
  fallback: number | string = 0,
): number | string {
  if (!track.keyframes.length) return fallback;
  const firstVal = track.keyframes[0].value;
  if (typeof firstVal === 'string') {
    return evaluateColorKeyframes(track.keyframes as Keyframe<string>[], frameIndex, String(fallback));
  }
  return evaluateNumericKeyframes(track.keyframes as Keyframe<number>[], frameIndex, Number(fallback));
}

function applyNodeProperty(node: Grey0Node, property: string, value: number | string): void {
  const num = Number(value);
  if (!Number.isFinite(num) && typeof value !== 'string') return;
  if (property === 'opacity') {
    node.opacity = Math.max(0, Math.min(1, num));
  } else if (property === 'transform.x') {
    node.transform.position[0] = num;
  } else if (property === 'transform.y') {
    node.transform.position[1] = num;
  } else if (property === 'transform.z') {
    node.transform.position[2] = num;
  } else if (property === 'transform.scale') {
    node.transform.scale = [num, num, num];
  } else if (property === 'transform.scaleX') {
    node.transform.scale[0] = num;
  } else if (property === 'transform.scaleY') {
    node.transform.scale[1] = num;
  } else if (property === 'transform.scaleZ') {
    node.transform.scale[2] = num;
  } else if (property.startsWith('transform.rotation')) {
    const euler = new Euler().setFromQuaternion(new Quaternion(...node.transform.rotation), 'XYZ');
    if (property === 'transform.rotation' || property === 'transform.rotationZ') euler.z = num;
    else if (property === 'transform.rotationX') euler.x = num;
    else if (property === 'transform.rotationY') euler.y = num;
    const q = new Quaternion().setFromEuler(euler);
    node.transform.rotation = [q.x, q.y, q.z, q.w];
  } else if (property.startsWith('material.')) {
    const key = property.slice('material.'.length);
    node.material.parameters[key] = value;
  }
}

export function applyGrey0Keyframes(
  frame: Grey0Frame,
  tracks: Grey0KeyframeTrack[],
  timeSec: number,
  fps = 30,
): Grey0Frame {
  const frameIndex = (Number.isFinite(timeSec) ? timeSec : 0) * Math.max(1, fps);
  for (const track of tracks) {
    if (!track.keyframes.length) continue;
    const value = evaluateGrey0KeyframeTrack(track, frameIndex);
    if (track.target === 'camera') {
      const num = Number(value);
      if (!Number.isFinite(num)) continue;
      if (track.property === 'fovRadians') frame.camera.fovRadians = num;
      else if (track.property === 'position.x') frame.camera.position[0] = num;
      else if (track.property === 'position.y') frame.camera.position[1] = num;
      else if (track.property === 'position.z') frame.camera.position[2] = num;
      else if (track.property === 'target.x') frame.camera.target[0] = num;
      else if (track.property === 'target.y') frame.camera.target[1] = num;
      else if (track.property === 'target.z') frame.camera.target[2] = num;
    } else if (track.target === 'postPass' && track.targetId) {
      const pass = frame.postPasses?.find((p) => p.id === track.targetId);
      if (pass) {
        pass.parameters = pass.parameters ?? {};
        pass.parameters[track.property] = value;
      }
    } else if (track.target === 'node') {
      for (const node of frame.nodes) {
        if (!track.targetId || node.id === track.targetId) {
          applyNodeProperty(node, track.property, value);
        }
      }
    }
  }
  return frame;
}
