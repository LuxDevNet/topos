import type { CanvasGraph, CanvasNode, NodeKind } from "./types";
import { kvGet, kvSet } from "./storage";

export interface NodeDef {
  label: string;
  description: string;
  icon: string;
  accent: string;
}

export const NODE_DEFS: Record<NodeKind, NodeDef> = {
  input: { label: "Input", description: "A value that starts the workflow", icon: "filetext", accent: "input" },
  search: { label: "Search", description: "Search the web; accepts {{input}} or {{vars}}", icon: "search", accent: "search" },
  code: { label: "Code", description: "Run JavaScript with input and log()", icon: "code", accent: "code" },
  note: { label: "Note", description: "Read a saved note by id", icon: "filetext", accent: "note" },
  llm: { label: "LLM", description: "Call an LLM with prompt, system, soul and variables", icon: "bot", accent: "llm" },
  output: { label: "Output", description: "Collect the final result", icon: "box", accent: "output" },
};

export const NODE_KINDS: NodeKind[] = ["input", "search", "code", "note", "llm", "output"];
export const CANVAS_GRID = 24;
export const NODE_WIDTH = 190;

export const DEFAULT_GRAPH: CanvasGraph = {
  nodes: [
    { id: "n1", kind: "input", label: "Question", x: 60, y: 80, value: "What is the capital of France?" },
    { id: "n2", kind: "search", label: "Search", x: 320, y: 80, value: "" },
    { id: "n3", kind: "code", label: "Format", x: 580, y: 80, value: "return input.slice(0, 500);" },
    { id: "n4", kind: "output", label: "Result", x: 840, y: 80, value: "" },
  ],
  edges: [
    { id: "e1", from: "n1", to: "n2" },
    { id: "e2", from: "n2", to: "n3" },
    { id: "e3", from: "n3", to: "n4" },
  ],
};

let nodeSeq = 0;

export function newNodeId(): string {
  nodeSeq += 1;
  const random = typeof globalThis.crypto?.randomUUID === "function"
    ? globalThis.crypto.randomUUID()
    : `${Date.now().toString(36)}-${nodeSeq.toString(36)}`;
  return `n-${random}`;
}

export function newEdgeId(): string {
  nodeSeq += 1;
  const random = typeof globalThis.crypto?.randomUUID === "function"
    ? globalThis.crypto.randomUUID()
    : `${Date.now().toString(36)}-${nodeSeq.toString(36)}`;
  return `e-${random}`;
}

export function loadGraph(): CanvasGraph {
  const g = kvGet<CanvasGraph>("graph", DEFAULT_GRAPH);
  if (!g || !Array.isArray(g.nodes) || !Array.isArray(g.edges)) return DEFAULT_GRAPH;
  return g;
}

export function saveGraph(g: CanvasGraph): void {
  kvSet("graph", g);
}

export function spawnPoint(count: number): { x: number; y: number } {
  return {
    x: 120 + (count % 5) * 240,
    y: 100 + Math.floor(count / 5) * 180,
  };
}

export function createNode(kind: NodeKind, at: { x: number; y: number }, patch: Partial<CanvasNode> = {}): CanvasNode {
  return {
    id: newNodeId(),
    kind,
    label: patch.label || NODE_DEFS[kind].label,
    x: Math.round(at.x),
    y: Math.round(at.y),
    value: "",
    ...patch,
  };
}

/** Append a node to the persisted graph. Returns the node that was added. */
export function appendNode(kind: NodeKind, patch: Partial<CanvasNode> = {}, at?: { x: number; y: number }): CanvasNode {
  const graph = loadGraph();
  const node = createNode(kind, at || spawnPoint(graph.nodes.length), patch);
  saveGraph({ ...graph, nodes: [...graph.nodes, node] });
  return node;
}

export function appendTextNode(text: string, kind: NodeKind = "note", label?: string): CanvasNode {
  const trimmed = text.trim();
  return appendNode(kind, {
    label: label || (trimmed.slice(0, 42) || NODE_DEFS[kind].label),
    value: kind === "llm" ? "" : trimmed,
    ...(kind === "llm" ? { prompt: trimmed || "{{input}}" } : {}),
  });
}

export function updatePersistedNode(node: CanvasNode): CanvasGraph {
  const graph = loadGraph();
  const next: CanvasGraph = {
    ...graph,
    nodes: graph.nodes.some((n) => n.id === node.id)
      ? graph.nodes.map((n) => n.id === node.id ? node : n)
      : [...graph.nodes, node],
  };
  saveGraph(next);
  return next;
}
