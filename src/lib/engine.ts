import type { CanvasGraph, CanvasNode, RunEvent } from "./types";
import { getNote } from "./storage";
import { webSearch } from "./tools";
import { invoke } from "@tauri-apps/api/core";

export interface EngineDeps {
  search?: (q: string) => Promise<string>;
  llm?: (prompt: string, input: string) => Promise<string>;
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

export async function runGraph(
  graph: CanvasGraph,
  deps: EngineDeps = {},
  onEvent?: (e: RunEvent) => void
): Promise<string> {
  const search = deps.search || (async (q) => JSON.stringify(await webSearch(q, 8)));
  const llm = deps.llm || (async (prompt, input) => {
    const res = await invoke<string>("llm_chat", {
      base: localStorage.getItem("topos.agent.base") || "https://api.openai.com/v1",
      key: localStorage.getItem("topos.agent.key") || "",
      body: {
        model: localStorage.getItem("topos.agent.model") || "gpt-4o-mini",
        messages: [
          { role: "system", content: prompt || "You are a helpful assistant." },
          { role: "user", content: input },
        ],
      },
    });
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
      let out = "";
      switch (node.kind) {
        case "input":
          out = node.value;
          break;
        case "search":
          out = await search(incoming || node.value);
          break;
        case "note":
          out = note(node.value) || `(note not found: ${node.value})`;
          break;
        case "llm":
          out = await llm(node.value, incoming);
          break;
        case "code": {
          const logs: string[] = [];
          const log = (...args: any[]) => logs.push(args.map((a) => typeof a === "string" ? a : JSON.stringify(a)).join(" "));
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
