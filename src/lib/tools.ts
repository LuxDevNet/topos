import { invoke } from "@tauri-apps/api/core";
import type { CanvasGraph, SearchResult, ToolDef } from "./types";
import { kvGet, kvSet, listNotes, searchNotes } from "./storage";

export interface ToolContext {
  graph: () => CanvasGraph;
  runGraph: () => Promise<string>;
  addSchedule: (s: Schedule) => void;
  approveFileAccess?: (
    tool: "file_read" | "file_write",
    args: Record<string, any>,
  ) => boolean | Promise<boolean>;
}

export interface Schedule {
  id: string;
  query: string;
  cron: string;
  created: number;
  lastRun?: number;
  lastResult?: string;
}

// Cron limits: exactly 5 fields (minute hour day-of-month month day-of-week),
// evaluated in local time against the supplied Date (day-of-week 0 or 7=Sunday).
// Each field supports `*`, single values, comma lists, `a-b` ranges, `*/n`
// steps, and `a-b/n` range steps. Names (JAN/MON), `@daily`-style aliases,
// seconds/years, and `5/15` single-value steps are invalid.
// Day-of-month and day-of-week both must match (AND, not Vixie-cron OR).
const CRON_BOUNDS: ReadonlyArray<readonly [number, number]> = [
  [0, 59],
  [0, 23],
  [1, 31],
  [1, 12],
  [0, 7],
];

function parseCronField(field: string, min: number, max: number): Array<{ lo: number; hi: number; step: number }> | null {
  const ranges: Array<{ lo: number; hi: number; step: number }> = [];
  for (const part of field.split(",")) {
    if (!part) return null;
    const slash = part.split("/");
    if (slash.length > 2) return null;
    let step = 1;
    if (slash.length === 2) {
      if (!/^\d+$/.test(slash[1])) return null;
      step = Number(slash[1]);
      if (!Number.isInteger(step) || step < 1) return null;
    }
    const base = slash[0];
    let lo: number;
    let hi: number;
    if (base === "*") {
      lo = min;
      hi = max;
    } else if (/^\d+$/.test(base)) {
      // Steps are supported only on `*` or ranges, not single values.
      if (slash.length === 2) return null;
      lo = Number(base);
      hi = lo;
    } else {
      const m = /^(\d+)-(\d+)$/.exec(base);
      if (!m) return null;
      lo = Number(m[1]);
      hi = Number(m[2]);
    }
    if (lo < min || hi > max || lo > hi) return null;
    ranges.push({ lo, hi, step });
  }
  return ranges;
}

function cronFieldMatches(field: string, value: number, min: number, max: number, dowAlias = false): boolean {
  const ranges = parseCronField(field, min, max);
  if (!ranges) return false;
  return ranges.some(({ lo, hi, step }) => {
    for (let v = lo; v <= hi; v += step) {
      if ((dowAlias ? v % 7 : v) === value) return true;
    }
    return false;
  });
}

export function cronMatches(cron: string, date: Date): boolean {
  if (typeof cron !== "string" || !date || Number.isNaN(date.getTime())) return false;
  const fields = cron.trim().split(/\s+/).filter(Boolean);
  if (fields.length !== 5) return false;
  const values = [date.getMinutes(), date.getHours(), date.getDate(), date.getMonth() + 1, date.getDay()];
  return fields.every((field, i) => cronFieldMatches(field, values[i], CRON_BOUNDS[i][0], CRON_BOUNDS[i][1], i === 4));
}

export function cronIsValid(cron: string): boolean {
  if (typeof cron !== "string") return false;
  const fields = cron.trim().split(/\s+/).filter(Boolean);
  if (fields.length !== 5) return false;
  return fields.every((field, i) => parseCronField(field, CRON_BOUNDS[i][0], CRON_BOUNDS[i][1]) !== null);
}

function floorToMinute(ts: number): number {
  return Math.floor(ts / 60000) * 60000;
}

// Most recent minute-aligned match at or before `now`, scanning backwards
// minute-by-minute up to 8 days. Invalid cron (or a schedule rarer than
// the 8-day catch-up bound) yields null.
export function lastCronOccurrence(cron: string, now: Date): Date | null {
  if (!cronIsValid(cron) || !now || Number.isNaN(now.getTime())) return null;
  const start = floorToMinute(now.getTime());
  const earliest = start - 8 * 24 * 60 * 60 * 1000;
  for (let t = start; t >= earliest; t -= 60000) {
    const d = new Date(t);
    if (cronMatches(cron, d)) return d;
  }
  return null;
}

