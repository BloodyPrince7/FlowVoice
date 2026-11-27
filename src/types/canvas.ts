import { Node, Edge } from '@xyflow/react';

export type NodeShape =
  | 'process'
  | 'subroutine'
  | 'decision'
  | 'circle'
  | 'database'
  | 'actor'
  | 'group'
  | 'sticky';

export type NodeColor =
  | 'violet'
  | 'blue'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'cyan'
  | 'slate';

export type CanvasStyleMode = 'figma' | 'excalidraw';

export type ThemeMode = 'dark' | 'light';

export interface FlowNodeData extends Record<string, unknown> {
  label: string;
  subtitle?: string;
  shape: NodeShape;
  color: NodeColor;
  icon?: string;
  styleMode?: CanvasStyleMode;
  themeMode?: ThemeMode;
  isHovered?: boolean;
  isSimulating?: boolean;
  simStepNumber?: number;
  isFaulted?: boolean;
  groupWidth?: number;
  groupHeight?: number;
  onLabelChange?: (id: string, newLabel: string) => void;
}

export type FlowNode = Node<FlowNodeData>;
export type FlowEdge = Edge<{
  label?: string;
  color?: NodeColor;
  styleMode?: CanvasStyleMode;
}>;

export interface SpatialContext {
  cursorCanvasPos: { x: number; y: number };
  selectedNodeIds: string[];
  selectedEdgeIds: string[];
  hoveredNodeId: string | null;
  hoveredEdgeId: string | null;
}

export interface VoiceMutationLog {
  id: string;
  timestamp: string;
  transcript: string;
  spatialTargetLabel: string;
  actionSummary: string;
  engine: 'wispr-local' | 'gemini-3.8-flash';
}

export interface GraphMutationResponse {
  summary: string;
  explanation?: string;
  isExplanationQuery?: boolean;
  faultRootNodeId?: string;
  synthesizedCode?: string;
  replaceAll?: boolean;
  layoutDirection?: 'LR' | 'TB' | 'NONE';
  addNodes?: Array<{
    id: string;
    label: string;
    subtitle?: string;
    shape: NodeShape;
    color: NodeColor;
    position?: { x: number; y: number };
    width?: number;
    height?: number;
  }>;
  updateNodes?: Array<{
    id: string;
    label?: string;
    subtitle?: string;
    shape?: NodeShape;
    color?: NodeColor;
  }>;
  deleteNodeIds?: string[];
  addEdges?: Array<{
    source: string;
    target: string;
    label?: string;
    animated?: boolean;
    dashed?: boolean;
    color?: NodeColor;
  }>;
  deleteEdgeIds?: string[];
  groupSelection?: {
    label: string;
    color: NodeColor;
    nodeIds: string[];
  };
}
