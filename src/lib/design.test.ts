import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect, beforeEach } from "vitest";
import { REG, THEME_ORDER, applyTheme, labelFor, surfaceOverride, themeBlob, urlFor, walkTokens } from "./design";

describe("registry spine helpers", () => {
  beforeEach(() => {
    document.documentElement.style.cssText = "";
    localStorage.clear();
  });

  it("test.design.registry-sync: keeps the design registry and runtime mirror byte-equivalent", () => {
    const design = JSON.parse(readFileSync(resolve(process.cwd(), "design/registry.ludvig.json"), "utf8"));
    expect(design).toEqual(REG);
  });

  it("test.spine.ids.resolve: resolves every spine id in the design registry", () => {
    const spine = JSON.parse(readFileSync(resolve(process.cwd(), "spine/spine.json"), "utf8"));
    for (const id of spine.surfaceIds) expect(REG.surfaces[id], `surface ${id}`).toBeTruthy();
    for (const id of spine.nodeIds) expect(REG.nodes[id], `node ${id}`).toBeTruthy();
    for (const id of spine.toolIds) expect(REG.tools[id], `tool ${id}`).toBeTruthy();
    for (const id of spine.commandIds) expect(REG.commands[id], `command ${id}`).toBeTruthy();
  });

  it("maps registry ids to stable urls and labels", () => {
    expect(urlFor("browser.viewport")).toBe("topos://newtab");
    expect(urlFor("workspace.canvas")).toBe("topos://canvas");
    expect(urlFor("unknown.surface")).toBe("topos://page");
    expect(labelFor("workspace.notes")).toBe(REG.surfaces["workspace.notes"].label);
    expect(labelFor("nope")).toBe("nope");
  });

  it("walks nested -- tokens and ignores empty or non-string values", () => {
    const seen: Array<[string, string]> = [];
    walkTokens({ theme: { base: { "--one": "#fff", "--empty": "", "--no": 3 }, deep: { "--two": "#000" } } }, (k, v) => seen.push([k, v]));
    expect(seen).toEqual([["--one", "#fff"], ["--two", "#000"]]);
    expect(walkTokens(null, () => {})).toBeUndefined();
  });

  it("exposes the nine ludvig themes in launch order", () => {
    expect(THEME_ORDER).toEqual(["deep", "forest", "ink", "plum", "ember", "wash", "sand", "sky", "roses"]);
    for (const name of THEME_ORDER) {
      expect(themeBlob(name).theme.base["--frame-bg"]).toBeTruthy();
    }
  });

  it("applies every theme token and clears background images", () => {
    applyTheme("deep");
    const root = document.documentElement;
    expect(root.style.getPropertyValue("--frame-bg")).toBe("#0f2324");
    expect(root.style.getPropertyValue("--function")).toBe("#84c4ba");
    expect(root.style.getPropertyValue("--bg-image")).toBe("none");
  });

  it("applies optional per-surface token overrides", () => {
    const surface = REG.surfaces["browser.viewport"] as any;
    const previous = surface.theme;
    try {
      surface.theme = { "--function": "#123456" };
      applyTheme("wash");
      surfaceOverride("browser.viewport");
      expect(document.documentElement.style.getPropertyValue("--function")).toBe("#123456");
    } finally {
      surface.theme = previous;
    }
  });
});
