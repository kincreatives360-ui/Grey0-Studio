import type { BehaviorEvalContext, Pose3D } from '@/lib/behaviors/types';
import type { AudioFFTFrame } from '@/lib/audio/fftAnalyzer';

export type PortType =
  | 'pose'
  | 'number'
  | 'vec3'
  | 'color'
  | 'material'
  | 'mask'
  | 'any';

export interface NodePortDef {
  id: string;
  label: string;
  type: PortType;
  defaultValue?: any;
}

export interface GraphNode {
  id: string;
  type: string;
  label?: string;
  x: number;
  y: number;
  enabled?: boolean;
  params: Record<string, any>;
}

export interface GraphEdge {
  id: string;
  fromNodeId: string;
  fromPortId: string;
  toNodeId: string;
  toPortId: string;
}

export interface NodeGraph {
  id: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface NodeEvalContext extends BehaviorEvalContext {
  basePose: Pose3D;
  audioFft?: AudioFFTFrame;
}

export interface NodeTypeDef {
  type: string;
  label: string;
  category: 'source' | 'geometry' | 'motion' | 'math' | 'output';
  inputs: NodePortDef[];
  outputs: NodePortDef[];
  evaluate: (
    inputs: Record<string, any>,
    params: Record<string, any>,
    ctx: NodeEvalContext,
  ) => Record<string, any>;
}

export interface GraphEvalResult {
  outputs: Record<string, Record<string, any>>;
  finalPose: Pose3D;
  hasCycle: boolean;
  cycleNodeIds: string[];
}
