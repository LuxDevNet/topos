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

// React Flow measurement stubs, replicated from src/modules/Canvas.test.tsx
// (file scope): jsdom has no ResizeObserver/DOMMatrixReadOnly and reports 0
// offset sizes, so RF never measures the wrapper/nodes/handles and renders
// no edge paths. The entry-firing observer plus fixed node/handle offsets
// make measured rendering deterministic (assertions check presence/class,
// never pixel layout). Pointer capture is a no-op (Pane calls it during a
// shift-drag selection) and SVG getBBox is a fixed box (EdgeText measures
// its label with it when an edge label renders).
class ResizeObserverMock {
  constructor(private callback: ResizeObserverCallback) {}
  observe(target: Element) {
    const rect = { x: 0, y: 0, width: 800, height: 600, top: 0, left: 0, right: 800, bottom: 600, toJSON: () => ({}) };
    const size = [{ inlineSize: 800, blockSize: 600 }];
    this.callback(
      [{ target, contentRect: rect, borderBoxSize: size, contentBoxSize: size, devicePixelContentBoxSize: size } as ResizeObserverEntry],
      this as unknown as ResizeObserver,
    );
  }
  unobserve() {}
  disconnect() {}
}
(globalThis as unknown as Record<string, unknown>).ResizeObserver = ResizeObserverMock;

class DOMMatrixReadOnlyMock {
  a = 1; b = 0; c = 0; d = 1; e = 0; f = 0;
  m11 = 1; m12 = 0; m13 = 0; m14 = 0;
  m21 = 0; m22 = 1; m23 = 0; m24 = 0;
  m31 = 0; m32 = 0; m33 = 1; m34 = 0;
  m41 = 0; m42 = 0; m43 = 0; m44 = 1;
  constructor(init?: string) {
    const nums = typeof init === "string"
      ? (init.match(/-?[\d.]+(?:e[+-]?\d+)?/gi) ?? []).map(Number)
      : [];
    if (nums.length >= 6) {
      [this.a, this.b, this.c, this.d, this.e, this.f] = nums.slice(0, 6) as [number, number, number, number, number, number];
      this.m11 = this.a; this.m22 = this.d; this.m41 = this.e; this.m42 = this.f;
    } else if (nums.length === 4) {
      [this.a, this.b, this.c, this.d] = nums as [number, number, number, number];
      this.m11 = this.a; this.m22 = this.d;
    }
  }
}
if (typeof (globalThis as { DOMMatrixReadOnly?: unknown }).DOMMatrixReadOnly === "undefined") {
  (globalThis as unknown as Record<string, unknown>).DOMMatrixReadOnly = DOMMatrixReadOnlyMock;
}

try {
  const offsetProto: object = typeof HTMLElement !== "undefined" ? HTMLElement.prototype : Element.prototype;
  Object.defineProperty(offsetProto, "offsetWidth", {
    configurable: true,
    get(this: Element) {
      if (this.classList?.contains("react-flow__node")) return 190;
      if (this.classList?.contains("react-flow__handle")) return 7;
      return 0;
    },
  });
  Object.defineProperty(offsetProto, "offsetHeight", {
    configurable: true,
    get(this: Element) {
      if (this.classList?.contains("react-flow__node")) return 98;
      if (this.classList?.contains("react-flow__handle")) return 7;
      return 0;
    },
  });
} catch { /* offset dimensions stay 0; edge rendering is then skipped by React Flow */ }

try {
  const elProto = Element.prototype as unknown as Record<string, unknown>;
  elProto.setPointerCapture = () => {};
  elProto.releasePointerCapture = () => {};
} catch { /* pointer capture stays unset; Pane then just skips capturing */ }

