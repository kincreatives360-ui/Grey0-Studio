'use client';

import { useStudioStore } from '@/store/useStudioStore';
import { buildGraphFromLayer } from '@/lib/graph';

/**
 * Live visual Node Graph view synced 1:1 with the selected layer's
 * Transform + Behavior pipeline.
 */
export default function StudioGraphPreview() {
  const composition = useStudioStore((s) => s.composition);
  const selectedLayerId = useStudioStore((s) => s.selectedLayerId);

  const shot = composition.shots.find((s) => s.id === composition.activeShotId) ?? composition.shots[0];
  const layer = shot?.layers.find((l) => l.id === selectedLayerId) ?? shot?.layers[0] ?? null;

  if (!layer) {
    return (
      <div className="st-graph-empty">
        <p>Select or add a layer to inspect its live Node Graph.</p>
      </div>
    );
  }

  const graph = layer.graph ?? buildGraphFromLayer(layer);
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  const canvasW = Math.max(760, graph.nodes.length * 260 + 120);

  return (
    <div className="st-graph-wrap" aria-label="Studio Node Graph">
      <div className="st-graph-head">
        <span>Node Graph · {layer.name}</span>
        <span className="st-graph-meta">{graph.nodes.length} nodes · {graph.edges.length} connections</span>
      </div>
      <div className="st-graph-scroll">
        <div className="st-graph-canvas" style={{ width: canvasW, height: 320 }}>
          <svg className="st-graph-wires" width={canvasW} height={320}>
            {graph.edges.map((edge) => {
              const from = nodeMap.get(edge.fromNodeId);
              const to = nodeMap.get(edge.toNodeId);
              if (!from || !to) return null;
              const x1 = from.x + 196;
              const y1 = from.y + 32;
              const x2 = to.x;
              const y2 = to.y + 32;
              const mid = (x1 + x2) / 2;
              return (
                <path
                  key={edge.id}
                  d={`M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`}
                  fill="none"
                  stroke="var(--accent, #60a5fa)"
                  strokeWidth={2}
                  strokeOpacity={0.75}
                />
              );
            })}
          </svg>

          {graph.nodes.map((node) => (
            <div
              key={node.id}
              className={`st-graph-node is-${node.type} ${node.enabled === false ? 'is-disabled' : ''}`}
              style={{ left: node.x, top: node.y }}
            >
              <div className="st-graph-node-head">{node.label ?? node.type}</div>
              <div className="st-graph-node-body">
                <span>{node.type}</span>
                {node.enabled === false && <span className="st-graph-muted">bypassed</span>}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
