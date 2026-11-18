import type { CanvasGraph } from "./types";
import { kvGet, kvSet } from "./storage";

export const DEFAULT_GRAPH: CanvasGraph = {
  nodes: [
    { id: "n1", kind: "input", label: "Question", x: 60, y: 80, value: "What is the capital of France?" },
    { id: "n2", kind: "search", label: "Search", x: 280, y: 80, value: "" },
    { id: "n3", kind: "code", label: "Format", x: 500, y: 80, value: "return input.slice(0, 500);" },
    { id: "n4", kind: "output", label: "Result", x: 720, y: 80, value: "" },
  ],
  edges: [
    { id: "e1", from: "n1", to: "n2" },
    { id: "e2", from: "n2", to: "n3" },
    { id: "e3", from: "n3", to: "n4" },
  ],
};

export function loadGraph(): CanvasGraph {
  const g = kvGet<CanvasGraph>("graph", DEFAULT_GRAPH);
  if (!g.nodes || !g.edges) return DEFAULT_GRAPH;
  return g;
}

export function saveGraph(g: CanvasGraph): void {
  kvSet("graph", g);
}
