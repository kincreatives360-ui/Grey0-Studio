import type { NodeGraph } from './types';

export interface TopoSortResult {
  order: string[];
  hasCycle: boolean;
  cycleNodeIds: string[];
}

/**
 * Kahn's algorithm topological sort with explicit cycle detection.
 * Deterministic ordering preserves author node order for ties.
 */
export function sortGraphNodes(graph: NodeGraph): TopoSortResult {
  const inDegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();

  for (const node of graph.nodes) {
    inDegree.set(node.id, 0);
    adjacency.set(node.id, []);
  }

  for (const edge of graph.edges) {
    if (!inDegree.has(edge.fromNodeId) || !inDegree.has(edge.toNodeId)) continue;
    adjacency.get(edge.fromNodeId)!.push(edge.toNodeId);
    inDegree.set(edge.toNodeId, (inDegree.get(edge.toNodeId) ?? 0) + 1);
  }

  const queue: string[] = [];
  for (const node of graph.nodes) {
    if ((inDegree.get(node.id) ?? 0) === 0) queue.push(node.id);
  }

  const order: string[] = [];
  let head = 0;
  while (head < queue.length) {
    const id = queue[head++];
    order.push(id);
    for (const next of adjacency.get(id) ?? []) {
      const deg = (inDegree.get(next) ?? 1) - 1;
      inDegree.set(next, deg);
      if (deg === 0) queue.push(next);
    }
  }

  const hasCycle = order.length < graph.nodes.length;
  const visited = new Set(order);
  const cycleNodeIds = hasCycle
    ? graph.nodes.filter((n) => !visited.has(n.id)).map((n) => n.id)
    : [];

  return { order, hasCycle, cycleNodeIds };
}
