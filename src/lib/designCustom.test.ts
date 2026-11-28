import { describe, it, expect, beforeEach } from "vitest";
import {
  BG_PRESETS, DEFAULT_DESIGN, FONT_PRESETS, applyDesign, isColor, loadDesign,
  saveDesign, themeTokens, toHex,
} from "./designCustom";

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
