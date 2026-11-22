import { describe, it, expect, beforeEach } from "vitest";
import { createTools, runTool, toolsForApi } from "./tools";
import { saveNote } from "./storage";
import type { CanvasGraph } from "./types";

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
  beforeEach(() => localStorage.clear());

  it("exposes the tool set and hides a disabled tool", async () => {
    const tools = createTools(ctx());
    expect(tools.map((t) => t.name)).toEqual([
      "web_search", "cron_search", "scheduled_search", "node_map_search",
      "notes_highlight_search", "notes_list", "canvas_run", "file_read", "file_write", "place_widget",
    ]);
    expect(tools.every((t) => t.enabled)).toBe(true);
    expect(toolsForApi(tools).map((t) => t.function.name)).toEqual(tools.map((t) => t.name));
    tools[0].enabled = false;
    expect(toolsForApi(tools).some((t) => t.function.name === "web_search")).toBe(false);
    expect(await runTool(tools, "web_search", { query: "x" })).toContain("disabled");
  });

  it("node map search returns the matching node and nothing else", async () => {
    const tools = createTools(ctx());
    const hit = JSON.parse(await runTool(tools, "node_map_search", { query: "Formatter" }));
    expect(hit).toEqual([{ id: "n1", label: "Formatter", kind: "code", value: "return input;" }]);
    expect(JSON.parse(await runTool(tools, "node_map_search", { query: "missing" }))).toEqual([]);
  });

  it("notes highlight search returns the snippet and skips misses", async () => {
    saveNote({ id: "n", title: "Meeting", body: "discuss Topos roadmap", tags: [] });
    saveNote({ id: "o", title: "Lunch", body: "sandwiches", tags: [] });
    const tools = createTools(ctx());
    const hits = JSON.parse(await runTool(tools, "notes_highlight_search", { query: "Topos" }));
    expect(hits).toEqual([expect.objectContaining({ title: "Meeting", snippet: expect.stringContaining("Topos") })]);
    expect(hits.some((h: { title: string }) => h.title === "Lunch")).toBe(false);
  });

  it("scheduled search stores the query and cron", async () => {
    const c = ctx();
    const tools = createTools(c);
    const res = await runTool(tools, "scheduled_search", { query: "daily news", cron: "0 9 * * *" });
    expect(res).toBe("Scheduled search created: daily news (0 9 * * *)");
    expect(c.added).toEqual([expect.objectContaining({ query: "daily news", cron: "0 9 * * *" })]);
  });

  it("rejects an unknown tool and a widget with no query", async () => {
    const tools = createTools(ctx());
    expect(await runTool(tools, "nope", {})).toBe("Error: unknown tool nope");
    expect(await runTool(tools, "place_widget", { query: "  " })).toBe("Error: query is required");
  });
});
