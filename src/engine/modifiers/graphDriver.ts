import { Euler, Quaternion } from 'three';
import { evaluateNodeGraph } from '../../lib/graph/evaluator';
import type { GraphEdge, GraphEvalResult, GraphNode, NodeGraph } from '../../lib/graph/types';
import type { Pose3D } from '../../lib/behaviors/types';
import type { Grey0Frame } from '../ir/types';
import type { Grey0AudioBands } from './audioDriver';

export type Grey0GraphNode = GraphNode;
export type Grey0GraphEdge = GraphEdge;
export type Grey0NodeGraph = NodeGraph;
export type Grey0GraphEvalResult = GraphEvalResult;

export interface Grey0GraphBinding {
  nodeId?: string;
  graph: Grey0NodeGraph;
  durationSec?: number;
}

export function evaluateGrey0NodeGraph(
  graph: Grey0NodeGraph,
  basePose: Pose3D,
  timeSec: number,
  width = 1280,
  height = 720,
  cardIndex = 0,
  totalCards = 1,
  audioBands?: Grey0AudioBands,
): Grey0GraphEvalResult {
  const safeTime = Number.isFinite(timeSec) ? timeSec : 0;
  return evaluateNodeGraph(graph, {
    timeSec: safeTime,
    durationSec: 6,
    frame: Math.round(safeTime * 30),
    fps: 30,
    index: cardIndex,
    count: totalCards,
    width,
    height,
    basePose,
    audioFft: audioBands
      ? {
          bass: audioBands.bass,
          mid: audioBands.mid,
          treble: audioBands.treble,
          rms: audioBands.rms,
          peak: audioBands.peak ?? audioBands.rms,
        }
      : undefined,
  });
}

export function applyGrey0GraphModifier(
  frame: Grey0Frame,
  bindings: Grey0GraphBinding[],
  timeSec: number,
  audioBands?: Grey0AudioBands,
): Grey0Frame {
  const totalCards = Math.max(1, frame.nodes.length);
  for (const binding of bindings) {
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

      const result = evaluateGrey0NodeGraph(
        binding.graph,
        basePose,
        timeSec,
        frame.viewport.width,
        frame.viewport.height,
        i,
        totalCards,
        audioBands,
      );

      if (result.hasCycle) {
        frame.diagnostics.push(`Grey0 node graph cycle detected: ${result.cycleNodeIds.join(', ')}`);
      }

      const finalPose = result.finalPose;
      node.transform.position = [finalPose.x, finalPose.y, finalPose.z];
      const nextQuat = new Quaternion().setFromEuler(new Euler(finalPose.rx, finalPose.ry, finalPose.rz, 'XYZ'));
      node.transform.rotation = [nextQuat.x, nextQuat.y, nextQuat.z, nextQuat.w];
      const scaleRatio = basePose.scale !== 0 ? finalPose.scale / basePose.scale : 1;
      node.transform.scale = [
        node.transform.scale[0] * scaleRatio,
        node.transform.scale[1] * scaleRatio,
        node.transform.scale[2] * scaleRatio,
      ];
      node.opacity = Math.max(0, Math.min(1, finalPose.alpha));
    }
  }
  return frame;
}
