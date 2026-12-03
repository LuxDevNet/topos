import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NewTabView, SettingsView, ExtensionsView, SideDownloadsView } from "./PageViews";
import BrainView from "./modules/Brain";
import HistoryView from "./modules/History";
import { DEFAULT_DESIGN } from "./lib/designCustom";
import { clearSearchCache } from "./lib/searchCache";
import type { HistoryEntry } from "./lib/history";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(async () => undefined) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: vi.fn(async () => {}) }));
vi.mock("@tauri-apps/api/webviewWindow", () => ({
  WebviewWindow: vi.fn(() => { throw new Error("popout unavailable"); }),
}));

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

describe("Wave 1 quiet-the-lies guards", () => {
  beforeEach(() => {
    localStorage.clear();
    clearSearchCache();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it("test.polish.w1.newtab.cardGone: the new tab keeps search and shortcuts, no poster card", () => {
    render(<NewTabView recentSearches={["paris"]} onRunSearch={() => {}} onOpenPalette={() => {}} />);
    expect(query<HTMLInputElement>('input[aria-label="Home search"]')).not.toBeNull();
    expect(query(".nt-foot")).not.toBeNull();
    expect(host.textContent).toContain("Ctrl L searches");
    expect(host.textContent).not.toContain("Why it feels good");
  });

  it("test.polish.w1.settings.realControlsOnly: settings renders real controls, no poster rows", () => {
    const noop = () => {};
    render(<SettingsView ethosMode="auto" setEthosMode={noop}
      design={DEFAULT_DESIGN} onDesign={noop} provider="google" onProvider={noop}
      layout="cards" onLayout={noop} onOpenDesign={noop} onOpenAgent={noop} onOpenHistory={noop}
      onClearHistory={noop} onResetBookmarks={noop} a11y={{ hc: false, motion: false }}
      onToggleContrast={noop} onToggleMotion={noop} onScale={noop}
      historyCount={0} bookmarkCount={0} noteCount={0} version="0.3.0" />);
    // The settings lead sentence is gone.
    expect(host.textContent).not.toContain("Workspace behavior");
    // The real controls are present: ethos mode, contrast, motion, scale, theme entry.
    expect(query(".modes")).not.toBeNull();
    expect(query('button[aria-pressed="false"]')?.textContent).toBe("High contrast");
    expect(all("button").some((b) => b.textContent === "Reduce motion")).toBe(true);
    expect(all("button").some((b) => b.textContent === "Design tokens")).toBe(true);
    // The poster rows are gone: no static grants table, no registry-recitation facts.
    expect(host.querySelector("table.tbl")).toBeNull();
    expect(host.textContent).not.toContain("grant required");
    expect(host.textContent).not.toContain("Focus ring");
    expect(host.textContent).not.toContain("Min target");
    expect(host.textContent).not.toContain("Nodes / run");
    expect(host.textContent).not.toContain("Wall clock");
    expect(host.textContent).not.toContain("Motion");
    // The contentless Advanced tab is gone with its poster sections.
    expect(all(".settings-tabs button").map((b) => b.textContent)).toEqual([
      "General", "Search", "Privacy & data",
    ]);
    // Numbers that remain are live state: the current scale and the section counts.
    expect(host.textContent).toContain(Math.round(DEFAULT_DESIGN.scale * 100) + "%");
    expect(host.textContent).toContain("Notes 0");
    expect(host.textContent).toContain("History 0");
  });

  it("test.polish.w1.extensions.noStableIdColumn: the default table is label/group, no id or validation column", () => {
    const noop = () => {};
    const props = {
      setRegTab: noop, grants: [], onSetGrant: noop, onGrantCapability: noop,
      manifests: [], onAddManifest: () => "ok", onRemoveManifest: noop,
      macros: [], onRemoveMacro: noop,
    };
    render(<ExtensionsView regTab="modules" {...props} />);
    const headers = all(".ext-table th").map((th) => th.textContent);
    expect(headers).toContain("Label");
    expect(headers).toContain("Group");
    expect(headers).not.toContain("ID");
    expect(headers).not.toContain("Validation");
    // The first data cell is the label, not a code stable id.
    const firstRow = query(".ext-table tbody tr");
    expect(firstRow.querySelector("td code")).toBeNull();
    expect(firstRow.querySelector("td")?.textContent?.trim().length).toBeGreaterThan(0);
    // Rows still render at the default table.
    expect(all(".ext-table tbody tr").length).toBeGreaterThan(0);
  });

  it("test.polish.w1.memory.realDataOnly: the memory page is the empty state with computed zero counts", () => {
    render(<BrainView />);
    // Empty storage renders the empty states, not canned rows.
    expect(host.textContent).toContain("No memories in this view");
    expect(host.textContent).toContain("No topics yet");
    expect(host.textContent).toContain("No entries");
    expect(host.textContent).toContain("0 memories");
    expect(host.textContent).not.toContain("12 items");
    // The memory lead sentence is gone.
    expect(host.textContent).not.toContain("Local knowledge");
  });

  it("test.polish.w1.downloads.emptyState: an empty download store shows the empty state and no installer rows", () => {
    render(<SideDownloadsView />);
    expect(host.textContent).toContain("No downloads yet");
    expect(all(".download-item")).toHaveLength(0);
    expect(host.textContent).not.toContain("ARM64");
    expect(host.textContent).not.toContain("Topos-0.1.0");
  });

  it("test.polish.w1.history.noFakeStatus: real entries render without a visited status; empty when empty", () => {
    const noop = () => {};
    const t0 = new Date(2026, 0, 1, 12, 0).getTime();
    const entries: HistoryEntry[] = [
      { id: "h1", kind: "search", query: "paris hotels", provider: "google", time: t0 },
      { id: "h2", kind: "open", query: "paris hotels", url: "https://example.com/paris", host: "example.com", provider: "google", time: t0 + 1000 },
    ];
    const props = {
      projects: [], activeProjectId: "", topicNames: {},
      onRunSearch: noop, onOpenEntry: noop, onClear: noop,
      onCreateProject: noop, onSetActiveProject: noop, onRenameProject: noop,
      onRenameTopic: noop, onOpenCanvas: noop,
    };
    render(<HistoryView entries={entries} {...props} />);
    expect(all(".history-entry")).toHaveLength(2);
    expect(host.textContent).toContain("paris hotels");
    expect(host.textContent).not.toContain("visited");

    render(<HistoryView entries={[]} {...props} />);
    expect(query(".history-empty")).not.toBeNull();
    expect(all(".history-entry")).toHaveLength(0);
  });
});
