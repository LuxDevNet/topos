// Wave 4 "Chrome gets out of the work" — contract change.polish.w4.chrome.gets.out.1.
// Item 5: work views render the tool only (PageHead gone). Item 31: the
// bookmarks bar stays off the work surfaces while rail, tabs and omnibox remain,
// and every hidden surface keeps an existing registry key.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import App from "./App";
import * as pageViews from "./PageViews";
import registryJson from "./assets/design/registry.json";
import { clearSearchCache } from "./lib/searchCache";

const winApi = vi.hoisted(() => ({
  minimize: vi.fn(async () => {}),
  toggleMaximize: vi.fn(async () => {}),
  close: vi.fn(async () => {}),
  startDragging: vi.fn(async () => {}),
  startResizeDragging: vi.fn(async (_dir: string) => {}),
  isMaximized: vi.fn(async () => false),
  setSize: vi.fn(async (_size: unknown) => {}),
  setPosition: vi.fn(async (_position: unknown) => {}),
  onResized: vi.fn(async (_cb: () => void) => () => {}),
}));

const monitor = vi.hoisted(() => ({
  position: { x: 0, y: 0 },
  size: { width: 1600, height: 900 },
  scaleFactor: 1,
}));

vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => winApi,
  currentMonitor: vi.fn(async () => monitor),
}));
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(async () => undefined) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: vi.fn(async () => {}) }));
vi.mock("@tauri-apps/api/webviewWindow", () => ({
  WebviewWindow: vi.fn(() => { throw new Error("popout unavailable"); }),
}));

const call = vi.mocked(invoke);

let host: HTMLDivElement;
let root: Root;

function mount() {
  act(() => { root.render(<App />); });
}

function unmount() {
  act(() => { root.unmount(); });
}

function byLabel(label: string): HTMLElement {
  const el = host.querySelector<HTMLElement>(`[aria-label="${label}"]`);
  if (!el) throw new Error(`missing element with aria-label: ${label}`);
  return el;
}

function click(el: Element) {
  act(() => { el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); });
}

function dispatchCommand(id: string) {
  act(() => {
    window.dispatchEvent(new CustomEvent("topos:native-menu", { detail: { id } }));
  });
}

function pressKey(init: KeyboardEventInit) {
  act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, ...init })); });
}

async function flush() {
  await act(async () => {});
}

/** Work surfaces where the tool is the page: no .page-head, no bookmarks bar. */
const WORK_SURFACES = ["workspace.code", "workspace.canvas", "workspace.notes", "browser.search", "service.agent_host"] as const;

/** How the test reaches each work surface, and the module root that proves the tool rendered. */
const WORK_NAVIGATION: Record<(typeof WORK_SURFACES)[number], { open: () => void; tab: string; root: string }> = {
  "workspace.code": { open: () => pressKey({ key: "6", ctrlKey: true }), tab: "workspace.code", root: ".page-ide" },
  "workspace.canvas": { open: () => pressKey({ key: "5", ctrlKey: true }), tab: "workspace.canvas", root: ".canvas-module" },
  "workspace.notes": { open: () => pressKey({ key: "4", ctrlKey: true }), tab: "workspace.notes", root: ".notes" },
  "browser.search": { open: () => pressKey({ key: "2", ctrlKey: true }), tab: "browser.search", root: ".search-module" },
  "service.agent_host": { open: () => pressKey({ key: "7", ctrlKey: true }), tab: "service.agent_host", root: ".page-agent" },
};

/** Chrome surfaces where the bookmarks bar must keep rendering. */
const CHROME_NAVIGATION: Array<{ label: string; tab: string }> = [
  { label: "History", tab: "browser.history" },
  { label: "Settings", tab: "service.policy" },
  { label: "Design", tab: "service.design" },
  { label: "Extensions", tab: "registry.tools" },
];

function seedBookmarksVisible() {
  localStorage.setItem("topos.bookmarks.visible", "true");
}

function openWorkSurface(surface: (typeof WORK_SURFACES)[number]) {
  const nav = WORK_NAVIGATION[surface];
  nav.open();
  return nav;
}

