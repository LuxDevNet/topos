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

  it("exposes the expected tool set, all enabled", () => {
    const tools = createTools(ctx());
    const names = tools.map((t) => t.name);
    for (const n of ["web_search", "cron_search", "scheduled_search", "node_map_search", "notes_highlight_search", "canvas_run", "file_read", "file_write"]) {
      expect(names).toContain(n);
    }
    expect(tools.every((t) => t.enabled)).toBe(true);
    expect(toolsForApi(tools).length).toBe(tools.length);
  });

  it("node map search finds canvas nodes", async () => {
    const tools = createTools(ctx());
    const res = await runTool(tools, "node_map_search", { query: "Formatter" });
    expect(res).toContain("Formatter");
  });

  it("notes highlight search finds saved notes", async () => {
    saveNote({ id: "n", title: "Meeting", body: "discuss Topos roadmap", tags: [] });
    const tools = createTools(ctx());
    const res = await runTool(tools, "notes_highlight_search", { query: "Topos" });
    expect(res).toContain("Meeting");
  });

  it("scheduled search records a schedule", async () => {
    const c = ctx();
    const tools = createTools(c);
    const res = await runTool(tools, "scheduled_search", { query: "daily news", cron: "0 9 * * *" });
    expect(res).toContain("Scheduled");
    expect(c.added).toHaveLength(1);
  });

  it("unknown tools return an error string", async () => {
    const res = await runTool(createTools(ctx()), "nope", {});
    expect(res).toContain("unknown tool");
  });
});
