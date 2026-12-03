import { invoke } from "@tauri-apps/api/core";
import type { CanvasGraph, SearchResult, ToolDef } from "./types";
import { kvGet, kvSet, listNotes, searchNotes } from "./storage";

export interface ToolContext {
  graph: () => CanvasGraph;
  runGraph: () => Promise<string>;
  addSchedule: (s: Schedule) => void;
}

export interface Schedule {
  id: string;
  query: string;
  cron: string;
  created: number;
  lastRun?: number;
}

const DEFAULT_INSTANCE = "https://searx.be";
export const SEARCH_PROVIDERS = ["google", "duckduckgo", "bing", "searxng", "auto"] as const;
export type SearchProvider = typeof SEARCH_PROVIDERS[number];

export function searxInstance(): string {
  return kvGet<string>("searx.instance", DEFAULT_INSTANCE);
}

export function searchProvider(): SearchProvider {
  const p = kvGet<string>("search.provider", "google");
  return (SEARCH_PROVIDERS as readonly string[]).includes(p) ? p as SearchProvider : "google";
}

export function setSearchProvider(p: SearchProvider): void {
  kvSet("search.provider", p);
}

export interface LlmConfig {
  base: string;
  key: string;
  model: string;
}

/** Read the Agent surface's model settings; legacy per-key values still work. */
export function llmConfig(): LlmConfig {
  const saved = kvGet<{ base?: string; key?: string; model?: string }>("agent", {});
  const legacy = (key: string) => (typeof localStorage === "undefined" ? "" : localStorage.getItem(`topos.agent.${key}`) || "");
  return {
    base: (saved.base || legacy("base") || "https://api.openai.com/v1").replace(/\/+$/, ""),
    key: saved.key || legacy("key"),
    model: saved.model || legacy("model") || "gpt-4o-mini",
  };
}

export async function webSearch(query: string, limit = 10): Promise<SearchResult[]> {
  try {
    const results = await invoke<SearchResult[]>("web_search", {
      query,
      instance: searxInstance(),
      provider: searchProvider(),
      limit,
    });
    return Array.isArray(results) ? results : [];
  } catch (e) {
    throw new Error(`search failed: ${e}`);
  }
}

export function createTools(ctx: ToolContext): ToolDef[] {
  return [
    {
      name: "web_search",
      description: "Search the internet (Google by default, with DuckDuckGo/Bing/SearXNG fallbacks). Returns titles, urls, snippets.",
      parameters: { type: "object", properties: { query: { type: "string" }, limit: { type: "number" } }, required: ["query"] },
      enabled: true,
      run: async (a) => {
        const results = await webSearch(String(a.query), Number(a.limit) || 8);
        return JSON.stringify(results.slice(0, 8));
      },
    },
    {
      name: "cron_search",
      description: "Search the internet restricted to a recent time window (day/week/month/year).",
      parameters: { type: "object", properties: { query: { type: "string" }, period: { type: "string", enum: ["day", "week", "month", "year"] } }, required: ["query"] },
      enabled: true,
      run: async (a) => {
        const period = String(a.period || "week");
        const q = `${a.query} after:${period}`;
        const results = await webSearch(q, 8);
        return JSON.stringify(results.slice(0, 8).map((r) => ({ ...r, period })));
      },
    },
    {
      name: "scheduled_search",
      description: "Create a recurring scheduled search. Runs on a cron-like interval and stores results.",
      parameters: { type: "object", properties: { query: { type: "string" }, cron: { type: "string" } }, required: ["query"] },
      enabled: true,
      run: async (a) => {
        const s: Schedule = { id: crypto.randomUUID(), query: String(a.query), cron: String(a.cron || "0 9 * * *"), created: Date.now() };
        ctx.addSchedule(s);
        return `Scheduled search created: ${s.query} (${s.cron})`;
      },
    },
    {
      name: "node_map_search",
      description: "Search the Canvas node map by label, kind, or code content.",
      parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
      enabled: true,
      run: async (a) => {
        const q = String(a.query).toLowerCase();
        const g = ctx.graph();
        const hits = g.nodes.filter((n) => `${n.label} ${n.kind} ${n.value}`.toLowerCase().includes(q));
        return JSON.stringify(hits.map((n) => ({ id: n.id, label: n.label, kind: n.kind, value: n.value.slice(0, 200) })));
      },
    },
    {
      name: "notes_highlight_search",
      description: "Search saved notes and return matching snippets with highlights.",
      parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
      enabled: true,
      run: async (a) => {
        const hits = searchNotes(String(a.query));
        return JSON.stringify(hits.slice(0, 10).map((h) => ({ title: h.note.title, snippet: h.snippet, score: h.score })));
      },
    },
    {
      name: "notes_list",
      description: "List all saved notes with titles.",
      parameters: { type: "object", properties: {} },
      enabled: true,
      run: async () => JSON.stringify(listNotes().map((n) => ({ id: n.id, title: n.title, tags: n.tags }))),
    },
    {
      name: "canvas_run",
      description: "Execute the current Canvas workflow and return the final output.",
      parameters: { type: "object", properties: {} },
      enabled: true,
      run: async () => await ctx.runGraph(),
    },
    {
      name: "file_read",
      description: "Read a text file from disk by absolute path.",
      parameters: { type: "object", properties: { path: { type: "string" } }, required: ["path"] },
      enabled: true,
      run: async (a) => await invoke<string>("read_file", { path: String(a.path) }),
    },
    {
      name: "file_write",
      description: "Write text to a file at an absolute path.",
      parameters: { type: "object", properties: { path: { type: "string" }, content: { type: "string" } }, required: ["path", "content"] },
      enabled: true,
      run: async (a) => {
        await invoke("write_file", { path: String(a.path), content: String(a.content) });
        return `Wrote ${a.path}`;
      },
    },
    {
      name: "place_widget",
      description: "Create a draggable widget pane in the Topos window and fill it with current search results. Use this when the user asks to display something in a widget.",
      parameters: { type: "object", properties: { title: { type: "string" }, query: { type: "string" } }, required: ["query"] },
      enabled: true,
      run: async (a) => {
        const query = String(a.query || a.title || "").trim();
        if (!query) return "Error: query is required";
        const title = String(a.title || query).slice(0, 80);
        let body = "";
        try {
          const results = await webSearch(query, 6);
          body = results.map((r, i) => `${i + 1}. ${r.title}\n${r.url}\n${r.content}`).join("\n\n") || "No results.";
        } catch (e: any) {
          body = `Search failed: ${e?.message || e}`;
        }
        window.dispatchEvent(new CustomEvent("topos:place-widget", { detail: { title, query, body } }));
        return `Placed widget “${title}” on the board.`;
      },
    },
  ];
}

export function toolsForApi(tools: ToolDef[]) {
  return tools.filter((t) => t.enabled).map((t) => ({
    type: "function",
    function: { name: t.name, description: t.description, parameters: t.parameters },
  }));
}

export function runTool(tools: ToolDef[], name: string, args: Record<string, any>): Promise<string> {
  const tool = tools.find((t) => t.name === name);
  if (!tool) return Promise.resolve(`Error: unknown tool ${name}`);
  if (!tool.enabled) return Promise.resolve(`Error: tool ${name} is disabled`);
  try {
    return tool.run(args);
  } catch (e: any) {
    return Promise.resolve(`Error: ${e?.message || e}`);
  }
}

export function loadSchedules(): Schedule[] {
  return kvGet<Schedule[]>("schedules", []);
}

export function saveSchedules(s: Schedule[]): void {
  kvSet("schedules", s);
}
