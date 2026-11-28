import { describe, it, expect } from "vitest";
import {
  appUrlFor, externalTabId, externalUrlFor, isExternalTab, parseAppUrl, surfaceIdForUrl,
  tabIcon, tabLabel, tabUrl,
} from "./tabs";

describe("external and surface tabs", () => {
  it("round-trips external URLs through the ext: id", () => {
    const id = externalTabId("https://example.com/a?b=1&c=2");
    expect(isExternalTab(id)).toBe(true);
    expect(externalUrlFor(id)).toBe("https://example.com/a?b=1&c=2");
    expect(tabLabel(id)).toBe("example.com");
    expect(tabIcon(id)).toBe("globe");
    expect(tabUrl(id)).toBe("https://example.com/a?b=1&c=2");
  });

  it("keeps surface tabs on registry labels and urls", () => {
    expect(isExternalTab("browser.search")).toBe(false);
    expect(externalUrlFor("browser.search")).toBeNull();
    expect(tabLabel("browser.search")).toBe("Search");
    expect(tabIcon("browser.search")).toBe("search");
    expect(tabUrl("browser.search")).toBe("topos://search");
    expect(surfaceIdForUrl("topos://notes")).toBe("workspace.notes");
    expect(surfaceIdForUrl("https://example.com")).toBeNull();
  });

  it("survives malformed external ids", () => {
    expect(externalUrlFor("ext:%E0%A4%A")).toBeNull();
    expect(tabLabel("ext:%E0%A4%A")).toBe("ext:%E0%A4%A");
  });

  it("parses full in-app addresses, aliases and search state", () => {
    expect(parseAppUrl("topos://notes")).toEqual({ surface: "workspace.notes", query: undefined });
    expect(parseAppUrl("tops://notes")).toEqual({ surface: "workspace.notes", query: undefined });
    expect(parseAppUrl("topos://page/notes")).toEqual({ surface: "workspace.notes", query: undefined });
    expect(parseAppUrl("topos://search?q=paris%20hotels")).toEqual({ surface: "browser.search", query: "paris hotels" });
    expect(parseAppUrl("topos://browser.viewport")).toEqual({ surface: "browser.viewport", query: undefined });
    expect(parseAppUrl("topos://does-not-exist")).toBeNull();
    expect(parseAppUrl("https://example.com")).toBeNull();
    expect(appUrlFor("browser.search", "paris hotels")).toBe("topos://search?q=paris%20hotels");
    expect(appUrlFor("workspace.notes")).toBe("topos://notes");
  });
});
