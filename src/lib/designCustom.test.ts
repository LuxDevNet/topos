import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect, beforeEach } from "vitest";
import {
  BG_PRESETS, DEFAULT_DESIGN, FONT_PRESETS, applyDesign, isColor, loadDesign,
  saveDesign, themeTokens, toHex,
} from "./designCustom";

const THEME_BLOBS = [
  "design/theme.ludvig.json", // wash (authority)
  "design/theme.deep.ludvig.json",
  "design/theme.roses.ludvig.json",
  "design/theme.forest.ludvig.json",
  "design/theme.ink.ludvig.json",
  "design/theme.plum.ludvig.json",
  "design/theme.sand.ludvig.json",
  "design/theme.sky.ludvig.json",
  "design/theme.ember.ludvig.json",
];

// The tables that used to be hardcoded in designCustom.ts. The Ludvig blobs
// must carry exactly this data so presets are Ludvig-sourced without drift.
const LEGACY_FONT_PRESETS = {
  borders: {
    label: "Borders (Schibsted + Instrument)",
    header: '"Schibsted Grotesk", "Instrument Sans", sans-serif',
    body: '"Instrument Sans", "Schibsted Grotesk", sans-serif',
    code: '"Cascadia Code", "JetBrains Mono", Consolas, monospace',
  },
  bricolage: {
    label: "Bricolage + Instrument",
    header: '"Bricolage Grotesk", "Instrument Sans", sans-serif',
    body: '"Instrument Sans", "Bricolage Grotesk", sans-serif',
    code: '"JetBrains Mono", "Cascadia Code", monospace',
  },
  inter: {
    label: "Inter",
    header: '"Inter", "Instrument Sans", sans-serif',
    body: '"Inter", system-ui, sans-serif',
    code: '"JetBrains Mono", Consolas, monospace',
  },
  system: {
    label: "System UI",
    header: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    body: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    code: 'ui-monospace, Consolas, monospace',
  },
  serif: {
    label: "Editorial serif",
    header: 'Georgia, "Times New Roman", serif',
    body: 'Georgia, "Times New Roman", serif',
    code: '"Cascadia Code", Consolas, monospace',
  },
};

const LEGACY_BG_PRESETS = {
  none: { label: "Solid", image: "none", size: "auto" },
  grid: {
    label: "Grid",
    image: "linear-gradient(rgba(132,196,186,.10) 1px, transparent 1px),linear-gradient(90deg, rgba(132,196,186,.10) 1px, transparent 1px)",
    size: "26px 26px",
  },
  dots: {
    label: "Dots",
    image: "radial-gradient(rgba(132,196,186,.22) 1px, transparent 1px)",
    size: "18px 18px",
  },
  aurora: {
    label: "Aurora",
    image: "radial-gradient(900px 520px at 8% -12%, rgba(132,196,186,.20), transparent 62%),radial-gradient(760px 420px at 100% 0%, rgba(198,178,196,.16), transparent 58%)",
    size: "cover",
  },
  weave: {
    label: "Weave",
    image: "repeating-linear-gradient(45deg, rgba(132,196,186,.05) 0 2px, transparent 2px 8px),repeating-linear-gradient(-45deg, rgba(132,196,186,.05) 0 2px, transparent 2px 8px)",
    size: "auto",
  },
};

/** Collect every object key inside the presets block, mirroring walkTokens recursion. */
function walkPresetsKeys(value: unknown, visit: (key: string) => void): void {
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    visit(key);
    walkPresetsKeys(child, visit);
  }
}

