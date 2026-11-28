// Deterministic left-to-right auto layout for Canvas. Nodes are grouped into
// columns by dependency depth; cycles are broken by falling back to source
// order so layout never loops.
import type { CanvasGraph } from "./types";
import { NODE_WIDTH } from "./graph";

const COL_GAP = 90;
const ROW_GAP = 40;
const PAD_X = 80;
const PAD_Y = 90;

export function graphDepths(graph: CanvasGraph): Record<string, number> {
  const ids = graph.nodes.map((node) => node.id);
  const depth: Record<string, number> = Object.fromEntries(ids.map((id) => [id, 0]));
  const incoming = new Map<string, string[]>();
  for (const id of ids) incoming.set(id, []);
  for (const edge of graph.edges) {
    if (incoming.has(edge.to) && depth[edge.from] !== undefined) incoming.get(edge.to)!.push(edge.from);
  }
  // Relax edges at most N times; a cycle stops changing after N iterations.
  for (let pass = 0; pass < ids.length; pass++) {
    let changed = false;
    for (const id of ids) {
      const parents = incoming.get(id) || [];
      if (!parents.length) continue;
      const next = Math.max(...parents.map((parent) => depth[parent] + 1));
      if (next > depth[id] && next < ids.length) {
        depth[id] = next;
        changed = true;
      }
    }
    if (!changed) break;
  }
  return depth;
}

export function autoLayout(graph: CanvasGraph): CanvasGraph {
  if (!graph.nodes.length) return graph;
  const depth = graphDepths(graph);
  const columns = new Map<number, string[]>();
  for (const node of graph.nodes) {
    const col = depth[node.id] || 0;
    const list = columns.get(col) || [];
    list.push(node.id);
    columns.set(col, list);
  }
  const positions: Record<string, { x: number; y: number }> = {};
  for (const [col, ids] of [...columns.entries()].sort((a, b) => a[0] - b[0])) {
    ids.forEach((id, row) => {
      positions[id] = {
        x: PAD_X + col * (NODE_WIDTH + COL_GAP),
        y: PAD_Y + row * (110 + ROW_GAP),
      };
    });
  }
  return {
    ...graph,
    nodes: graph.nodes.map((node) => ({ ...node, ...(positions[node.id] || {}) })),
  };
}
