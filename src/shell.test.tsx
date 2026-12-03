import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import App from "./App";
import Code from "./modules/Code";
import { SideDownloadsView } from "./PageViews";
import { clearSearchCache } from "./lib/searchCache";
import { loadDownloads } from "./lib/downloads";
import { saveNote } from "./lib/storage";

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

function clickWith(el: Element, init: MouseEventInit) {
  act(() => { el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ...init })); });
}

function dispatchCommand(id: string) {
  act(() => {
    window.dispatchEvent(new CustomEvent("topos:native-menu", { detail: { id } }));
  });
}

function pressKey(init: KeyboardEventInit) {
  act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, ...init })); });
}

function type(el: Element, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  act(() => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function byText(text: string, selector = "button"): HTMLElement {
  const el = Array.from(host.querySelectorAll<HTMLElement>(selector)).find((item) => item.textContent?.includes(text));
  if (!el) throw new Error(`missing ${selector} containing: ${text}`);
  return el;
}

async function flush() {
  await act(async () => {});
}

/** Let jsdom run queued animation frames (16ms timer) before asserting. */
async function settle() {
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 25)); });
}

describe("Shell window management", () => {
  beforeEach(() => {
    localStorage.clear();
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

  it("test.window.drag.start: mousedown on the titlebar calls startDragging once", async () => {
    mount();
    await flush();
    const header = host.querySelector("header.titlebar");
    expect(header).not.toBeNull();
    act(() => { header!.dispatchEvent(new MouseEvent("mousedown", { button: 0, bubbles: true })); });
    expect(winApi.startDragging).toHaveBeenCalledTimes(1);
  });

  it("test.window.drag.start: mousedown on non-interactive titlebar children drags too", async () => {
    mount();
    await flush();
    const leftActions = host.querySelector("header.titlebar .titlebar-left-actions");
    expect(leftActions).not.toBeNull();
    act(() => { leftActions!.dispatchEvent(new MouseEvent("mousedown", { button: 0, bubbles: true })); });
    expect(winApi.startDragging).toHaveBeenCalledTimes(1);
  });

  it("test.window.drag.interactive: buttons and tabs never start dragging", async () => {
    mount();
    await flush();
    const header = host.querySelector("header.titlebar");
    const targets = [
      ...Array.from(header!.querySelectorAll("button")),
      ...Array.from(host.querySelectorAll(".ws-tab")),
    ];
    expect(targets.length).toBeGreaterThan(0);
    act(() => {
      for (const el of targets) el.dispatchEvent(new MouseEvent("mousedown", { button: 0, bubbles: true }));
    });
    expect(winApi.startDragging).not.toHaveBeenCalled();
  });

  it("test.window.drag.maximize: double-click on the titlebar toggles maximize", async () => {
    mount();
    await flush();
    const header = host.querySelector("header.titlebar");
    expect(header).not.toBeNull();
    act(() => { header!.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })); });
    expect(winApi.toggleMaximize).toHaveBeenCalledTimes(1);
  });

  it("test.window.edges.resize: edge strips call startResizeDragging with the matching direction", async () => {
    mount();
    await flush();
    const edge = (cls: string): HTMLElement => {
      const el = host.querySelector<HTMLElement>(`.win-edge-${cls}`);
      expect(el).not.toBeNull();
      return el!;
    };
    act(() => { edge("left").dispatchEvent(new MouseEvent("mousedown", { button: 0, bubbles: true })); });
    expect(winApi.startResizeDragging).toHaveBeenLastCalledWith("West");
    act(() => { edge("right").dispatchEvent(new MouseEvent("mousedown", { button: 0, bubbles: true })); });
    expect(winApi.startResizeDragging).toHaveBeenLastCalledWith("East");
    act(() => { edge("bottom").dispatchEvent(new MouseEvent("mousedown", { button: 0, bubbles: true })); });
    expect(winApi.startResizeDragging).toHaveBeenLastCalledWith("South");
    act(() => { edge("top").dispatchEvent(new MouseEvent("mousedown", { button: 0, bubbles: true })); });
    expect(winApi.startResizeDragging).toHaveBeenLastCalledWith("North");
    act(() => { edge("nw").dispatchEvent(new MouseEvent("mousedown", { button: 0, bubbles: true })); });
    expect(winApi.startResizeDragging).toHaveBeenLastCalledWith("NorthWest");
    act(() => { edge("se").dispatchEvent(new MouseEvent("mousedown", { button: 0, bubbles: true })); });
    expect(winApi.startResizeDragging).toHaveBeenLastCalledWith("SouthEast");
    expect(winApi.startResizeDragging).toHaveBeenCalledTimes(6);
  });

  it("test.window.scale.adapts: the settings A+ control raises --ui-scale", async () => {
    mount();
    await flush();
    expect(document.documentElement.style.getPropertyValue("--ui-scale")).toBe("1");
    click(byLabel("Settings"));
    await flush();
    click(byLabel("Increase text size"));
    await flush();
    expect(document.documentElement.style.getPropertyValue("--ui-scale")).toBe("1.125");
  });

  it("test.window.controls.invoke: corner buttons call the matching window API", async () => {
    mount();
    await flush();
    click(byLabel("Minimize window"));
    expect(winApi.minimize).toHaveBeenCalledTimes(1);
    expect(winApi.toggleMaximize).not.toHaveBeenCalled();
    expect(winApi.close).not.toHaveBeenCalled();
    expect(winApi.startDragging).not.toHaveBeenCalled();
  });

  it("test.window.controls.invoke: maximize and close dispatch without dragging", async () => {
    mount();
    await flush();
    click(byLabel("Maximize window"));
    expect(winApi.toggleMaximize).toHaveBeenCalledTimes(1);
    click(byLabel("Close window"));
    expect(winApi.close).toHaveBeenCalledTimes(1);
    expect(winApi.startDragging).not.toHaveBeenCalled();
  });

  it("test.window.controls.invoke: rejected window actions are announced", async () => {
    winApi.minimize.mockRejectedValueOnce(new Error("denied"));
    mount();
    await act(async () => { click(byLabel("Minimize window")); });
    const live = host.querySelector('[aria-live="polite"]');
    expect(live?.textContent || "").toContain("minimize");
  });

  it("test.window.controls.invoke: resize listener is unsubscribed on unmount", async () => {
    const unsubscribe = vi.fn();
    winApi.onResized.mockResolvedValue(unsubscribe);
    mount();
    await act(async () => {});
    unmount();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});

describe("Shell bookmarks bar", () => {
  beforeEach(() => {
    localStorage.clear();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    try { unmount(); } catch { /* already unmounted */ }
    host.remove();
  });

  it("test.bookmarksbar.hidden.default: first launch renders no bookmarks bar", async () => {
    mount();
    await flush();
    expect(host.querySelector(".bookmarks-bar")).toBeNull();
    expect(localStorage.getItem("topos.bookmarks.visible")).not.toBe("true");
  });

  it("test.bookmarksbar.toggle.persists: visibility changes and survives a remount", async () => {
    mount();
    await flush();
    dispatchCommand("shell.bookmarksbar.toggle");
    expect(host.querySelector(".bookmarks-bar")).not.toBeNull();
    expect(localStorage.getItem("topos.bookmarks.visible")).toBe("true");

    unmount();
    root = createRoot(host);
    mount();
    await flush();
    expect(host.querySelector(".bookmarks-bar")).not.toBeNull();

    dispatchCommand("shell.bookmarksbar.toggle");
    expect(host.querySelector(".bookmarks-bar")).toBeNull();
    expect(localStorage.getItem("topos.bookmarks.visible")).toBe("false");
  });

  it("test.bookmarksbar.toggle.persists: Ctrl+Alt+M toggles the bar", async () => {
    mount();
    await flush();
    expect(host.querySelector(".bookmarks-bar")).toBeNull();

    pressKey({ key: "m", ctrlKey: true, altKey: true });
    expect(host.querySelector(".bookmarks-bar")).not.toBeNull();
    expect(localStorage.getItem("topos.bookmarks.visible")).toBe("true");

    pressKey({ key: "m", ctrlKey: true, altKey: true });
    expect(host.querySelector(".bookmarks-bar")).toBeNull();
    expect(localStorage.getItem("topos.bookmarks.visible")).toBe("false");
  });

  it("test.bookmarksbar.toggle.persists: the command palette toggles the bar", async () => {
    mount();
    await flush();
    pressKey({ key: "k", ctrlKey: true });
    const search = host.querySelector('[aria-label="Search commands"]');
    expect(search).not.toBeNull();
    type(search!, "Show or hide the bookmarks bar");
    pressKey({ key: "Enter" });
    expect(host.querySelector(".bookmarks-bar")).not.toBeNull();
    expect(localStorage.getItem("topos.bookmarks.visible")).toBe("true");
  });
});

describe("Shell workspace layout", () => {
  const css = readFileSync(resolve(process.cwd(), "src/App.css"), "utf8");

  function rule(selector: string): string {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = css.match(new RegExp(`(?:^|\\n)\\s*${escaped}\\s*\\{([^}]*)\\}`, "m"));
    if (!match) throw new Error(`missing CSS rule: ${selector}`);
    return match[1].replace(/\s+/g, " ").trim();
  }

  beforeEach(() => {
    localStorage.clear();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    try { unmount(); } catch { /* already unmounted */ }
    host.remove();
  });

  it("test.layout.fullbleed: the central pane reaches the window edges", () => {
    expect(rule(".app-frame")).not.toContain("padding");
    expect(rule(".browser-card")).not.toContain("border:");
    expect(rule(".browser-card")).not.toContain("border-radius");
    expect(rule(".sidebar-card")).toContain("border-right:1px solid");
    expect(rule(".sidebar-card")).toContain("border-radius:0");
    expect(rule(".sidepanel")).toContain("border-left:1px solid");
    expect(rule(".sidepanel")).toContain("border-radius:0");
    expect(rule(".panel")).toContain("background:transparent");
    expect(rule(".panel")).toContain("border:0");
    expect(rule(".panel")).toContain("border-radius:0");
    expect(rule(".workspace-ribbon")).toContain("6px");
    expect(rule(".ribbon-bottom")).not.toContain("z-index:31");
    expect(rule(".bottombar")).toContain("position:relative");
    expect(rule(".bottombar")).toContain("flex:0 0 auto");
    expect(rule(".nt-omni")).toContain("flex:0 0 44px");
    expect(rule(".nt-omni")).toContain("max-height:44px");
    expect(rule(".page-agent")).toContain("padding:0");
    expect(rule(".page-ide")).toContain("padding:0");
  });

  it("test.tabs.newtab.plus: the titlebar + opens a new tab and focuses the omnibox", async () => {
    mount();
    await flush();
    // The + lives inside the tab strip, immediately after the tabs.
    const strip = host.querySelector(".workspace-tabstrip")!;
    expect(strip.querySelector(".workspace-tabs")).not.toBeNull();
    expect(strip.lastElementChild?.classList.contains("tab-add")).toBe(true);
    click(byLabel("Notes"));
    await settle();
    expect(host.querySelector(".ws-tab.active")?.getAttribute("data-tab")).toBe("workspace.notes");

    click(byLabel("New tab"));
    await flush();
    expect(host.querySelector(".ws-tab.active")?.getAttribute("data-tab")).toBe("browser.viewport");
    expect(host.querySelector(".nt-brand")).not.toBeNull();
    const omni = host.querySelector<HTMLInputElement>("#omnibox")!;
    expect(omni.value).toBe("topos://newtab");
    expect(document.activeElement).toBe(omni);
  });

  it("test.tabs.newtab.plus: Ctrl+T opens the new-tab surface too", async () => {
    mount();
    await flush();
    click(byLabel("Notes"));
    await flush();
    pressKey({ key: "t", ctrlKey: true });
    await flush();
    expect(host.querySelector(".ws-tab.active")?.getAttribute("data-tab")).toBe("browser.viewport");
  });

  it("test.panels.resize.persist: dragging the left separator changes and stores the sidebar width", async () => {
    mount();
    await flush();
    click(byLabel("Toggle sidebar card"));
    await flush();
    const sep = host.querySelector('[role="separator"][aria-label="Resize workspace sidebar"]');
    expect(sep).not.toBeNull();
    act(() => { sep!.dispatchEvent(new MouseEvent("mousedown", { button: 0, clientX: 100, bubbles: true })); });
    act(() => { window.dispatchEvent(new MouseEvent("mousemove", { clientX: 160, bubbles: true })); });
    act(() => { window.dispatchEvent(new MouseEvent("mouseup", { bubbles: true })); });
    await flush();
    expect(host.querySelector<HTMLElement>(".sidebar-card")!.style.width).toBe("300px");
    expect(JSON.parse(localStorage.getItem("topos.panel.left.width")!)).toBe(300);
  });

  it("test.panels.resize.persist: the right separator resizes the side panel", async () => {
    mount();
    await flush();
    click(byLabel("Bookmarks"));
    await flush();
    const sep = host.querySelector('[role="separator"][aria-label="Resize side panel"]');
    expect(sep).not.toBeNull();
    act(() => { sep!.dispatchEvent(new MouseEvent("mousedown", { button: 0, clientX: 900, bubbles: true })); });
    act(() => { window.dispatchEvent(new MouseEvent("mousemove", { clientX: 860, bubbles: true })); });
    act(() => { window.dispatchEvent(new MouseEvent("mouseup", { bubbles: true })); });
    await flush();
    expect(host.querySelector<HTMLElement>(".sidepanel")!.style.width).toBe("360px");
    expect(JSON.parse(localStorage.getItem("topos.panel.right.width")!)).toBe(360);
  });

  it("test.panels.resize.keyboard: arrow keys step the width and Home restores the default", async () => {
    mount();
    await flush();
    click(byLabel("Toggle sidebar card"));
    await flush();
    const sep = host.querySelector('[role="separator"][aria-label="Resize workspace sidebar"]')!;
    act(() => { sep.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); });
    await flush();
    expect(host.querySelector<HTMLElement>(".sidebar-card")!.style.width).toBe("256px");
    act(() => { sep.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true })); });
    await flush();
    expect(host.querySelector<HTMLElement>(".sidebar-card")!.style.width).toBe("240px");
  });
});

