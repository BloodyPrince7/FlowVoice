import { FlowNode, FlowEdge } from '../types/canvas';
import { getNodeDimensions } from './layout';

/**
 * 1. Encode / Decode diagram state in URL hash (#graph=...) for 1-click shareable links
 */
export function encodeGraphToUrl(nodes: FlowNode[], edges: FlowEdge[]): string {
  const minimal = {
    n: nodes.map((node) => ({
      id: node.id,
      x: Math.round(node.position.x),
      y: Math.round(node.position.y),
      l: node.data.label,
      sub: node.data.subtitle,
      s: node.data.shape,
      c: node.data.color,
      gw: node.data.groupWidth,
      gh: node.data.groupHeight,
    })),
    e: edges.map((edge) => ({
      id: edge.id,
      s: edge.source,
      t: edge.target,
      l: edge.label,
      d: Boolean(edge.style?.strokeDasharray),
    })),
  };

  const json = JSON.stringify(minimal);
  const encoded = btoa(encodeURIComponent(json));
  const url = new URL(window.location.href);
  url.hash = `graph=${encoded}`;
  return url.toString();
}

export function decodeGraphFromUrlHash(): { nodes: FlowNode[]; edges: FlowEdge[] } | null {
  try {
    const hash = window.location.hash;
    if (!hash || !hash.startsWith('#graph=')) return null;
    const raw = hash.slice('#graph='.length);
    const json = decodeURIComponent(atob(raw));
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed.n) || !Array.isArray(parsed.e)) return null;

    const nodes: FlowNode[] = parsed.n.map((item: any) => ({
      id: String(item.id),
      type: 'custom',
      position: { x: Number(item.x || 0), y: Number(item.y || 0) },
      data: {
        label: String(item.l || 'Component'),
        subtitle: item.sub ? String(item.sub) : undefined,
        shape: item.s || 'process',
        color: item.c || 'slate',
        groupWidth: item.gw,
        groupHeight: item.gh,
      },
    }));

    const edges: FlowEdge[] = parsed.e.map((item: any, idx: number) => ({
      id: String(item.id || `e_shared_${idx}`),
      source: String(item.s),
      target: String(item.t),
      label: item.l ? String(item.l) : undefined,
      animated: false,
      style: {
        stroke: '#71717a',
        strokeWidth: 1.5,
        ...(item.d ? { strokeDasharray: '5 4' } : {}),
      },
    }));

    return { nodes, edges };
  } catch {
    return null;
  }
}

/**
 * 2. Topological / BFS Simulation Step Ordering
 * Returns an ordered array of node IDs starting from root/source nodes.
 */
export function computeSimulationOrder(nodes: FlowNode[], edges: FlowEdge[]): string[] {
  const regularNodes = nodes.filter((n) => n.data.shape !== 'group' && n.data.shape !== 'sticky');
  if (regularNodes.length === 0) return [];

  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();

  regularNodes.forEach((n) => {
    inDegree.set(n.id, 0);
    adj.set(n.id, []);
  });

  edges.forEach((e) => {
    if (adj.has(e.source) && inDegree.has(e.target)) {
      adj.get(e.source)!.push(e.target);
      inDegree.set(e.target, (inDegree.get(e.target) || 0) + 1);
    }
  });

  // Start from nodes with inDegree 0 (or lowest position.x / position.y)
  const queue: string[] = [];
  regularNodes.forEach((n) => {
    if ((inDegree.get(n.id) || 0) === 0) {
      queue.push(n.id);
    }
  });

  if (queue.length === 0) {
    queue.push(regularNodes[0].id);
  }

  const visited = new Set<string>();
  const order: string[] = [];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (visited.has(curr)) continue;
    visited.add(curr);
    order.push(curr);

    const neighbors = adj.get(curr) || [];
    for (const nxt of neighbors) {
      if (!visited.has(nxt)) {
        queue.push(nxt);
      }
    }
  }

  // Append any remaining disconnected nodes
  regularNodes.forEach((n) => {
    if (!visited.has(n.id)) {
      order.push(n.id);
    }
  });

  return order;
}

/**
 * 3. Downstream Fault Impact Traversal (BFS from failed node)
 */
export function computeDownstreamAffectedNodes(
  startNodeId: string,
  edges: FlowEdge[]
): Set<string> {
  const affected = new Set<string>([startNodeId]);
  const queue = [startNodeId];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const e of edges) {
      if (e.source === curr && !affected.has(e.target)) {
        affected.add(e.target);
        queue.push(e.target);
      }
    }
  }

  return affected;
}