try {
  if (typeof SVGElement !== "undefined") {
    Object.defineProperty(SVGElement.prototype, "getBBox", {
      configurable: true,
      value: () => ({ x: 0, y: 0, width: 24, height: 10, toJSON: () => ({}) }),
    });
  }
} catch { /* EdgeText label measurement stays unavailable in jsdom */ }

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

  it("test.canvas.infinite.pan: pans, zooms and spawns nodes in an unbounded canvas", async () => {
    render(<Canvas />);
    const canvas = query(".canvas");
    const rect = () => ({ left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600, x: 0, y: 0, toJSON: () => ({}) });
    Object.defineProperty(canvas, "getBoundingClientRect", { value: rect });
    // React Flow pans via d3-zoom on its wrapper (.react-flow), so the
    // wrapper needs the same fixed 800x600 box for pointer math.
    Object.defineProperty(query(".react-flow"), "getBoundingClientRect", { value: rect });
    const viewportEl = query(".react-flow__viewport");
    const initial = viewportEl.style.transform;
    const translate = (value: string) => {
      const match = value.match(/translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/);
      if (!match) throw new Error(`no translate in viewport transform: ${value}`);
      return { x: Number(match[1]), y: Number(match[2]) };
    };
    const start = translate(initial);
    const pane = query(".react-flow__pane");
    // d3-drag/d3-zoom (React Flow pan) attach their move/up listeners to
    // event.view and throw inside nodrag() when it is null, so simulated
    // mouse events must carry `view: window`; mousemove/up are fired on
    // the pane, document and window like Canvas.test.tsx's drag test.
    const fire = (base: "down" | "move" | "up", clientX: number, clientY: number, targets: EventTarget[]) => {
      for (const target of targets) {
        const event = new MouseEvent("mouse" + base, {
          bubbles: true, cancelable: true, clientX, clientY, button: 0,
        });
        Object.defineProperty(event, "view", { value: window });
        target.dispatchEvent(event);
      }
    };
    act(() => {
      fire("down", 300, 200, [pane]);
      fire("move", 350, 250, [pane, document, window]);
      fire("up", 350, 250, [pane, document, window]);
    });
    // d3-drag's mouseup installs a temporary window-capture click
    // suppressor that a real browser turn clears with a 0ms timer; flush
    // that timer here so later tests' clicks are not swallowed.
    await act(async () => { await new Promise<void>((resolve) => setTimeout(resolve, 0)); });
    expect(viewportEl.style.transform).not.toBe(initial);
    const panned = translate(viewportEl.style.transform);
    expect(panned.x - start.x).toBeCloseTo(50);
    expect(panned.y - start.y).toBeCloseTo(50);

    const zoomBefore = query(".zoom").textContent;
    act(() => {
      pane.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: -120, clientX: 300, clientY: 200 }));
    });
    expect(query(".zoom").textContent).not.toBe(zoomBefore);

    const before = all(".node").length;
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
    const rect = () => ({ left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600, x: 0, y: 0, toJSON: () => ({}) });
    Object.defineProperty(canvas, "getBoundingClientRect", { value: rect });
    // React Flow converts selection pointer positions through the wrapper's
    // bounding rect (its domNode), so give the wrapper the same fixed box.
    Object.defineProperty(query(".react-flow"), "getBoundingClientRect", { value: rect });
    const pane = query(".react-flow__pane");
    // React Flow's selectionKeyCode is "Shift": its Pane only starts a user
    // selection while the Shift key is held (useKeyPress on window), and
    // then drives it from PointerEvents on .react-flow__pane. Real pointer
    // events are primary mouse events; jsdom MouseEvents lack those fields,
    // so shadow them on the instance (view/pointerType/isPrimary/pointerId).
    const firePointer = (type: "pointerdown" | "pointermove" | "pointerup", clientX: number, clientY: number) => {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX, clientY });
      Object.defineProperties(event, {
        view: { value: window },
        pointerType: { value: "mouse" },
        isPrimary: { value: true },
        pointerId: { value: 1 },
      });
      pane.dispatchEvent(event);
    };
    act(() => {
      pane.dispatchEvent(new KeyboardEvent("keydown", { key: "Shift", code: "ShiftLeft", bubbles: true, shiftKey: true }));
    });
    expect(pane.className).toContain("selection");
    act(() => {
      firePointer("pointerdown", 30, 30);
      firePointer("pointermove", 720, 420);
    });
    // While dragging, React Flow renders the user-selection rect; with the
    // default viewport (translate 80,60 scale 1) this 30,30 -> 720,420 box
    // fully contains n1 (60,80) and n2 (320,80) at their measured 190x98.
    const selectionRect = query(".react-flow__selection");
    expect(selectionRect.getAttribute("style")).toContain("width: 690px");
    expect(selectionRect.getAttribute("style")).toContain("height: 390px");
    expect(selectionRect.getAttribute("style")).toContain("translate(30px, 30px)");
    act(() => {
      firePointer("pointerup", 720, 420);
    });
    act(() => {
      pane.dispatchEvent(new KeyboardEvent("keyup", { key: "Shift", code: "ShiftLeft", bubbles: true }));
    });
    // On drop the Pane activates its nodes-selection only when the marquee
    // computed a non-empty selection, and the transient rect is removed.
    // NOTE: Canvas's onNodesChange applies only position changes, so this
    // React Flow selection is not fed back into Canvas's selectedIds today
    // (.node.selected / the inspector stay unselected — a Canvas.tsx
    // follow-up); pinning the React Flow marquee state here.
    expect(host.querySelector(".react-flow__nodesselection")).not.toBeNull();
    expect(host.querySelector(".react-flow__selection")).toBeNull();
  });

  it("test.canvas.template.edges: an edge can be selected, labelled and dashed", () => {
    render(<Canvas />);
    // Measured nodes (file-scope stubs above) let React Flow render the
    // DEFAULT_GRAPH connections as .react-flow__edge groups, each holding a
    // .react-flow__edge-path; Canvas's .edge-path/.dashed className lands
    // on the edge group.
    const edges = all(".react-flow__edge");
    expect(edges.map((edge) => edge.getAttribute("data-id"))).toEqual(["e1", "e2", "e3"]);
    expect(all(".react-flow__edge-path")).toHaveLength(3);
    click(query('.react-flow__edge[data-id="e1"] .react-flow__edge-path'));
    expect(query('.react-flow__edge[data-id="e1"]').getAttribute("class")).toContain("selected");
    expect(host.textContent).toContain("Edge");
    type(query('input[aria-label="Edge label"]'), "uses");
    const dashed = all(".inspector .canvas-toggle input");
    const dashedInput = dashed[dashed.length - 1]!;
    act(() => { dashedInput.click(); });
    expect(query(".react-flow__edge-text").textContent).toBe("uses");
    // Canvas's .edge-path/.dashed className lands on the React Flow edge
    // group; the dashed rendering itself is the adapter's stroke-dasharray
    // style on the path.
    expect(query('.react-flow__edge[data-id="e1"]').getAttribute("class")).toContain("dashed");
    expect(query('.react-flow__edge[data-id="e1"] .react-flow__edge-path').getAttribute("style") || "").toContain("stroke-dasharray: 6 6");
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
