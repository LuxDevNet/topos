import type { Edge, Node } from "@xyflow/react";
import type { CanvasEdge, CanvasGraph, CanvasNode, NodeKind } from "./types";

/**
 * Pure adapter between Topos {@link CanvasGraph} and React Flow shapes.
 *
 * Mapping (lossless for valid CanvasGraphs):
 * - Node: `id` -> `id`, `kind` -> `type` (and duplicated as `data.kind`
 *   so the kind survives React Flow's default-type handling),
 *   `{x, y}` -> `position`, and `label`/`value`/`prompt`/`system`/`soul`/
 *   `model`/`temperature`/`variables`/`disabled` -> `data`.
 * - Edge: `id` -> `id`, `from` -> `source`, `to` -> `target`,
 *   `label` -> top-level `label` (React Flow renders it) and duplicated
 *   into `data.label`, `dashed` -> `data.dashed` plus a
 *   `style.strokeDasharray` so a default edge renders dashed.
 *
 * Optional fields are only emitted when defined, so meaningful falsy
 * values (`""`, `0`, `false`) survive a round-trip while absent fields
 * stay absent. React-Flow-only fields (selected, measured, handles,
 * source/target handle ids, ...) have no CanvasGraph counterpart and
 * are dropped by {@link flowToGraph}.
 *
 * On the way back, React Flow's top level is authoritative
 * (`type`, `position`, edge `label`); `data.kind`/`data.label`, then
 * edge `style.strokeDasharray`, are fallbacks for hand-built flow
 * objects. Unknown or missing node kinds fall back to `"note"`
 * (the same fallback used elsewhere in Topos), missing label/value
 * to `""`, and a missing position coordinate to `0`.
 */

export type CanvasFlowNodeData = {
  kind: NodeKind;
  label: string;
  value: string;
  /** LLM user prompt template. Falls back to `value` and then the input. */
  prompt?: string;
  /** LLM system prompt. */
  system?: string;
  /** LLM persona/soul appended to the system prompt. */
  soul?: string;
  /** Optional model override for this node. */
  model?: string;
  temperature?: number;
  /** Optional variables rendered as {{name}} in prompt/system/soul. */
  variables?: Record<string, string>;
  disabled?: boolean;
};

export type CanvasFlowEdgeData = {
  label?: string;
  dashed?: boolean;
};

/** React Flow node whose `type` is the Topos node kind. */
export type CanvasFlowNode = Node<CanvasFlowNodeData, NodeKind>;

export type CanvasFlowEdge = Edge<CanvasFlowEdgeData>;

export type CanvasFlowGraph = {
  nodes: CanvasFlowNode[];
  edges: CanvasFlowEdge[];
};

/** Stroke pattern emitted for a dashed edge. */
export const DASHED_STROKE_DASHARRAY = "6 6";

const NODE_KINDS: ReadonlySet<string> = new Set([
  "input",
  "search",
  "code",
  "note",
  "llm",
  "output",
]);

function isNodeKind(value: unknown): value is NodeKind {
  return typeof value === "string" && NODE_KINDS.has(value);
}

function nodeToFlow(node: CanvasNode): CanvasFlowNode {
  const data: CanvasFlowNodeData = {
    kind: node.kind,
    label: node.label,
    value: node.value,
    ...(node.prompt !== undefined ? { prompt: node.prompt } : {}),
    ...(node.system !== undefined ? { system: node.system } : {}),
    ...(node.soul !== undefined ? { soul: node.soul } : {}),
    ...(node.model !== undefined ? { model: node.model } : {}),
    ...(node.temperature !== undefined ? { temperature: node.temperature } : {}),
    ...(node.variables !== undefined ? { variables: { ...node.variables } } : {}),
    ...(node.disabled !== undefined ? { disabled: node.disabled } : {}),
  };
  return {
    id: node.id,
    type: node.kind,
    position: { x: node.x, y: node.y },
    data,
  };
}

