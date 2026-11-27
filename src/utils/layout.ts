import dagre from '@dagrejs/dagre';
import { FlowNode, FlowEdge, NodeColor } from '../types/canvas';

// Muted, professional architectural connector colors (no neon)
export const EDGE_COLORS: Record<NodeColor, string> = {
  violet: '#71717a',
  blue: '#64748b',
  emerald: '#475569',
  amber: '#78716c',
  rose: '#9f1239',
  cyan: '#475569',
  slate: '#71717a',
};

export function getNodeDimensions(node: FlowNode): { width: number; height: number } {
  if (node.data.shape === 'group') {
    return {
      width: node.data.groupWidth || 420,
      height: node.data.groupHeight || 240,
    };
  }
  if (node.data.shape === 'decision') {
    return { width: 172, height: 108 };
  }
  if (node.data.shape === 'circle') {
    return { width: 108, height: 108 };
  }
  if (node.data.shape === 'subroutine') {
    return { width: 196, height: 64 };
  }
  if (node.data.shape === 'database') {
    return { width: 180, height: 74 };
  }
  if (node.data.shape === 'sticky') {
    return { width: 185, height: 110 };
  }
  return { width: 190, height: 62 };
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
    nodesep: direction === 'LR' ? 60 : 75,
    ranksep: direction === 'LR' ? 110 : 90,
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
      case 'circle':
        lines.push(`  ${id}(("${label}"))`);
        break;
      case 'subroutine':
        lines.push(`  ${id}[["${label}"]]`);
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
