import { describe, it, expect, beforeEach, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import {
  createTools, llmConfig, loadSchedules, runTool, saveSchedules, searchProvider, searxInstance,
  setSearchProvider, toolsForApi, webSearch,
} from "./tools";
import { saveNote } from "./storage";
import type { CanvasGraph, ToolDef } from "./types";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
const call = vi.mocked(invoke);

const graph: CanvasGraph = {
  nodes: [{ id: "n1", kind: "code", label: "Formatter", x: 0, y: 0, value: "return input;" }],
  edges: [],
};

function ctx() {
  const added: any[] = [];
  return {
    graph: () => graph,
    runGraph: async () => "FINAL",
    addSchedule: (s: any) => added.push(s),
    added,
  };
}

describe("default tools", () => {
  beforeEach(() => { localStorage.clear(); call.mockReset(); });

  it("exposes the expected tool set, all enabled", () => {
    const tools = createTools(ctx());
    const names = tools.map((t) => t.name);
    for (const n of ["web_search", "cron_search", "scheduled_search", "node_map_search", "notes_highlight_search", "notes_list", "canvas_run", "file_read", "file_write"]) {
      expect(names).toContain(n);
    }
    expect(tools.every((t) => t.enabled)).toBe(true);
    expect(toolsForApi(tools).length).toBe(tools.length);
    expect(toolsForApi(tools)[0]).toEqual({ type: "function", function: expect.objectContaining({ name: "web_search", parameters: expect.any(Object) }) });
  });

  it("reads LLM settings from the Agent surface with legacy key fallbacks", () => {
    expect(llmConfig()).toEqual({ base: "https://api.openai.com/v1", key: "", model: "gpt-4o-mini" });
    localStorage.setItem("topos.agent", JSON.stringify({ base: "https://example.test/v1/", key: "k", model: "m" }));
    expect(llmConfig()).toEqual({ base: "https://example.test/v1", key: "k", model: "m" });
    localStorage.removeItem("topos.agent");
    localStorage.setItem("topos.agent.key", "legacy");
    localStorage.setItem("topos.agent.model", "legacy-model");
    expect(llmConfig()).toMatchObject({ key: "legacy", model: "legacy-model" });
  });

  it("node map search finds canvas nodes and truncates values", async () => {
    const tools = createTools(ctx());
    const res = await runTool(tools, "node_map_search", { query: "Formatter" });
    expect(res).toContain("Formatter");
    expect(JSON.parse(res)[0].value).toBe("return input;");
  });

  it("notes highlight search finds saved notes", async () => {
    saveNote({ id: "n", title: "Meeting", body: "discuss Topos roadmap", tags: [] });
    const tools = createTools(ctx());
    const res = await runTool(tools, "notes_highlight_search", { query: "Topos" });
    expect(res).toContain("Meeting");
    expect(await runTool(tools, "notes_list", {})).toContain("Meeting");
  });

  it("scheduled search records a schedule with a default cron", async () => {
    const c = ctx();
    const res = await runTool(createTools(c), "scheduled_search", { query: "daily news" });
    expect(res).toContain("Scheduled search created: daily news (0 9 * * *)");
    expect(c.added).toHaveLength(1);
    expect(c.added[0].cron).toBe("0 9 * * *");
  });

  it("canvas_run delegates to the injected runner", async () => {
    expect(await runTool(createTools(ctx()), "canvas_run", {})).toBe("FINAL");
  });

  it("unknown tools return an error string", async () => {
    const res = await runTool(createTools(ctx()), "nope", {});
    expect(res).toContain("unknown tool");
  });

  it("does not expose disabled tools and reports disabled invocations", async () => {
    const disabled: ToolDef = { ...createTools(ctx())[0], enabled: false };
    expect(toolsForApi([disabled])).toEqual([]);
    expect(await runTool([disabled], "web_search", { query: "x" })).toContain("is disabled");
  });

  it("returns synchronous tool throw messages rather than rejecting", async () => {
    const throwing: ToolDef = { name: "boom", description: "", parameters: {}, enabled: true, run: () => { throw new Error("bad args"); } } as ToolDef;
    expect(await runTool([throwing], "boom", {})).toBe("Error: bad args");
  });
});

describe("search provider settings and IPC", () => {
  beforeEach(() => { localStorage.clear(); call.mockReset(); });

  it("defaults to Google and remembers a valid provider", () => {
    expect(searchProvider()).toBe("google");
    expect(searxInstance()).toBe("https://searx.be");
    setSearchProvider("searxng");
    expect(searchProvider()).toBe("searxng");
    localStorage.setItem("topos.search.provider", JSON.stringify("invalid"));
    expect(searchProvider()).toBe("google");
  });

  it("passes query, provider, instance and limit to the Rust command", async () => {
    call.mockResolvedValueOnce([]);
    await webSearch("hello", 5);
    expect(call).toHaveBeenCalledWith("web_search", {
      query: "hello", instance: "https://searx.be", provider: "google", limit: 5,
    });
  });

  it("wraps Rust failures with a stable message", async () => {
    call.mockRejectedValueOnce("offline");
    await expect(webSearch("hello")).rejects.toThrow("search failed: offline");
  });

  it("reads and writes files through the native bridge", async () => {
    call.mockResolvedValueOnce("file body").mockResolvedValueOnce(undefined);
    const tools = createTools(ctx());
    expect(await runTool(tools, "file_read", { path: "/tmp/a.txt" })).toBe("file body");
    expect(call).toHaveBeenCalledWith("read_file", { path: "/tmp/a.txt" });
    expect(await runTool(tools, "file_write", { path: "/tmp/a.txt", content: "x" })).toBe("Wrote /tmp/a.txt");
    expect(call).toHaveBeenCalledWith("write_file", { path: "/tmp/a.txt", content: "x" });
  });

  it("persists schedules", () => {
    expect(loadSchedules()).toEqual([]);
    const s = { id: "s1", query: "q", cron: "0 9 * * *", created: 1 };
    saveSchedules([s]);
    expect(loadSchedules()).toEqual([s]);
  });
});
