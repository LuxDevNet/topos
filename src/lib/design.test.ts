import { describe, it, expect, beforeEach } from "vitest";
import { REG, THEME_ORDER, applyTheme, labelFor, surfaceOverride, themeBlob, urlFor, walkTokens } from "./design";

describe("registry spine helpers", () => {
  beforeEach(() => {
    document.documentElement.style.cssText = "";
    localStorage.clear();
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

  it("exposes the three ludvig themes in launch order", () => {
    expect(THEME_ORDER).toEqual(["deep", "wash", "roses"]);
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
