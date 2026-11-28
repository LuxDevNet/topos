import { describe, expect, it, vi } from "vitest";
import { describePluginAction, executePluginAction, type PluginActionDeps } from "./pluginActions";
import { parsePluginAction } from "./menu";

function deps(over: Partial<PluginActionDeps> = {}): PluginActionDeps {
  return {
    command: vi.fn(),
    openUrl: vi.fn(),
    search: vi.fn(),
    openSurface: vi.fn(),
    copy: vi.fn(),
    note: vi.fn(),
    script: vi.fn(() => "ran"),
    selection: "selected text",
    url: null,
    ...over,
  };
}

describe("plugin action execution", () => {
  it("parses declared actions and infers obvious types", () => {
    expect(parsePluginAction({ type: "url", value: "https://example.com" })).toEqual({ type: "url", value: "https://example.com" });
    expect(parsePluginAction("https://example.com")).toEqual({ type: "url", value: "https://example.com" });
    expect(parsePluginAction("topos://notes")).toEqual({ type: "surface", value: "topos://notes" });
    expect(parsePluginAction({ id: "go" }, "fallback")).toEqual({ type: "command", value: "go" });
    expect(parsePluginAction(null, "fallback")).toEqual({ type: "command", value: "fallback" });
  });

  it("executes each declared action type", async () => {
    const d = deps();
    expect(await executePluginAction({ type: "command", value: "nav.reload" }, d)).toContain("nav.reload");
    expect(d.command).toHaveBeenCalledWith("nav.reload");
    await executePluginAction({ type: "url", value: "https://example.com" }, d);
    expect(d.openUrl).toHaveBeenCalledWith("https://example.com");
    await executePluginAction({ type: "search", value: "paris" }, d);
    expect(d.search).toHaveBeenCalledWith("paris");
    await executePluginAction({ type: "surface", value: "workspace.notes" }, d);
    expect(d.openSurface).toHaveBeenCalledWith("workspace.notes");
    await executePluginAction({ type: "copy", value: "{{selection}}" }, d);
    expect(d.copy).toHaveBeenCalledWith("selected text");
    await executePluginAction({ type: "note", value: "" }, d);
    expect(d.note).toHaveBeenCalledWith("selected text");
    expect(await executePluginAction({ type: "script", value: "return 1" }, d)).toBe("ran");
    expect(describePluginAction({ type: "url", value: "https://x.test" })).toContain("https://x.test");
  });

  it("reports invalid actions instead of silently doing nothing", async () => {
    const d = deps({ script: undefined });
    await expect(executePluginAction({ type: "script", value: "x" }, d)).rejects.toThrow("not available");
    await expect(executePluginAction({ type: "url", value: "" }, d)).rejects.toThrow("http url");
    await expect(executePluginAction({ type: "command", value: "" }, d)).rejects.toThrow("command id");
  });
});
