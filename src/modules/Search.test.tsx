import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import Search from "./Search";
import { clearSearchCache, readSearchCache, searchCacheKey, writeSearchCache } from "../lib/searchCache";
import { presentResults } from "../lib/searchView";
import { SEARCH_LAYOUTS } from "../lib/searchLayout";
import { searxInstance } from "../lib/tools";
import type { SearchResult } from "../lib/types";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

const call = vi.mocked(invoke);

let host: HTMLDivElement;
let root: Root;

function render(node: ReactNode) {
  act(() => { root.render(node); });
}

function query<T extends Element = HTMLElement>(selector: string): T {
  const el = host.querySelector<T>(selector);
  if (!el) throw new Error(`missing element: ${selector}`);
  return el;
}

function all(selector: string): HTMLElement[] {
  return Array.from(host.querySelectorAll<HTMLElement>(selector));
}

async function flush() {
  await act(async () => {});
}

function assertRowAnatomy(row: Element, expected: ReturnType<typeof presentResults>[number]) {
  const hostSpan = row.querySelector(".host");
  const link = row.querySelector("a");
  const snippet = row.querySelector(".snippet");
  expect(hostSpan).not.toBeNull();
  expect(link).not.toBeNull();
  expect(snippet).not.toBeNull();
  // Host, title link, snippet — in that visual order.
  expect(hostSpan!.compareDocumentPosition(link!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(link!.compareDocumentPosition(snippet!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(hostSpan!.textContent).toBe(expected.host);
  expect(link!.getAttribute("href")).toBe(expected.url);
  expect(link!.textContent).toBe(expected.title);
  expect(snippet!.textContent).toBe(expected.snippet);
  // No rank number, engine chip or full-URL line.
  expect(row.querySelector(".rank, .result-rank, .reader-index")).toBeNull();
  expect(row.querySelector(".engine")).toBeNull();
  expect(row.querySelector(".url")).toBeNull();
}

describe("test.w3 search page", () => {
  beforeEach(() => {
    localStorage.clear();
    clearSearchCache();
    call.mockReset();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it("test.w3.search.no-query-form: the results page renders no form or input", async () => {
    call.mockResolvedValue([{ title: "Paris", url: "https://x.test", content: "City", engine: "google" }]);
    render(<Search initialQuery="paris" provider="google" onOpenResult={() => {}} />);
    await flush();
    expect(query(".search-module")).not.toBeNull();
    expect(host.querySelector(".search-module form, .search-module input")).toBeNull();

    render(<Search onOpenResult={() => {}} />);
    await flush();
    expect(host.querySelector(".search-module form, .search-module input")).toBeNull();
    expect(host.textContent).toContain("Search from the address bar");
  });

  it("test.w3.search.no-provider-select.results-page: no select on the results page", async () => {
    call.mockResolvedValue([{ title: "Paris", url: "https://x.test", content: "City", engine: "google" }]);
    render(<Search initialQuery="paris" provider="google" onOpenResult={() => {}} />);
    await flush();
    expect(all(".search-module .result").length).toBeGreaterThan(0);
    expect(host.querySelector(".search-module select")).toBeNull();

    render(<Search initialQuery="paris" provider="duckduckgo" onOpenResult={() => {}} />);
    await flush();
    expect(host.querySelector(".search-module select")).toBeNull();
  });

  it("test.w3.search.provider-still-wired: the stored provider drives the search", async () => {
    const instance = searxInstance();
    const rows: SearchResult[] = [{ title: "Paris", url: "https://x.test", content: "City", engine: "duckduckgo" }];
    writeSearchCache(searchCacheKey("duckduckgo", instance, "paris"), rows);
    render(<Search initialQuery="paris" provider="duckduckgo" onOpenResult={() => {}} />);
    await flush();
    // Cache hit: no refetch, the stored provider labels the status line.
    expect(call).not.toHaveBeenCalled();
    expect(query(".search-status").textContent).toContain("DuckDuckGo");

    const fresh: SearchResult[] = [{ title: "Paris by Google", url: "https://g.test", content: "City", engine: "google" }];
    call.mockResolvedValue(fresh);
    render(<Search initialQuery="paris" provider="google" onOpenResult={() => {}} />);
    await flush();
    // The provider change re-keys the cache and fetches for the new provider.
    expect(call).toHaveBeenCalledWith("web_search", expect.objectContaining({ query: "paris", limit: 50 }));
    expect(query(".search-status").textContent).toContain("Google");
    expect(query(".result a").textContent).toContain("Paris by Google");
    expect(readSearchCache(searchCacheKey("duckduckgo", instance, "paris"))).toBeNull();
    expect(readSearchCache(searchCacheKey("google", instance, "paris"))).toEqual(fresh);
  });

  it("test.w3.search.rows-presentResults: every layout renders presentResults rows", async () => {
    const rows: SearchResult[] = [
      { title: "Paris travel " + "guide ".repeat(30), url: "https://www.example.com/paris", content: "Everything about Paris. " + "Detail ".repeat(40), engine: "google" },
      { title: "Duplicate entry", url: "https://www.example.com/paris", content: "same page twice", engine: "bing" },
      { title: "Not a web page", url: "ftp://files.example.com/paris", content: "skipped", engine: "google" },
      { title: "Third source", url: "https://third.test/page", content: "", engine: "searxng" },
    ];
    const expected = presentResults(rows);
    expect(expected).toHaveLength(2);
    call.mockResolvedValue(rows);
    const onOpenResult = vi.fn();

    for (const { id } of SEARCH_LAYOUTS) {
      render(<Search initialQuery="paris" provider="google" layout={id} onOpenResult={onOpenResult} />);
      await flush();
      const container = query(".results [data-layout]");
      expect(container.getAttribute("data-layout")).toBe(id);
      if (id === "split") {
        // Split: the list row shows host + title; the preview pane shows the
        // title link + snippet of the same presented row.
        const listRows = all(".search-split-list .result");
        expect(listRows).toHaveLength(expected.length);
        listRows.forEach((row, i) => {
          expect(row.querySelector(".host")?.textContent).toBe(expected[i].host);
          expect(row.textContent).toContain(expected[i].title);
          expect(row.querySelector(".engine")).toBeNull();
          expect(row.querySelector(".result-rank")).toBeNull();
        });
        const preview = query(".search-preview");
        expect(preview.querySelector("a")?.getAttribute("href")).toBe(expected[0].url);
        expect(preview.querySelector("a")?.textContent).toBe(expected[0].title);
        expect(preview.textContent).toContain(expected[0].snippet);
      } else {
        const rendered = all("[data-layout] .result");
        expect(rendered).toHaveLength(expected.length);
        rendered.forEach((row, i) => assertRowAnatomy(row, expected[i]));
      }
    }
  });

  it("test.w3.search.one-status-line: the status region is a single span with the count", async () => {
    const rows: SearchResult[] = [
      { title: "Paris", url: "https://x.test", content: "City", engine: "google" },
      { title: "Paris again", url: "https://y.test", content: "City", engine: "google" },
    ];
    call.mockResolvedValue(rows);
    render(<Search initialQuery="paris" provider="duckduckgo" onOpenResult={() => {}} />);
    await flush();
    const status = query(".search-status");
    expect(status.querySelectorAll("span")).toHaveLength(1);
    expect(status.querySelector(".search-note")).toBeNull();
    expect(status.textContent).toContain("2 results");
    expect(status.textContent).toContain("paris");
    expect(status.textContent).toContain("DuckDuckGo");
  });
});