describe("Wave 4: chrome gets out of the work", () => {
  beforeEach(() => {
    localStorage.clear();
    clearSearchCache();
    call.mockReset();
    call.mockResolvedValue([]);
    Object.values(winApi).forEach((fn) => fn.mockReset());
    winApi.isMaximized.mockResolvedValue(false);
    winApi.onResized.mockResolvedValue(() => {});
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    try { unmount(); } catch { /* already unmounted */ }
    host.remove();
  });

  it("test.w4.pagehead.gone.work-views: work views render the tool only, no .page-head", async () => {
    seedBookmarksVisible();
    mount();
    await flush();
    for (const surface of WORK_SURFACES) {
      const nav = openWorkSurface(surface);
      await flush();
      expect(
        host.querySelector(".page-head"),
        `${surface} still renders a .page-head`,
      ).toBeNull();
      expect(
        host.querySelector(`#pageViewport ${nav.root}`),
        `${surface} does not render its tool (${nav.root})`,
      ).not.toBeNull();
      expect(host.querySelector(".ws-tab.active")?.getAttribute("data-tab")).toBe(nav.tab);
    }
  });

  it("test.w4.pagehead.component.removed: PageHead is gone and .page-head CSS is orphaned no more", () => {
    expect(pageViews).not.toHaveProperty("PageHead");
    const source = readFileSync(resolve(process.cwd(), "src/PageViews.tsx"), "utf8");
    expect(source).not.toContain("export function PageHead");
    const css = readFileSync(resolve(process.cwd(), "src/App.css"), "utf8");
    // The standalone .page-head rules are deleted; the unrelated .brain-page-head
    // rules (modules/Brain.tsx) must survive.
    expect(css).not.toMatch(/(?:^|\n)\.page-head\{/);
    expect(css).not.toMatch(/(?:^|\n)\.page-head h2\{/);
    expect(css).toMatch(/(?:^|\n)\.brain-page-head\{/);
  });

  it("test.w4.newtab.keeps-own-title: the New Tab page keeps its own nt-brand title", async () => {
    mount();
    await flush();
    const brand = host.querySelector(".nt-brand");
    expect(brand).not.toBeNull();
    expect(brand!.textContent).toContain("topos");
  });

  it("test.w4.bookmarksbar.hidden.work-surfaces: no bookmarks bar on work surfaces even when visibility is on", async () => {
    seedBookmarksVisible();
    mount();
    await flush();
    expect(host.querySelector(".bookmarks-bar")).not.toBeNull();
    for (const surface of WORK_SURFACES) {
      const nav = openWorkSurface(surface);
      await flush();
      expect(
        host.querySelector(".bookmarks-bar"),
        `${surface} renders the bookmarks bar while visibility is on`,
      ).toBeNull();
      expect(host.querySelector(".ws-tab.active")?.getAttribute("data-tab")).toBe(nav.tab);
    }
  });

  it("test.w4.bookmarksbar.hidden.work-surfaces: the toggle preference alone never reveals the bar on work", async () => {
    mount();
    await flush();
    dispatchCommand("shell.bookmarksbar.toggle");
    expect(host.querySelector(".bookmarks-bar")).not.toBeNull();
    expect(localStorage.getItem("topos.bookmarks.visible")).toBe("true");

    pressKey({ key: "6", ctrlKey: true });
    await flush();
    expect(host.querySelector(".ws-tab.active")?.getAttribute("data-tab")).toBe("workspace.code");
    expect(host.querySelector(".bookmarks-bar")).toBeNull();

    pressKey({ key: "1", ctrlKey: true });
    await flush();
    expect(host.querySelector(".bookmarks-bar")).not.toBeNull();
  });

  it("test.w4.bookmarksbar.visible.chrome-surfaces: the bookmarks bar stays on the chrome surfaces", async () => {
    seedBookmarksVisible();
    mount();
    await flush();
    expect(host.querySelector(".bookmarks-bar")).not.toBeNull();

    for (const nav of CHROME_NAVIGATION) {
      click(byLabel(nav.label));
      await flush();
      expect(host.querySelector(".ws-tab.active")?.getAttribute("data-tab")).toBe(nav.tab);
      expect(
        host.querySelector(".bookmarks-bar"),
        `${nav.tab} lost the bookmarks bar`,
      ).not.toBeNull();
    }

    // New Tab (browser.viewport) keeps the bar too.
    click(host.querySelector(".title-brand")!);
    await flush();
    expect(host.querySelector(".bookmarks-bar")).not.toBeNull();

    // The toggle command keeps working on chrome surfaces.
    dispatchCommand("shell.bookmarksbar.toggle");
    expect(host.querySelector(".bookmarks-bar")).toBeNull();
    dispatchCommand("shell.bookmarksbar.toggle");
    expect(host.querySelector(".bookmarks-bar")).not.toBeNull();
  });

  it("test.w4.chrome.remains.work-surfaces: rail, tab strip and omnibox stay on every work surface", async () => {
    seedBookmarksVisible();
    mount();
    await flush();
    for (const surface of WORK_SURFACES) {
      openWorkSurface(surface);
      await flush();
      expect(
        host.querySelector(".workspace-ribbon"),
        `${surface} lost the workspace ribbon`,
      ).not.toBeNull();
      expect(
        host.querySelector(".workspace-tabstrip"),
        `${surface} lost the tab strip`,
      ).not.toBeNull();
      expect(
        host.querySelector("#omnibox"),
        `${surface} lost the omnibox`,
      ).not.toBeNull();
    }
  });

  it("test.w4.hidden-surfaces.reachable-via-existing-keys: every hidden surface keeps a registry key", () => {
    const surfaces = registryJson.surfaces as Record<string, { key?: string }>;
    const commands = registryJson.commands as Record<string, { key?: string; surface?: string }>;
    const orphaned: string[] = [];
    for (const id of WORK_SURFACES) {
      const hasSurfaceKey = !!surfaces[id]?.key;
      const hasCommand = Object.values(commands).some((c) => c.surface === id && !!c.key);
      if (!hasSurfaceKey && !hasCommand) orphaned.push(id);
    }
    expect(
      orphaned,
      orphaned.length
        ? `hidden surfaces without any existing key/command: ${orphaned.join(", ")}`
        : undefined,
    ).toEqual([]);
    // The exact keys the contract pins, so a rename fails loudly here.
    expect(surfaces["workspace.notes"]?.key).toBe("Ctrl+4");
    expect(surfaces["workspace.canvas"]?.key).toBe("Ctrl+5");
    expect(surfaces["workspace.code"]?.key).toBe("Ctrl+6");
    expect(surfaces["browser.search"]?.key).toBe("Ctrl+2");
    expect(surfaces["service.agent_host"]?.key).toBe("Ctrl+7");
  });
});
