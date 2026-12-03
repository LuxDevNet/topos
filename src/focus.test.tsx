// Wave 8 "Focus and keys" — items 4 and 29. Deterministic: jsdom, no network,
// no clock, no randomness. Patterned after src/shell.test.tsx.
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

async function flush() {
  await act(async () => {});
}

/** Let jsdom run queued animation frames (16ms timer) before asserting. */
async function settle() {
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 25)); });
}

describe("Wave 8 focus", () => {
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

  it("test.w8.focus.tool-control-focused-viewport-not-focused: every opened tool takes focus, never the viewport wrapper", async () => {
    mount();
    await flush();
    const viewport = () => host.querySelector<HTMLElement>("#pageViewport")!;

    // Notes: the note body textarea is the primary control.
    click(byLabel("Notes"));
    await settle();
    expect(document.activeElement).not.toBe(viewport());
    expect((document.activeElement as HTMLElement).matches(".notes textarea")).toBe(true);

    // Code: focus lands inside the IDE's primary control (the CodeMirror
    // content when a file is open, otherwise the empty-state action).
    click(byLabel("Code"));
    await settle();
    expect(document.activeElement).not.toBe(viewport());
    expect((document.activeElement as HTMLElement).closest(".ide")).not.toBeNull();

    // Canvas: the canvas pane itself is the control (tabIndex={0}).
    click(byLabel("Canvas"));
    await settle();
    expect(document.activeElement).not.toBe(viewport());
    expect(document.activeElement).toBe(host.querySelector(".canvas"));

    // Search: the omnibox is the search surface's input.
    pressKey({ key: "2", ctrlKey: true });
    await settle();
    expect(document.activeElement).not.toBe(viewport());
    expect(document.activeElement).toBe(host.querySelector("#omnibox"));

    // The Ctrl+F find-input focus effect (findInputRef rAF) is untouched.
    pressKey({ key: "f", ctrlKey: true });
    await settle();
    expect(document.activeElement).toBe(host.querySelector(".findbar input"));
    pressKey({ key: "Escape" });
    await flush();
  });

  it("test.w8.focus.one-ring-no-extra-halos: one focus ring remains, extra halos removed", () => {
    const css = readFileSync(resolve(process.cwd(), "src/App.css"), "utf8");

    const escapeSelector = (selector: string) => selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    function rule(selector: string): string {
      const match = css.match(new RegExp(`(?:^|\\n)\\s*${escapeSelector(selector)}\\s*\\{([^}]*)\\}`, "m"));
      if (!match) throw new Error(`missing CSS rule: ${selector}`);
      return match[1].replace(/\s+/g, " ").trim();
    }

    // The declared ring survives untouched.
    expect(css).toMatch(/:focus-visible\{outline:2px solid var\(--function\);outline-offset:2px\}/);

    // The three extra 0 0 0 1px halos are gone; border-color selected states stay.
    for (const selector of [".node.selected", ".theme-card.on", '.layout-card[aria-pressed="true"]']) {
      const body = rule(selector);
      expect(body).toContain("border-color:var(--function)");
      expect(body).not.toContain("0 0 0 1px");
      expect(css).not.toMatch(new RegExp(`${escapeSelector(selector)}\\s*\\{[^}]*box-shadow:0 0 0 1px`));
    }

    // Out of scope, must survive: the inset ws-tab ring, the picker highlight
    // and the canvas node's 1.5px depth shadow.
    expect(rule(".ws-tab.selected")).toContain("box-shadow:inset 0 0 0 1px var(--function)");
    expect(rule(".picker-highlight")).toContain("box-shadow:0 0 0 1px rgba(9,24,25,.6)");
    expect(rule(".canvas .node.rf-node.selected")).toContain("0 0 0 1.5px var(--function)");
  });
});
