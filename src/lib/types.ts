export interface SearchResult {
  title: string;
  url: string;
  content: string;
  engine: string;
}

export interface Note {
  id: string;
  title: string;
  body: string;
  updated: number;
  tags: string[];
}

export type NodeKind = "input" | "search" | "code" | "note" | "output" | "llm";

export interface CanvasNode {
  id: string;
  kind: NodeKind;
  label: string;
  x: number;
  y: number;
  value: string; // code, query, prompt, note id, etc.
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
}

export interface CanvasEdge {
  id: string;
  from: string;
  to: string;
  /** Optional connector label shown on the canvas, as in the canvas template. */
  label?: string;
  /** Render the connector as a dashed line. */
  dashed?: boolean;
}

export interface CanvasGraph {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
}

export interface RunEvent {
  nodeId: string;
  label: string;
  status: "running" | "ok" | "error";
  output?: string;
  ms?: number;
}

export interface ToolDef {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  enabled: boolean;
  run: (args: Record<string, any>) => Promise<string>;
}

export interface ChatMsg {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_calls?: any[];
  tool_call_id?: string;
}
