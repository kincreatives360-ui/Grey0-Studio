'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Eye,
  EyeOff,
  LayoutGrid,
  Maximize2,
  RotateCcw,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useStudioStore } from '@/store/useStudioStore';
import { useSceneStore } from '@/store/useSceneStore';
import { buildGraphFromLayer } from '@/lib/graph';
import { getBehaviorDef } from '@/lib/behaviors';
import { effectDefaults, getEffect } from '@/effects';
import { CARD_MATERIAL_OPTIONS, type CardMaterialId } from '@/lib/materials';
import { LAYOUT_CATALOG, type StudioLayoutId } from '@/lib/layouts';
import type { StudioCameraMode, StudioLightingPreset } from '@/lib/studio';
import StudioNodePickerPopover, { type NodePaletteAction } from './StudioNodePickerPopover';

const NODE_W = 264;
const PORT_Y = 25;

type VirtualNodeKind =
  | 'backbone'
  | 'custom'
  | 'material'
  | 'mask'
  | 'layout'
  | 'lighting'
  | 'camera'
  | 'effect';

interface DisplayNode {
  id: string;
  kind: VirtualNodeKind;
  category: 'geometry' | 'inspector' | 'motion' | 'effect' | 'camera' | 'signal' | 'output';
  type: string;
  label: string;
  subtitle: string;
  x: number;
  y: number;
  enabled: boolean;
  removable: boolean;
  hasInPort: boolean;
  hasOutPort: boolean;
  instanceId?: string;
  effectId?: string;
  params?: Record<string, any>;
}

const CAMERA_MODE_OPTIONS: { value: StudioCameraMode; label: string }[] = [
  { value: 'static', label: 'Static' },
  { value: 'orbit', label: 'Orbit' },
  { value: 'dolly', label: 'Dolly' },
  { value: 'sway', label: 'Sway' },
  { value: 'handheld', label: 'Handheld' },
  { value: 'keyframed', label: 'Keyframed' },
];

const LIGHTING_PRESET_OPTIONS: { value: StudioLightingPreset; label: string }[] = [
  { value: 'softbox', label: 'Softbox' },
  { value: 'twilight', label: 'Twilight' },
  { value: 'warm', label: 'Warm' },
  { value: 'dramatic', label: 'Dramatic' },
  { value: 'neon', label: 'Neon' },
];

/** Ditther-style full-width pill bar slider with embedded label & numeric readout */
function FlowPillSlider({
  label,
  value,
  min,
  max,
  step = 1,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  display?: string;
  onChange: (next: number) => void;
}) {
  const pct = Math.max(0, Math.min(100, ((value - min) / Math.max(1e-6, max - min)) * 100));
  return (
    <label className="st-flow-slider" style={{ ['--fill' as string]: `${pct}%` }}>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="st-flow-slider-label">{label}</span>
      <output className="st-flow-slider-val">
        {display ?? (step < 1 ? value.toFixed(2) : Math.round(value))}
      </output>
    </label>
  );
}

/**
 * Ditther-inspired Visual Studio Node Graph synced 1:1 with the active layer,
 * Shot Camera & Lighting, Surface Material, Mask/Portal, Behaviors, Classic
 * Post-FX Effects, and procedural Signal/Audio nodes.
 */
