import type { CanvasEdge, CanvasGraph, CanvasNode, NodeKind } from "./types";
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

const NODE_KIND_SET = new Set<string>(NODE_KINDS);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

/** Deep copy of DEFAULT_GRAPH so callers can never mutate the constant. */
function cloneDefaultGraph(): CanvasGraph {
  return {
    nodes: DEFAULT_GRAPH.nodes.map((node) => ({
      ...node,
      ...(node.variables ? { variables: { ...node.variables } } : {}),
    })),
    edges: DEFAULT_GRAPH.edges.map((edge) => ({ ...edge })),
  };
}

/**
 * Coordinate rule (documented choice): a node with a valid id+kind but a
 * missing, non-numeric, or non-finite x/y is KEPT with that coordinate
 * defaulted to 0 (per coordinate) rather than dropped. Numeric strings are
 * NOT coerced — only finite numbers survive.
 */
function finiteOrZero(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function sanitizeNode(value: unknown): CanvasNode | null {
  if (!isRecord(value)) return null;
  if (!isNonEmptyString(value.id)) return null;
  if (typeof value.kind !== "string" || !NODE_KIND_SET.has(value.kind)) return null;
  const node: CanvasNode = {
    id: value.id,
    kind: value.kind as NodeKind,
    label: typeof value.label === "string" ? value.label : "",
    x: finiteOrZero(value.x),
    y: finiteOrZero(value.y),
    value: typeof value.value === "string" ? value.value : "",
  };
  // Optional fields are dropped individually when mistyped; they never
  // cause the node itself to be rejected. Unknown fields are stripped.
  if (typeof value.prompt === "string") node.prompt = value.prompt;
  if (typeof value.system === "string") node.system = value.system;
  if (typeof value.soul === "string") node.soul = value.soul;
  if (typeof value.model === "string") node.model = value.model;
  if (typeof value.temperature === "number" && Number.isFinite(value.temperature)) {
    node.temperature = value.temperature;
  }
  if (isRecord(value.variables)) {
    const variables: Record<string, string> = {};
    for (const [key, entry] of Object.entries(value.variables)) {
      if (typeof entry === "string") variables[key] = entry;
    }
    node.variables = variables;
  }
  if (typeof value.disabled === "boolean") node.disabled = value.disabled;
  return node;
}

function sanitizeEdge(value: unknown, nodeIds: Set<string>): CanvasEdge | null {
  if (!isRecord(value)) return null;
  if (!isNonEmptyString(value.id) || !isNonEmptyString(value.from) || !isNonEmptyString(value.to)) return null;
  if (!nodeIds.has(value.from) || !nodeIds.has(value.to)) return null;
  const edge: CanvasEdge = { id: value.id, from: value.from, to: value.to };
  if (typeof value.label === "string") edge.label = value.label;
  if (typeof value.dashed === "boolean") edge.dashed = value.dashed;
  return edge;
}

/**
 * Pure sanitizer for graphs loaded from storage (G4 P1-3): valid JSON with
 * an invalid shape must never white-screen Canvas (unknown kind misses
 * NODE_TYPES_FOR_RF, null entries crash `.find`). Rules:
 * - Root must be a non-array object with `nodes` and `edges` arrays, else a
 *   deep clone of DEFAULT_GRAPH is returned.
 * - Nodes are kept only with a non-empty string id and a kind in
 *   NODE_KINDS; see finiteOrZero for the forgiving coordinate rule.
 *   label/value default to "" when missing/non-string; optional fields are
 *   dropped when mistyped (variables filtered to string values).
 * - Edges are kept only with non-empty string id/from/to where from/to
 *   reference kept nodes (dangling edges dropped); mistyped label/dashed
 *   are omitted.
 * - First kept occurrence wins for duplicate node ids and edge ids.
 * - Unknown fields are stripped. Never throws.
 */
export function sanitizeGraph(input: unknown): CanvasGraph {
  try {
    if (!isRecord(input)) return cloneDefaultGraph();
    if (!Array.isArray(input.nodes) || !Array.isArray(input.edges)) return cloneDefaultGraph();
    const nodes: CanvasNode[] = [];
    const nodeIds = new Set<string>();
    for (const entry of input.nodes) {
      const node = sanitizeNode(entry);
      if (!node || nodeIds.has(node.id)) continue;
      nodeIds.add(node.id);
      nodes.push(node);
    }
    const edges: CanvasEdge[] = [];
    const edgeIds = new Set<string>();
    for (const entry of input.edges) {
      const edge = sanitizeEdge(entry, nodeIds);
      if (!edge || edgeIds.has(edge.id)) continue;
      edgeIds.add(edge.id);
      edges.push(edge);
    }
    return { nodes, edges };
  } catch {
    return cloneDefaultGraph();
  }
}

export function loadGraph(): CanvasGraph {
  // kvGet already falls back to DEFAULT_GRAPH on JSON syntax errors; the
  // sanitizer clones (never returns the constant) and fixes valid-JSON /
  // invalid-shape payloads. saveGraph is unchanged.
  return sanitizeGraph(kvGet<CanvasGraph>("graph", DEFAULT_GRAPH));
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
