import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

const winApi = vi.hoisted(() => ({
  minimize: vi.fn(async () => {}),
  toggleMaximize: vi.fn(async () => {}),
  close: vi.fn(async () => {}),
  startDragging: vi.fn(async () => {}),
  startResizeDragging: vi.fn(async (_dir: string) => {}),
  isMaximized: vi.fn(async () => false),
  onResized: vi.fn(async (_cb: () => void) => () => {}),
}));

vi.mock("@tauri-apps/api/window", () => ({ getCurrentWindow: () => winApi }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(async () => undefined) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: vi.fn(async () => {}) }));
vi.mock("@tauri-apps/api/webviewWindow", () => ({
  WebviewWindow: vi.fn(() => { throw new Error("popout unavailable"); }),
}));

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
  act(() => { el.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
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
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function flush() {
  await act(async () => {});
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
    expect(winApi.startResizeDragging).toHaveBeenCalledTimes(3);
  });

  it("test.window.scale.adapts: the A+ control raises --ui-scale", async () => {
    mount();
    await flush();
    expect(document.documentElement.style.getPropertyValue("--ui-scale")).toBe("1");
    const a11y = host.querySelector("button.aa");
    expect(a11y).not.toBeNull();
    click(a11y!);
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