describe("Shell flattened chrome", () => {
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

  function changeValue(el: Element, value: string) {
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }

  it("test.profile.menu.controls: the profile menu sets theme, opacity, provider and layout", async () => {
    mount();
    await flush();
    click(byLabel("Profile and appearance"));
    expect(host.querySelector(".profile-menu")).not.toBeNull();

    const theme = host.querySelector<HTMLSelectElement>('.profile-menu select[aria-label="Theme"]')!;
    act(() => { theme.value = "forest"; theme.dispatchEvent(new Event("change", { bubbles: true })); });
    await flush();
    expect(JSON.parse(localStorage.getItem("topos.design")!).theme).toBe("forest");

    const opacity = host.querySelector<HTMLInputElement>('.profile-menu input[aria-label="App opacity"]')!;
    changeValue(opacity, "0.6");
    await flush();
    expect(document.documentElement.style.getPropertyValue("--app-opacity")).toBe("0.6");

    const provider = host.querySelector<HTMLSelectElement>('.profile-menu select[aria-label="Search provider"]')!;
    act(() => { provider.value = "bing"; provider.dispatchEvent(new Event("change", { bubbles: true })); });
    await flush();
    expect(JSON.parse(localStorage.getItem("topos.search.provider")!)).toBe("bing");

    const layout = host.querySelector<HTMLSelectElement>('.profile-menu select[aria-label="Search layout"]')!;
    act(() => { layout.value = "compact"; layout.dispatchEvent(new Event("change", { bubbles: true })); });
    await flush();
    expect(JSON.parse(localStorage.getItem("topos.search.layout")!)).toBe("compact");

    pressKey({ key: "Escape" });
    expect(host.querySelector(".profile-menu")).toBeNull();
  });

  it("test.ribbon.home-removed: the left toolbar omits home, history and bookmarks", async () => {
    mount();
    await flush();
    const labels = [...host.querySelectorAll(".workspace-ribbon button")].map((b) => b.getAttribute("aria-label"));
    expect(labels).not.toContain("New Tab");
    expect(labels).not.toContain("Search");
    expect(labels).not.toContain("History");
    expect(labels).not.toContain("Bookmarks");
    expect(labels).toContain("Notes");
  });

  it("test.ribbon.bottom-toggle: the left toolbar toggles the bottom bar from the bottom edge", async () => {
    mount();
    await flush();
    const toggle = host.querySelector(".workspace-ribbon .ribbon-bottom");
    expect(toggle).not.toBeNull();
    click(toggle!);
    await flush();
    expect(host.querySelector(".bottombar.collapsed")).not.toBeNull();
    click(toggle!);
    await flush();
    expect(host.querySelector(".bottombar.collapsed")).toBeNull();
  });

  it("test.bottombar.hover-no-reflow: hover never changes the bar height", () => {
    const cssText = readFileSync(resolve(process.cwd(), "src/App.css"), "utf8");
    expect(cssText).not.toMatch(/\.bottombar:hover[^{]*\{[^}]*height\s*:/);
    expect(cssText).not.toMatch(/\.bottombar:focus-within[^{]*\{[^}]*height\s*:/);
    expect(cssText).toMatch(/\.bottombar\.pinned[^{]*\{[^}]*height\s*:/);
  });

  it("test.bottombar.explicit-open: the peek row opens and closes the bar on click", async () => {
    mount();
    await flush();
    click(byLabel("Expand bottom bar"));
    await flush();
    expect(host.querySelector(".bottombar.pinned")).not.toBeNull();
    click(byLabel("Collapse bottom bar"));
    await flush();
    expect(host.querySelector(".bottombar.pinned")).toBeNull();
  });

  it("test.bottombar.history-bookmarks: history opens a page and bookmarks open the saved panel", async () => {
    mount();
    await flush();
    const historyBtn = [...host.querySelectorAll(".bb-peek button")].find((b) => b.getAttribute("aria-label") === "History");
    expect(historyBtn).not.toBeUndefined();
    click(historyBtn!);
    await flush();
    expect(host.querySelector(".ws-tab.active")?.getAttribute("data-tab")).toBe("browser.history");
    expect(host.querySelector(".history")).not.toBeNull();

    click(host.querySelector(".title-brand")!);
    await flush();
    const bookmarksBtn = [...host.querySelectorAll(".bb-peek button")].find((b) => b.getAttribute("aria-label") === "Bookmarks");
    click(bookmarksBtn!);
    await flush();
    expect(host.querySelector(".sidepanel")).not.toBeNull();
    expect(host.querySelector(".sidepanel .sp-bookmark")).not.toBeNull();
  });

  it("test.bottombar.layout-pills: the bottom toolbar switches and persists the search layout", async () => {
    mount();
    await flush();
    const pills = [...host.querySelectorAll<HTMLButtonElement>(".bb-layout")];
    expect(pills).toHaveLength(6);
    const compact = pills.find((p) => p.textContent === "Compact")!;
    click(compact);
    await flush();
    expect(JSON.parse(localStorage.getItem("topos.search.layout")!)).toBe("compact");
    expect(compact.getAttribute("aria-pressed")).toBe("true");
  });

  it("test.page-tools.submenu: page-specific tools render under the address bar", async () => {
    mount();
    await flush();
    click(byLabel("Code"));
    await flush();
    expect(host.querySelector("#pageToolsHost")?.textContent).toContain("Open file");
    expect(host.querySelector(".ide")).not.toBeNull();

    click(byLabel("Agent"));
    await flush();
    expect(host.querySelector("#pageToolsHost")?.textContent).toContain("New thread");
    expect(host.querySelector(".agent-workspace")).not.toBeNull();

    click(host.querySelector(".title-brand")!);
    await flush();
    expect(host.querySelector("#pageToolsHost")?.children.length).toBe(0);
  });

  it("test.omnibox.suggestions: typing suggests prior queries and known hosts", async () => {
    localStorage.setItem("topos.history.log.v1", JSON.stringify([
      { id: "h1", kind: "search", query: "paris hotels", time: 1700000000000, provider: "google" },
      { id: "h2", kind: "open", query: "paris hotels", url: "https://paris.example.com/x", host: "paris.example.com", provider: "google", time: 1699999999000 },
    ]));
    mount();
    await flush();
    const input = host.querySelector<HTMLInputElement>("#omnibox")!;
    act(() => { input.focus(); });
    type(input, "par");
    await flush();
    const suggest = host.querySelector(".omni-suggest");
    expect(suggest).not.toBeNull();
    expect(suggest!.textContent).toContain("paris hotels");
    expect(suggest!.textContent).toContain("paris.example.com");

    const query = [...host.querySelectorAll(".omni-suggestion")].find((b) => b.textContent?.includes("paris hotels"))!;
    click(query);
    await flush();
    expect(host.querySelector(".ws-tab.active")?.getAttribute("data-tab")).toBe("browser.search");
    const log = JSON.parse(localStorage.getItem("topos.history.log.v1")!);
    expect(log[0]).toMatchObject({ kind: "search", query: "paris hotels", provider: "google" });
  });

  it("test.search.result.currenttab: a result opens in the current tab; Ctrl-click opens a new tab", async () => {
    call.mockResolvedValue([{ title: "Paris", url: "https://example.com/paris", content: "City", engine: "google" }]);
    mount();
    await flush();
    const input = host.querySelector<HTMLInputElement>("#omnibox")!;
    act(() => { input.focus(); });
    type(input, "paris");
    const form = input.closest("form")!;
    act(() => { form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    await flush();
    await flush();
    expect(host.querySelector(".ws-tab.active")?.getAttribute("data-tab")).toBe("browser.search");
    const link = host.querySelector(".result a");
    expect(link).not.toBeNull();
    click(link!);
    await flush();
    // The search tab itself becomes the result page.
    expect(host.querySelector(".ws-tab.active")?.getAttribute("data-tab")).toMatch(/^ext:https%3A%2F%2Fexample\.com%2Fparis$/);
    const log = JSON.parse(localStorage.getItem("topos.history.log.v1")!);
    const opened = log.find((e: { kind: string }) => e.kind === "open");
    expect(opened).toMatchObject({
      query: "paris", url: "https://example.com/paris", host: "example.com", provider: "google",
    });

    click(host.querySelector("#navBack")!);
    await flush();
    expect(host.querySelector(".ws-tab.active")?.getAttribute("data-tab")).toBe("browser.search");
    const again = host.querySelector(".result a");
    expect(again).not.toBeNull();
    act(() => {
      again!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true }));
    });
    await flush();
    expect(host.querySelector(".ws-tab.active")?.getAttribute("data-tab")).toBe("browser.search");
    expect(host.querySelector('.ws-tab[data-tab^="ext:"]')).not.toBeNull();
  });

  it("test.chrome.no-fake-counts: the bottom bar reports real counts, not fixed samples", async () => {
    mount();
    await flush();
    const status = host.querySelector(".bb-status")!.textContent || "";
    expect(status).not.toContain("TOKENS");
    expect(status).not.toContain("WALL");
    expect(status).not.toContain("12.4k");
    expect(status).toContain("NODES");
    expect(status).toContain("NOTES");
  });
});

describe("Shell hit testing", () => {
  // jsdom dispatches events straight at a target, so it cannot reproduce CSS
  // hit-testing. The full-window edge container once shipped without
  // pointer-events:none and swallowed every click in the app; this guard reads
  // the stylesheet directly because no DOM assertion can catch that class of bug.
  const css = readFileSync(resolve(process.cwd(), "src/App.css"), "utf8");

  function rule(selector: string): string {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
    if (!match) throw new Error(`missing CSS rule: ${selector}`);
    return match[1].replace(/\s+/g, " ").trim();
  }

  it("test.window.edges.pointerevents: the edge container never captures clicks", () => {
    expect(rule(".win-edges")).toContain("pointer-events:none");
    expect(rule(".win-edge")).toContain("pointer-events:auto");
  });
});

describe("Workspace continuity and window snapping", () => {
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

  function tabByLocation(location: string): HTMLElement {
    const el = host.querySelector<HTMLElement>(`.ws-tab[data-tab="${location}"]`);
    if (!el) throw new Error(`missing tab: ${location}`);
    return el;
  }

  it("test.window.snap: commands snap the frameless window to the monitor halves", async () => {
    mount();
    await flush();
    dispatchCommand("window.snap.left");
    await flush();
    expect(winApi.setSize).toHaveBeenCalledWith(expect.objectContaining({ width: 800, height: 900 }));
    expect(winApi.setPosition).toHaveBeenCalledWith(expect.objectContaining({ x: 0, y: 0 }));
    winApi.setSize.mockClear();
    winApi.setPosition.mockClear();
    dispatchCommand("window.snap.right");
    await flush();
    expect(winApi.setPosition).toHaveBeenCalledWith(expect.objectContaining({ x: 800, y: 0 }));
  });

  it("test.omnibox.full-url: the address bar shows the full app URL of the active page", async () => {
    mount();
    await flush();
    expect(host.querySelector<HTMLInputElement>("#omnibox")!.value).toBe("topos://newtab");
    click(byLabel("Notes"));
    await flush();
    expect(host.querySelector<HTMLInputElement>("#omnibox")!.value).toBe("topos://notes");
  });

  it("test.nav.per-tab: back and forward follow the active tab's own stack", async () => {
    mount();
    await flush();
    click(byLabel("Notes"));
    await flush();
    click(byLabel("Canvas"));
    await flush();
    click(host.querySelector(".title-brand")!);
    await flush();
    expect(host.querySelector(".ws-tab.active")?.getAttribute("data-tab")).toBe("browser.viewport");
    expect(host.querySelector<HTMLButtonElement>("#navBack")!.disabled).toBe(false);
    click(host.querySelector("#navBack")!);
    await flush();
    expect(host.querySelector(".ws-tab.active")?.getAttribute("data-tab")).toBe("workspace.canvas");
    expect(host.querySelector<HTMLButtonElement>("#navFwd")!.disabled).toBe(false);
    click(tabByLocation("workspace.notes"));
    await flush();
    expect(host.querySelector<HTMLButtonElement>("#navBack")!.disabled).toBe(true);
  });

  it("test.workspace.restore: open tabs and the active page survive a relaunch", async () => {
    mount();
    await flush();
    click(byLabel("Notes"));
    await flush();
    click(byLabel("Canvas"));
    await flush();
    expect(host.querySelector(".ws-tab.active")?.getAttribute("data-tab")).toBe("workspace.canvas");
    unmount();
    host.remove();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    mount();
    await flush();
    expect(host.querySelector(".ws-tab.active")?.getAttribute("data-tab")).toBe("workspace.canvas");
    expect(tabByLocation("workspace.notes")).not.toBeNull();
    expect(tabByLocation("browser.viewport")).not.toBeNull();
  });

  it("test.tabs.multiselect.group: Ctrl-click selects tabs and creates a named group", async () => {
    mount();
    await flush();
    clickWith(tabByLocation("workspace.notes"), { ctrlKey: true });
    clickWith(tabByLocation("workspace.canvas"), { ctrlKey: true });
    const groupButton = host.querySelector<HTMLElement>(".tab-group-add");
    expect(groupButton).not.toBeNull();
    click(groupButton!);
    const input = host.querySelector<HTMLInputElement>('.group-dialog input[aria-label="Group name"]');
    expect(input).not.toBeNull();
    type(input!, "Research");
    const form = input!.closest("form")!;
    act(() => { form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    await flush();
    expect(host.querySelector(".ws-group-name")?.textContent).toBe("Research");
    const grouped = host.querySelectorAll('.ws-tab[data-group]');
    expect(grouped.length).toBe(2);
    const chip = host.querySelector<HTMLElement>(".ws-group")!;
    act(() => { chip.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 30, clientY: 30 })); });
    await flush();
    expect(host.querySelector(".ctx-menu")?.textContent).toContain("Rename group");
  });

  it("test.tabs.context-menu: right-clicking a tab exposes close and group controls", async () => {
    mount();
    await flush();
    const tab = tabByLocation("workspace.notes");
    act(() => { tab.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 40, clientY: 40 })); });
    await flush();
    const text = host.querySelector(".ctx-menu")?.textContent || "";
    expect(text).toContain("Close tab");
    expect(text).toContain("Add tab to a new group");
  });

  it("test.find.in.page: the count stays and the first match is highlighted", async () => {
    const scrollSpy = vi.spyOn(HTMLElement.prototype, "scrollIntoView").mockImplementation(() => {});
    mount();
    await flush();
    pressKey({ key: "f", ctrlKey: true });
    await flush();
    const input = host.querySelector<HTMLElement>(".findbar input");
    expect(input).not.toBeNull();
    type(input!, "topos");
    await flush();
    await settle();
    expect(host.querySelector(".findbar")?.textContent).toContain("1 match");
    expect(host.querySelector("mark.find-hit")?.textContent).toBe("topos");
    expect(scrollSpy).toHaveBeenCalled();
    pressKey({ key: "Escape" });
    await flush();
    expect(host.querySelector("mark.find-hit")).toBeNull();
    scrollSpy.mockRestore();
  });

  it("test.search.summary.pane: multi-word searches show a summary card and right-edge pane", async () => {
    call.mockResolvedValue([{
      title: "Amazon river",
      url: "https://example.com/amazon",
      content: "The Amazon is the largest river by discharge volume in the world. It flows through South America into the Atlantic Ocean.",
      engine: "google",
    }]);
    mount();
    await flush();
    const input = host.querySelector<HTMLInputElement>("#omnibox")!;
    act(() => { input.focus(); });
    type(input, "amazon river");
    act(() => { input.closest("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    await flush();
    await flush();
    expect(host.querySelector(".ai-summary")).not.toBeNull();
    click(byText("Open pane", ".ai-summary-open"));
    await flush();
    expect(host.querySelector(".summary-pane.open")).not.toBeNull();
    expect(host.querySelector(".summary-pane")?.textContent).toContain("largest river");
    click(byLabel("Collapse AI summary"));
    await flush();
    expect(host.querySelector(".summary-pane.open")).toBeNull();
  });

  it("test.plugin.execute: a registered manifest performs its declared action after a grant", async () => {
    mount();
    await flush();
    dispatchCommand("extensions.open");
    await flush();
    const manifest = JSON.stringify({
      id: "demo.actions", name: "Demo actions", version: "1.0",
      menus: [{ label: "Open notes", action: { type: "surface", value: "workspace.notes" } }],
    });
    type(host.querySelector('textarea[aria-label="Plugin manifest JSON"]')!, manifest);
    click(byText("Validate & add"));
    await flush();
    expect(host.textContent).toContain("Demo actions");
    click(byText("Grant"));
    await flush();
    click(byText("Run", ".ext-run"));
    await flush();
    expect(host.querySelector(".ws-tab.active")?.getAttribute("data-tab")).toBe("workspace.notes");
  });

  it("test.downloads.webview: finished native downloads are recorded", async () => {
    mount();
    await flush();
    act(() => {
      window.dispatchEvent(new CustomEvent("topos:download", {
        detail: { phase: "finished", url: "https://example.com/file.pdf", path: "C:\\Downloads\\file.pdf", success: true },
      }));
    });
    await flush();
    const items = loadDownloads();
    expect(items[0]).toMatchObject({ path: "C:\\Downloads\\file.pdf", url: "https://example.com/file.pdf", action: "download" });
  });

  it("test.downloads.desktop-bridge: files opened through the bridge appear in the downloads panel", async () => {
    const pick = vi.mocked(openDialog);
    pick.mockResolvedValue("C:\\work\\brief.md");
    call.mockImplementation(async (cmd: string) => (cmd === "read_file" ? "# Brief" : undefined));
    act(() => { root.render(<Code />); });
    await flush();
    click(byText("Open file"));
    await flush();
    expect(loadDownloads().map((item) => item.name)).toContain("brief.md");
    act(() => { root.render(<SideDownloadsView />); });
    await flush();
    expect(host.textContent).toContain("brief.md");
  });
});

describe("Shell quiet-the-lies guards", () => {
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

  it("test.polish.w1.statusbar.measuredOnly: the status strip shows the ready state and measured counts only", async () => {
    localStorage.setItem("topos.history.log.v1", JSON.stringify([
      { id: "h1", kind: "search", query: "seed query", time: 1700000000000, provider: "google" },
    ]));
    saveNote({ id: "note.seed", title: "Seed note", body: "measured", tags: [] });
    mount();
    await flush();
    const status = host.querySelector(".bb-status")!.textContent || "";
    expect(status).toContain("Ready");
    expect(status).toContain("NODES");
    // The counts are the real storage lengths, not fixed samples.
    expect(status).toContain("HISTORY 1");
    expect(status).toContain("NOTES 1");
    // The fake token/wall figures never return.
    expect(status).not.toContain("TOKENS");
    expect(status).not.toContain("WALL");
    expect(status).not.toContain("12.4k");
    expect(status).not.toContain("30:00");
  });

  it("test.polish.w1.widget.hintGone: the widget page renders without the drag hint", async () => {
    mount();
    await flush();
    act(() => {
      window.dispatchEvent(new CustomEvent("topos:place-widget", {
        detail: { title: "Widget", query: "Widget", body: "" },
      }));
    });
    await flush();
    const widgetTab = [...host.querySelectorAll(".ws-tab")]
      .find((t) => (t.getAttribute("data-tab") || "").startsWith("widget."));
    expect(widgetTab).not.toBeUndefined();
    click(widgetTab!);
    await flush();
    expect(host.querySelector(".ws-tab.active")?.getAttribute("data-tab")).toMatch(/^widget\./);
    expect(host.textContent).not.toContain("Drag the widget");
  });
});

describe("Phone shell", () => {
  const desktopAgent = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36";
  const androidAgent = "Mozilla/5.0 (Linux; Android 14; Pixel 6) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36";

  function setAgent(agent: string) {
    Object.defineProperty(window.navigator, "userAgent", { configurable: true, value: agent });
  }

  beforeEach(() => {
    localStorage.clear();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    setAgent(desktopAgent);
    try { unmount(); } catch { /* already unmounted */ }
    host.remove();
  });

  it("test.android.phone.desktop: a desktop window keeps window controls and keyboard hints", async () => {
    setAgent(desktopAgent);
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
    mount();
    await flush();
    expect(host.querySelector(".app-frame")?.classList.contains("phone")).toBe(false);
    expect(host.querySelector('[aria-label="Window controls"]')).not.toBeNull();
    expect(host.textContent).toContain("Ctrl L searches");
    expect(host.querySelector(".nav-drawer.open")).toBeNull();
  });

  it("test.android.phone.drawer: an Android handset hides desktop chrome and opens the workspace drawer", async () => {
    setAgent(androidAgent);
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1080 });
    mount();
    await flush();
    const frame = host.querySelector(".app-frame");
    expect(frame?.classList.contains("phone")).toBe(true);
    expect(host.querySelector('[aria-label="Window controls"]')).toBeNull();
    expect(host.textContent).not.toContain("Ctrl L searches");
    expect(host.textContent).not.toContain("Ctrl K opens everything");
    expect(host.querySelector(".nav-drawer.open")).toBeNull();
    click(byLabel("Toggle sidebar card"));
    expect(host.querySelector(".nav-drawer.open")).not.toBeNull();
    expect(host.querySelector(".ribbon-label")?.textContent).toBeTruthy();
    click(byLabel("Close workspace menu"));
    expect(host.querySelector(".nav-drawer.open")).toBeNull();
  });
});