describe("ludvig design customization", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.style.cssText = "";
    document.documentElement.style.backgroundColor = "";
  });

  it("returns a clean default and persists a round trip", () => {
    expect(loadDesign()).toEqual({ ...DEFAULT_DESIGN, tokens: {} });
    const next = { ...DEFAULT_DESIGN, theme: "roses" as const, radius: 4, tokens: { "--function": "#abc" } };
    saveDesign(next);
    expect(loadDesign()).toEqual(next);
  });

  it("migrates v1 saturation and clamps every persisted knob", () => {
    localStorage.setItem("topos.design", JSON.stringify({
      schema: 1, saturation: 2, opacity: 0, scale: 9, theme: "unknown", tokens: { "--x": "1" },
    }));
    const d = loadDesign();
    expect(d.schema).toBe(2);
    expect(d.saturation).toBe(1.5);
    expect(d.opacity).toBe(0.35);
    expect(d.scale).toBe(1.5);
    expect(d.theme).toBe(DEFAULT_DESIGN.theme);
    expect(d.tokens).toEqual({ "--x": "1" });
    expect(JSON.parse(localStorage.getItem("topos.design")!).schema).toBe(2);
  });

  it("falls back on corrupt storage", () => {
    localStorage.setItem("topos.design", "{broken");
    expect(loadDesign()).toEqual({ ...DEFAULT_DESIGN, tokens: {} });
  });

  it("parses and normalizes colors", () => {
    expect(isColor("#fff")).toBe(true);
    expect(isColor("rgb(1, 2, 3)")).toBe(true);
    expect(isColor("rgba(1, 2, 3, 0.5)")).toBe(true);
    expect(isColor("not-a-color")).toBe(false);
    expect(toHex("#abc")).toBe("#aabbcc");
    expect(toHex("rgb(255, 128, 0)")).toBe("#ff8000");
    expect(toHex("nope")).toBe("#84c4ba");
  });

  it("test.design.presets.ludvig: presets come from the Ludvig blobs and match the legacy tables", () => {
    // The exported presets are Ludvig data, not hardcoded tables.
    expect(FONT_PRESETS).toEqual(LEGACY_FONT_PRESETS);
    expect(BG_PRESETS).toEqual(LEGACY_BG_PRESETS);

    // Every canonical theme blob carries the identical namespaced presets block.
    let authority: { presets?: unknown } | undefined;
    for (const path of THEME_BLOBS) {
      const blob = JSON.parse(readFileSync(resolve(process.cwd(), path), "utf8")) as { presets?: unknown };
      const presets = blob.presets as { typography?: unknown; background?: unknown } | undefined;
      expect(presets, `${path} presets block`).toBeDefined();
      expect(presets?.typography, `${path} presets.typography`).toEqual(LEGACY_FONT_PRESETS);
      expect(presets?.background, `${path} presets.background`).toEqual(LEGACY_BG_PRESETS);
      if (!authority) authority = blob;
      else expect(blob.presets, `${path} presets parity`).toEqual(authority.presets);
      // Preset keys are namespaced data: walkTokens must never emit them as -- tokens.
      const keys: string[] = [];
      walkPresetsKeys(presets, (key) => keys.push(key));
      expect(keys.filter((key) => key.startsWith("--"))).toEqual([]);
    }
  });

  it("exposes theme tokens with color flags and skips non-paint tokens", () => {
    const tokens = themeTokens("deep");
    const keys = tokens.map((t) => t.key);
    expect(keys).toContain("--frame-bg");
    expect(keys).not.toContain("--density");
    expect(tokens.find((t) => t.key === "--function")?.color).toBe(true);
    expect(tokens.find((t) => t.key === "--header-font")?.color).toBe(false);
  });

  it("applies design knobs idempotently from the baseline theme", () => {
    const settings = { ...DEFAULT_DESIGN, accent: "#ff0000", radius: 20, scale: 1.25, background: "grid" as const, font: "serif" as const };
    applyDesign(settings);
    const first = document.documentElement.style.getPropertyValue("--function");
    applyDesign(settings);
    expect(document.documentElement.style.getPropertyValue("--function")).toBe(first);
    expect(first).toBe("#ff0000");
    expect(document.documentElement.style.getPropertyValue("--accent-soft")).toContain("color-mix");
    expect(document.documentElement.style.getPropertyValue("--card-radius")).toBe("20px");
    expect(document.documentElement.style.getPropertyValue("--tile-radius")).toBe("15px");
    expect(document.documentElement.style.getPropertyValue("--control-radius")).toBe("10px");
    expect(document.documentElement.style.getPropertyValue("--header-font")).toContain("Georgia");
    expect(document.documentElement.style.getPropertyValue("--bg-size")).toBe(BG_PRESETS.grid.size);
    expect(document.documentElement.style.getPropertyValue("--ui-scale")).toBe("1.25");
    expect(Object.keys(FONT_PRESETS)).toContain("borders");
  });

  it("lets explicit token overrides win and sanitizes custom backgrounds", () => {
    applyDesign({ ...DEFAULT_DESIGN, tokens: { "--function": "#010203", "--bad": "" }, background: "custom", customBackground: 'https://x.test/a.png"onload=x' });
    expect(document.documentElement.style.getPropertyValue("--function")).toBe("#010203");
    expect(document.documentElement.style.getPropertyValue("--bad")).toBe("");
    expect(document.documentElement.style.getPropertyValue("--bg-image")).toBe('url("https://x.test/a.pngonload=x")');
  });

  it("applies saturation and whole-app opacity deterministically", () => {
    applyDesign({ ...DEFAULT_DESIGN, saturation: 0.5, opacity: 0.5 });
    expect(document.documentElement.style.getPropertyValue("--app-opacity")).toBe("0.5");
    expect(document.documentElement.style.getPropertyValue("--card-bg")).not.toMatch(/color-mix/);
    expect(document.documentElement.style.backgroundColor).toBe("transparent");
  });
});
