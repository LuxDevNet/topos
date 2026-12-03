import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import Icon from "./Icon";
import ElementPicker from "./ElementPicker";
import Browser from "./modules/Browser";
import Search from "./modules/Search";
import Agent from "./modules/Agent";
import Notes from "./modules/Notes";
import Code from "./modules/Code";
import Canvas from "./modules/Canvas";
import DesignView from "./DesignView";
import ContextMenu from "./ContextMenu";
import HistoryView from "./modules/History";
import { NewTabView, SettingsView, MemoryView, SideDownloadsView, ExtensionsView } from "./PageViews";
import { DEFAULT_DESIGN } from "./lib/designCustom";
import { clearSearchCache } from "./lib/searchCache";
import type { HistoryEntry } from "./lib/history";
import { listNotes } from "./lib/storage";
import type { MenuItem } from "./lib/menu";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: vi.fn(async () => {}) }));
vi.mock("@tauri-apps/api/webviewWindow", () => ({
  WebviewWindow: vi.fn(() => { throw new Error("popout unavailable"); }),
}));

const call = vi.mocked(invoke);
const pick = vi.mocked(openDialog);
const save = vi.mocked(saveDialog);
const opener = vi.mocked(openUrl);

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

function byText(text: string, selector = "button"): HTMLElement {
  const el = all(selector).find((e) => e.textContent?.includes(text));
  if (!el) throw new Error(`missing ${selector} containing: ${text}`);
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

function key(el: Element, value: string) {
  act(() => { el.dispatchEvent(new KeyboardEvent("keydown", { key: value, bubbles: true })); });
}

describe("Topos surfaces", () => {
  beforeEach(() => {
    localStorage.clear();
    clearSearchCache();
    call.mockReset();
    pick.mockReset();
    save.mockReset();
    opener.mockReset();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it("renders icons for known and unknown names", () => {
    render(<><Icon name="globe" /><Icon name="does-not-exist" /></>);
    expect(all("svg")).toHaveLength(2);
  });

  it("normalizes browser urls and falls back to the system browser for pop-outs", () => {
    render(<Browser initialUrl="https://example.test" />);
    expect(query<HTMLIFrameElement>("iframe").src).toContain("https://example.test/");
    type(query("input"), "example.org/path");
    click(byText("Go"));
    expect(query<HTMLIFrameElement>("iframe").getAttribute("src")).toBe("https://example.org/path");
    click(byText("Open in new window"));
    expect(opener).toHaveBeenCalledWith("https://example.org/path");
  });

  it("renders results without a second search chrome", async () => {
    clearSearchCache();
    call.mockResolvedValue([{ title: "Paris", url: "https://x.test", content: "City", engine: "google" }]);
    const onOpenResult = vi.fn();
    render(<Search initialQuery="paris" provider="google" layout="cards" onOpenResult={onOpenResult} />);
    await act(async () => {});
    expect(query(".result-title, .result a").textContent).toContain("Paris");
    const row = query(".result");
    expect(row.querySelector(".host")?.textContent).toBe("x.test");
    expect(row.querySelector("a")?.getAttribute("href")).toBe("https://x.test");
    expect(row.querySelector(".snippet")?.textContent).toBe("City");
    // The row is host, title link, snippet: no rank number, engine chip or URL line.
    expect(host.querySelector(".engine")).toBeNull();
    expect(host.querySelector(".rank, .result-rank, .reader-index")).toBeNull();
    expect(host.querySelector(".result .url")).toBeNull();
    expect(query(".search-status").textContent).toContain("Google");
    // The page owns results only: no input, provider box, instance box or layout row.
    expect(all("input")).toHaveLength(0);
    expect(all("select")).toHaveLength(0);
    expect(host.querySelector(".layout-switch")).toBeNull();
    expect(host.querySelector(".bar")).toBeNull();
    click(query(".result a"));
    expect(onOpenResult).toHaveBeenCalledWith(expect.objectContaining({ url: "https://x.test", title: "Paris" }));

    const layouts = [
      ["compact", ".search-compact"],
      ["magazine", ".search-magazine"],
      ["split", ".search-split"],
      ["reader", ".search-reader"],
      ["classic", ".search-classic"],
      ["cards", ".search-cards"],
    ] as const;
    for (const [id, selector] of layouts) {
      render(<Search initialQuery="paris" provider="google" layout={id} onOpenResult={onOpenResult} />);
      await act(async () => {});
      expect(query(".results " + selector).getAttribute("data-layout")).toBe(id);
    }
    expect(query(".search-cards .result a").textContent).toContain("Paris");
    expect(host.querySelector(".ai-summary")).toBeNull();
  });

  it("shows a search empty state without its own chrome", () => {
    const onRunSearch = vi.fn();
    render(<Search recentSearches={["paris"]} onRunSearch={onRunSearch} onOpenResult={() => {}} />);
    expect(host.textContent).toContain("Search from the address bar");
    expect(all("input")).toHaveLength(0);
    expect(host.querySelector(".search-module .bar")).toBeNull();
    click(byText("paris", ".search-recent button"));
    expect(onRunSearch).toHaveBeenCalledWith("paris");
  });

  it("creates notes, previews markdown and searches them", () => {
    render(<Notes />);
    const inputs = all("input");
    type(inputs[1], "Meeting");
    type(query("textarea"), "**hello** world");
    click(byText("Save"));
    expect(listNotes().map((n) => n.title)).toEqual(["Meeting"]);
    click(byText("Preview"));
    expect(query(".markdown strong").textContent).toBe("hello");
    type(query(".note-search"), "Meeting");
    expect(all(".note-item")).toHaveLength(1);
  });

  it("test.code.ide: opens, edits and saves code files through the native bridge", async () => {
    pick.mockResolvedValue("/tmp/a.ts");
    save.mockResolvedValue("/tmp/b.ts");
    localStorage.setItem("topos.ide.formatOnSave", "false");
    call.mockImplementation(async (cmd: string) => (cmd === "read_file" ? "const x = 1;" : undefined));
    render(<Code />);
    click(byText("Open file"));
    await act(async () => {});
    expect(query<HTMLTextAreaElement>("textarea").value).toBe("const x = 1;");
    expect(all(".ide-tab")).toHaveLength(1);
    expect(query(".ide-gutter").textContent).toContain("1");
    expect(query(".ide-status").textContent).toContain("TypeScript");
    type(query("textarea"), "const x = 2;");
    click(byText("Save"));
    await act(async () => {});
    expect(call).toHaveBeenCalledWith("write_file", { path: "/tmp/a.ts", content: "const x = 2;" });
    click(byText("Save as"));
    await act(async () => {});
    expect(save).toHaveBeenCalledWith({ defaultPath: "untitled.txt" });
    expect(call).toHaveBeenCalledWith("write_file", { path: "/tmp/b.ts", content: "const x = 2;" });
  });

  it("adds canvas nodes and runs the default workflow", async () => {
    call.mockResolvedValue(JSON.stringify([{ title: "R", url: "https://x.test", content: "c", engine: "google" }]));
    render(<Canvas />);
    const before = all(".node").length;
    click(byText("+ note"));
    expect(all(".node")).toHaveLength(before + 1);
    click(byText("Run"));
    await act(async () => {});
    expect(all(".runlog .log").length).toBeGreaterThan(0);
    expect(JSON.parse(localStorage.getItem("topos.graph")!)).toBeTruthy();
  });

  it("test.canvas.infinite.pan: pans, zooms and spawns nodes in an unbounded canvas", () => {
    render(<Canvas />);
    const canvas = query(".canvas");
    Object.defineProperty(canvas, "getBoundingClientRect", {
      value: () => ({ left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600, x: 0, y: 0, toJSON: () => ({}) }),
    });
    const world = query(".canvas-world");
    const initial = world.style.transform;
    act(() => {
      canvas.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 300, clientY: 200 }));
      canvas.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: 350, clientY: 250 }));
      canvas.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientX: 350, clientY: 250 }));
    });
    expect(world.style.transform).not.toBe(initial);
    expect(world.style.transform).toContain("translate(130px, 110px)");

    act(() => {
      canvas.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: -120, clientX: 300, clientY: 200 }));
    });
    expect(query(".zoom").textContent).not.toBe("100%");

    const before = JSON.parse(localStorage.getItem("topos.graph")!).nodes.length;
    click(byText("+ note"));
    const after = JSON.parse(localStorage.getItem("topos.graph")!).nodes;
    expect(after).toHaveLength(before + 1);
    expect(after[after.length - 1].x).toBeGreaterThan(100);
  });

  it("test.canvas.inspector: collapses the inspector and shows graph JSON", () => {
    render(<Canvas />);
    expect(query(".inspector")).not.toBeNull();
    click(byText("Inspector"));
    expect(host.querySelector(".inspector")).toBeNull();
    click(byText("JSON"));
    expect(query(".canvas-json").textContent).toContain('"nodes"');
  });

  it("test.canvas.json-modes: a selected node does not replace graph JSON", () => {
    render(<Canvas />);
    click(byText("+ note"));
    click(byText("JSON"));
    const graphJson = query(".canvas-json").textContent || "";
    expect(graphJson).toContain('"nodes"');
    expect(graphJson).toContain('"edges"');
    click(byText("Node JSON"));
    const nodeJson = query(".canvas-json").textContent || "";
    expect(nodeJson).toContain('"kind": "note"');
    expect(nodeJson).not.toContain('"edges"');
  });

  it("test.canvas.llm.fields: LLM nodes expose prompt, system, soul and variables and external nodes land", async () => {
    render(<Canvas />);
    click(byText("+ llm"));
    expect(host.textContent).toContain("System prompt");
    expect(host.textContent).toContain("Soul");
    expect(host.textContent).toContain("Variables (key=value per line)");
    act(() => {
      window.dispatchEvent(new CustomEvent("topos:canvas-node", {
        detail: { id: "external-1", kind: "note", label: "From menu", x: 10, y: 10, value: "selection text" },
      }));
    });
    expect(query('[data-node-id="external-1"]')).not.toBeNull();
    expect(host.textContent).toContain("From menu");
  });

  it("test.canvas.llm.run: an LLM node calls the configured model and shows its output", async () => {
    localStorage.setItem("topos.agent.key", "test-key");
    call.mockResolvedValue(JSON.stringify({ choices: [{ message: { content: "llm answer" } }] }));
    render(<Canvas />);
    click(byText("+ llm"));
    type(query('textarea[placeholder="Write about {{input}} for {{audience}}"]'), "Say hi");
    click(byText("Run"));
    await act(async () => {
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });
    expect(call).toHaveBeenCalledWith("llm_chat", expect.objectContaining({
      body: expect.objectContaining({ messages: expect.arrayContaining([expect.objectContaining({ role: "user", content: "Say hi" })]) }),
    }));
    expect(host.textContent).toContain("llm answer");
  });

  it("test.ide.new-page: the IDE creates a page and exposes Prettier formatting", async () => {
    render(<Code />);
    click(byText("New page"));
    expect(all(".ide-tab")).toHaveLength(1);
    expect(query<HTMLTextAreaElement>("textarea").value).toBe("");
    expect(byText("Format").getAttribute("disabled")).toBeNull();
    expect(host.textContent).toContain("Prettier on save");
  });

  it("test.canvas.template.rename: double-click and pencil rename a node inline", () => {
    render(<Canvas />);
    const title = query(".node-title");
    act(() => { title.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true })); });
    const input = query<HTMLInputElement>(".node-input");
    type(input, "Renamed node");
    key(input, "Enter");
    expect(all(".node-title")[0].textContent).toBe("Renamed node");
  });

  it("test.canvas.template.toolbar: add, delete selected and reset work from the floating toolbar", () => {
    render(<Canvas />);
    const before = all(".node").length;
    click(byText("Add node", ".rf-toolbar-btn"));
    click(byText("LLM", ".canvas-add-kinds button"));
    expect(all(".node")).toHaveLength(before + 1);
    click(all(".node")[0]);
    click(byText("Delete selected", ".rf-toolbar-btn"));
    expect(all(".node")).toHaveLength(before);
    click(byText("Reset to default", ".rf-toolbar-btn"));
    expect(all(".node")).toHaveLength(4);
  });

  it("test.canvas.template.marquee: shift-drag selects every intersecting node", () => {
    render(<Canvas />);
    const canvas = query(".canvas");
    Object.defineProperty(canvas, "getBoundingClientRect", {
      value: () => ({ left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600, x: 0, y: 0, toJSON: () => ({}) }),
    });
    act(() => {
      canvas.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, shiftKey: true, clientX: 30, clientY: 30 }));
      canvas.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: 720, clientY: 420 }));
      canvas.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientX: 720, clientY: 420 }));
    });
    expect(all(".node.selected").length).toBeGreaterThanOrEqual(2);
  });

  it("test.canvas.template.edges: an edge can be selected, labelled and dashed", () => {
    render(<Canvas />);
    click(query(".edge-path"));
    expect(host.textContent).toContain("Edge");
    type(query('input[aria-label="Edge label"]'), "uses");
    const dashed = all(".inspector .canvas-toggle input");
    const dashedInput = dashed[dashed.length - 1]!;
    act(() => { dashedInput.click(); });
    expect(query(".edge-label").textContent).toBe("uses");
    expect(query(".edge-path").getAttribute("class")).toContain("dashed");
  });

  it("test.canvas.template.controls: style controls change opacity, accent and collapse", async () => {
    render(<Canvas />);
    click(query('[aria-label="Accent Mauve"]'));
    const opacity = query<HTMLInputElement>('input[aria-label="Node opacity"]');
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(opacity, "60");
      opacity.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {});
    const saved = JSON.parse(localStorage.getItem("topos.canvas.style.v1")!);
    expect(saved.accent).toBe("var(--highlights)");
    expect(saved.opacity).toBeCloseTo(0.6);
    click(query('[aria-label="Hide controls"]'));
    expect(query(".canvas-controls-tab")).not.toBeNull();
    click(query(".canvas-controls-tab"));
    expect(all(".canvas-controls").length).toBe(1);
  });

  it("test.canvas.unique-ids: rapid creation never reuses a node id", () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(1234567890);
    render(<Canvas />);
    const before = new Set(all(".node").map((n) => n.getAttribute("data-node-id")));
    click(byText("+ note"));
    click(byText("+ note"));
    click(byText("+ note"));
    const ids = all(".node")
      .map((n) => n.getAttribute("data-node-id"))
      .filter((id): id is string => Boolean(id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.filter((id) => !before.has(id))).toHaveLength(3);
    now.mockRestore();
  });

  it("test.agent.brain: renders the research workspace and manages brain memory", () => {
    render(<Agent />);
    expect(host.textContent).toContain("Ask a question to start.");
    expect(query(".brain-rail")).not.toBeNull();
    expect(query(".agent-setup")).not.toBeNull();
    expect(all(".brain-node").length).toBeGreaterThan(1);
    click(byText("Memory", ".brain-tabs button"));
    type(query('input[aria-label="New memory"]'), "Prefer primary sources");
    click(byText("Add", ".brain-memory-add button"));
    expect(host.textContent).toContain("Prefer primary sources");
    expect(JSON.parse(localStorage.getItem("topos.brain.memory.v1")!).length).toBe(1);
  });

  it("edits ludvig tokens from the design surface", () => {
    const onChange = vi.fn();
    const onSearchLayout = vi.fn();
    render(<DesignView settings={DEFAULT_DESIGN} onChange={onChange} onReset={() => {}} focusToken="--function"
      searchLayout="cards" onSearchLayout={onSearchLayout} />);
    expect(all(".theme-card")).toHaveLength(9);
    expect(query(".token-list").textContent).toContain("--function");
    click(byText("Dusty rose"));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ theme: "roses" }));
    click(byText("Forest canopy"));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ theme: "forest" }));
    click(byText("Split view"));
    expect(onSearchLayout).toHaveBeenCalledWith("split");
    const text = all('.token-row [aria-label="--function value"]')[0];
    type(text, "#010203");
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ tokens: { "--function": "#010203" } }));
  });

  it("element picker previews a hovered element and picks or cancels", () => {
    const target = document.createElement("div");
    target.className = "picked";
    document.body.appendChild(target);
    Object.defineProperty(document, "elementFromPoint", { value: () => target, configurable: true });
    const onPick = vi.fn();
    const onCancel = vi.fn();
    render(<ElementPicker
      tokens={[{ key: "--function", value: "#84c4ba", color: true }]}
      onPick={onPick}
      onCancel={onCancel}
    />);
    act(() => {
      window.dispatchEvent(new MouseEvent("pointermove", { clientX: 20, clientY: 20, bubbles: true }));
    });
    expect(query(".picker-tip")?.textContent).toContain("picked");
    act(() => {
      target.dispatchEvent(new MouseEvent("pointerdown", { clientX: 21, clientY: 22, bubbles: true }));
    });
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ x: 21, y: 22, selector: expect.any(String) }));
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(onCancel).toHaveBeenCalled();
    target.remove();
  });

  it("navigates context menu submenus and closes on Escape", () => {
    const items: MenuItem[] = [
      { id: "a", label: "Alpha", kind: "command", source: "topos", payload: "a" },
      { id: "group", label: "Open surface…", kind: "submenu", source: "navigate", children: [{ id: "b", label: "Beta", kind: "surface", source: "navigate", payload: "b" }] },
    ];
    const onSelect = vi.fn();
    const onClose = vi.fn();
    render(<ContextMenu x={10} y={10} items={items} onSelect={onSelect} onClose={onClose} />);
    expect(all('[role="menuitem"]')).toHaveLength(2);
    click(byText("Open surface…"));
    expect(all('[role="menuitem"]').map((e) => e.textContent)).toEqual(["Beta"]);
    key(query('[role="menu"]'), "Escape");
    expect(all('[role="menuitem"]')).toHaveLength(2);
    key(query('[role="menu"]'), "Escape");
    expect(onClose).toHaveBeenCalled();
    click(byText("Alpha"));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "a" }));
  });

  it("navigates from new tab and changes ethos mode in settings", () => {
    const onRunSearch = vi.fn();
    render(<NewTabView recentSearches={["paris"]} onRunSearch={onRunSearch} onOpenPalette={() => {}} />);
    // The home bar owns its own input and never jumps into the titlebar address bar.
    const input = query<HTMLInputElement>('input[aria-label="Home search"]');
    type(input, "paris hotels");
    act(() => { input.closest("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    expect(onRunSearch).toHaveBeenCalledWith("paris hotels");
    click(byText("paris", ".nt-recent-item"));
    expect(onRunSearch).toHaveBeenCalledWith("paris");
    const setEthosMode = vi.fn();
    const onProvider = vi.fn();
    const noop = () => {};
    render(<SettingsView ethosMode="auto" setEthosMode={setEthosMode}
      design={DEFAULT_DESIGN} onDesign={noop} provider="google" onProvider={onProvider}
      layout="cards" onLayout={noop} onOpenDesign={noop} onOpenAgent={noop} onOpenHistory={noop}
      onClearHistory={noop} onResetBookmarks={noop} a11y={{ hc: false, motion: false }}
      onToggleContrast={noop} onToggleMotion={noop} onScale={noop}
      historyCount={0} bookmarkCount={0} noteCount={0} version="0.3.0" />);
    click(byText("approval"));
    expect(setEthosMode).toHaveBeenCalledWith("approval");
    expect(all(".settings-tabs button").map((button) => button.textContent)).not.toContain("Appearance");
    click(byText("Search", ".settings-tabs button"));
    click(byText("Bing", ".settings-controls button"));
    expect(onProvider).toHaveBeenCalledWith("bing");
  });

  it("test.extensions.views: filters, groups and switches table/card views", () => {
    const noop = () => {};
    const props = {
      setRegTab: noop, grants: [], onSetGrant: noop, onGrantCapability: noop,
      manifests: [], onAddManifest: () => "ok", onRemoveManifest: noop,
      macros: [], onRemoveMacro: noop,
    };
    render(<ExtensionsView regTab="modules" {...props} />);
    expect(query(".extensions")).not.toBeNull();
    expect(all(".ext-table tbody tr").length).toBeGreaterThan(0);
    click(byText("Cards", ".ext-view button"));
    expect(all(".ext-card").length).toBeGreaterThan(0);
    type(query('input[aria-label="Filter extensions"]'), "downloads");
    expect(all(".ext-card").length).toBe(1);

    render(<ExtensionsView regTab="menus" {...props} />);
    expect(query('textarea[aria-label="Plugin manifest JSON"]')).not.toBeNull();
    expect(host.textContent).toContain("Add plugin manifest");
  });

  it("groups, filters and re-runs saved history", () => {
    const onRunSearch = vi.fn();
    const t0 = new Date(2026, 0, 1, 12, 0).getTime();
    const entries: HistoryEntry[] = [
      { id: "h1", kind: "search", query: "paris hotels", provider: "google", time: t0 },
      { id: "h2", kind: "open", query: "paris hotels", url: "https://example.com/paris", host: "example.com", provider: "google", time: t0 + 1000 },
    ];
    render(<HistoryView entries={entries} projects={[]} activeProjectId="" topicNames={{}}
      onRunSearch={onRunSearch} onOpenEntry={() => {}} onClear={() => {}}
      onCreateProject={() => {}} onSetActiveProject={() => {}} onRenameProject={() => {}}
      onRenameTopic={() => {}} onOpenCanvas={() => {}} />);
    expect(all(".history-group-label")).toHaveLength(1);
    click(byText("Run again"));
    expect(onRunSearch).toHaveBeenCalledWith("paris hotels");
    click(byText("Site"));
    const labels = all(".history-group-label").map((el) => el.textContent);
    expect(labels).toContain("example.com");
    expect(labels).toContain("No site");
    type(query(".history-filter input"), "example");
    expect(all(".history-entry")).toHaveLength(1);
  });

  it("test.brain.page: shows real or empty chrome instead of fixed samples", () => {
    render(<MemoryView />);
    expect(host.textContent).toContain("Brain");
    expect(host.textContent).toContain("0 memories");
    expect(host.textContent).not.toContain("12 items");
    type(query('input[aria-label="New memory"]'), "Use dated sources");
    click(byText("Add", ".brain-memory-add.full button"));
    expect(host.textContent).toContain("Use dated sources");
    expect(JSON.parse(localStorage.getItem("topos.brain.memory.v1")!).length).toBe(1);

    const kind = query<HTMLSelectElement>('select[aria-label="Memory kind"]');
    act(() => { kind.value = "contact"; kind.dispatchEvent(new Event("change", { bubbles: true })); });
    type(query('input[aria-label="New memory"]'), "Met at the conference");
    type(query('input[aria-label="Memory subject"]'), "Ada");
    click(byText("Add", ".brain-memory-add.full button"));
    expect(host.textContent).toContain("Ada");
    expect(JSON.parse(localStorage.getItem("topos.brain.memory.v1")!).length).toBe(2);

    click(byText("Timeline", ".brain-view-toggle button"));
    expect(query(".memory-timeline")).not.toBeNull();
    type(query('input[aria-label="Profile name"]'), "Ada Lovelace");
    expect(query<HTMLInputElement>('input[aria-label="Profile name"]').value).toBe("Ada Lovelace");

    render(<SideDownloadsView />);
    expect(host.textContent).toContain("No downloads yet");
    expect(host.textContent).not.toContain("Topos-0.1.0");
  });
});