/**
 * 4. Generate Multi-Domain Bill of Materials (BOM) / Component & Stage Specification Table
 */
export interface BomRow {
  index: number;
  component: string;
  category: string;
  spec: string;
  connections: string;
}

export function generateBomRows(nodes: FlowNode[], edges: FlowEdge[]): BomRow[] {
  const shapeCategoryMap: Record<string, string> = {
    actor: 'Source / Terminal / I/O',
    subroutine: 'IC / Hardware Module / Subsystem',
    process: 'Stage / Process Component',
    decision: 'Comparator / Condition Gate',
    circle: 'Junction / Oscillator / Node',
    database: 'Storage / Capacitor / Reservoir',
    sticky: 'Formula / Specification Note',
  };

  const regular = nodes.filter((n) => n.data.shape !== 'group');
  return regular.map((node, idx) => {
    const outgoing = edges
      .filter((e) => e.source === node.id)
      .map((e) => {
        const tgt = nodes.find((n) => n.id === e.target)?.data.label || e.target;
        return e.label ? `${tgt} (${e.label})` : tgt;
      });

    return {
      index: idx + 1,
      component: node.data.label,
      category: shapeCategoryMap[node.data.shape] || 'Component',
      spec: node.data.subtitle || 'Standard',
      connections: outgoing.length > 0 ? `→ ${outgoing.join(', ')}` : 'Terminal / Output',
    };
  });
}

export function generateBomCsv(nodes: FlowNode[], edges: FlowEdge[]): string {
  const rows = generateBomRows(nodes, edges);
  const header = ['Index', 'Component / Stage', 'Category', 'Spec / Rating / Formula', 'Connections'];
  const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;

  const lines = [
    header.map(escapeCsv).join(','),
    ...rows.map((r) =>
      [String(r.index), r.component, r.category, r.spec, r.connections].map(escapeCsv).join(',')
    ),
  ];
  return lines.join('\n');
}

/**
 * 5. Standalone Vector SVG & High-Res PNG Diagram Exporter
 */