// Catch-up-once semantics: due iff the most recent occurrence (within the
// 8-day lookback above) is after the last run. A closed app therefore
// fires once for its most recent missed occurrence, then not again until
// the next occurrence passes.
export function isScheduleDue(s: Schedule, now: Date): boolean {
  const occurrence = lastCronOccurrence(s.cron, now);
  if (occurrence == null) return false;
  if (s.lastRun == null) return true;
  return floorToMinute(s.lastRun) < occurrence.getTime();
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

/**
 * Read the Agent surface's model settings.
 *
 * Revocation semantics (P2-9): a saved `topos.agent` record is
 * authoritative for `key`, including "" ("no key" after clearing
 * the key in settings). Legacy `topos.agent.key` must never
 * resurrect a cleared key, so legacy fallback applies only when
 * NO saved record exists at all (first-run migration): a
 * non-empty legacy key is then copied into settings and the
 * legacy key is deleted (`storage.ts` has no kv-remove helper,
 * so `localStorage.removeItem` is used directly). The migrated
 * record also carries the effective legacy/default base and
 * model so later reads (record now exists) return the same values.
 * Edge case: a saved record with NO `key` field (or a non-string
 * one) is treated as "no key" — fail closed rather than falling
 * back to a legacy secret that may already have been revoked.
 * Base/model follow the same record-exists rule once a record
 * exists (missing/empty values use defaults, not legacy).
 */
export function llmConfig(): LlmConfig {
  const legacy = (key: string) => (typeof localStorage === "undefined" ? "" : localStorage.getItem(`topos.agent.${key}`) || "");
  const hasSaved = typeof localStorage !== "undefined" && localStorage.getItem("topos.agent") !== null;
  const parsed = kvGet<{ base?: string; key?: string; model?: string }>("agent", {});
  const saved = parsed && typeof parsed === "object" ? parsed : {};
  const defaultBase = "https://api.openai.com/v1";
  if (!hasSaved) {
    const migrated: LlmConfig = {
      base: (legacy("base") || defaultBase).replace(/\/+$/, ""),
      key: legacy("key"),
      model: legacy("model") || "gpt-4o-mini",
    };
    if (migrated.key) {
      try {
        kvSet("agent", migrated);
        localStorage.removeItem("topos.agent.key");
      } catch {
        // Persistence is best-effort on this read path: still return
        // the migrated values for this call.
      }
    }
    return migrated;
  }
  return {
    base: ((typeof saved.base === "string" && saved.base) || defaultBase).replace(/\/+$/, ""),
    key: typeof saved.key === "string" ? saved.key : "",
    model: (typeof saved.model === "string" && saved.model) || "gpt-4o-mini",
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
  // Fail closed: file access runs only when an approval callback returns true.
  // An absent, denying, throwing, or rejecting callback means no access.
  const fileAccessApproved = async (
    tool: "file_read" | "file_write",
    args: Record<string, any>,
  ): Promise<boolean> => {
    if (!ctx.approveFileAccess) return false;
    try {
      return (await ctx.approveFileAccess(tool, args)) === true;
    } catch {
      return false;
    }
  };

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
        const cron = String(a.cron || "0 9 * * *");
        if (!cronIsValid(cron)) {
          return `Error: invalid cron "${cron}": expected exactly 5 fields (minute hour day-of-month month day-of-week), each *, a value, a comma list, a range, or a step, with values in range — e.g. "0 9 * * *"`;
        }
        const s: Schedule = { id: crypto.randomUUID(), query: String(a.query), cron, created: Date.now() };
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
      run: async (a) => {
        if (!(await fileAccessApproved("file_read", a))) {
          return "Error: file_read denied: file access approval required";
        }
        return await invoke<string>("read_file", { path: String(a.path) });
      },
    },
    {
      name: "file_write",
      description: "Write text to a file at an absolute path.",
      parameters: { type: "object", properties: { path: { type: "string" }, content: { type: "string" } }, required: ["path", "content"] },
      enabled: true,
      run: async (a) => {
        if (!(await fileAccessApproved("file_write", a))) {
          return "Error: file_write denied: file access approval required";
        }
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
    return tool.run(args).catch((e: any) => `Error: ${e?.message || e}`);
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
