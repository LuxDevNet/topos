import type { CanvasGraph, CanvasNode, RunEvent } from "./types";
import { getNote } from "./storage";
import { webSearch, llmConfig } from "./tools";
import { renderTemplate, promptFor } from "./template";
import { invoke } from "@tauri-apps/api/core";

export interface LlmCallOptions {
  system?: string;
  soul?: string;
  model?: string;
  temperature?: number;
}

export interface EngineDeps {
  search?: (q: string) => Promise<string>;
  llm?: (prompt: string, input: string, options?: LlmCallOptions) => Promise<string>;
  note?: (id: string) => string | undefined;
}

function order(graph: CanvasGraph): CanvasNode[] {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const indeg = new Map<string, number>(graph.nodes.map((n) => [n.id, 0]));
  for (const e of graph.edges) {
    if (byId.has(e.from) && byId.has(e.to)) indeg.set(e.to, (indeg.get(e.to) || 0) + 1);
  }
  const queue = graph.nodes.filter((n) => (indeg.get(n.id) || 0) === 0);
  const out: CanvasNode[] = [];
  while (queue.length) {
    const n = queue.shift()!;
    out.push(n);
    for (const e of graph.edges.filter((x) => x.from === n.id)) {
      const d = (indeg.get(e.to) || 0) - 1;
      indeg.set(e.to, d);
      if (d === 0) {
        const next = byId.get(e.to);
        if (next) queue.push(next);
      }
    }
  }
  // Include any nodes left out by cycles so they still run once.
  for (const n of graph.nodes) if (!out.includes(n)) out.push(n);
  return out;
}

function nodeTemplateContext(
  node: CanvasNode,
  graph: CanvasGraph,
  outputs: Map<string, string>,
  incoming: string,
) {
  return {
    input: incoming,
    variables: node.variables || {},
    outputs: Object.fromEntries(outputs.entries()),
    labels: Object.fromEntries(graph.nodes.map((item) => [item.id, item.label])),
  };
}

function renderNodeTemplate(
  template: string,
  node: CanvasNode,
  graph: CanvasGraph,
  outputs: Map<string, string>,
  incoming: string,
): string {
  return renderTemplate(template, nodeTemplateContext(node, graph, outputs, incoming));
}

async function runLlmNode(
  node: CanvasNode,
  incoming: string,
  graph: CanvasGraph,
  outputs: Map<string, string>,
  llm: (prompt: string, input: string, options?: LlmCallOptions) => Promise<string>,
): Promise<string> {
  const configured = node.prompt !== undefined || node.system !== undefined || node.soul !== undefined
    || node.variables !== undefined || node.model !== undefined || node.temperature !== undefined;
  const ctx = nodeTemplateContext(node, graph, outputs, incoming);
  const renderedPrompt = renderTemplate(promptFor(node.prompt, node.value, incoming), ctx);
  if (!configured) return llm(node.value, incoming);
  const system = [node.system, node.soul]
    .filter((part): part is string => typeof part === "string" && !!part.trim())
    .map((part) => renderTemplate(part, ctx))
    .filter(Boolean)
    .join("\n\n");
  return llm(renderedPrompt || incoming, incoming, {
    system: system || undefined,
    soul: node.soul ? renderTemplate(node.soul, ctx) : undefined,
    model: node.model?.trim() || undefined,
    temperature: node.temperature,
  });
}

export async function runGraph(
  graph: CanvasGraph,
  deps: EngineDeps = {},
  onEvent?: (e: RunEvent) => void
): Promise<string> {
  const search = deps.search || (async (q) => JSON.stringify(await webSearch(q, 8)));
  const llm = deps.llm || (async (prompt, input, options) => {
    const config = llmConfig();
    const base = config.base;
    const key = config.key;
    if (!key) throw new Error("Add an API key in the Agent surface to run LLM nodes.");
    const legacy = !options;
    const system = legacy
      ? (prompt || "You are a helpful assistant.")
      : (options.system || "You are a helpful assistant.");
    const user = legacy ? input : (prompt || input);
    const res = await invoke<string>("llm_chat", {
      base,
      key,
      body: {
        model: options?.model || config.model,
        temperature: options?.temperature,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      },
    });
    if (!res) throw new Error("LLM returned no response. Add an API key in the Agent surface.");
    const j = JSON.parse(res);
    return j?.choices?.[0]?.message?.content || "";
  });
  const note = deps.note || ((id) => getNote(id)?.body);

  const outputs = new Map<string, string>();
  let final = "";

  for (const node of order(graph)) {
    const started = Date.now();
    onEvent?.({ nodeId: node.id, label: node.label, status: "running" });
    const incoming = graph.edges
      .filter((e) => e.to === node.id)
      .map((e) => outputs.get(e.from) || "")
      .filter(Boolean)
      .join("\n");
    try {
      if (node.disabled) {
        outputs.set(node.id, incoming);
        final = incoming;
        onEvent?.({ nodeId: node.id, label: node.label, status: "ok", output: incoming, ms: Date.now() - started });
        continue;
      }
      let out = "";
      switch (node.kind) {
        case "input":
          out = node.value;
          break;
        case "search":
          out = await search(renderNodeTemplate(incoming || node.value, node, graph, outputs, incoming));
          break;
        case "note":
          out = note(node.value) || `(note not found: ${node.value})`;
          break;
        case "llm":
          out = await runLlmNode(node, incoming, graph, outputs, llm);
          break;
        case "code": {
          const logs: string[] = [];
          const log = (...args: any[]) => logs.push(args.map((a) => typeof a === "string" ? a : JSON.stringify(a)).join(" "));
          // CSP `script-src` requires 'unsafe-eval' because of this sink
          // and the plugin script runner (App.tsx); execution is
          // unsandboxed main-window code — sandboxing (worker/iframe
          // without IPC) is the tracked hardening path.
          const fn = new Function("input", "log", `"use strict";\n${node.value}`);
          const result = fn(incoming, log);
          out = logs.join("\n") + (result !== undefined ? (logs.length ? "\n" : "") + String(result) : "");
          break;
        }
        case "output":
          out = incoming;
          break;
        default:
          out = incoming;
      }
      outputs.set(node.id, out);
      final = out;
      onEvent?.({ nodeId: node.id, label: node.label, status: "ok", output: out, ms: Date.now() - started });
    } catch (e: any) {
      const msg = `Error: ${e?.message || e}`;
      outputs.set(node.id, msg);
      onEvent?.({ nodeId: node.id, label: node.label, status: "error", output: msg, ms: Date.now() - started });
      final = msg;
    }
  }
  return final;
}