export function generateStandaloneSvg(
  nodes: FlowNode[],
  edges: FlowEdge[],
  isDark: boolean
): string {
  if (nodes.length === 0) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300"></svg>';
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const nodeBounds = new Map<
    string,
    { x: number; y: number; w: number; h: number; cx: number; cy: number }
  >();

  nodes.forEach((n) => {
    const dims = getNodeDimensions(n);
    const x = n.position.x;
    const y = n.position.y;
    nodeBounds.set(n.id, {
      x,
      y,
      w: dims.width,
      h: dims.height,
      cx: x + dims.width / 2,
      cy: y + dims.height / 2,
    });
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x + dims.width);
    maxY = Math.max(maxY, y + dims.height);
  });

  const pad = 64;
  const viewX = Math.floor(minX - pad);
  const viewY = Math.floor(minY - pad);
  const viewW = Math.ceil(maxX - minX + pad * 2);
  const viewH = Math.ceil(maxY - minY + pad * 2);

  const bgHex = isDark ? '#0e0e10' : '#f7f7f5';
  const cardFill = isDark ? '#18181b' : '#ffffff';
  const cardStroke = isDark ? '#52525b' : '#cbd5e1';
  const textFill = isDark ? '#f4f4f5' : '#18181b';
  const subTextFill = isDark ? '#a1a1aa' : '#64748b';
  const edgeStroke = isDark ? '#71717a' : '#64748b';

  const esc = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const edgeElements = edges
    .map((e) => {
      const src = nodeBounds.get(e.source);
      const tgt = nodeBounds.get(e.target);
      if (!src || !tgt) return '';

      const dx = tgt.cx - src.cx;
      const dy = tgt.cy - src.cy;
      let x1 = src.cx;
      let y1 = src.cy;
      let x2 = tgt.cx;
      let y2 = tgt.cy;

      if (Math.abs(dx) >= Math.abs(dy)) {
        x1 = dx >= 0 ? src.x + src.w : src.x;
        x2 = dx >= 0 ? tgt.x : tgt.x + tgt.w;
      } else {
        y1 = dy >= 0 ? src.y + src.h : src.y;
        y2 = dy >= 0 ? tgt.y : tgt.y + tgt.h;
      }

      const midX = (x1 + x2) / 2;
      const midY = (y1 + y2) / 2;
      const dash = e.style?.strokeDasharray ? 'stroke-dasharray="5 4"' : '';

      return `
        <g>
          <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${edgeStroke}" stroke-width="1.6" ${dash} marker-end="url(#arrow)" />
          ${
            e.label
              ? `<rect x="${midX - 32}" y="${midY - 10}" width="64" height="18" rx="4" fill="${cardFill}" stroke="${cardStroke}" stroke-width="0.8" />
                 <text x="${midX}" y="${midY + 3}" text-anchor="middle" fill="${subTextFill}" font-family="Inter, sans-serif" font-size="10">${esc(
                  String(e.label)
                )}</text>`
              : ''
          }
        </g>`;
    })
    .join('\n');

  const nodeElements = nodes
    .map((n) => {
      const b = nodeBounds.get(n.id)!;
      const label = esc(n.data.label);
      const sub = n.data.subtitle ? esc(n.data.subtitle) : '';
      const shape = n.data.shape;

      let shapeSvg = '';
      if (shape === 'decision') {
        const pts = `${b.cx},${b.y} ${b.x + b.w},${b.cy} ${b.cx},${b.y + b.h} ${b.x},${b.cy}`;
        shapeSvg = `<polygon points="${pts}" fill="${cardFill}" stroke="#b45309" stroke-width="1.6" />`;
      } else if (shape === 'circle') {
        const r = Math.min(b.w, b.h) / 2;
        shapeSvg = `<circle cx="${b.cx}" cy="${b.cy}" r="${r}" fill="${cardFill}" stroke="${cardStroke}" stroke-width="1.6" />`;
      } else if (shape === 'actor') {
        shapeSvg = `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="${
          b.h / 2
        }" fill="${cardFill}" stroke="#2f6f55" stroke-width="1.6" />`;
      } else if (shape === 'subroutine') {
        shapeSvg = `
          <rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="6" fill="${cardFill}" stroke="${cardStroke}" stroke-width="1.6" />
          <line x1="${b.x + 10}" y1="${b.y}" x2="${b.x + 10}" y2="${b.y + b.h}" stroke="${cardStroke}" stroke-width="1.2" />
          <line x1="${b.x + b.w - 10}" y1="${b.y}" x2="${b.x + b.w - 10}" y2="${b.y + b.h}" stroke="${cardStroke}" stroke-width="1.2" />`;
      } else if (shape === 'group') {
        shapeSvg = `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="8" fill="none" stroke="${cardStroke}" stroke-dasharray="6 4" stroke-width="1.4" />`;
      } else {
        shapeSvg = `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="8" fill="${cardFill}" stroke="${cardStroke}" stroke-width="1.6" />`;
      }

      const textY = sub ? b.cy - 4 : b.cy + 4;
      return `
        <g>
          ${shapeSvg}
          <text x="${b.cx}" y="${textY}" text-anchor="middle" fill="${textFill}" font-family="Inter, sans-serif" font-weight="500" font-size="12.5">${label}</text>
          ${
            sub
              ? `<text x="${b.cx}" y="${b.cy + 13}" text-anchor="middle" fill="${subTextFill}" font-family="JetBrains Mono, monospace" font-size="10">${sub}</text>`
              : ''
          }
        </g>`;
    })
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewX} ${viewY} ${viewW} ${viewH}" width="${viewW}" height="${viewH}">
    <defs>
      <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="${edgeStroke}" />
      </marker>
    </defs>
    <rect x="${viewX}" y="${viewY}" width="${viewW}" height="${viewH}" fill="${bgHex}" />
    ${edgeElements}
    ${nodeElements}
  </svg>`;
}

export function downloadSvgFile(nodes: FlowNode[], edges: FlowEdge[], isDark: boolean) {
  const svg = generateStandaloneSvg(nodes, edges, isDark);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'flowvoice-diagram.svg';
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadPngFile(nodes: FlowNode[], edges: FlowEdge[], isDark: boolean) {
  const svg = generateStandaloneSvg(nodes, edges, isDark);
  const img = new Image();
  const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  img.onload = () => {
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = img.width * scale;
    canvas.height = img.height * scale;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0);
      canvas.toBlob((pngBlob) => {
        if (pngBlob) {
          const pngUrl = URL.createObjectURL(pngBlob);
          const a = document.createElement('a');
          a.href = pngUrl;
          a.download = 'flowvoice-diagram.png';
          a.click();
          URL.revokeObjectURL(pngUrl);
        }
      }, 'image/png');
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}
