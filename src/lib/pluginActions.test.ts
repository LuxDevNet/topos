import { describe, expect, it, vi } from "vitest";
import { describePluginAction, describePluginActionDetailed, executePluginAction, type PluginActionDeps } from "./pluginActions";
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
    confirmScript: vi.fn(() => true),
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

  it("denies a script without confirmScript and never runs it", async () => {
    const d = deps({ confirmScript: undefined });
    await expect(executePluginAction({ type: "script", value: "return 1" }, d)).rejects.toThrow(/confirmation/);
    expect(d.script).not.toHaveBeenCalled();
  });

  it("denies a script when confirmScript returns false", async () => {
    const confirmScript = vi.fn(() => false);
    const d = deps({ confirmScript });
    await expect(executePluginAction({ type: "script", value: "return 1" }, d)).rejects.toThrow(/confirmation/);
    expect(confirmScript).toHaveBeenCalledWith("return 1");
    expect(d.script).not.toHaveBeenCalled();

    const asyncConfirm = vi.fn(async () => false);
    const d2 = deps({ confirmScript: asyncConfirm });
    await expect(executePluginAction({ type: "script", value: "return 1" }, d2)).rejects.toThrow(/confirmation/);
    expect(d2.script).not.toHaveBeenCalled();
  });

  it("runs a script only after confirmScript approves the exact source that will run", async () => {
    const confirmScript = vi.fn(() => true);
    const d = deps({ confirmScript });
    const source = "  return '{{selection}}';\n // exact  ";
    const executed = "  return 'selected text';\n // exact  ";
    await expect(executePluginAction({ type: "script", value: source }, d)).resolves.toBe("ran");
    expect(confirmScript).toHaveBeenCalledWith(executed);
    expect(d.script).toHaveBeenCalledWith(executed);

    const asyncConfirm = vi.fn(async () => true);
    const d2 = deps({ confirmScript: asyncConfirm });
    await expect(executePluginAction({ type: "script", value: "return 2" }, d2)).resolves.toBe("ran");
    expect(asyncConfirm).toHaveBeenCalledWith("return 2");
    expect(d2.script).toHaveBeenCalledWith("return 2");
  });

  it("shows the full script source only in the detailed description", () => {
    const source = "line1()\nline2('{{selection}}')\n// tail";
    expect(describePluginActionDetailed({ type: "script", value: source })).toBe(source);
    expect(describePluginActionDetailed({ type: "script", value: source })).toContain(source);
    expect(describePluginAction({ type: "script", value: source })).toBe("run a script");
  });

  it("leaves non-script actions unaffected by the script confirmation gate", async () => {
    const d = deps({ confirmScript: undefined });
    await expect(executePluginAction({ type: "command", value: "nav.reload" }, d)).resolves.toContain("nav.reload");
    expect(d.command).toHaveBeenCalledWith("nav.reload");
    await executePluginAction({ type: "url", value: "https://example.com" }, d);
    expect(d.openUrl).toHaveBeenCalledWith("https://example.com");
    await executePluginAction({ type: "search", value: "paris" }, d);
    expect(d.search).toHaveBeenCalledWith("paris");

    expect(describePluginActionDetailed({ type: "command", value: "nav.reload" })).toBe("run command nav.reload");
    expect(describePluginActionDetailed({ type: "url", value: "https://x.test" })).toBe("open https://x.test");
    expect(describePluginActionDetailed({ type: "search", value: "paris" })).toBe("search for paris");
    expect(describePluginActionDetailed({ type: "surface", value: "workspace.notes" })).toBe("open workspace.notes");
    expect(describePluginActionDetailed({ type: "copy", value: "hi" })).toBe("copy to clipboard");
    expect(describePluginActionDetailed({ type: "note", value: "hi" })).toBe("create a note");
  });
});
