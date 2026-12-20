'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  Crosshair,
  Eye,
  EyeOff,
  Film,
  LayoutGrid,
  Maximize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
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
import { getLayoutDef, LAYOUT_CATALOG, type StudioLayoutId } from '@/lib/layouts';
import { getTemplate } from '@/templates';
import { controlVisible } from '@/components/Controls';
import CanvasPanel from '@/components/CanvasPanel';
import BackgroundFill from '@/components/BackgroundFill';
import type { StudioCameraMode, StudioLightingPreset } from '@/lib/studio';
import StudioNodePickerPopover, { type NodePaletteAction } from './StudioNodePickerPopover';
import StudioViewport from './StudioViewport';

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
  const setViewMode = useStudioStore((s) => s.setViewMode);
  const addShot = useStudioStore((s) => s.addShot);
  const selectShot = useStudioStore((s) => s.selectShot);
  const addLayer = useStudioStore((s) => s.addLayer);
  const setShotDuration = useStudioStore((s) => s.setShotDuration);
  const dofPickMode = useStudioStore((s) => s.dofPickMode);
  const setDofPickMode = useStudioStore((s) => s.setDofPickMode);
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
  const playing = useSceneStore((s) => s.playing);
  const setPlaying = useSceneStore((s) => s.setPlaying);

  const [pan, setPan] = useState({ x: 32, y: 58 });
  const outputResizeCleanupRef = useRef<(() => void) | null>(null);
  useEffect(() => () => { outputResizeCleanupRef.current?.(); }, []);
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
  const [outputCollapsed, setOutputCollapsed] = useState(false);
  const [outputWidth, setOutputWidth] = useState(480);
  const [canvasDrawerOpen, setCanvasDrawerOpen] = useState(false);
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
        const targetPort =
          action.nodeType === 'oscillator'
            ? 'time'
            : action.nodeType === 'math'
              ? 'a'
              : 'value';
        connectGraphNodes(layer.id, drop.fromNodeId, drop.fromPortId, nodeId, targetPort);
      } else if (action.nodeType === 'oscillator') {
        connectGraphNodes(layer.id, nodeId, 'value', xformId, 'y');
      } else if (action.nodeType === 'audioFft') {
        connectGraphNodes(layer.id, nodeId, 'bass', xformId, 'scale');
      } else if (action.nodeType === 'remap' || action.nodeType === 'math') {
        connectGraphNodes(layer.id, nodeId, 'value', xformId, 'y');
      } else if (action.nodeType === 'time') {
        connectGraphNodes(layer.id, nodeId, 'seconds', xformId, 'ry');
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

  const nodeById = new Map(displayNodes.map((n) => [n.id, n]));
  const gridSpacing = Math.max(8, 22 * zoom);

  const renderInlineControls = (node: DisplayNode) => {
    if (!layer || !shot) return null;
    if (node.type === 'poseOutput') {
      return (
        <div className="st-flow-body st-flow-output-body" onPointerDown={(e) => e.stopPropagation()}>
          <div
            className="st-flow-output-preview"
            style={{ aspectRatio: `${composition.width} / ${composition.height}` }}
          >
            <StudioViewport />
          </div>
          <div className="st-flow-output-bar">
            <button
              type="button"
              className={`st-flow-play-btn ${playing ? 'is-playing' : ''}`}
              onClick={() => setPlaying(!playing)}
              title={playing ? 'Pause output' : 'Play output'}
              aria-label={playing ? 'Pause output' : 'Play output'}
            >
              {playing ? <Pause size={12} /> : <Play size={12} />}
              <span>{playing ? 'Pause' : 'Play'}</span>
            </button>
            <span className="st-flow-output-meta">
              {shot.name} · {composition.width}×{composition.height} · {layer.name}
            </span>
          </div>
          <span
            className="st-flow-output-resize"
            title="Drag to resize output preview"
            aria-label="Resize output preview"
            onPointerDown={(e) => {
              e.stopPropagation();
              outputResizeCleanupRef.current?.();
              const startX = e.clientX;
              const startW = outputWidth;
              const onMove = (mv: PointerEvent) => {
                const next = Math.max(300, Math.min(920, startW + (mv.clientX - startX) / zoom));
                setOutputWidth(Math.round(next));
              };
              const cleanup = () => {
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', cleanup);
                window.removeEventListener('pointercancel', cleanup);
                outputResizeCleanupRef.current = null;
              };
              outputResizeCleanupRef.current = cleanup;
              window.addEventListener('pointermove', onMove);
              window.addEventListener('pointerup', cleanup);
              window.addEventListener('pointercancel', cleanup);
            }}
          />
        </div>
      );
    }

    if (node.type === 'transform3d') {
      return (
        <div className="st-flow-body">
          <FlowPillSlider label="Position X" min={-600} max={600} step={4} value={layer.transform.x} display={`${Math.round(layer.transform.x)}px`} onChange={(v) => updateLayerTransform(layer.id, { x: v })} />
          <FlowPillSlider label="Position Y" min={-600} max={600} step={4} value={layer.transform.y} display={`${Math.round(layer.transform.y)}px`} onChange={(v) => updateLayerTransform(layer.id, { y: v })} />
          <FlowPillSlider label="Depth Z" min={-900} max={900} step={10} value={layer.transform.z} display={`${Math.round(layer.transform.z)}px`} onChange={(v) => updateLayerTransform(layer.id, { z: v })} />
          <FlowPillSlider label="Rotate X" min={-180} max={180} step={1} value={layer.transform.rx} display={`${Math.round(layer.transform.rx)}°`} onChange={(v) => updateLayerTransform(layer.id, { rx: v })} />
          <FlowPillSlider label="Rotate Y" min={-180} max={180} step={1} value={layer.transform.ry} display={`${Math.round(layer.transform.ry)}°`} onChange={(v) => updateLayerTransform(layer.id, { ry: v })} />
          <FlowPillSlider label="Rotate Z" min={-180} max={180} step={1} value={layer.transform.rz} display={`${Math.round(layer.transform.rz)}°`} onChange={(v) => updateLayerTransform(layer.id, { rz: v })} />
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
          <FlowPillSlider
            label="Scale"
            min={0.4}
            max={2.5}
            step={0.05}
            value={layer.material.scale ?? 1}
            display={`${(layer.material.scale ?? 1).toFixed(2)}×`}
            onChange={(v) => updateLayer(layer.id, { material: { ...layer.material!, scale: v } })}
          />
          <label className="st-flow-select-row">
            <span>Tint</span>
            <input
              type="color"
              value={layer.material.tint ?? '#ffffff'}
              onChange={(e) => updateLayer(layer.id, { material: { ...layer.material!, tint: e.target.value } })}
            />
          </label>
        </div>
      );
    }

    if (node.kind === 'layout') {
      if (layer.templateId) {
        const template = getTemplate(layer.templateId);
        const tplVals = layer.templateValues ?? {};
        const visible = template.controls.filter((def) => controlVisible(def, tplVals, template.controls));
        const handleTplChange = (key: string, val: any) => {
          const nextVals = { ...tplVals, [key]: val };
          updateLayer(layer.id, {
            templateValues: nextVals,
            ...(key === 'count' ? { cardCount: Math.max(1, Number(val) || 1) } : {}),
          });
        };
        return (
          <div className="st-flow-body">
            {visible.map((c) => {
              const val = tplVals[c.key] ?? c.default;
              if (c.type === 'slider') {
                return (
                  <FlowPillSlider
                    key={c.key}
                    label={c.label}
                    min={c.min ?? 0}
                    max={c.max ?? 100}
                    step={c.step ?? 1}
                    value={Number(val)}
                    onChange={(v) => handleTplChange(c.key, v)}
                  />
                );
              }
              if (c.type === 'toggle') {
                return (
                  <label key={c.key} className="st-flow-toggle-row">
                    <span>{c.label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(val)}
                      onChange={(e) => handleTplChange(c.key, e.target.checked)}
                    />
                  </label>
                );
              }
              if ((c.type === 'select' || c.type === 'pills') && c.options) {
                return (
                  <label key={c.key} className="st-flow-select-row">
                    <span>{c.label}</span>
                    <select
                      value={String(val)}
                      onChange={(e) => handleTplChange(c.key, e.target.value)}
                    >
                      {c.options.map((o) => (
                        <option key={o} value={o}>{o}</option>
                      ))}
                    </select>
                  </label>
                );
              }
              if (c.type === 'color') {
                return (
                  <label key={c.key} className="st-flow-select-row">
                    <span>{c.label}</span>
                    <input
                      type="color"
                      value={String(val)}
                      onChange={(e) => handleTplChange(c.key, e.target.value)}
                    />
                  </label>
                );
              }
              return null;
            })}
          </div>
        );
      }

      const currentId = (layer.layoutId ?? 'grid') as StudioLayoutId;
      const layoutDef = getLayoutDef(currentId);
      const layoutVals = layer.layoutValues ?? {};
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
            max={32}
            step={1}
            value={layer.cardCount ?? 8}
            display={`${layer.cardCount ?? 8}`}
            onChange={(v) => updateLayer(layer.id, { cardCount: v })}
          />
          {layoutDef?.controls.map((c) => {
            const val = layoutVals[c.key] ?? c.default;
            if (c.type === 'slider') {
              return (
                <FlowPillSlider
                  key={c.key}
                  label={c.label}
                  min={c.min ?? 0}
                  max={c.max ?? 100}
                  step={c.step ?? 1}
                  value={Number(val)}
                  onChange={(v) => updateLayerLayoutParam(layer.id, c.key, v)}
                />
              );
            }
            if (c.type === 'toggle') {
              return (
                <label key={c.key} className="st-flow-toggle-row">
                  <span>{c.label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(val)}
                    onChange={(e) => updateLayerLayoutParam(layer.id, c.key, e.target.checked)}
                  />
                </label>
              );
            }
            if ((c.type === 'select' || c.type === 'pills') && c.options) {
              return (
                <label key={c.key} className="st-flow-select-row">
                  <span>{c.label}</span>
                  <select
                    value={String(val)}
                    onChange={(e) => updateLayerLayoutParam(layer.id, c.key, e.target.value)}
                  >
                    {c.options.map((o) => (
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

    if (node.kind === 'mask' && layer.mask) {
      const m = layer.mask;
      const textLayers = shot.layers.filter((l) => l.kind === 'text' && l.id !== layer.id);
      return (
        <div className="st-flow-body">
          <label className="st-flow-select-row">
            <span>Mask Type</span>
            <select
              value={m.kind}
              onChange={(e) => updateLayer(layer.id, { mask: { ...m, kind: e.target.value as any } })}
            >
              <option value="shape">Shape</option>
              <option value="portal3d">3D Portal</option>
              <option value="text">Text Mask</option>
            </select>
          </label>
          {m.kind === 'shape' && (
            <label className="st-flow-select-row">
              <span>Shape</span>
              <select
                value={m.shape ?? 'circle'}
                onChange={(e) => updateLayer(layer.id, { mask: { ...m, shape: e.target.value as any } })}
              >
                <option value="circle">Circle</option>
                <option value="pill">Pill</option>
                <option value="rect">Rounded Rect</option>
                <option value="arch">Arch</option>
                <option value="star">Star</option>
                <option value="wipe">Wipe</option>
              </select>
            </label>
          )}
          {m.kind === 'text' && (
            <label className="st-flow-select-row">
              <span>Text Layer</span>
              <select
                value={m.sourceLayerId ?? ''}
                onChange={(e) => updateLayer(layer.id, { mask: { ...m, sourceLayerId: e.target.value } })}
              >
                {textLayers.length === 0
                  ? <option value="" disabled>Add a Text layer first</option>
                  : textLayers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
          )}
          <FlowPillSlider
            label="X Offset"
            min={-100}
            max={100}
            step={1}
            value={Math.round(m.x ?? 0)}
            display={`${Math.round(m.x ?? 0)}%`}
            onChange={(v) => updateLayer(layer.id, { mask: { ...m, x: v } })}
          />
          <FlowPillSlider
            label="Y Offset"
            min={-100}
            max={100}
            step={1}
            value={Math.round(m.y ?? 0)}
            display={`${Math.round(m.y ?? 0)}%`}
            onChange={(v) => updateLayer(layer.id, { mask: { ...m, y: v } })}
          />
          <FlowPillSlider
            label="Scale"
            min={0.1}
            max={2}
            step={0.02}
            value={m.scale ?? 1}
            display={`${(m.scale ?? 1).toFixed(2)}×`}
            onChange={(v) => updateLayer(layer.id, { mask: { ...m, scale: v } })}
          />
          <FlowPillSlider
            label="Rotation"
            min={-180}
            max={180}
            step={1}
            value={m.rotation ?? 0}
            display={`${m.rotation ?? 0}°`}
            onChange={(v) => updateLayer(layer.id, { mask: { ...m, rotation: v } })}
          />
          <FlowPillSlider
            label="Feather"
            min={0}
            max={40}
            step={1}
            value={Math.round(m.feather ?? 0)}
            display={`${Math.round(m.feather ?? 0)}px`}
            onChange={(v) => updateLayer(layer.id, { mask: { ...m, feather: v } })}
          />
          {m.kind === 'portal3d' && (
            <>
              <label className="st-flow-select-row">
                <span>Portal Axis</span>
                <select
                  value={m.portalAxis ?? 'z'}
                  onChange={(e) => updateLayer(layer.id, { mask: { ...m, portalAxis: e.target.value as any } })}
                >
                  <option value="z">Z Depth</option>
                  <option value="x">X Slice</option>
                  <option value="y">Y Slice</option>
                </select>
              </label>
              <FlowPillSlider
                label="Depth Offset"
                min={-600}
                max={600}
                step={5}
                value={m.portalOffset ?? 0}
                display={`${m.portalOffset ?? 0}px`}
                onChange={(v) => updateLayer(layer.id, { mask: { ...m, portalOffset: v } })}
              />
            </>
          )}
          <label className="st-flow-toggle-row">
            <span>Invert Mask</span>
            <input
              type="checkbox"
              checked={Boolean(m.invert)}
              onChange={(e) => updateLayer(layer.id, { mask: { ...m, invert: e.target.checked } })}
            />
          </label>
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
            label="Light Power"
            min={0}
            max={2}
            step={0.05}
            value={shot.lighting.intensity}
            display={`${Math.round(shot.lighting.intensity * 100)}%`}
            onChange={(v) => updateShotLighting(shot.id, { intensity: v })}
          />
          <FlowPillSlider
            label="Light Angle"
            min={0}
            max={360}
            step={5}
            value={shot.lighting.angle}
            display={`${shot.lighting.angle}°`}
            onChange={(v) => updateShotLighting(shot.id, { angle: v })}
          />
          <label className="st-flow-toggle-row">
            <span>Reflective Floor</span>
            <input
              type="checkbox"
              checked={Boolean(shot.lighting.reflectiveFloor)}
              onChange={(e) => updateShotLighting(shot.id, { reflectiveFloor: e.target.checked })}
            />
          </label>
          {shot.lighting.reflectiveFloor && (
            <>
              <FlowPillSlider
                label="Reflection"
                min={10}
                max={95}
                step={1}
                value={Math.round((shot.lighting.floorOpacity ?? 0.55) * 100)}
                display={`${Math.round((shot.lighting.floorOpacity ?? 0.55) * 100)}%`}
                onChange={(v) => updateShotLighting(shot.id, { floorOpacity: v / 100 })}
              />
              <FlowPillSlider
                label="Floor Y"
                min={-400}
                max={250}
                step={5}
                value={shot.lighting.floorOffsetY ?? 0}
                display={`${shot.lighting.floorOffsetY ?? 0}px`}
                onChange={(v) => updateShotLighting(shot.id, { floorOffsetY: v })}
              />
              <label className="st-flow-select-row">
                <span>Floor Tint</span>
                <input
                  type="color"
                  value={shot.lighting.floorTint ?? '#101116'}
                  onChange={(e) => updateShotLighting(shot.id, { floorTint: e.target.value })}
                />
              </label>
            </>
          )}
          <label className="st-flow-select-row">
            <span>Atmosphere</span>
            <select
              value={shot.lighting.particles ?? 'none'}
              onChange={(e) => updateShotLighting(shot.id, { particles: e.target.value as any })}
            >
              <option value="none">Off</option>
              <option value="dust">Dust Motes</option>
              <option value="bokeh">Bokeh Orbs</option>
              <option value="streaks">Light Streaks</option>
            </select>
          </label>
          {(shot.lighting.particles ?? 'none') !== 'none' && (
            <FlowPillSlider
              label="Particle Opacity"
              min={5}
              max={100}
              step={5}
              value={Math.round((shot.lighting.particleOpacity ?? 0.45) * 100)}
              display={`${Math.round((shot.lighting.particleOpacity ?? 0.45) * 100)}%`}
              onChange={(v) => updateShotLighting(shot.id, { particleOpacity: v / 100 })}
            />
          )}
        </div>
      );
    }

    if (node.kind === 'camera') {
      const baseDist = (composition.height / 2) / Math.tan(((shot.camera.fov || 45) * Math.PI / 180) / 2);
      const camZ = shot.camera.z + baseDist * (shot.camera.distance || 1);
      const visibleLayers = shot.layers.filter((l) => l.visible);
      return (
        <div className="st-flow-body">
          <div className="st-flow-cam-head-actions">
            <FlowPillSlider
              label="Duration"
              min={1}
              max={30}
              step={0.5}
              value={shot.durationSec}
              display={`${shot.durationSec}s`}
              onChange={(v) => setShotDuration(shot.id, v)}
            />
            <button
              type="button"
              className="st-flow-cam-reset"
              title="Reset Camera Position & Angles"
              onClick={() =>
                updateShotCamera(shot.id, { fov: 45, distance: 1, x: 0, y: 0, z: 0, pan: 0, tilt: 0, roll: 0 })
              }
            >
              <RotateCcw size={11} />
              <span>Reset</span>
            </button>
          </div>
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
            min={15}
            max={110}
            step={1}
            value={shot.camera.fov}
            display={`${shot.camera.fov}°`}
            onChange={(v) => updateShotCamera(shot.id, { fov: v })}
          />
          <FlowPillSlider
            label="Zoom"
            min={0.35}
            max={3}
            step={0.05}
            value={shot.camera.distance}
            display={`${shot.camera.distance.toFixed(2)}×`}
            onChange={(v) => updateShotCamera(shot.id, { distance: v })}
          />
          <FlowPillSlider
            label="Camera X"
            min={-1500}
            max={1500}
            step={5}
            value={shot.camera.x ?? 0}
            display={`${shot.camera.x ?? 0}px`}
            onChange={(v) => updateShotCamera(shot.id, { x: v })}
          />
          <FlowPillSlider
            label="Camera Y"
            min={-1500}
            max={1500}
            step={5}
            value={shot.camera.y ?? 0}
            display={`${shot.camera.y ?? 0}px`}
            onChange={(v) => updateShotCamera(shot.id, { y: v })}
          />
          <FlowPillSlider
            label="Camera Z"
            min={-1500}
            max={1500}
            step={5}
            value={shot.camera.z ?? 0}
            display={`${shot.camera.z ?? 0}px`}
            onChange={(v) => updateShotCamera(shot.id, { z: v })}
          />
          <FlowPillSlider
            label="Pan (Yaw)"
            min={-180}
            max={180}
            step={1}
            value={shot.camera.pan ?? 0}
            display={`${shot.camera.pan ?? 0}°`}
            onChange={(v) => updateShotCamera(shot.id, { pan: v })}
          />
          <FlowPillSlider
            label="Tilt (Pitch)"
            min={-85}
            max={85}
            step={1}
            value={shot.camera.tilt ?? 0}
            display={`${shot.camera.tilt ?? 0}°`}
            onChange={(v) => updateShotCamera(shot.id, { tilt: v })}
          />
          <FlowPillSlider
            label="Roll"
            min={-180}
            max={180}
            step={1}
            value={shot.camera.roll ?? 0}
            display={`${shot.camera.roll ?? 0}°`}
            onChange={(v) => updateShotCamera(shot.id, { roll: v })}
          />
          <label className="st-flow-toggle-row">
            <span>Bokeh Depth of Field</span>
            <input
              type="checkbox"
              checked={shot.camera.dofEnabled}
              onChange={(e) => updateShotCamera(shot.id, { dofEnabled: e.target.checked })}
            />
          </label>
          {shot.camera.dofEnabled && (
            <>
              <button
                type="button"
                className={`st-dof-pick-btn ${dofPickMode ? 'is-active' : ''}`}
                onClick={() => setDofPickMode(!dofPickMode)}
                aria-pressed={dofPickMode}
              >
                <Crosshair size={12} />
                <span>{dofPickMode ? 'Click object on canvas…' : 'Pick Focus on Canvas'}</span>
              </button>
              {visibleLayers.length > 0 && (
                <div className="st-dof-targets">
                  {visibleLayers.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      className="st-dof-target-chip"
                      title={`Snap focal plane onto ${l.name}`}
                      onClick={() => {
                        const targetDist = Math.max(100, Math.min(4000, Math.round(Math.abs(camZ - l.transform.z))));
                        updateShotCamera(shot.id, { dofEnabled: true, focusDistance: targetDist, focusLayerId: l.id });
                        setDofPickMode(false);
                      }}
                    >
                      Focus: {l.name}
                    </button>
                  ))}
                </div>
              )}
              <FlowPillSlider
                label="Focus Dist"
                min={100}
                max={4000}
                step={10}
                value={shot.camera.focusDistance ?? 800}
                display={`${Math.round(shot.camera.focusDistance ?? 800)}px`}
                onChange={(v) => updateShotCamera(shot.id, { focusDistance: v })}
              />
              <FlowPillSlider
                label="Aperture"
                min={1.4}
                max={16}
                step={0.2}
                value={shot.camera.aperture ?? 2.8}
                display={`f/${(shot.camera.aperture ?? 2.8).toFixed(1)}`}
                onChange={(v) => updateShotCamera(shot.id, { aperture: v })}
              />
              <label className="st-flow-select-row">
                <span>Bokeh Shape</span>
                <select
                  value={shot.camera.bokehShape ?? 'circle'}
                  onChange={(e) => updateShotCamera(shot.id, { bokehShape: e.target.value as any })}
                >
                  <option value="circle">Circular</option>
                  <option value="hex">Hexagonal</option>
                  <option value="anamorphic">Anamorphic Oval</option>
                </select>
              </label>
            </>
          )}
        </div>
      );
    }

    if (node.kind === 'effect' && node.instanceId && node.effectId) {
      const def = getEffect(node.effectId);
      const fx = effects.find((e) => e.instanceId === node.instanceId);
      if (!def || !fx) return null;
      const visibleControls = def.controls.filter((c) => controlVisible(c, fx.values, def.controls));
      return (
        <div className="st-flow-body">
          {visibleControls.map((c) => {
            const val = fx.values[c.key] ?? c.default;
            if (c.type === 'slider') {
              return (
                <FlowPillSlider
                  key={c.key}
                  label={c.label}
                  min={c.min ?? 0}
                  max={c.max ?? 100}
                  step={c.step ?? 1}
                  value={Number(val ?? 0)}
                  onChange={(v) => setEffectValue(fx.instanceId, c.key, v)}
                />
              );
            }
            if (c.type === 'toggle') {
              return (
                <label key={c.key} className="st-flow-toggle-row">
                  <span>{c.label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(val)}
                    onChange={(e) => setEffectValue(fx.instanceId, c.key, e.target.checked)}
                  />
                </label>
              );
            }
            if ((c.type === 'select' || c.type === 'pills') && c.options) {
              return (
                <label key={c.key} className="st-flow-select-row">
                  <span>{c.label}</span>
                  <select
                    value={String(val)}
                    onChange={(e) => setEffectValue(fx.instanceId, c.key, e.target.value)}
                  >
                    {c.options.map((o) => (
                      <option key={o} value={o}>{o}</option>
                    ))}
                  </select>
                </label>
              );
            }
            if (c.type === 'color') {
              return (
                <label key={c.key} className="st-flow-select-row">
                  <span>{c.label}</span>
                  <input
                    type="color"
                    value={String(val ?? '#ffffff')}
                    onChange={(e) => setEffectValue(fx.instanceId, c.key, e.target.value)}
                  />
                </label>
              );
            }
            return null;
          })}
        </div>
      );
    }

    if (node.kind === 'custom') {
      const p = node.params ?? {};
      const renderSignalTargetRow = (defaultFromPort: string, defaultToPort: string) => {
        const edge = graph?.edges.find((e) => e.fromNodeId === node.id);
        return (
          <label className="st-flow-select-row">
            <span>Drive Target</span>
            <select
              value={edge?.toPortId ?? defaultToPort}
              onChange={(e) => {
                const targetPort = e.target.value;
                const fromPort = edge?.fromPortId ?? defaultFromPort;
                const toNode = edge?.toNodeId ?? `${layer.id}_xform`;
                graph?.edges
                  .filter((ed) => ed.fromNodeId === node.id)
                  .forEach((ed) => disconnectGraphEdge(layer.id, ed.id));
                connectGraphNodes(layer.id, node.id, fromPort, toNode, targetPort);
              }}
            >
              <option value="x">Transform X</option>
              <option value="y">Transform Y</option>
              <option value="z">Transform Z</option>
              <option value="rx">Rotate X</option>
              <option value="ry">Rotate Y</option>
              <option value="rz">Rotate Z</option>
              <option value="scale">Scale</option>
              <option value="opacity">Opacity</option>
            </select>
          </label>
        );
      };

      if (node.type === 'oscillator') {
        return (
          <div className="st-flow-body">
            <label className="st-flow-select-row">
              <span>Waveform</span>
              <select
                value={String(p.waveform ?? 'sine')}
                onChange={(e) => updateCustomGraphNodeParam(layer.id, node.id, 'waveform', e.target.value)}
              >
                <option value="sine">Sine</option>
                <option value="cos">Cosine</option>
                <option value="triangle">Triangle</option>
              </select>
            </label>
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
            {renderSignalTargetRow('value', 'y')}
          </div>
        );
      }
      if (node.type === 'audioFft') {
        const edge = graph?.edges.find((e) => e.fromNodeId === node.id);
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
            <label className="st-flow-select-row">
              <span>Band</span>
              <select
                value={edge?.fromPortId ?? 'bass'}
                onChange={(e) => {
                  const band = e.target.value;
                  const toNode = edge?.toNodeId ?? `${layer.id}_xform`;
                  const toPort = edge?.toPortId ?? 'scale';
                  graph?.edges
                    .filter((ed) => ed.fromNodeId === node.id)
                    .forEach((ed) => disconnectGraphEdge(layer.id, ed.id));
                  connectGraphNodes(layer.id, node.id, band, toNode, toPort);
                }}
              >
                <option value="bass">Bass</option>
                <option value="mid">Mid</option>
                <option value="treble">Treble</option>
                <option value="rms">RMS</option>
                <option value="peak">Peak</option>
              </select>
            </label>
            {renderSignalTargetRow(edge?.fromPortId ?? 'bass', 'scale')}
          </div>
        );
      }
      if (node.type === 'time') {
        const edge = graph?.edges.find((e) => e.fromNodeId === node.id);
        return (
          <div className="st-flow-body">
            <label className="st-flow-select-row">
              <span>Clock Output</span>
              <select
                value={edge?.fromPortId ?? 'seconds'}
                onChange={(e) => {
                  const outPort = e.target.value;
                  const toNode = edge?.toNodeId ?? `${layer.id}_xform`;
                  const toPort = edge?.toPortId ?? 'ry';
                  graph?.edges
                    .filter((ed) => ed.fromNodeId === node.id)
                    .forEach((ed) => disconnectGraphEdge(layer.id, ed.id));
                  connectGraphNodes(layer.id, node.id, outPort, toNode, toPort);
                }}
              >
                <option value="seconds">Seconds</option>
                <option value="progress">Progress (0–1)</option>
                <option value="frame">Frame</option>
              </select>
            </label>
            {renderSignalTargetRow(edge?.fromPortId ?? 'seconds', 'ry')}
          </div>
        );
      }
      if (node.type === 'remap') {
        return (
          <div className="st-flow-body">
            <FlowPillSlider label="In Min" min={-100} max={100} step={0.5} value={Number(p.inMin ?? -1)} onChange={(v) => updateCustomGraphNodeParam(layer.id, node.id, 'inMin', v)} />
            <FlowPillSlider label="In Max" min={-100} max={100} step={0.5} value={Number(p.inMax ?? 1)} onChange={(v) => updateCustomGraphNodeParam(layer.id, node.id, 'inMax', v)} />
            <FlowPillSlider label="Out Min" min={-500} max={500} step={1} value={Number(p.outMin ?? 0)} onChange={(v) => updateCustomGraphNodeParam(layer.id, node.id, 'outMin', v)} />
            <FlowPillSlider label="Out Max" min={-500} max={500} step={1} value={Number(p.outMax ?? 120)} onChange={(v) => updateCustomGraphNodeParam(layer.id, node.id, 'outMax', v)} />
            {renderSignalTargetRow('value', 'y')}
          </div>
        );
      }
      if (node.type === 'math') {
        return (
          <div className="st-flow-body">
            <label className="st-flow-select-row">
              <span>Operator</span>
              <select
                value={String(p.op ?? 'mul')}
                onChange={(e) => updateCustomGraphNodeParam(layer.id, node.id, 'op', e.target.value)}
              >
                <option value="add">Add (A + B)</option>
                <option value="sub">Subtract (A − B)</option>
                <option value="mul">Multiply (A × B)</option>
                <option value="div">Divide (A ÷ B)</option>
                <option value="min">Min (A, B)</option>
                <option value="max">Max (A, B)</option>
              </select>
            </label>
            <FlowPillSlider label="A" min={-200} max={200} step={0.5} value={Number(p.a ?? 1)} onChange={(v) => updateCustomGraphNodeParam(layer.id, node.id, 'a', v)} />
            <FlowPillSlider label="B" min={-200} max={200} step={0.5} value={Number(p.b ?? 1)} onChange={(v) => updateCustomGraphNodeParam(layer.id, node.id, 'b', v)} />
            {renderSignalTargetRow('value', 'y')}
          </div>
        );
      }
      if (node.type === 'number') {
        return (
          <div className="st-flow-body">
            <FlowPillSlider label="Value" min={-500} max={500} step={1} value={Number(p.value ?? 0)} onChange={(v) => updateCustomGraphNodeParam(layer.id, node.id, 'value', v)} />
            {renderSignalTargetRow('value', 'y')}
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
            if (layer) autoLayoutGraph(layer.id);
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
          {layer ? `${layer.name} · ${displayNodes.length} nodes` : `${shot?.name ?? 'Shot'} · 0 layers`}
        </span>

        <span className="st-flow-tb-sep" />

        <button
          type="button"
          className={`st-flow-tb-btn ${canvasDrawerOpen ? 'is-active' : ''}`}
          onClick={() => setCanvasDrawerOpen((o) => !o)}
          title="Canvas & Background Settings"
          aria-label="Canvas settings"
          aria-expanded={canvasDrawerOpen}
        >
          <SlidersHorizontal size={12} />
          <span>Canvas</span>
        </button>
        <button
          type="button"
          className={`st-flow-tb-btn ${showCameraNode ? 'is-active' : ''}`}
          onClick={() => {
            const camNodeId = `vnode_cam_${shot.id}`;
            if (!showCameraNode) setShowCameraNode(true);
            setSelectedNodeId(camNodeId);
            setPinnedOpenIds((prev) => new Set(prev).add(camNodeId));
          }}
          title="Show & focus Camera & Stage node"
          aria-label="Camera settings"
        >
          <Camera size={12} />
          <span>Camera</span>
        </button>

        <span className="st-flow-tb-sep" />

        <button
          type="button"
          className="st-flow-tb-btn"
          onClick={() => setViewMode('studio')}
          title="Switch to Timeline & 3D Viewport"
          aria-label="Switch to Timeline view"
        >
          <Film size={12} />
          <span>Timeline</span>
        </button>
      </div>

      {/* Floating Canvas & Background Settings Popover */}
      {canvasDrawerOpen && (
        <div
          className="st-flow-canvas-popover"
          role="dialog"
          aria-label="Canvas and Background Settings"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="st-flow-canvas-popover-head">
            <span>Canvas &amp; Background</span>
            <button
              type="button"
              className="st-flow-act"
              onClick={() => setCanvasDrawerOpen(false)}
              aria-label="Close canvas settings"
            >
              <X size={13} />
            </button>
          </div>
          <div className="st-flow-canvas-popover-body">
            <CanvasPanel is3DMode={false} />
            <div className="hairline" />
            <BackgroundFill />
          </div>
        </div>
      )}

      {/* Top-right Shot Switcher + Add Shot bar for Full Node View */}
      <div className="st-flow-shotbar" role="region" aria-label="Shots">
        <div className="st-flow-shot-list">
          {composition.shots.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`st-flow-shot-pill ${shot && s.id === shot.id ? 'is-active' : ''}`}
              onClick={() => selectShot(s.id)}
              title={`${s.name} (${s.durationSec}s)`}
            >
              <span>{s.name}</span>
              <small>{s.durationSec}s</small>
            </button>
          ))}
        </div>
        <button
          type="button"
          className="st-flow-tb-btn st-flow-add-shot"
          onClick={() => addShot()}
          title="Add new shot"
          aria-label="Add shot"
        >
          <Plus size={12} />
          <span>Add Shot</span>
        </button>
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
        {!layer && (
          <div
            className="st-graph-empty"
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 12,
              zIndex: 4,
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <p style={{ margin: 0, fontSize: 13, color: 'rgba(255,255,255,0.78)' }}>
              Start a node project from scratch in <b>{shot?.name ?? 'this shot'}</b>:
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center', maxWidth: 460 }}>
              <button type="button" className="st-flow-tb-add" onClick={() => addLayer('card-array', 'Card Array')}>
                <Plus size={12} /> <span>Card Array</span>
              </button>
              <button type="button" className="st-flow-tb-add" onClick={() => addLayer('media', 'Media')}>
                <Plus size={12} /> <span>Media</span>
              </button>
              <button type="button" className="st-flow-tb-add" onClick={() => addLayer('text', 'Heading')}>
                <Plus size={12} /> <span>Text</span>
              </button>
              <button type="button" className="st-flow-tb-add" onClick={() => addLayer('shape', 'Shape')}>
                <Plus size={12} /> <span>Shapes</span>
              </button>
              <button type="button" className="st-flow-tb-add" onClick={() => addLayer('model3d', '3D Prop', { propUrl: '/3d/saturn.glb' })}>
                <Plus size={12} /> <span>3D Prop</span>
              </button>
              <button type="button" className="st-flow-tb-add" onClick={() => addLayer('adjustment', 'Effect Layer')}>
                <Plus size={12} /> <span>Effect Layer</span>
              </button>
            </div>
          </div>
        )}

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
            const isOutput = node.type === 'poseOutput';
            const isPinned = pinnedOpenIds.has(node.id);
            const hasControls = true;
            const isOpen = isOutput ? !outputCollapsed : isSelected || isPinned;
            const isValidDropTarget = Boolean(wiringFrom && wiringFrom.nodeId !== node.id && node.hasInPort);

            return (
              <div
                key={node.id}
                role="group"
                aria-label={`${node.label} node${!node.enabled ? ' (bypassed)' : ''}`}
                className={`st-flow-node cat-${node.category} ${isOutput ? 'is-output-node' : ''} ${isSelected ? 'is-selected' : ''} ${!node.enabled ? 'is-bypassed' : ''} ${isOpen ? 'is-open' : ''}`}
                style={{ left: node.x, top: node.y, width: isOutput && isOpen ? outputWidth : NODE_W }}
                onPointerDown={(e) => handleNodePointerDown(e, node)}
              >
                {node.hasInPort && (
                  <span
                    className={`st-flow-port is-in tone-${node.category} ${isValidDropTarget ? 'accepts' : ''}`}
                    title="Drop a wire to connect · Drag away to detach"
                    onPointerDown={(e) => {
                      if (!layer) return;
                      // Ditther UX: dragging a connected input port away detaches it
                      const incoming = graph?.edges.find((ed) => ed.toNodeId === node.id && (ed.fromPortId !== 'pose' || ed.toPortId !== 'pose'));
                      if (incoming) {
                        e.stopPropagation();
                        disconnectGraphEdge(layer.id, incoming.id);
                      }
                    }}
                    onPointerUp={(e) => {
                      if (!layer || !wiringFrom || wiringFrom.nodeId === node.id) return;
                      e.stopPropagation();
                      let toPort = 'pose';
                      if (node.type === 'transform3d') {
                        const used = new Set(
                          (graph?.edges ?? []).filter((ed) => ed.toNodeId === node.id).map((ed) => ed.toPortId),
                        );
                        toPort =
                          ['y', 'x', 'z', 'scale', 'ry', 'rx', 'rz', 'opacity'].find((k) => !used.has(k)) ?? 'y';
                      } else if (node.type === 'remap') {
                        toPort = 'value';
                      } else if (node.type === 'oscillator') {
                        toPort = 'time';
                      } else if (node.type === 'math') {
                        const hasA = (graph?.edges ?? []).some((ed) => ed.toNodeId === node.id && ed.toPortId === 'a');
                        toPort = hasA ? 'b' : 'a';
                      }
                      connectGraphNodes(layer.id, wiringFrom.nodeId, wiringFrom.portId, node.id, toPort);
                      setWiringFrom(null);
                    }}
                  />
                )}
                {node.hasOutPort && (
                  <span
                    className={`st-flow-port is-out tone-${node.category}`}
                    title={
                      node.kind === 'custom' || node.kind === 'backbone'
                        ? 'Drag to connect · Drag into empty space to add a node'
                        : undefined
                    }
                    style={
                      node.kind === 'custom' || node.kind === 'backbone'
                        ? undefined
                        : { cursor: 'default' }
                    }
                    onPointerDown={(e) => {
                      if (node.kind !== 'custom' && node.kind !== 'backbone') return;
                      e.stopPropagation();
                      const outPort =
                        node.type === 'audioFft'
                          ? 'bass'
                          : node.type === 'time'
                            ? 'seconds'
                            : node.category === 'signal'
                              ? 'value'
                              : 'pose';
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
                          if (isOutput) setOutputCollapsed((v) => !v);
                          else togglePinOpen(node.id);
                        }}
                        title={isOutput ? (outputCollapsed ? 'Expand output preview' : 'Collapse output preview') : isPinned ? 'Unpin settings' : 'Keep settings open'}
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
              if (layer) autoLayoutGraph(layer.id);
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
