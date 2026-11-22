import { describe, it, expect, beforeEach } from "vitest";
import { parseWidgetAsk, makeWidget, loadWidgets, saveWidgets, tabIdFor, manifestFor } from "./widgets";
import { parseManifest } from "./menu";

describe("widget harness", () => {
  beforeEach(() => localStorage.clear());

  it("reads the xAI market sentence as a widget topic", () => {
    const ask = parseWidgetAsk("grab the latest updates on XAI from the market, display them in a widget in topos");
    expect(ask?.topic).toBe("XAI");
  });

  it("reads a direct display request and ignores ordinary navigation", () => {
    expect(parseWidgetAsk("display weather in Paris in a widget")?.topic).toBe("weather in Paris");
    expect(parseWidgetAsk("widget for launch notes")?.topic).toBe("launch notes");
    expect(parseWidgetAsk("display them in a widget")).toBeNull();
    expect(parseWidgetAsk("open notes")).toBeNull();
    expect(parseWidgetAsk("https://x.ai")).toBeNull();
    expect(parseWidgetAsk("topos://widget/XAI")).toBeNull();
    expect(parseWidgetAsk("widget.wabc")).toBeNull();
  });

  it("persists a placed widget and its manifest", () => {
    const w = makeWidget({ title: "XAI", query: "latest XAI", body: "one line" }, 0);
    saveWidgets([w]);
    expect(loadWidgets()).toEqual([expect.objectContaining({
      id: w.id, title: "XAI", query: "latest XAI", body: "one line", w: 420, h: 300,
    })]);
    expect(tabIdFor(w)).toBe("widget." + w.id);
    const manifest = parseManifest(manifestFor(w));
    expect(manifest?.id).toBe("widget." + w.id);
    expect(manifest?.items).toEqual([expect.objectContaining({
      label: "Show XAI", capability: "widget.focus", payload: "widget." + w.id + ":show",
    })]);
  });
});
