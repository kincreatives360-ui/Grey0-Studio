'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Plus, RotateCcw, Trash2, ZoomIn, ZoomOut } from 'lucide-react';
import { useStudioStore } from '@/store/useStudioStore';
import { buildGraphFromLayer } from '@/lib/graph';
import BehaviorPickerPopover from './BehaviorPickerPopover';

const NODE_W = 204;
const PORT_Y = 34;

/**
 * Interactive Visual Studio Node Graph synced 1:1 with the selected layer's
 * Transform + Behavior pipeline. Supports pan, zoom, node dragging, Tab/button
 * node insertion, and inline node bypass/delete.
 */
export default function StudioNodeGraph() {
  const composition = useStudioStore((s) => s.composition);
  const selectedLayerId = useStudioStore((s) => s.selectedLayerId);
  const addBehaviorToLayer = useStudioStore((s) => s.addBehaviorToLayer);
  const toggleBehavior = useStudioStore((s) => s.toggleBehavior);
  const removeBehaviorFromLayer = useStudioStore((s) => s.removeBehaviorFromLayer);
  const moveGraphNode = useStudioStore((s) => s.moveGraphNode);

  const [pan, setPan] = useState({ x: 24, y: 20 });
  const [zoom, setZoom] = useState(1);
  const [pickerOpen, setPickerOpen] = useState(false);

  const wrapRef = useRef<HTMLDivElement>(null);
  const addBtnRef = useRef<HTMLButtonElement>(null);
  const dragRef = useRef<
    | { kind: 'pan'; startX: number; startY: number; origX: number; origY: number }
    | { kind: 'node'; nodeId: string; startX: number; startY: number; origX: number; origY: number }
    | null
  >(null);

  const shot = composition.shots.find((s) => s.id === composition.activeShotId) ?? composition.shots[0];
  const layer = shot?.layers.find((l) => l.id === selectedLayerId) ?? shot?.layers[0] ?? null;

  const resetView = useCallback(() => {
    setPan({ x: 24, y: 20 });
    setZoom(1);
  }, []);

  // Tab shortcut to open Add Node picker while graph container has focus
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      if (!el.contains(document.activeElement)) return;
      e.preventDefault();
      setPickerOpen((o) => !o);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.08 : 0.92;
    setZoom((z) => Math.max(0.45, Math.min(1.6, Number((z * factor).toFixed(2)))));
  };

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('.st-graph-node')) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: 'pan',
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const handleNodePointerDown = (e: React.PointerEvent, nodeId: string, x: number, y: number) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: 'node',
      nodeId,
      startX: e.clientX,
      startY: e.clientY,
      origX: x,
      origY: y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    if (d.kind === 'pan') {
      setPan({
        x: d.origX + (e.clientX - d.startX),
        y: d.origY + (e.clientY - d.startY),
      });
    } else if (d.kind === 'node' && layer) {
      const nx = d.origX + (e.clientX - d.startX) / zoom;
      const ny = d.origY + (e.clientY - d.startY) / zoom;
      moveGraphNode(layer.id, d.nodeId, nx, ny);
    }
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  if (!layer) {
    return (
      <div className="st-graph-empty">
        <p>Select or add a layer to edit its live Node Graph.</p>
      </div>
    );
  }

  const graph = layer.graph ?? buildGraphFromLayer(layer);
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));

  return (
    <div
      ref={wrapRef}
      className="st-graph-wrap"
      tabIndex={0}
      aria-label="Interactive Studio Node Graph"
    >
      <div className="st-graph-head">
        <div className="st-graph-head-left">
          <span>Node Graph · {layer.name}</span>
          <span className="st-graph-meta">
            {graph.nodes.length} nodes · {graph.edges.length} links
          </span>
        </div>

        <div className="st-graph-tools">
          <button
            ref={addBtnRef}
            type="button"
            className="btn primary"
            onClick={() => setPickerOpen((o) => !o)}
            title="Add Behavior Node (Tab)"
          >
            <Plus size={12} /> Add Node
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out"
            title="Zoom out"
          >
            <ZoomOut size={13} />
          </button>
          <span className="st-graph-zoom-val">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
            aria-label="Zoom in"
            title="Zoom in"
          >
            <ZoomIn size={13} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={resetView}
            aria-label="Reset graph view"
            title="Reset View"
          >
            <RotateCcw size={13} />
          </button>
        </div>
      </div>

      <div
        className="st-graph-viewport"
        onWheel={handleWheel}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        <div
          className="st-graph-stage"
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
        >
          <svg className="st-graph-wires" width={2800} height={1600}>
            {graph.edges.map((edge) => {
              const from = nodeMap.get(edge.fromNodeId);
              const to = nodeMap.get(edge.toNodeId);
              if (!from || !to) return null;
              const x1 = from.x + NODE_W;
              const y1 = from.y + PORT_Y;
              const x2 = to.x;
              const y2 = to.y + PORT_Y;
              const dx = Math.max(48, Math.abs(x2 - x1) * 0.5);
              return (
                <path
                  key={edge.id}
                  d={`M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`}
                  fill="none"
                  stroke={to.enabled === false ? 'var(--line)' : 'var(--accent)'}
                  strokeWidth={2}
                  strokeDasharray={to.enabled === false ? '4 4' : undefined}
                  strokeOpacity={0.85}
                />
              );
            })}
          </svg>

          {graph.nodes.map((node) => {
            const instanceId =
              node.type === 'behavior'
                ? (node.params?.instanceId as string | undefined) ??
                  node.id.replace(`${layer.id}_`, '')
                : null;
            const paramCount =
              node.type === 'behavior'
                ? Object.keys((node.params?.values as Record<string, unknown>) ?? {}).length
                : Object.keys(node.params ?? {}).length;

            const handleNodeKeyDown = (e: React.KeyboardEvent) => {
              if (e.target !== e.currentTarget) return;
              const nudge = e.shiftKey ? 40 : 12;
              if (e.key === 'ArrowRight') {
                e.preventDefault();
                moveGraphNode(layer.id, node.id, node.x + nudge, node.y);
              } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                moveGraphNode(layer.id, node.id, node.x - nudge, node.y);
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                moveGraphNode(layer.id, node.id, node.x, node.y + nudge);
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                moveGraphNode(layer.id, node.id, node.x, node.y - nudge);
              } else if ((e.key === 'Enter' || e.key === ' ') && instanceId) {
                e.preventDefault();
                toggleBehavior(layer.id, instanceId);
              } else if ((e.key === 'Delete' || e.key === 'Backspace') && instanceId) {
                e.preventDefault();
                removeBehaviorFromLayer(layer.id, instanceId);
              }
            };

            return (
              <div
                key={node.id}
                role="group"
                tabIndex={instanceId ? undefined : 0}
                aria-label={`${node.label ?? node.type} node${node.enabled === false ? ' (bypassed)' : ''}`}
                className={`st-graph-node is-${node.type} ${node.enabled === false ? 'is-disabled' : ''}`}
                style={{ left: node.x, top: node.y, width: NODE_W }}
                onPointerDown={(e) => handleNodePointerDown(e, node.id, node.x, node.y)}
                onKeyDown={instanceId ? undefined : handleNodeKeyDown}
              >
                {node.type !== 'transform3d' && <span className="st-graph-port is-in" />}
                {node.type !== 'poseOutput' && <span className="st-graph-port is-out" />}

                <div className="st-graph-node-head">
                  {instanceId ? (
                    <span
                      role="button"
                      tabIndex={0}
                      aria-pressed={node.enabled !== false}
                      aria-label={`${node.enabled === false ? 'Enable' : 'Bypass'} ${node.label ?? node.type} behavior node`}
                      className="st-graph-node-title"
                      onKeyDown={handleNodeKeyDown}
                    >
                      {node.label ?? node.type}
                    </span>
                  ) : (
                    <span className="st-graph-node-title">{node.label ?? node.type}</span>
                  )}
                  {instanceId && (
                    <div className="st-graph-node-actions">
                      <button
                        type="button"
                        className="st-tree-act"
                        onClick={() => toggleBehavior(layer.id, instanceId)}
                        title={node.enabled === false ? 'Enable node' : 'Bypass node'}
                        aria-label="Toggle node bypass"
                      >
                        {node.enabled === false ? <EyeOff size={11} /> : <Eye size={11} />}
                      </button>
                      <button
                        type="button"
                        className="st-tree-act danger"
                        onClick={() => removeBehaviorFromLayer(layer.id, instanceId)}
                        title="Delete node"
                        aria-label="Delete node"
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  )}
                </div>

                <div className="st-graph-node-body">
                  <span>{node.type === 'behavior' ? String(node.params?.behaviorId ?? 'behavior') : node.type}</span>
                  <span className="st-graph-muted">
                    {node.enabled === false ? 'bypassed' : `${paramCount} params`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {pickerOpen && (
        <BehaviorPickerPopover
          anchorEl={addBtnRef.current}
          onSelect={(behaviorId) => {
            addBehaviorToLayer(layer.id, behaviorId);
            setPickerOpen(false);
          }}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  );
}
