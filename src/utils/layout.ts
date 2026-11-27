import dagre from '@dagrejs/dagre';
import { FlowNode, FlowEdge, NodeColor } from '../types/canvas';

export const EDGE_COLORS: Record<NodeColor, string> = {
  violet: '#8b5cf6',
  blue: '#0d99ff',
  emerald: '#10b981',
  amber: '#f59e0b',
  rose: '#f43f5e',
  cyan: '#06b6d4',
  slate: '#94a3b8',
};

export function getNodeDimensions(node: FlowNode): { width: number; height: number } {
  if (node.data.shape === 'group') {
    return {
      width: node.data.groupWidth || 420,
      height: node.data.groupHeight || 240,
    };
  }
  if (node.data.shape === 'decision') {
    return { width: 170, height: 120 };
  }
  if (node.data.shape === 'database') {
    return { width: 190, height: 95 };
  }
  if (node.data.shape === 'sticky') {
    return { width: 200, height: 150 };
  }
  return { width: 210, height: 78 };
}

export function applyAutoLayout(
  nodes: FlowNode[],
  edges: FlowEdge[],
  direction: 'LR' | 'TB' = 'LR'
): FlowNode[] {
  const regularNodes = nodes.filter((n) => n.data.shape !== 'group' && n.data.shape !== 'sticky');
  const otherNodes = nodes.filter((n) => n.data.shape === 'group' || n.data.shape === 'sticky');

  if (regularNodes.length === 0) return nodes;

  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: direction,
    nodesep: direction === 'LR' ? 65 : 80,
    ranksep: direction === 'LR' ? 120 : 100,
    marginx: 80,
    marginy: 80,
  });

  regularNodes.forEach((node) => {
    const dims = getNodeDimensions(node);
    g.setNode(node.id, { width: dims.width, height: dims.height });
  });

  edges.forEach((edge) => {
    if (g.hasNode(edge.source) && g.hasNode(edge.target)) {
      g.setEdge(edge.source, edge.target);
    }
  });

  dagre.layout(g);

  const layoutedRegular = regularNodes.map((node) => {
    const pos = g.node(node.id);
    const dims = getNodeDimensions(node);
    if (!pos) return node;
    return {
      ...node,
      position: {
        x: Math.round(pos.x - dims.width / 2),
        y: Math.round(pos.y - dims.height / 2),
      },
    };
  });

  return [...otherNodes, ...layoutedRegular];
}

export function generateMermaidCode(nodes: FlowNode[], edges: FlowEdge[], direction: 'LR' | 'TB' = 'LR'): string {
  const lines: string[] = [`flowchart ${direction}`];
  const sanitizeId = (id: string) => id.replace(/[^a-zA-Z0-9_]/g, '_');
  const sanitizeText = (text: string) => text.replace(/"/g, "'");

  nodes.forEach((node) => {
    if (node.data.shape === 'group') return;
    const id = sanitizeId(node.id);
    const label = sanitizeText(node.data.label);
    switch (node.data.shape) {
      case 'decision':
        lines.push(`  ${id}{"${label}"}`);
        break;
      case 'database':
        lines.push(`  ${id}[("${label}")]`);
        break;
      case 'actor':
        lines.push(`  ${id}(["${label}"])`);
        break;
      case 'sticky':
        lines.push(`  ${id}>"${label}"]`);
        break;
      default:
        lines.push(`  ${id}["${label}"]`);
    }
  });

  edges.forEach((edge) => {
    const src = sanitizeId(edge.source);
    const tgt = sanitizeId(edge.target);
    const label = edge.label ? `|"${sanitizeText(String(edge.label))}"|` : '';
    const arrow = edge.style?.strokeDasharray ? '-.->' : '-->';
    lines.push(`  ${src} ${arrow}${label} ${tgt}`);
  });

  return lines.join('\n');
}
