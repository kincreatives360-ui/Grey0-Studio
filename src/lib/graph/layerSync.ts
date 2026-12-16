import type { StudioLayer } from '@/lib/studio/types';
import { getBehaviorDef } from '@/lib/behaviors/catalog';
import type { GraphEdge, GraphNode, NodeGraph } from './types';

/**
 * Generates a clean, horizontally laid-out NodeGraph representing a layer's
 * Transform + Behavior stack so Dual-View (Inspector <-> Node Graph) always
 * reflects the exact same pipeline.
 */
export function buildGraphFromLayer(
  layer: Pick<StudioLayer, 'id' | 'name' | 'transform' | 'behaviors'>,
  prevGraph?: NodeGraph,
): NodeGraph {
  const prevPos = new Map<string, { x: number; y: number }>();
  if (prevGraph) {
    for (const n of prevGraph.nodes) prevPos.set(n.id, { x: n.x, y: n.y });
  }
  const posFor = (id: string, dx: number, dy: number) => prevPos.get(id) ?? { x: dx, y: dy };

  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];

  const transformNodeId = `${layer.id}_xform`;
  const xp = posFor(transformNodeId, 60, 120);
  nodes.push({
    id: transformNodeId,
    type: 'transform3d',
    label: `${layer.name} Transform`,
    x: xp.x,
    y: xp.y,
    enabled: true,
    params: { ...layer.transform },
  });

  let prevNodeId = transformNodeId;
  let colX = 320;

  for (const beh of layer.behaviors) {
    const def = getBehaviorDef(beh.behaviorId);
    const nodeId = `${layer.id}_${beh.instanceId}`;
    const bp = posFor(nodeId, colX, 120);
    nodes.push({
      id: nodeId,
      type: 'behavior',
      label: def?.label ?? beh.behaviorId,
      x: bp.x,
      y: bp.y,
      enabled: beh.enabled,
      params: {
        behaviorId: beh.behaviorId,
        instanceId: beh.instanceId,
        values: { ...beh.values },
      },
    });
    edges.push({
      id: `edge_${prevNodeId}_${nodeId}`,
      fromNodeId: prevNodeId,
      fromPortId: 'pose',
      toNodeId: nodeId,
      toPortId: 'pose',
    });
    prevNodeId = nodeId;
    colX += 260;
  }

  const outputNodeId = `${layer.id}_out`;
  const op = posFor(outputNodeId, colX, 120);
  nodes.push({
    id: outputNodeId,
    type: 'poseOutput',
    label: 'Layer Output',
    x: op.x,
    y: op.y,
    enabled: true,
    params: {},
  });
  edges.push({
    id: `edge_${prevNodeId}_${outputNodeId}`,
    fromNodeId: prevNodeId,
    fromPortId: 'pose',
    toNodeId: outputNodeId,
    toPortId: 'pose',
  });

  return {
    id: `graph_${layer.id}`,
    nodes,
    edges,
  };
}