export default function StudioNodeGraph() {
  const composition = useStudioStore((s) => s.composition);
  const selectedLayerId = useStudioStore((s) => s.selectedLayerId);
  const updateLayer = useStudioStore((s) => s.updateLayer);
  const updateLayerTransform = useStudioStore((s) => s.updateLayerTransform);
  const setLayerLayout = useStudioStore((s) => s.setLayerLayout);
  const updateLayerLayoutParam = useStudioStore((s) => s.updateLayerLayoutParam);
  const addBehaviorToLayer = useStudioStore((s) => s.addBehaviorToLayer);
  const updateBehaviorParam = useStudioStore((s) => s.updateBehaviorParam);
  const toggleBehavior = useStudioStore((s) => s.toggleBehavior);
  const removeBehaviorFromLayer = useStudioStore((s) => s.removeBehaviorFromLayer);
  const updateShotCamera = useStudioStore((s) => s.updateShotCamera);
  const updateShotLighting = useStudioStore((s) => s.updateShotLighting);
  const moveGraphNode = useStudioStore((s) => s.moveGraphNode);
  const addCustomGraphNode = useStudioStore((s) => s.addCustomGraphNode);
  const removeCustomGraphNode = useStudioStore((s) => s.removeCustomGraphNode);
  const toggleCustomGraphNode = useStudioStore((s) => s.toggleCustomGraphNode);
  const updateCustomGraphNodeParam = useStudioStore((s) => s.updateCustomGraphNodeParam);
  const connectGraphNodes = useStudioStore((s) => s.connectGraphNodes);
  const disconnectGraphEdge = useStudioStore((s) => s.disconnectGraphEdge);
  const autoLayoutGraph = useStudioStore((s) => s.autoLayoutGraph);

  const effects = useSceneStore((s) => s.effects);
  const addEffect = useSceneStore((s) => s.addEffect);
  const removeEffect = useSceneStore((s) => s.removeEffect);
  const toggleEffect = useSceneStore((s) => s.toggleEffect);
  const setEffectValue = useSceneStore((s) => s.setEffectValue);

  const [pan, setPan] = useState({ x: 32, y: 58 });
  const [zoom, setZoom] = useState(0.88);
  const [isPanning, setIsPanning] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pendingDrop, setPendingDrop] = useState<{
    x: number;
    y: number;
    fromNodeId?: string;
    fromPortId?: string;
  } | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [pinnedOpenIds, setPinnedOpenIds] = useState<Set<string>>(() => new Set());
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const graphVirtualNodes = useStudioStore((s) => s.graphVirtualNodes);
  const setGraphVirtualFlag = useStudioStore((s) => s.setGraphVirtualFlag);
  const setGraphVirtualPos = useStudioStore((s) => s.setGraphVirtualPos);
  const clearGraphVirtualPositions = useStudioStore((s) => s.clearGraphVirtualPositions);
  const showLightingNode = graphVirtualNodes.showLighting;
  const showLayoutNode = graphVirtualNodes.showLayout;
  const showCameraNode = graphVirtualNodes.showCamera;
  const virtualPos = graphVirtualNodes.positions;
  const setShowLightingNode = useCallback((v: boolean) => setGraphVirtualFlag('showLighting', v), [setGraphVirtualFlag]);
  const setShowLayoutNode = useCallback((v: boolean) => setGraphVirtualFlag('showLayout', v), [setGraphVirtualFlag]);
  const setShowCameraNode = useCallback((v: boolean) => setGraphVirtualFlag('showCamera', v), [setGraphVirtualFlag]);
  const [wiringFrom, setWiringFrom] = useState<{
    nodeId: string;
    portId: string;
    x: number;
    y: number;
    curX: number;
    curY: number;
  } | null>(null);

  const wrapRef = useRef<HTMLDivElement>(null);
  const viewportElRef = useRef<HTMLDivElement>(null);
  const addBtnRef = useRef<HTMLButtonElement>(null);
  const dragRef = useRef<
    | { kind: 'pan'; startX: number; startY: number; origX: number; origY: number }
    | { kind: 'node'; nodeId: string; isVirtual: boolean; startX: number; startY: number; origX: number; origY: number }
    | null
  >(null);

  const shot = composition.shots.find((s) => s.id === composition.activeShotId) ?? composition.shots[0];
  const layer = shot?.layers.find((l) => l.id === selectedLayerId) ?? shot?.layers[0] ?? null;

  const togglePinOpen = (id: string) => {
    setPinnedOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const resetView = useCallback(() => {
    setPan({ x: 32, y: 58 });
    setZoom(0.88);
  }, []);

  const graph = useMemo(
    () => (layer ? layer.graph ?? buildGraphFromLayer(layer) : null),
    [layer],
  );

  // Build unified Ditther-style display nodes & edges
  const { displayNodes, displayEdges } = useMemo(() => {
    if (!layer || !graph || !shot) {
      return {
        displayNodes: [] as DisplayNode[],
        displayEdges: [] as {
          id: string;
          fromId: string;
          toId: string;
          tone: 'default' | 'signal' | 'inspector' | 'camera' | 'effect';
          dashed?: boolean;
          removableEdgeId?: string;
          label?: string;
        }[],
      };
    }

    const nodes: DisplayNode[] = [];
    const edges: {
      id: string;
      fromId: string;
      toId: string;
      tone: 'default' | 'signal' | 'inspector' | 'camera' | 'effect';
      dashed?: boolean;
      removableEdgeId?: string;
      label?: string;
    }[] = [];

    for (const n of graph.nodes) {
      const isBehavior = n.type === 'behavior';
      const isCustom = n.id.startsWith('node_');
      const instanceId = isBehavior
        ? (n.params?.instanceId as string | undefined) ?? n.id.replace(`${layer.id}_`, '')
        : undefined;
      const subtitle =
        n.type === 'transform3d'
          ? 'Layer geometry'
          : n.type === 'poseOutput'
            ? 'Final frame'
            : isBehavior
              ? 'Motion behavior'
              : n.type === 'oscillator'
                ? 'LFO signal'
                : n.type === 'audioFft'
                  ? 'Audio reactive'
                  : 'Signal node';
      nodes.push({
        id: n.id,
        kind: isCustom ? 'custom' : 'backbone',
        category:
          n.type === 'transform3d'
            ? 'geometry'
            : n.type === 'poseOutput'
              ? 'output'
              : isBehavior
                ? 'motion'
                : 'signal',
        type: n.type,
        label: n.label ?? n.type,
        subtitle,
        x: n.x,
        y: n.y,
        enabled: n.enabled !== false,
        removable: isBehavior || isCustom,
        hasInPort: n.type !== 'transform3d' && n.type !== 'time' && n.type !== 'audioFft' && n.type !== 'number',
        hasOutPort: n.type !== 'poseOutput',
        instanceId,
        params: n.params,
      });
    }

    for (const e of graph.edges) {
      const to = graph.nodes.find((n) => n.id === e.toNodeId);
      const isCustomEdge = e.fromPortId !== 'pose' || e.toPortId !== 'pose';
      edges.push({
        id: e.id,
        fromId: e.fromNodeId,
        toId: e.toNodeId,
        tone: isCustomEdge ? 'signal' : 'default',
        dashed: to?.enabled === false,
        removableEdgeId: isCustomEdge ? e.id : undefined,
        label: isCustomEdge ? `${e.fromPortId} → ${e.toPortId}` : undefined,
      });
    }

    const outputNode = nodes.find((n) => n.type === 'poseOutput');
    const transformNode = nodes.find((n) => n.type === 'transform3d');
    let inspectorColX = transformNode?.x ?? 48;
    const inspectorRowY = 200;

    if (layer.kind === 'card-array' && (showLayoutNode || layer.layoutId)) {
      const id = `vnode_layout_${layer.id}`;
      const pos = virtualPos[id] ?? { x: inspectorColX, y: inspectorRowY };
      nodes.push({
        id,
        kind: 'layout',
        category: 'inspector',
        type: 'layout',
        label: `Layout · ${layer.layoutId ?? 'grid'}`,
        subtitle: `${layer.cardCount ?? 8} cards · Inspector`,
        x: pos.x,
        y: pos.y,
        enabled: true,
        removable: true,
        hasInPort: false,
        hasOutPort: true,
      });
      if (transformNode) edges.push({ id: `ve_${id}`, fromId: id, toId: transformNode.id, tone: 'inspector', label: 'layout' });
      inspectorColX += 310;
    }

    if (layer.material && layer.material.id !== 'none') {
      const id = `vnode_mat_${layer.id}`;
      const pos = virtualPos[id] ?? { x: inspectorColX, y: inspectorRowY };
      const matLabel = CARD_MATERIAL_OPTIONS.find((m) => m.value === layer.material?.id)?.label ?? layer.material.id;
      nodes.push({
        id,
        kind: 'material',
        category: 'inspector',
        type: 'material',
        label: matLabel,
        subtitle: '3D Surface Material',
        x: pos.x,
        y: pos.y,
        enabled: true,
        removable: true,
        hasInPort: false,
        hasOutPort: true,
      });
      if (outputNode) edges.push({ id: `ve_${id}`, fromId: id, toId: outputNode.id, tone: 'inspector', label: 'shader' });
      inspectorColX += 310;
    }

    if (layer.mask && layer.mask.enabled && layer.mask.kind !== 'none') {
      const id = `vnode_mask_${layer.id}`;
      const pos = virtualPos[id] ?? { x: inspectorColX, y: inspectorRowY };
      nodes.push({
        id,
        kind: 'mask',
        category: 'inspector',
        type: 'mask',
        label: `Mask · ${layer.mask.kind}`,
        subtitle: 'Inspector · Mask',
        x: pos.x,
        y: pos.y,
        enabled: layer.mask.enabled,
        removable: true,
        hasInPort: false,
        hasOutPort: true,
      });
      if (outputNode) edges.push({ id: `ve_${id}`, fromId: id, toId: outputNode.id, tone: 'inspector', label: 'mask' });
      inspectorColX += 310;
    }

    if (showLightingNode) {
      const id = `vnode_light_${shot.id}`;
      const pos = virtualPos[id] ?? { x: inspectorColX, y: inspectorRowY };
      nodes.push({
        id,
        kind: 'lighting',
        category: 'inspector',
        type: 'lighting',
        label: 'Scene Lighting',
        subtitle: `${shot.lighting.preset} · ${shot.lighting.intensity.toFixed(1)}×`,
        x: pos.x,
        y: pos.y,
        enabled: true,
        removable: true,
        hasInPort: false,
        hasOutPort: true,
      });
      if (outputNode) edges.push({ id: `ve_${id}`, fromId: id, toId: outputNode.id, tone: 'inspector', label: 'light' });
      inspectorColX += 310;
    }

    const camActive = showCameraNode || shot.camera.mode !== 'static' || shot.camera.dofEnabled;
    if (camActive) {
      const id = `vnode_cam_${shot.id}`;
      const pos = virtualPos[id] ?? { x: (outputNode?.x ?? 580) + 320, y: 185 };
      nodes.push({
        id,
        kind: 'camera',
        category: 'camera',
        type: 'camera',
        label: `Camera · ${shot.camera.mode}`,
        subtitle: `${shot.camera.fov}° FOV${shot.camera.dofEnabled ? ' · Bokeh DoF' : ''}`,
        x: pos.x,
        y: pos.y,
        enabled: true,
        removable: true,
        hasInPort: true,
        hasOutPort: false,
      });
      if (outputNode) edges.push({ id: `ve_${id}`, fromId: outputNode.id, toId: id, tone: 'camera', label: 'view' });
    }

    let fxPrevId = outputNode?.id ?? null;
    let fxX = (outputNode?.x ?? 580) + 320;
    const fxY = outputNode?.y ?? 40;
    for (const fx of effects) {
      const def = getEffect(fx.effectId);
      if (!def) continue;
      const id = `vnode_fx_${fx.instanceId}`;
      const pos = virtualPos[id] ?? { x: fxX, y: fxY };
      nodes.push({
        id,
        kind: 'effect',
        category: 'effect',
        type: 'effect',
        label: def.meta.name,
        subtitle: fx.enabled ? 'Post-FX Style' : 'Bypassed',
        x: pos.x,
        y: pos.y,
        enabled: fx.enabled,
        removable: true,
        hasInPort: true,
        hasOutPort: true,
        instanceId: fx.instanceId,
        effectId: fx.effectId,
        params: fx.values,
      });
      if (fxPrevId) {
        edges.push({ id: `ve_${fxPrevId}_${id}`, fromId: fxPrevId, toId: id, tone: 'effect', dashed: !fx.enabled });
      }
      fxPrevId = id;
      fxX += 310;
    }

    return { displayNodes: nodes, displayEdges: edges };
  }, [layer, graph, shot, effects, showLightingNode, showLayoutNode, showCameraNode, virtualPos]);

  const fitView = useCallback(() => {
    const el = viewportElRef.current;
    if (!el || displayNodes.length === 0) {
      resetView();
      return;
    }
    const rect = el.getBoundingClientRect();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const n of displayNodes) {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + NODE_W);
      maxY = Math.max(maxY, n.y + 110);
    }
    const bw = Math.max(200, maxX - minX);
    const bh = Math.max(120, maxY - minY);
    const padX = 56;
    const padTop = 64;
    const padBot = 36;
    const availW = Math.max(160, rect.width - padX * 2);
    const availH = Math.max(100, rect.height - padTop - padBot);
    const nextZoom = Math.max(0.2, Math.min(1.15, Number(Math.min(availW / bw, availH / bh).toFixed(2))));
    const nextPanX = Math.round((rect.width - bw * nextZoom) / 2 - minX * nextZoom);
    // Center vertically when it fits; otherwise pin the top row just below the toolbar.
    const slackY = availH - bh * nextZoom;
    const nextPanY = Math.round(padTop + Math.max(0, slackY / 2) - minY * nextZoom);
    setZoom(nextZoom);
    setPan({ x: nextPanX, y: nextPanY });
  }, [displayNodes, resetView]);

  const handleDeleteNode = useCallback(
    (node: DisplayNode) => {
      if (!layer || !shot) return;
      if (selectedNodeId === node.id) setSelectedNodeId(null);
      if (node.kind === 'backbone' && node.instanceId) {
        removeBehaviorFromLayer(layer.id, node.instanceId);
      } else if (node.kind === 'custom') {
        removeCustomGraphNode(layer.id, node.id);
      } else if (node.kind === 'effect' && node.instanceId) {
        removeEffect(node.instanceId);
      } else if (node.kind === 'material') {
        updateLayer(layer.id, { material: undefined, customMaterial: undefined });
      } else if (node.kind === 'mask') {
        updateLayer(layer.id, { mask: undefined });
      } else if (node.kind === 'layout') {
        setShowLayoutNode(false);
        updateLayer(layer.id, { layoutId: undefined, layoutValues: undefined });
      } else if (node.kind === 'lighting') {
        setShowLightingNode(false);
      } else if (node.kind === 'camera') {
        setShowCameraNode(false);
        updateShotCamera(shot.id, { mode: 'static', dofEnabled: false });
      }
    },
    [
      layer,
      shot,
      selectedNodeId,
      removeBehaviorFromLayer,
      removeCustomGraphNode,
      removeEffect,
      updateLayer,
      updateShotCamera,
      setShowLayoutNode,
      setShowLightingNode,
      setShowCameraNode,
    ],
  );

  // Native non-passive wheel listener for smooth zoom
  useEffect(() => {
    const el = viewportElRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.08 : 0.92;
      setZoom((z) => Math.max(0.2, Math.min(1.6, Number((z * factor).toFixed(2)))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [Boolean(layer)]);

  // Ditther keyboard shortcuts: F (Fit), Shift+A / Tab (Add node), Delete/Backspace (delete selected node/edge), Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
      if (!wrapRef.current?.contains(document.activeElement) && document.activeElement !== wrapRef.current) return;

      if (e.key === 'Escape') {
        setContextMenu(null);
        setPickerOpen(false);
        setPendingDrop(null);
        return;
      }
      if ((e.key === 'a' || e.key === 'A') && e.shiftKey) {
        e.preventDefault();
        setPendingDrop(null);
        setPickerOpen(true);
        return;
      }
      if (e.key === 'Tab' && !e.shiftKey) {
        e.preventDefault();
        setPendingDrop(null);
        setPickerOpen((o) => !o);
        return;
      }
      if ((e.key === 'f' || e.key === 'F') && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        fitView();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && layer) {
        if (selectedEdgeId) {
          const ed = displayEdges.find((x) => x.id === selectedEdgeId && x.removableEdgeId);
          if (ed?.removableEdgeId) {
            e.preventDefault();
            disconnectGraphEdge(layer.id, ed.removableEdgeId);
            setSelectedEdgeId(null);
          }
          return;
        }
        if (selectedNodeId) {
          const n = displayNodes.find((x) => x.id === selectedNodeId && x.removable);
          if (n) {
            e.preventDefault();
            handleDeleteNode(n);
          }
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [layer, fitView, selectedNodeId, selectedEdgeId, displayNodes, displayEdges, disconnectGraphEdge, handleDeleteNode]);

  // Close canvas context menu on outside click
  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [contextMenu]);

  const handlePaletteSelect = (action: NodePaletteAction) => {
    setPickerOpen(false);
    const drop = pendingDrop;
    setPendingDrop(null);
    if (!layer || !shot) return;

    if (action.kind === 'behavior') {
      const instId = addBehaviorToLayer(layer.id, action.behaviorId);
      if (instId) {
        const nid = `${layer.id}_${instId}`;
        if (drop) moveGraphNode(layer.id, nid, Math.round(drop.x), Math.round(drop.y));
        setSelectedNodeId(nid);
      }
    } else if (action.kind === 'effect') {
      addEffect(action.effectId, effectDefaults(action.effectId));
    } else if (action.kind === 'camera') {
      setShowCameraNode(true);
      updateShotCamera(shot.id, {
        mode: action.mode,
        ...(action.dof ? { dofEnabled: true } : {}),
      });
      const cid = `vnode_cam_${shot.id}`;
      if (drop) setGraphVirtualPos(cid, { x: Math.round(drop.x), y: Math.round(drop.y) });
      setSelectedNodeId(cid);
    } else if (action.kind === 'inspector') {
      if (action.group === 'layout') {
        setShowLayoutNode(true);
        if (!layer.layoutId) setLayerLayout(layer.id, 'grid');
        const lid = `vnode_layout_${layer.id}`;
        if (drop) setGraphVirtualPos(lid, { x: Math.round(drop.x), y: Math.round(drop.y) });
        setSelectedNodeId(lid);
      } else if (action.group === 'material') {
        const matId = (action.preset ?? 'holographic-foil') as CardMaterialId;
        updateLayer(layer.id, { material: { id: matId, intensity: 0.75, scale: 0.5 }, customMaterial: undefined });
        const mid = `vnode_mat_${layer.id}`;
        if (drop) setGraphVirtualPos(mid, { x: Math.round(drop.x), y: Math.round(drop.y) });
        setSelectedNodeId(mid);
      } else if (action.group === 'mask') {
        updateLayer(layer.id, {
          mask: {
            enabled: true,
            kind: 'shape',
            shape: 'circle',
            scale: 0.85,
            feather: 0.08,
            invert: false,
            portalAxis: 'z',
            portalOffset: 0,
          },
        });
        const mskId = `vnode_mask_${layer.id}`;
        if (drop) setGraphVirtualPos(mskId, { x: Math.round(drop.x), y: Math.round(drop.y) });
        setSelectedNodeId(mskId);
      } else if (action.group === 'lighting') {
        setShowLightingNode(true);
        const lgtId = `vnode_light_${shot.id}`;
        if (drop) setGraphVirtualPos(lgtId, { x: Math.round(drop.x), y: Math.round(drop.y) });
        setSelectedNodeId(lgtId);
      }
    } else if (action.kind === 'signal') {
      const nodeId = addCustomGraphNode(
        layer.id,
        action.nodeType,
        action.label,
        action.params,
        drop ? Math.round(drop.x) : undefined,
        drop ? Math.round(drop.y) : undefined,
      );
      const xformId = `${layer.id}_xform`;
      if (drop?.fromNodeId && drop.fromPortId) {
        connectGraphNodes(layer.id, drop.fromNodeId, drop.fromPortId, nodeId, 'value');
      } else if (action.nodeType === 'oscillator') {
        connectGraphNodes(layer.id, nodeId, 'value', xformId, 'y');
      } else if (action.nodeType === 'audioFft') {
        connectGraphNodes(layer.id, nodeId, 'bass', xformId, 'scale');
      }
      setSelectedNodeId(nodeId);
    }
  };

  const handleToggleNode = (node: DisplayNode) => {
    if (!layer) return;
    if (node.kind === 'backbone' && node.instanceId) {
      toggleBehavior(layer.id, node.instanceId);
    } else if (node.kind === 'custom') {
      toggleCustomGraphNode(layer.id, node.id);
    } else if (node.kind === 'effect' && node.instanceId) {
      toggleEffect(node.instanceId);
    } else if (node.kind === 'mask' && layer.mask) {
      updateLayer(layer.id, { mask: { ...layer.mask, enabled: !layer.mask.enabled } });
    }
  };

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    setContextMenu(null);
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('.st-flow-node, .st-graph-wire-hit, .st-flow-toolbar, .st-flow-ctx-menu')) return;
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setIsPanning(true);
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch {}
    dragRef.current = {
      kind: 'pan',
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const handleNodePointerDown = (e: React.PointerEvent, node: DisplayNode) => {
    setContextMenu(null);
    setSelectedNodeId(node.id);
    setSelectedEdgeId(null);
    if ((e.target as HTMLElement).closest('button, input, select, .st-flow-port, .st-flow-body')) return;
    e.stopPropagation();
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch {}
    dragRef.current = {
      kind: 'node',
      nodeId: node.id,
      isVirtual: node.kind !== 'backbone' && node.kind !== 'custom',
      startX: e.clientX,
      startY: e.clientY,
      origX: node.x,
      origY: node.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (wiringFrom && viewportElRef.current) {
      const rect = viewportElRef.current.getBoundingClientRect();
      setWiringFrom((prev) =>
        prev
          ? { ...prev, curX: (e.clientX - rect.left - pan.x) / zoom, curY: (e.clientY - rect.top - pan.y) / zoom }
          : null,
      );
      return;
    }
    const d = dragRef.current;
    if (!d) return;
    if (d.kind === 'pan') {
      setPan({ x: d.origX + (e.clientX - d.startX), y: d.origY + (e.clientY - d.startY) });
    } else if (d.kind === 'node' && layer) {
      const nx = Math.round(d.origX + (e.clientX - d.startX) / zoom);
      const ny = Math.round(d.origY + (e.clientY - d.startY) / zoom);
      if (d.isVirtual) {
        setGraphVirtualPos(d.nodeId, { x: nx, y: ny });
      } else {
        moveGraphNode(layer.id, d.nodeId, nx, ny);
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (wiringFrom) {
      // Ditther UX: dragging an output wire into empty canvas opens the Add Node picker at drop point!
      const dropTarget = (e.target as HTMLElement).closest('.st-flow-port.is-in');
      if (!dropTarget && Math.hypot(wiringFrom.curX - wiringFrom.x, wiringFrom.curY - wiringFrom.y) > 48) {
        setPendingDrop({
          x: wiringFrom.curX,
          y: wiringFrom.curY - PORT_Y,
          fromNodeId: wiringFrom.nodeId,
          fromPortId: wiringFrom.portId,
        });
        setPickerOpen(true);
      }
      setWiringFrom(null);
    }
    dragRef.current = null;
    setIsPanning(false);
    try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId); } catch {}
  };

  if (!layer || !shot) {
    return (
      <div className="st-graph-empty">
        <p>Select or add a layer to edit its live Node Graph.</p>
      </div>
    );
  }

  const nodeById = new Map(displayNodes.map((n) => [n.id, n]));
  const gridSpacing = Math.max(8, 22 * zoom);

  const renderInlineControls = (node: DisplayNode) => {
    if (node.type === 'transform3d') {
      return (
        <div className="st-flow-body">
          <FlowPillSlider label="Position X" min={-600} max={600} step={4} value={layer.transform.x} display={`${Math.round(layer.transform.x)}px`} onChange={(v) => updateLayerTransform(layer.id, { x: v })} />
          <FlowPillSlider label="Position Y" min={-600} max={600} step={4} value={layer.transform.y} display={`${Math.round(layer.transform.y)}px`} onChange={(v) => updateLayerTransform(layer.id, { y: v })} />
          <FlowPillSlider label="Depth Z" min={-900} max={900} step={10} value={layer.transform.z} display={`${Math.round(layer.transform.z)}px`} onChange={(v) => updateLayerTransform(layer.id, { z: v })} />
          <FlowPillSlider label="Scale" min={0.1} max={3} step={0.05} value={layer.transform.scale} display={`${layer.transform.scale.toFixed(2)}×`} onChange={(v) => updateLayerTransform(layer.id, { scale: v })} />
          <FlowPillSlider label="Opacity" min={0} max={1} step={0.02} value={layer.transform.opacity} display={`${Math.round(layer.transform.opacity * 100)}%`} onChange={(v) => updateLayerTransform(layer.id, { opacity: v })} />
        </div>
      );
    }

    if (node.type === 'behavior' && node.instanceId) {
      const inst = layer.behaviors.find((b) => b.instanceId === node.instanceId);
      const def = inst ? getBehaviorDef(inst.behaviorId) : undefined;
      if (!inst || !def) return null;
      return (
        <div className="st-flow-body">
          {def.params.map((p) => {
            const val = inst.values[p.key] ?? p.default;
            if (p.type === 'slider') {
              return (
                <FlowPillSlider
                  key={p.key}
                  label={p.label}
                  min={p.min ?? 0}
                  max={p.max ?? 100}
                  step={p.step ?? 1}
                  value={Number(val)}
                  onChange={(v) => updateBehaviorParam(layer.id, inst.instanceId, p.key, v)}
                />
              );
            }
            if (p.type === 'select' && p.options) {
              return (
                <label key={p.key} className="st-flow-select-row">
                  <span>{p.label}</span>
                  <select
                    value={String(val)}
                    onChange={(e) => updateBehaviorParam(layer.id, inst.instanceId, p.key, e.target.value)}
                  >
                    {p.options.map((o) => (
                      <option key={o} value={o}>{o}</option>
                    ))}
                  </select>
                </label>
              );
            }
            return null;
          })}
        </div>
      );
    }

    if (node.kind === 'material' && layer.material) {
      return (
        <div className="st-flow-body">
          <label className="st-flow-select-row">
            <span>Surface</span>
            <select
              value={layer.material.id}
              onChange={(e) =>
                updateLayer(layer.id, {
                  material: { ...layer.material!, id: e.target.value as CardMaterialId },
                })
              }
            >
              {CARD_MATERIAL_OPTIONS.filter((m) => m.value !== 'none').map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </select>
          </label>
          <FlowPillSlider
            label="Strength"
            min={0}
            max={100}
            step={1}
            value={Math.round((layer.material.intensity ?? 0.75) * 100)}
            display={`${Math.round((layer.material.intensity ?? 0.75) * 100)}%`}
            onChange={(v) => updateLayer(layer.id, { material: { ...layer.material!, intensity: v / 100 } })}
          />
        </div>
      );
    }

    if (node.kind === 'layout') {
      const currentId = (layer.layoutId ?? 'grid') as StudioLayoutId;
      return (
        <div className="st-flow-body">
          <label className="st-flow-select-row">
            <span>Layout</span>
            <select value={currentId} onChange={(e) => setLayerLayout(layer.id, e.target.value as StudioLayoutId)}>
              {LAYOUT_CATALOG.map((l) => (
                <option key={l.id} value={l.id}>{l.label}</option>
              ))}
            </select>
          </label>
          <FlowPillSlider
            label="Cards"
            min={1}
            max={24}
            step={1}
            value={layer.cardCount ?? 8}
            display={`${layer.cardCount ?? 8}`}
            onChange={(v) => updateLayer(layer.id, { cardCount: v })}
          />
          {layer.layoutValues && 'radius' in layer.layoutValues && (
            <FlowPillSlider
              label="Radius"
              min={100}
              max={900}
              step={10}
              value={Number(layer.layoutValues.radius ?? 360)}
              display={`${Math.round(Number(layer.layoutValues.radius ?? 360))}px`}
              onChange={(v) => updateLayerLayoutParam(layer.id, 'radius', v)}
            />
          )}
        </div>
      );
    }

    if (node.kind === 'mask' && layer.mask) {
      return (
        <div className="st-flow-body">
          <label className="st-flow-select-row">
            <span>Mask Type</span>
            <select
              value={layer.mask.kind}
              onChange={(e) => updateLayer(layer.id, { mask: { ...layer.mask!, kind: e.target.value as any } })}
            >
              <option value="shape">Shape</option>
              <option value="portal3d">3D Portal</option>
              <option value="text">Text Mask</option>
            </select>
          </label>
          <FlowPillSlider
            label="Feather"
            min={0}
            max={50}
            step={1}
            value={Math.round((layer.mask.feather ?? 0.08) * 100)}
            display={`${Math.round((layer.mask.feather ?? 0.08) * 100)}%`}
            onChange={(v) => updateLayer(layer.id, { mask: { ...layer.mask!, feather: v / 100 } })}
          />
        </div>
      );
    }

    if (node.kind === 'lighting') {
      return (
        <div className="st-flow-body">
          <div className="st-flow-chip-grid" role="radiogroup" aria-label="Lighting preset">
            {LIGHTING_PRESET_OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                className={shot.lighting.preset === o.value ? 'is-active' : ''}
                onClick={() => updateShotLighting(shot.id, { preset: o.value })}
              >
                {o.label}
              </button>
            ))}
          </div>
          <FlowPillSlider
            label="Intensity"
            min={0}
            max={3}
            step={0.05}
            value={shot.lighting.intensity}
            display={`${shot.lighting.intensity.toFixed(2)}×`}
            onChange={(v) => updateShotLighting(shot.id, { intensity: v })}
          />
          <FlowPillSlider
            label="Angle"
            min={-180}
            max={180}
            step={5}
            value={shot.lighting.angle}
            display={`${shot.lighting.angle}°`}
            onChange={(v) => updateShotLighting(shot.id, { angle: v })}
          />
        </div>
      );
    }

    if (node.kind === 'camera') {
      return (
        <div className="st-flow-body">
          <div className="st-flow-chip-grid" role="radiogroup" aria-label="Camera motion">
            {CAMERA_MODE_OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                className={shot.camera.mode === o.value ? 'is-active' : ''}
                onClick={() => updateShotCamera(shot.id, { mode: o.value })}
              >
                {o.label}
              </button>
            ))}
          </div>
          <FlowPillSlider
            label="FOV"
            min={18}
            max={95}
            step={1}
            value={shot.camera.fov}
            display={`${shot.camera.fov}°`}
            onChange={(v) => updateShotCamera(shot.id, { fov: v })}
          />
          <FlowPillSlider
            label="Distance"
            min={0.3}
            max={3}
            step={0.05}
            value={shot.camera.distance}
            display={`${shot.camera.distance.toFixed(2)}×`}
            onChange={(v) => updateShotCamera(shot.id, { distance: v })}
          />
          <label className="st-flow-toggle-row">
            <span>Bokeh Depth of Field</span>
            <input
              type="checkbox"
              checked={shot.camera.dofEnabled}
              onChange={(e) => updateShotCamera(shot.id, { dofEnabled: e.target.checked })}
            />
          </label>
        </div>
      );
    }

    if (node.kind === 'effect' && node.instanceId && node.effectId) {
      const def = getEffect(node.effectId);
      const fx = effects.find((e) => e.instanceId === node.instanceId);
      if (!def || !fx) return null;
      const sliders = def.controls.filter((c) => c.type === 'slider').slice(0, 5);
      return (
        <div className="st-flow-body">
          {sliders.map((c) => {
            const val = Number(fx.values[c.key] ?? c.default ?? 0);
            return (
              <FlowPillSlider
                key={c.key}
                label={c.label}
                min={c.min ?? 0}
                max={c.max ?? 100}
                step={c.step ?? 1}
                value={val}
                onChange={(v) => setEffectValue(fx.instanceId, c.key, v)}
              />
            );
          })}
        </div>
      );
    }

    if (node.kind === 'custom') {
      const p = node.params ?? {};
      if (node.type === 'oscillator') {
        return (
          <div className="st-flow-body">
            <FlowPillSlider
              label="Frequency"
              min={0.1}
              max={6}
              step={0.1}
              value={Number(p.frequency ?? 1)}
              display={`${Number(p.frequency ?? 1).toFixed(1)}Hz`}
              onChange={(v) => updateCustomGraphNodeParam(layer.id, node.id, 'frequency', v)}
            />
            <FlowPillSlider
              label="Amplitude"
              min={0}
              max={300}
              step={5}
              value={Number(p.amplitude ?? 60)}
              display={`${Math.round(Number(p.amplitude ?? 60))}`}
              onChange={(v) => updateCustomGraphNodeParam(layer.id, node.id, 'amplitude', v)}
            />
            <label className="st-flow-select-row">
              <span>Drive Target</span>
              <select
                value={graph?.edges.find((e) => e.fromNodeId === node.id)?.toPortId ?? 'y'}
                onChange={(e) => {
                  const targetPort = e.target.value;
                  graph?.edges
                    .filter((ed) => ed.fromNodeId === node.id)
                    .forEach((ed) => disconnectGraphEdge(layer.id, ed.id));
                  connectGraphNodes(layer.id, node.id, 'value', `${layer.id}_xform`, targetPort);
                }}
              >
                <option value="x">Transform X</option>
                <option value="y">Transform Y</option>
                <option value="z">Transform Z</option>
                <option value="rx">Rotate X</option>
                <option value="ry">Rotate Y</option>
                <option value="rz">Rotate Z</option>
              </select>
            </label>
          </div>
        );
      }
      if (node.type === 'audioFft') {
        return (
          <div className="st-flow-body">
            <FlowPillSlider
              label="Gain"
              min={0.1}
              max={5}
              step={0.1}
              value={Number(p.gain ?? 1.5)}
              display={`${Number(p.gain ?? 1.5).toFixed(1)}×`}
              onChange={(v) => updateCustomGraphNodeParam(layer.id, node.id, 'gain', v)}
            />
          </div>
        );
      }
    }

    return null;
  };

  return (
    <div
      ref={wrapRef}
      className="st-graph-wrap st-flow-board-wrap"
      tabIndex={0}
      aria-label="Interactive Studio Node Graph"
    >
      {/* Floating Ditther-style top-left toolbar */}
      <div className="st-flow-toolbar" role="toolbar" aria-label="Node graph controls">
        <button
          ref={addBtnRef}
          type="button"
          className="st-flow-tb-add"
          onClick={() => {
            setPendingDrop(null);
            setPickerOpen((o) => !o);
          }}
          title="Add node (Shift+A or Tab)"
        >
          <Sparkles size={12} className="st-flow-sparkle" />
          <span>Add node</span>
        </button>

        <span className="st-flow-tb-sep" />

        <button type="button" className="st-flow-tb-btn" onClick={fitView} title="Fit all nodes (F)" aria-label="Fit view">
          <Maximize2 size={12} />
          <span>Fit</span>
        </button>
        <button
          type="button"
          className="st-flow-tb-btn"
          onClick={() => {
            autoLayoutGraph(layer.id);
            clearGraphVirtualPositions();
            window.requestAnimationFrame(fitView);
          }}
          title="Tidy & align nodes"
          aria-label="Tidy layout"
        >
          <LayoutGrid size={12} />
          <span>Tidy</span>
        </button>

        <span className="st-flow-tb-sep" />

        <button
          type="button"
          className="st-flow-tb-icon"
          onClick={() => setZoom((z) => Math.max(0.2, Number((z - 0.12).toFixed(2))))}
          aria-label="Zoom out"
          title="Zoom out"
        >
          <ZoomOut size={12} />
        </button>
        <span className="st-flow-zoom">{Math.round(zoom * 100)}%</span>
        <button
          type="button"
          className="st-flow-tb-icon"
          onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.12).toFixed(2))))}
          aria-label="Zoom in"
          title="Zoom in"
        >
          <ZoomIn size={12} />
        </button>
        <button
          type="button"
          className="st-flow-tb-icon"
          onClick={resetView}
          aria-label="Reset graph view"
          title="Reset view"
        >
          <RotateCcw size={12} />
        </button>

        <span className="st-flow-tb-meta">
          {layer.name} · {displayNodes.length} nodes
        </span>
      </div>

      {/* Infinite zoom-synced dot-grid board */}
      <div
        ref={viewportElRef}
        className={`st-flow-board ${isPanning ? 'is-panning' : ''} ${wiringFrom ? 'is-wiring' : ''}`}
        style={{
          backgroundSize: `${gridSpacing}px ${gridSpacing}px`,
          backgroundPosition: `${pan.x}px ${pan.y}px`,
        }}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={(e) => {
          if ((e.target as HTMLElement).closest('.st-flow-node, .st-flow-toolbar')) return;
          const rect = viewportElRef.current?.getBoundingClientRect();
          if (rect) {
            setPendingDrop({
              x: (e.clientX - rect.left - pan.x) / zoom - NODE_W / 2,
              y: (e.clientY - rect.top - pan.y) / zoom - 25,
            });
          }
          setPickerOpen(true);
        }}
        onContextMenu={(e) => {
          if ((e.target as HTMLElement).closest('.st-flow-node, .st-flow-toolbar')) return;
          e.preventDefault();
          const rect = wrapRef.current?.getBoundingClientRect();
          if (rect) {
            // Keep the menu fully inside the graph pane
            const menuW = 212;
            const menuH = 150;
            const x = Math.max(6, Math.min(rect.width - menuW, e.clientX - rect.left));
            const y = Math.max(6, Math.min(rect.height - menuH, e.clientY - rect.top));
            setContextMenu({ x, y });
          }
        }}
      >
        <div
          className="st-flow-world"
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
        >
          <svg className="st-flow-edges" width={4000} height={2200}>
            {displayEdges.map((edge) => {
              const from = nodeById.get(edge.fromId);
              const to = nodeById.get(edge.toId);
              if (!from || !to) return null;
              const x1 = from.x + NODE_W;
              const y1 = from.y + PORT_Y;
              const x2 = to.x;
              const y2 = to.y + PORT_Y;
              const dx = Math.max(48, Math.abs(x2 - x1) * 0.48);
              const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
              const isSelected = selectedEdgeId === edge.id;
              return (
                <g key={edge.id} className={`st-flow-edge tone-${edge.tone} ${isSelected ? 'is-selected' : ''} ${edge.dashed ? 'is-bypassed' : ''}`}>
                  <path
                    className="st-flow-edge-hit st-graph-wire-hit"
                    d={d}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isSelected && edge.removableEdgeId) {
                        disconnectGraphEdge(layer.id, edge.removableEdgeId);
                        setSelectedEdgeId(null);
                      } else {
                        setSelectedEdgeId(edge.id);
                        setSelectedNodeId(null);
                      }
                    }}
                  >
                    <title>{edge.removableEdgeId ? `Click to select · Click again or press Del to disconnect (${edge.label})` : edge.label ?? 'Connection'}</title>
                  </path>
                  <path className="st-flow-edge-line" d={d} />
                </g>
              );
            })}

            {wiringFrom && (
              <path
                className="st-flow-edge-pending"
                d={`M ${wiringFrom.x} ${wiringFrom.y} C ${wiringFrom.x + 64} ${wiringFrom.y}, ${wiringFrom.curX - 64} ${wiringFrom.curY}, ${wiringFrom.curX} ${wiringFrom.curY}`}
              />
            )}
          </svg>

          {displayNodes.map((node) => {
            const isSelected = selectedNodeId === node.id;
            const isPinned = pinnedOpenIds.has(node.id);
            const hasControls = node.type !== 'poseOutput' && node.type !== 'time';
            const isOpen = hasControls && (isSelected || isPinned);
            const isValidDropTarget = Boolean(wiringFrom && wiringFrom.nodeId !== node.id && node.hasInPort);

            return (
              <div
                key={node.id}
                role="group"
                aria-label={`${node.label} node${!node.enabled ? ' (bypassed)' : ''}`}
                className={`st-flow-node cat-${node.category} ${isSelected ? 'is-selected' : ''} ${!node.enabled ? 'is-bypassed' : ''} ${isOpen ? 'is-open' : ''}`}
                style={{ left: node.x, top: node.y, width: NODE_W }}
                onPointerDown={(e) => handleNodePointerDown(e, node)}
              >
                {node.hasInPort && (
                  <span
                    className={`st-flow-port is-in tone-${node.category} ${isValidDropTarget ? 'accepts' : ''}`}
                    title="Drop a wire to connect · Drag away to detach"
                    onPointerDown={(e) => {
                      // Ditther UX: dragging a connected input port away detaches it
                      const incoming = graph?.edges.find((ed) => ed.toNodeId === node.id && (ed.fromPortId !== 'pose' || ed.toPortId !== 'pose'));
                      if (incoming) {
                        e.stopPropagation();
                        disconnectGraphEdge(layer.id, incoming.id);
                      }
                    }}
                    onPointerUp={(e) => {
                      if (!wiringFrom || wiringFrom.nodeId === node.id) return;
                      e.stopPropagation();
                      const toPort = node.type === 'transform3d' ? 'y' : node.type === 'remap' ? 'value' : 'pose';
                      connectGraphNodes(layer.id, wiringFrom.nodeId, wiringFrom.portId, node.id, toPort);
                      setWiringFrom(null);
                    }}
                  />
                )}
                {node.hasOutPort && (
                  <span
                    className={`st-flow-port is-out tone-${node.category}`}
                    title="Drag to connect · Drag into empty space to add a node"
                    onPointerDown={(e) => {
                      if (node.kind !== 'custom' && node.kind !== 'backbone') return;
                      e.stopPropagation();
                      const outPort = node.type === 'audioFft' ? 'bass' : node.category === 'signal' ? 'value' : 'pose';
                      setWiringFrom({
                        nodeId: node.id,
                        portId: outPort,
                        x: node.x + NODE_W,
                        y: node.y + PORT_Y,
                        curX: node.x + NODE_W + 40,
                        curY: node.y + PORT_Y,
                      });
                    }}
                  />
                )}

                <header className="st-flow-node-head">
                  <span className="st-flow-grip" aria-hidden="true" />
                  <div className="st-flow-titles">
                    <strong>{node.label}</strong>
                    <small>{node.subtitle}</small>
                  </div>
                  <div className={`st-flow-actions ${isPinned || !node.enabled ? 'has-active' : ''}`}>
                    {node.removable && (node.kind === 'backbone' || node.kind === 'custom' || node.kind === 'effect' || node.kind === 'mask') && (
                      <button
                        type="button"
                        className={`st-flow-act ${!node.enabled ? 'is-on' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleNode(node);
                        }}
                        title={node.enabled ? 'Bypass node' : 'Enable node'}
                        aria-label={node.enabled ? `Bypass ${node.label}` : `Enable ${node.label}`}
                      >
                        {node.enabled ? <Eye size={13} /> : <EyeOff size={13} />}
                      </button>
                    )}
                    {node.removable && (
                      <button
                        type="button"
                        className="st-flow-act danger"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteNode(node);
                        }}
                        title={`Remove ${node.label}`}
                        aria-label={`Remove ${node.label}`}
                      >
                        <X size={13} />
                      </button>
                    )}
                    {hasControls && (
                      <button
                        type="button"
                        className={`st-flow-act st-flow-collapse ${isPinned ? 'is-on' : ''} ${!isOpen ? 'is-collapsed' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          togglePinOpen(node.id);
                        }}
                        title={isPinned ? 'Unpin settings' : 'Keep settings open'}
                        aria-label={isOpen ? `Collapse ${node.label}` : `Expand ${node.label}`}
                        aria-expanded={isOpen}
                      >
                        <ChevronDown size={13} />
                      </button>
                    )}
                  </div>
                </header>

                {isOpen && renderInlineControls(node)}
              </div>
            );
          })}
        </div>
      </div>

      {/* Ditther-style bottom-left subtle hint */}
      <div className="st-flow-hint" aria-hidden="true">
        Drag ● to connect · double-click to add · drag wire into empty space · right-click canvas · Del deletes · F fits
      </div>

      {/* Ditther-style right-click canvas context menu */}
      {contextMenu && (
        <div
          className="st-flow-ctx-menu"
          role="menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setContextMenu(null);
              setPendingDrop(null);
              setPickerOpen(true);
            }}
          >
            <span>Add node</span>
            <kbd>⇧A</kbd>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setContextMenu(null);
              fitView();
            }}
          >
            <span>Fit view</span>
            <kbd>F</kbd>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setContextMenu(null);
              autoLayoutGraph(layer.id);
              clearGraphVirtualPositions();
              window.requestAnimationFrame(fitView);
            }}
          >
            <span>Tidy layout</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setContextMenu(null);
              resetView();
            }}
          >
            <span>Reset zoom</span>
          </button>
        </div>
      )}

      {pickerOpen && (
        <StudioNodePickerPopover
          anchorEl={addBtnRef.current}
          onSelect={handlePaletteSelect}
          onClose={() => {
            setPickerOpen(false);
            setPendingDrop(null);
          }}
        />
      )}
    </div>
  );
}
