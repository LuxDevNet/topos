// Wave 8 "Focus and keys" — items 11, 12, 13. Deterministic: jsdom, no
// network, no clock, no randomness. Patterned after src/shell.test.tsx.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import App from "./App";
import { scrollToFindHit } from "./lib/findInPage";
import { loadBookmarks } from "./lib/bookmarks";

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

// The find helper is the production implementation; the spy only records the
// call so the test can assert the shell still scrolls the first match (index
// 0) through the existing src/lib/findInPage code path.
vi.mock("./lib/findInPage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./lib/findInPage")>();
  return { ...actual, scrollToFindHit: vi.fn(actual.scrollToFindHit) };
});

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

async function flush() {
  await act(async () => {});
}

/** Let jsdom run queued animation frames (16ms timer) before asserting. */
async function settle() {
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 25)); });
}

describe("Wave 8 keys", () => {
  beforeEach(() => {
    localStorage.clear();
    call.mockReset();
    call.mockResolvedValue(undefined);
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

  it("test.w8.keys.ctrl-t.new-tab: Ctrl+T opens a new-tab surface tab and activates it", async () => {
    mount();
    await flush();
    click(byLabel("Notes"));
    await flush();
    expect(host.querySelector(".ws-tab.active")?.getAttribute("data-tab")).toBe("workspace.notes");
    const before = host.querySelectorAll(".ws-tab").length;

    pressKey({ key: "t", ctrlKey: true });
    await flush();

    expect(host.querySelectorAll(".ws-tab").length).toBe(before + 1);
    expect(host.querySelector(".ws-tab.active")?.getAttribute("data-tab")).toBe("browser.viewport");
    expect(document.activeElement).toBe(host.querySelector("#omnibox"));
  });

  it("test.w8.keys.ctrl-w.close-active-tab: Ctrl+W closes the active tab through closeTab", async () => {
    localStorage.setItem("topos.workspace.v2", JSON.stringify({
      tabs: [
        { id: "tab.a", location: { kind: "surface", id: "browser.viewport" } },
        { id: "tab.b", location: { kind: "surface", id: "workspace.notes" } },
      ],
      activeTabId: "tab.b",
      groups: [],
      nav: {
        "tab.a": { entries: ["browser.viewport"], index: 0 },
        "tab.b": { entries: ["workspace.notes"], index: 0 },
      },
    }));
    mount();
    await flush();
    expect(host.querySelector(".ws-tab.active")?.getAttribute("data-tab")).toBe("workspace.notes");

    pressKey({ key: "w", ctrlKey: true });
    await flush();

    // closeTabState semantics: the closed tab is gone, the previous tab is active.
    expect(host.querySelector('.ws-tab[data-tab="workspace.notes"]')).toBeNull();
    expect(host.querySelector(".ws-tab.active")?.getAttribute("data-tab")).toBe("browser.viewport");
  });

  it("test.w8.keys.ctrl-enter.canvas-runs-graph: Ctrl+Enter on the canvas runs the seeded graph", async () => {
    localStorage.setItem("topos.graph", JSON.stringify({
      nodes: [
        { id: "n.in", kind: "input", label: "Seed", x: 40, y: 40, value: "run-ok" },
        { id: "n.code", kind: "code", label: "Echo", x: 280, y: 40, value: 'return input + "!";' },
      ],
      edges: [{ id: "e.1", from: "n.in", to: "n.code" }],
    }));
    localStorage.setItem("topos.workspace.v2", JSON.stringify({
      tabs: [{ id: "tab.c", location: { kind: "surface", id: "workspace.canvas" } }],
      activeTabId: "tab.c",
      groups: [],
      nav: { "tab.c": { entries: ["workspace.canvas"], index: 0 } },
    }));
    mount();
    await flush();
    expect(host.querySelector(".canvas")).not.toBeNull();
    expect(host.querySelector(".runlog")?.textContent || "").not.toContain("run-ok!");

    pressKey({ key: "Enter", ctrlKey: true });
    await settle();

    // The existing run path in src/modules/Canvas.tsx produced run results.
    const runlog = host.querySelector(".runlog")?.textContent || "";
    expect(runlog).toContain("Seed");
    expect(runlog).toContain("Echo");
    expect(runlog).toContain("run-ok!");
    expect(host.querySelector(".runlog .log.ok")).not.toBeNull();
  });

  it("test.w8.keys.registry.matches-handler: every registry command key resolves to a handler branch", () => {
    const registry = JSON.parse(readFileSync(resolve(process.cwd(), "src/assets/design/registry.json"), "utf8"));
    const app = readFileSync(resolve(process.cwd(), "src/App.tsx"), "utf8");
    // Parity table lives here, not in a runtime module: registry key -> the
    // branch pattern in App's single global keyboard handler / runCommand.
    const branch: Record<string, string> = {
      "palette.open": 'c && k === "k"',
      "omnibox.focus": 'c && k === "l"',
      "search.focus": 'c && k === "/"',
      "find.in.page": 'c && k === "f"',
      "nav.back": 'e.altKey && e.key === "ArrowLeft"',
      "nav.forward": 'e.altKey && e.key === "ArrowRight"',
      "nav.reload": 'c && k === "r"',
      "nav.home": 'e.altKey && e.key === "Home"',
      "bookmark.toggle": 'c && k === "d"',
      "shell.bookmarksbar.toggle": 'c && e.altKey && k === "m"',
      "shell.bottombar.toggle": 'c && k === "b"',
      "shell.sidebar.toggle": 'c && e.shiftKey && k === "b"',
      "surface.previous": 'c && e.key === "Tab"',
      "surface.next": 'c && e.key === "Tab"',
      "tab.new": 'c && k === "t"',
      "tab.close": 'c && k === "w"',
      "note.new": 'c && k === "n"',
      "canvas.run": 'c && e.key === "Enter"',
      "theme.toggle": 'c && e.shiftKey && k === "e"',
      "contrast.toggle": 'c && e.shiftKey && k === "h"',
      "motion.toggle": 'c && e.shiftKey && k === "m"',
      "settings.open": 'c && e.shiftKey && k === "a"',
      "overlay.close": 'e.key === "Escape"',
    };
    const commands = Object.entries(registry.commands as Record<string, { label: string; key: string }>);
    expect(commands.length).toBeGreaterThanOrEqual(Object.keys(branch).length);
    for (const [id, command] of commands) {
      const pattern = branch[id];
      expect(pattern, `parity table entry for ${id} (${command.key})`).toBeTruthy();
      expect(app, `${id} (${command.key}) branch must exist in the App key handler`).toContain(pattern);
    }
    // The three Wave 8 keys are declared exactly as the handler implements them.
    const ids = registry.commands as Record<string, { key: string }>;
    expect(ids["tab.new"].key).toBe("Ctrl+T");
    expect(ids["tab.close"].key).toBe("Ctrl+W");
    expect(ids["canvas.run"].key).toBe("Ctrl+Enter");
  });

  it("test.w8.find.scroll-first-match-count-stays: count stays and the first match scrolls into view", async () => {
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

    const findbar = host.querySelector(".findbar");
    expect(findbar?.textContent).toContain("1 match");
    // The existing helper ran for the first hit: App calls it with the root
    // only, so the helper's index default (0) applies.
    expect(scrollToFindHit).toHaveBeenCalledTimes(1);
    expect(vi.mocked(scrollToFindHit).mock.calls[0]).toHaveLength(1);
    expect(scrollSpy).toHaveBeenCalled();
    // The count is unchanged by the scroll.
    expect(findbar?.textContent).toContain("1 match");
    // No next/previous index navigation UI exists in the findbar.
    const buttons = [...findbar!.querySelectorAll("button")].map((b) => (b.textContent || "").toLowerCase());
    expect(buttons.some((text) => /next|prev/.test(text))).toBe(false);
    // The external webview_find invoke path stays out of jsdom (isTauriRuntime false).
    expect(call).not.toHaveBeenCalledWith("webview_find", expect.anything());

    pressKey({ key: "Escape" });
    await flush();
    expect(host.querySelector(".findbar")).toBeNull();
    expect(host.querySelector("mark.find-hit")).toBeNull();
    scrollSpy.mockRestore();
  });

  it("test.w8.star.chip-on-visible-bookmark-bar: the star drives a chip on the visible bookmark bar", async () => {
    localStorage.setItem("topos.bookmarks.visible", "true");
    mount();
    await flush();
    expect(host.querySelector(".bookmarks-bar")).not.toBeNull();

    click(byLabel("Bookmark this page"));
    await flush();
    const chip = host.querySelector<HTMLElement>('.bm-chip[title="topos://newtab"]');
    expect(chip).not.toBeNull();
    expect(loadBookmarks().some((b) => b.url === "topos://newtab")).toBe(true);

    click(byLabel("Bookmark this page"));
    await flush();
    expect(host.querySelector('.bm-chip[title="topos://newtab"]')).toBeNull();
    expect(loadBookmarks().some((b) => b.url === "topos://newtab")).toBe(false);
    // Persistence is the existing bookmarks store (localStorage), nothing else.
    const raw = localStorage.getItem("topos.bookmarks.store.v1");
    expect(raw).not.toContain("topos://newtab");
  });
});
