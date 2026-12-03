import { beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_SURFACES, activateTab, addTab, assignGroup, canGoBack, canGoForward, closeTabState,
  createGroup, defaultWorkspace, findSurfaceTab, goBack, loadScrollMap, loadWorkspace,
  locationFromKey, locationKey, makeWebTab, pushLocation, removeGroup, saveScrollMap, saveWorkspace,
  tabLabel, tabUrl, toggleGroupCollapsed,
} from "./workspace";

describe("workspace persistence", () => {
  beforeEach(() => localStorage.clear());

  it("creates the default registry-backed workspace", () => {
    const state = defaultWorkspace();
    expect(state.tabs.map((tab) => (tab.location.kind === "surface" ? tab.location.id : ""))).toEqual(DEFAULT_SURFACES);
    expect(state.activeTabId).toBe(state.tabs[0].id);
    expect(state.tabs.every((tab) => state.nav[tab.id].entries.length === 1)).toBe(true);
  });

  it("round-trips tabs, groups and nav stacks", () => {
    let state = defaultWorkspace();
    state = pushLocation(state, state.activeTabId, { kind: "web", url: "https://example.com/a" });
    state = createGroup(state, "Research", [state.activeTabId]);
    saveWorkspace(state);
    expect(loadWorkspace()).toEqual(state);
  });

  it("falls back to defaults for malformed storage and keeps the active tab valid", () => {
    localStorage.setItem("topos.workspace.v2", "{bad");
    expect(loadWorkspace()).toEqual(defaultWorkspace());
    localStorage.setItem("topos.workspace.v2", JSON.stringify({
      tabs: [{ id: "x", location: { kind: "surface", id: "workspace.notes" } }],
      activeTabId: "missing",
    }));
    const state = loadWorkspace();
    expect(state.tabs).toHaveLength(1);
    expect(state.activeTabId).toBe("x");
  });

  it("round-trips per-tab scroll positions", () => {
    expect(loadScrollMap()).toEqual({});
    saveScrollMap({ a: 120, b: 0 });
    expect(loadScrollMap()).toEqual({ a: 120, b: 0 });
    localStorage.setItem("topos.workspace.scroll.v1", JSON.stringify({ a: "bad", b: -1, c: 3 }));
    expect(loadScrollMap()).toEqual({ c: 3 });
  });
});

describe("per-tab history", () => {
  let state = defaultWorkspace();
  beforeEach(() => {
    localStorage.clear();
    state = defaultWorkspace();
  });

  it("pushes and truncates a single tab's stack without touching another tab", () => {
    const id = state.activeTabId;
    const other = state.tabs[1].id;
    state = pushLocation(state, id, { kind: "surface", id: "browser.search" });
    state = pushLocation(state, id, { kind: "web", url: "https://example.com" });
    expect(state.nav[other].entries).toHaveLength(1);
    expect(canGoBack(state, id)).toBe(true);
    state = goBack(state, id)!;
    expect(state.tabs.find((tab) => tab.id === id)?.location).toEqual({ kind: "surface", id: "browser.search" });
    expect(canGoForward(state, id)).toBe(true);
    state = pushLocation(state, id, { kind: "web", url: "https://example.test" });
    expect(canGoForward(state, id)).toBe(false);
    expect(state.nav[id].entries).toHaveLength(3);
  });

  it("does not duplicate consecutive locations and keeps distinct tab stacks", () => {
    const a = state.activeTabId;
    const b = state.tabs[1].id;
    state = pushLocation(state, a, { kind: "surface", id: "browser.search" });
    state = pushLocation(state, a, { kind: "surface", id: "browser.search" });
    expect(state.nav[a].entries).toEqual(["browser.viewport", "browser.search"]);
    state = pushLocation(state, b, { kind: "surface", id: "browser.history" });
    expect(state.nav[b].entries).toEqual(["workspace.notes", "browser.history"]);
    expect(canGoBack(state, a)).toBe(true);
    expect(canGoBack(state, b)).toBe(true);
    state = goBack(state, b)!;
    expect(state.tabs.find((tab) => tab.id === b)?.location).toEqual({ kind: "surface", id: "workspace.notes" });
    expect(state.nav[a].index).toBe(1);
  });

  it("keeps the forward branch when a page-load event echoes the current location", () => {
    const id = state.activeTabId;
    state = pushLocation(state, id, { kind: "surface", id: "browser.search" });
    state = pushLocation(state, id, { kind: "surface", id: "browser.history" });
    state = goBack(state, id)!;
    expect(canGoForward(state, id)).toBe(true);
    const echoed = pushLocation(state, id, { kind: "surface", id: "browser.search" });
    expect(echoed.nav[id].entries).toEqual(["browser.viewport", "browser.search", "browser.history"]);
    expect(echoed.nav[id].index).toBe(1);
    expect(canGoForward(echoed, id)).toBe(true);
  });

  it("closes a tab and picks a valid neighbour", () => {
    const first = state.activeTabId;
    state = closeTabState(state, first);
    expect(state.tabs.some((tab) => tab.id === first)).toBe(false);
    expect(state.activeTabId).toBe(state.tabs[0].id);
    expect(state.nav[first]).toBeUndefined();
  });

  it("adds a web tab with a stable id and derived label/url", () => {
    const tab = makeWebTab("https://www.example.com/path");
    state = addTab(state, tab);
    state = activateTab(state, tab.id);
    expect(tab.id.startsWith("tab.")).toBe(true);
    expect(tabLabel(tab)).toBe("example.com");
    expect(tabUrl(tab)).toBe("https://www.example.com/path");
    expect(locationKey(tab.location)).toBe("ext:https%3A%2F%2Fwww.example.com%2Fpath");
    expect(locationFromKey(locationKey(tab.location))).toEqual({ kind: "web", url: "https://www.example.com/path" });
  });
});

describe("tab groups", () => {
  beforeEach(() => localStorage.clear());

  it("groups tabs, collapses them and ungroups on removal", () => {
    let state = defaultWorkspace();
    const ids = state.tabs.slice(0, 2).map((tab) => tab.id);
    state = createGroup(state, "Research", ids, "highlights");
    const group = state.groups[0];
    expect(group.name).toBe("Research");
    expect(state.tabs.filter((tab) => tab.groupId === group.id)).toHaveLength(2);
    state = toggleGroupCollapsed(state, group.id);
    expect(state.groups[0].collapsed).toBe(true);
    state = assignGroup(state, [ids[0]], null);
    expect(state.tabs.find((tab) => tab.id === ids[0])?.groupId).toBeNull();
    state = removeGroup(state, group.id);
    expect(state.groups).toHaveLength(0);
    expect(state.tabs.every((tab) => !tab.groupId)).toBe(true);
  });

  it("finds an existing surface tab", () => {
    const state = defaultWorkspace();
    expect(findSurfaceTab(state, "workspace.notes")?.id).toBe(state.tabs[1].id);
    expect(findSurfaceTab(state, "browser.history")).toBeUndefined();
  });
});
