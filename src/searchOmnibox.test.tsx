import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { webSearch } from "./lib/tools";
import { clearSearchCache } from "./lib/searchCache";
import type { SearchResult } from "./lib/types";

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

// Keep the real provider wiring; only the network side of webSearch is a spy.
vi.mock("./lib/tools", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./lib/tools")>();
  return { ...actual, webSearch: vi.fn(async () => [] as SearchResult[]) };
});

const mockedWebSearch = vi.mocked(webSearch);

let host: HTMLDivElement;
let root: Root;

function mount() {
  act(() => { root.render(<App />); });
}

function unmount() {
  try { act(() => root.unmount()); } catch { /* already unmounted */ }
}

function byLabel(label: string): HTMLElement {
  const el = host.querySelector<HTMLElement>(`[aria-label="${label}"]`);
  if (!el) throw new Error(`missing element with aria-label: ${label}`);
  return el;
}

function click(el: Element) {
  act(() => { el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); });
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

describe("test.w3 omnibox", () => {
  beforeEach(() => {
    localStorage.clear();
    clearSearchCache();
    Object.values(winApi).forEach((fn) => fn.mockReset());
    winApi.isMaximized.mockResolvedValue(false);
    winApi.onResized.mockResolvedValue(() => {});
    mockedWebSearch.mockReset();
    mockedWebSearch.mockImplementation(async () => [] as SearchResult[]);
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    unmount();
    host.remove();
  });

  it("test.w3.omnibox.submit-opens-results: submitting the omnibox opens the one list", async () => {
    const rows: SearchResult[] = [
      { title: "Paris travel guide", url: "https://www.example.com/paris", content: "All about Paris", engine: "google" },
      { title: "Paris hotels", url: "https://hotels.test/", content: "Stays in Paris", engine: "duckduckgo" },
    ];
    mockedWebSearch.mockResolvedValue(rows);
    mount();
    await flush();

    const omnibox = byLabel("Search or enter address");
    type(omnibox, "paris");
    act(() => {
      omnibox.closest("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    await flush();

    expect(mockedWebSearch).toHaveBeenCalledWith("paris", 50);
    // The submit lands on the search surface and renders the list.
    expect(host.querySelector(".search-module")).not.toBeNull();
    const results = host.querySelectorAll(".results .result");
    expect(results.length).toBeGreaterThan(0);
    const resultHosts = Array.from(host.querySelectorAll(".results .result .host")).map((el) => el.textContent);
    expect(resultHosts).toEqual(["example.com", "hotels.test"]);
    expect(host.querySelector(".results")?.textContent).toContain("Paris travel guide");
    // No provider select anywhere on the results page or in the omnibox...
    expect(host.querySelector(".omni-provider")).toBeNull();
    expect(host.querySelector("form.omnibox select")).toBeNull();
    expect(host.querySelector(".search-module select")).toBeNull();
    // ...but the stored provider is still changeable from the profile menu.
    click(byLabel("Profile and appearance"));
    expect(host.querySelector('select[aria-label="Search provider"]')).not.toBeNull();
  });
});
