import { describe, it, expect, beforeEach, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import {
  createTools, cronIsValid, cronMatches, isScheduleDue, lastCronOccurrence, llmConfig, loadSchedules, runTool, saveSchedules, searchProvider, searxInstance,
  setSearchProvider, toolsForApi, webSearch, type Schedule, type ToolContext,
} from "./tools";
import { saveNote } from "./storage";
import type { CanvasGraph, ToolDef } from "./types";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
const call = vi.mocked(invoke);

const graph: CanvasGraph = {
  nodes: [{ id: "n1", kind: "code", label: "Formatter", x: 0, y: 0, value: "return input;" }],
  edges: [],
};

function ctx(approveFileAccess?: ToolContext["approveFileAccess"]) {
  const added: any[] = [];
  return {
    graph: () => graph,
    runGraph: async () => "FINAL",
    addSchedule: (s: any) => added.push(s),
    ...(approveFileAccess ? { approveFileAccess } : {}),
    added,
  };
}

describe("default tools", () => {
  beforeEach(() => { localStorage.clear(); call.mockReset(); });

  it("exposes the tool set and hides a disabled tool", async () => {
    const tools = createTools(ctx());
    expect(tools.map((t) => t.name)).toEqual([
      "web_search", "cron_search", "scheduled_search", "node_map_search",
      "notes_highlight_search", "notes_list", "canvas_run", "file_read", "file_write", "place_widget",
    ]);
    expect(tools.every((t) => t.enabled)).toBe(true);
    expect(toolsForApi(tools).map((t) => t.function.name)).toEqual(tools.map((t) => t.name));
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

  it("migrates a legacy-only key into settings and purges the legacy key", () => {
    localStorage.setItem("topos.agent.key", "legacy-key");
    localStorage.setItem("topos.agent.model", "legacy-model");
    expect(llmConfig()).toMatchObject({ key: "legacy-key", model: "legacy-model" });
    expect(localStorage.getItem("topos.agent.key")).toBeNull();
    expect(JSON.parse(localStorage.getItem("topos.agent") as string)).toMatchObject({
      key: "legacy-key",
      model: "legacy-model",
    });
    // Later reads come from the migrated settings record.
    expect(llmConfig().key).toBe("legacy-key");
  });

  it("does not resurrect a legacy key when saved settings have an empty key", () => {
    localStorage.setItem(
      "topos.agent",
      JSON.stringify({ base: "https://example.test/v1", key: "", model: "m" }),
    );
    localStorage.setItem("topos.agent.key", "legacy-key");
    expect(llmConfig()).toEqual({ base: "https://example.test/v1", key: "", model: "m" });
  });

  it("prefers the saved key over a legacy key", () => {
    localStorage.setItem(
      "topos.agent",
      JSON.stringify({ base: "https://example.test/v1", key: "saved-key", model: "m" }),
    );
    localStorage.setItem("topos.agent.key", "legacy-key");
    expect(llmConfig()).toEqual({ base: "https://example.test/v1", key: "saved-key", model: "m" });
  });

  it("treats a saved record with no key field as no key (fail closed)", () => {
    localStorage.setItem(
      "topos.agent",
      JSON.stringify({ base: "https://example.test/v1", model: "m" }),
    );
    localStorage.setItem("topos.agent.key", "legacy-key");
    expect(llmConfig()).toEqual({ base: "https://example.test/v1", key: "", model: "m" });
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

  it("scheduled search records a schedule with a default cron", async () => {
    const c = ctx();
    const res = await runTool(createTools(c), "scheduled_search", { query: "daily news" });
    expect(res).toContain("Scheduled search created: daily news (0 9 * * *)");
    expect(c.added).toHaveLength(1);
    expect(c.added[0].cron).toBe("0 9 * * *");
  });

  it("scheduled search rejects an invalid cron without storing it", async () => {
    const c = ctx();
    const tools = createTools(c);
    const outOfRange = await runTool(tools, "scheduled_search", { query: "daily news", cron: "61 * * * *" });
    expect(outOfRange).toContain("Error: invalid cron");
    expect(outOfRange).toContain("61 * * * *");
    expect(c.added).toEqual([]);
    const wrongFieldCount = await runTool(tools, "scheduled_search", { query: "daily news", cron: "0 9 * *" });
    expect(wrongFieldCount).toContain("Error: invalid cron");
    expect(wrongFieldCount).toContain("0 9 * *");
    expect(c.added).toEqual([]);
  });

  it("canvas_run delegates to the injected runner", async () => {
    expect(await runTool(createTools(ctx()), "canvas_run", {})).toBe("FINAL");
  });

  it("rejects an unknown tool and a widget with no query", async () => {
    const tools = createTools(ctx());
    expect(await runTool(tools, "nope", {})).toBe("Error: unknown tool nope");
    expect(await runTool(tools, "place_widget", { query: "  " })).toBe("Error: query is required");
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

  it("returns async tool rejection messages rather than rejecting", async () => {
    const rejecting: ToolDef = { name: "boom", description: "", parameters: {}, enabled: true, run: async () => { throw new Error("async bad args"); } };
    expect(await runTool([rejecting], "boom", {})).toBe("Error: async bad args");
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

  it("reads and writes files through the native bridge when approved", async () => {
    call.mockResolvedValueOnce("file body").mockResolvedValueOnce(undefined);
    const tools = createTools(ctx(() => true));
    expect(await runTool(tools, "file_read", { path: "/tmp/a.txt" })).toBe("file body");
    expect(call).toHaveBeenCalledWith("read_file", { path: "/tmp/a.txt" });
    expect(await runTool(tools, "file_write", { path: "/tmp/a.txt", content: "x" })).toBe("Wrote /tmp/a.txt");
    expect(call).toHaveBeenCalledWith("write_file", { path: "/tmp/a.txt", content: "x" });
  });

  it("passes through when the approval callback resolves true", async () => {
    call.mockResolvedValueOnce(undefined);
    const approve = vi.fn(async () => true);
    const tools = createTools(ctx(approve));
    expect(await runTool(tools, "file_write", { path: "/tmp/a.txt", content: "x" })).toBe("Wrote /tmp/a.txt");
    expect(approve).toHaveBeenCalledWith("file_write", { path: "/tmp/a.txt", content: "x" });
    expect(call).toHaveBeenCalledWith("write_file", { path: "/tmp/a.txt", content: "x" });
  });

  it("denies file access by default without an approval callback", async () => {
    const tools = createTools(ctx());
    expect(await runTool(tools, "file_read", { path: "/tmp/a.txt" })).toBe("Error: file_read denied: file access approval required");
    expect(await runTool(tools, "file_write", { path: "/tmp/a.txt", content: "x" })).toBe("Error: file_write denied: file access approval required");
    expect(call).not.toHaveBeenCalled();
  });

  it("denies file access when the approval callback returns false", async () => {
    const approve = vi.fn(() => false);
    const tools = createTools(ctx(approve));
    expect(await runTool(tools, "file_read", { path: "/tmp/a.txt" })).toBe("Error: file_read denied: file access approval required");
    expect(await runTool(tools, "file_write", { path: "/tmp/a.txt", content: "x" })).toBe("Error: file_write denied: file access approval required");
    expect(approve).toHaveBeenCalledWith("file_read", { path: "/tmp/a.txt" });
    expect(approve).toHaveBeenCalledWith("file_write", { path: "/tmp/a.txt", content: "x" });
    expect(call).not.toHaveBeenCalled();
  });

  it("denies file access when the approval callback rejects", async () => {
    const tools = createTools(ctx(async () => { throw new Error("prompt unavailable"); }));
    expect(await runTool(tools, "file_read", { path: "/tmp/a.txt" })).toBe("Error: file_read denied: file access approval required");
    expect(call).not.toHaveBeenCalled();
  });

  it("persists schedules", () => {
    expect(loadSchedules()).toEqual([]);
    const s = { id: "s1", query: "q", cron: "0 9 * * *", created: 1 };
    saveSchedules([s]);
    expect(loadSchedules()).toEqual([s]);
  });

  it("persists schedule lastRun and lastResult", () => {
    const s: Schedule = { id: "s2", query: "q", cron: "30 9 * * *", created: 1, lastRun: 123, lastResult: "1. Example" };
    saveSchedules([s]);
    expect(loadSchedules()).toEqual([s]);
  });
});

describe("cronMatches and isScheduleDue", () => {
  // Local-time constructors + local getters keep these deterministic in any timezone.
  // 2026-01-05 is a Monday; 2026-01-04 is a Sunday.
  const monday0930 = new Date(2026, 0, 5, 9, 30, 45);

  it("matches wildcard and exact fields", () => {
    expect(cronMatches("* * * * *", monday0930)).toBe(true);
    expect(cronMatches("30 9 * * *", monday0930)).toBe(true);
    expect(cronMatches("31 9 * * *", monday0930)).toBe(false);
    expect(cronMatches("30 10 * * *", monday0930)).toBe(false);
    expect(cronMatches("30 9 5 1 *", monday0930)).toBe(true);
    expect(cronMatches("30 9 6 * *", monday0930)).toBe(false);
    expect(cronMatches("30 9 * 2 *", monday0930)).toBe(false);
  });

  it("matches */n steps", () => {
    expect(cronMatches("*/15 * * * *", new Date(2026, 0, 5, 9, 0, 0))).toBe(true);
    expect(cronMatches("*/15 * * * *", new Date(2026, 0, 5, 9, 15, 0))).toBe(true);
    expect(cronMatches("*/15 * * * *", new Date(2026, 0, 5, 9, 30, 0))).toBe(true);
    expect(cronMatches("*/15 * * * *", new Date(2026, 0, 5, 9, 45, 0))).toBe(true);
    expect(cronMatches("*/15 * * * *", new Date(2026, 0, 5, 9, 7, 0))).toBe(false);
  });

  it("matches ranges, including range steps", () => {
    expect(cronMatches("0 9-17 * * *", new Date(2026, 0, 5, 9, 0, 0))).toBe(true);
    expect(cronMatches("0 9-17 * * *", new Date(2026, 0, 5, 17, 0, 0))).toBe(true);
    expect(cronMatches("0 9-17 * * *", new Date(2026, 0, 5, 8, 0, 0))).toBe(false);
    expect(cronMatches("0 9-17 * * *", new Date(2026, 0, 5, 18, 0, 0))).toBe(false);
    expect(cronMatches("0 9-17/2 * * *", new Date(2026, 0, 5, 11, 0, 0))).toBe(true);
    expect(cronMatches("0 9-17/2 * * *", new Date(2026, 0, 5, 10, 0, 0))).toBe(false);
  });

  it("matches comma lists", () => {
    expect(cronMatches("0,30 9 * * *", monday0930)).toBe(true);
    expect(cronMatches("0,30 9 * * *", new Date(2026, 0, 5, 9, 15, 0))).toBe(false);
    expect(cronMatches("30 9,17 * * *", monday0930)).toBe(true);
    expect(cronMatches("30 9,17 * * *", new Date(2026, 0, 5, 17, 30, 0))).toBe(true);
    expect(cronMatches("30 9,17 * * *", new Date(2026, 0, 5, 10, 30, 0))).toBe(false);
  });

  it("matches day of week (0=Sunday)", () => {
    expect(cronMatches("30 9 * * 1", monday0930)).toBe(true);
    expect(cronMatches("30 9 * * 1", new Date(2026, 0, 6, 9, 30, 0))).toBe(false);
    expect(cronMatches("30 9 * * 0", new Date(2026, 0, 4, 9, 30, 0))).toBe(true);
    expect(cronMatches("30 9 * * 7", new Date(2026, 0, 4, 9, 30, 0))).toBe(true);
  });

  it("rejects invalid cron expressions", () => {
    const invalid = [
      "",
      "0 9 * *",
      "0 9 * * * *",
      "61 * * * *",
      "0 24 * * *",
      "0 9 0 * *",
      "0 9 32 * *",
      "0 9 * 0 *",
      "0 9 * 13 *",
      "0 9 * * 8",
      "*/0 * * * *",
      "5-1 * * * *",
      "a * * * *",
      "0 9 * JAN *",
      "0 9 * * MON",
      "0 9 * * 1-",
      ",0 9 * * *",
      "0,,30 9 * * *",
      "5/15 * * * *",
      "@daily",
    ];
    for (const cron of invalid) {
      expect(cronMatches(cron, monday0930), cron).toBe(false);
    }
  });

  const schedule = (extra: Partial<Schedule> = {}): Schedule => ({
    id: "s1", query: "news", cron: "30 9 * * *", created: 0, ...extra,
  });

  it("isScheduleDue: never-run matching schedule is due", () => {
    expect(isScheduleDue(schedule(), monday0930)).toBe(true);
  });

  it("isScheduleDue: already ran this minute is not due", () => {
    expect(isScheduleDue(schedule({ lastRun: new Date(2026, 0, 5, 9, 30, 10).getTime() }), monday0930)).toBe(false);
    expect(isScheduleDue(schedule({ lastRun: new Date(2026, 0, 5, 9, 30, 0).getTime() }), monday0930)).toBe(false);
  });

  it("isScheduleDue: ran in an earlier minute and cron matches now is due", () => {
    expect(isScheduleDue(schedule({ lastRun: new Date(2026, 0, 5, 9, 29, 59).getTime() }), monday0930)).toBe(true);
  });

  it("isScheduleDue: non-matching cron now still catches up its most recent occurrence", () => {
    // 09:31 today is in the future at 09:30:45, so the most recent
    // occurrence is yesterday 09:31 — a never-run schedule catches up once.
    expect(isScheduleDue(schedule({ cron: "31 9 * * *" }), monday0930)).toBe(true);
    // No occurrence within the 8-day lookback (last 25 Dec 09:00 is 11 days back).
    expect(isScheduleDue(schedule({ cron: "0 9 25 12 *" }), monday0930)).toBe(false);
    expect(isScheduleDue(schedule({ cron: "not-a-cron" }), monday0930)).toBe(false);
  });

  it("isScheduleDue: catch-up fires once for a missed occurrence, then not again", () => {
    // Daily 09:30, last run 2 days ago: today's occurrence was missed
    // (e.g. app closed) and is caught up exactly once.
    const missed = schedule({ lastRun: new Date(2026, 0, 3, 9, 30, 0).getTime() });
    expect(isScheduleDue(missed, monday0930)).toBe(true);
    // After that catch-up run, lastRun is this minute: not due again.
    expect(isScheduleDue({ ...missed, lastRun: monday0930.getTime() }, monday0930)).toBe(false);
  });

  it("isScheduleDue: lastRun after the most recent occurrence is not due", () => {
    const afterOccurrence = schedule({ lastRun: new Date(2026, 0, 5, 9, 31, 0).getTime() });
    expect(isScheduleDue(afterOccurrence, new Date(2026, 0, 5, 10, 0, 0))).toBe(false);
  });
});

describe("cronIsValid and lastCronOccurrence", () => {
  // Local-time constructors + local getters keep these deterministic in any timezone.
  // 2026-01-05 is a Monday; 2026-01-04 is a Sunday; 2026-01-07 is a Wednesday.
  const monday0930 = new Date(2026, 0, 5, 9, 30, 45);

  it("cronIsValid accepts well-formed expressions", () => {
    for (const cron of [
      "* * * * *",
      "0 9 * * *",
      "*/15 * * * *",
      "0 9-17 * * *",
      "0 9-17/2 * * *",
      "0,30 9,17 * * *",
      "30 9 * * 0",
      "30 9 * * 7",
      "0 0 29 2 *",
      "  0   9 * * *  ",
    ]) {
      expect(cronIsValid(cron), cron).toBe(true);
    }
  });

  it("cronIsValid rejects malformed or out-of-range expressions", () => {
    for (const cron of [
      "",
      "0 9 * *",
      "0 9 * * * *",
      "61 * * * *",
      "0 24 * * *",
      "0 9 0 * *",
      "0 9 32 * *",
      "0 9 * 0 *",
      "0 9 * 13 *",
      "0 9 * * 8",
      "*/0 * * * *",
      "5-1 * * * *",
      "a * * * *",
      "0 9 * JAN *",
      "0 9 * * MON",
      "0 9 * * 1-",
      ",0 9 * * *",
      "0,,30 9 * * *",
      "5/15 * * * *",
      "@daily",
    ]) {
      expect(cronIsValid(cron), cron).toBe(false);
    }
    expect(cronIsValid(undefined as unknown as string)).toBe(false);
  });

  it("lastCronOccurrence finds today's occurrence at or before now", () => {
    expect(lastCronOccurrence("30 9 * * *", monday0930)?.getTime()).toBe(new Date(2026, 0, 5, 9, 30, 0).getTime());
    expect(lastCronOccurrence("30 9 * * *", new Date(2026, 0, 5, 9, 30, 0))?.getTime()).toBe(new Date(2026, 0, 5, 9, 30, 0).getTime());
  });

  it("lastCronOccurrence falls back to yesterday's occurrence", () => {
    expect(lastCronOccurrence("30 9 * * *", new Date(2026, 0, 5, 9, 29, 59))?.getTime()).toBe(new Date(2026, 0, 4, 9, 30, 0).getTime());
  });

  it("lastCronOccurrence finds the most recent weekly occurrence", () => {
    // Wed 2026-01-07 10:00 -> Monday 2026-01-05 09:30.
    expect(lastCronOccurrence("30 9 * * 1", new Date(2026, 0, 7, 10, 0, 0))?.getTime()).toBe(new Date(2026, 0, 5, 9, 30, 0).getTime());
  });

  it("lastCronOccurrence returns null for invalid cron and beyond the 8-day bound", () => {
    expect(lastCronOccurrence("not-a-cron", monday0930)).toBeNull();
    expect(lastCronOccurrence("61 * * * *", monday0930)).toBeNull();
    expect(lastCronOccurrence("30 9 * * *", new Date(Number.NaN))).toBeNull();
    // Last 25 Dec 09:00 is 11 days before Mon 2026-01-05 09:30: outside the bound.
    expect(lastCronOccurrence("0 9 25 12 *", monday0930)).toBeNull();
  });
});