function edgeToFlow(edge: CanvasEdge): CanvasFlowEdge {
  const data: CanvasFlowEdgeData = {
    ...(edge.label !== undefined ? { label: edge.label } : {}),
    ...(edge.dashed !== undefined ? { dashed: edge.dashed } : {}),
  };
  return {
    id: edge.id,
    source: edge.from,
    target: edge.to,
    ...(edge.label !== undefined ? { label: edge.label } : {}),
    ...(Object.keys(data).length > 0 ? { data } : {}),
    ...(edge.dashed === true
      ? { style: { strokeDasharray: DASHED_STROKE_DASHARRAY } }
      : {}),
  };
}

/** Convert a Topos canvas graph to React Flow nodes and edges. Pure: inputs are not mutated or aliased. */
export function graphToFlow(graph: CanvasGraph): CanvasFlowGraph {
  return {
    nodes: graph.nodes.map(nodeToFlow),
    edges: graph.edges.map(edgeToFlow),
  };
}

function dataField(data: unknown, key: string): unknown {
  return data !== null && typeof data === "object"
    ? (data as Record<string, unknown>)[key]
    : undefined;
}

function stringVariables(value: unknown): Record<string, string> | undefined {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const variables: Record<string, string> = {};
  for (const [name, entry] of Object.entries(value)) {
    if (typeof entry === "string") variables[name] = entry;
  }
  return variables;
}

function flowNodeToCanvas(node: Node): CanvasNode {
  const data = node.data;
  const nodeType: unknown = node.type;
  const dataKind = dataField(data, "kind");
  const kind: NodeKind = isNodeKind(nodeType)
    ? nodeType
    : isNodeKind(dataKind)
      ? dataKind
      : "note";
  const prompt = dataField(data, "prompt");
  const system = dataField(data, "system");
  const soul = dataField(data, "soul");
  const model = dataField(data, "model");
  const temperature = dataField(data, "temperature");
  const variables = stringVariables(dataField(data, "variables"));
  const disabled = dataField(data, "disabled");
  const label = dataField(data, "label");
  const value = dataField(data, "value");
  const positionX: unknown = node.position?.x;
  const positionY: unknown = node.position?.y;
  return {
    id: typeof node.id === "string" ? node.id : "",
    kind,
    label: typeof label === "string" ? label : "",
    x: typeof positionX === "number" ? positionX : 0,
    y: typeof positionY === "number" ? positionY : 0,
    value: typeof value === "string" ? value : "",
    ...(typeof prompt === "string" ? { prompt } : {}),
    ...(typeof system === "string" ? { system } : {}),
    ...(typeof soul === "string" ? { soul } : {}),
    ...(typeof model === "string" ? { model } : {}),
    ...(typeof temperature === "number" ? { temperature } : {}),
    ...(variables !== undefined ? { variables } : {}),
    ...(typeof disabled === "boolean" ? { disabled } : {}),
  };
}

function flowEdgeDashed(edge: Edge): boolean | undefined {
  const dashed = dataField(edge.data, "dashed");
  if (typeof dashed === "boolean") return dashed;
  const strokeDasharray = edge.style?.strokeDasharray;
  if (typeof strokeDasharray === "string") {
    const trimmed = strokeDasharray.trim();
    return trimmed.length > 0 && trimmed !== "none";
  }
  if (typeof strokeDasharray === "number") return strokeDasharray > 0;
  return undefined;
}

function flowEdgeToCanvas(edge: Edge): CanvasEdge {
  const dataLabel = dataField(edge.data, "label");
  const label =
    typeof edge.label === "string"
      ? edge.label
      : typeof dataLabel === "string"
        ? dataLabel
        : undefined;
  const dashed = flowEdgeDashed(edge);
  return {
    id: typeof edge.id === "string" ? edge.id : "",
    from: typeof edge.source === "string" ? edge.source : "",
    to: typeof edge.target === "string" ? edge.target : "",
    ...(label !== undefined ? { label } : {}),
    ...(dashed !== undefined ? { dashed } : {}),
  };
}

/** Convert React Flow nodes and edges back to a Topos canvas graph. Pure: inputs are not mutated or aliased. */
export function flowToGraph(nodes: readonly Node[], edges: readonly Edge[]): CanvasGraph {
  return {
    nodes: nodes.map(flowNodeToCanvas),
    edges: edges.map(flowEdgeToCanvas),
  };
}
