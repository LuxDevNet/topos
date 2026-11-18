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
}

export interface CanvasEdge {
  id: string;
  from: string;
  to: string;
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
