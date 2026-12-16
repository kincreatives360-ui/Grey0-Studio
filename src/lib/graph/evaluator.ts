import { sortGraphNodes } from './topologicalSort';
import { getNodeType } from './nodeRegistry';
import type { GraphEvalResult, GraphNode, NodeEvalContext, NodeGraph } from './types';

interface CompiledGraph {
  order: string[];
  hasCycle: boolean;
  cycleNodeIds: string[];
  nodeMap: Map<string, GraphNode>;
  incomingByNode: Map<string, Array<{ fromNodeId: string; fromPortId: string; toPortId: string }>>;
}

const compiledCache = new WeakMap<NodeGraph, CompiledGraph>();

function compileGraph(graph: NodeGraph): CompiledGraph {
  const hit = compiledCache.get(graph);
  if (hit) return hit;

  const { order, hasCycle, cycleNodeIds } = sortGraphNodes(graph);
  const nodeMap = new Map<string, GraphNode>(graph.nodes.map((n) => [n.id, n]));
  const incomingByNode = new Map<string, Array<{ fromNodeId: string; fromPortId: string; toPortId: string }>>();

  for (const edge of graph.edges) {
    let list = incomingByNode.get(edge.toNodeId);
    if (!list) {
      list = [];
      incomingByNode.set(edge.toNodeId, list);
    }
    list.push({
      fromNodeId: edge.fromNodeId,
      fromPortId: edge.fromPortId,
      toPortId: edge.toPortId,
    });
  }

  const compiled: CompiledGraph = { order, hasCycle, cycleNodeIds, nodeMap, incomingByNode };
  compiledCache.set(graph, compiled);
  return compiled;
}

/**
 * Pure deterministic evaluation of a NodeGraph for one frame / card instance.
 * Cycle-safe: if a cycle is detected, cyclic nodes are skipped without infinite recursion.
 */
export function evaluateNodeGraph(graph: NodeGraph, ctx: NodeEvalContext): GraphEvalResult {
  const { order, hasCycle, cycleNodeIds, nodeMap, incomingByNode } = compileGraph(graph);

  const outputs: Record<string, Record<string, any>> = {};
  let finalPose = ctx.basePose;

  for (const nodeId of order) {
    const node = nodeMap.get(nodeId);
    if (!node) continue;

    const inputs: Record<string, any> = {};
    const incoming = incomingByNode.get(nodeId);
    if (incoming) {
      for (const link of incoming) {
        const src = outputs[link.fromNodeId];
        if (src && link.fromPortId in src) {
          inputs[link.toPortId] = src[link.fromPortId];
        }
      }
    }

    // Bypass disabled nodes by forwarding their primary inputs (pose / value)
    if (node.enabled === false) {
      outputs[nodeId] = {
        ...inputs,
        pose: inputs.pose ?? ctx.basePose,
      };
      if (node.type === 'poseOutput' && outputs[nodeId].pose) {
        finalPose = outputs[nodeId].pose;
      }
      continue;
    }

    const def = getNodeType(node.type);
    if (!def) {
      outputs[nodeId] = { ...inputs, pose: inputs.pose ?? ctx.basePose };
      continue;
    }

    const res = def.evaluate(inputs, node.params ?? {}, ctx);
    outputs[nodeId] = res;

    if (node.type === 'poseOutput' && res.pose) {
      finalPose = res.pose;
    }
  }

  return { outputs, finalPose, hasCycle, cycleNodeIds };
}
