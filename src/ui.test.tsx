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
import Notes from "./modules/Notes";
import Code from "./modules/Code";
import Canvas from "./modules/Canvas";
import DesignView from "./DesignView";
import ContextMenu from "./ContextMenu";
import { NewTabView, SettingsView } from "./PageViews";
import { DEFAULT_DESIGN } from "./lib/designCustom";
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
  act(() => { el.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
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

  it("renders agent search results and honors provider changes", async () => {
    call.mockResolvedValue([{ title: "Paris", url: "https://x.test", content: "City", engine: "google" }]);
    const onOpenUrl = vi.fn();
    render(<Search initialQuery="paris" onOpenUrl={onOpenUrl} />);
    await act(async () => {});
    expect(query(".result-title, .result a").textContent).toContain("Paris");
    expect(query(".engine").textContent).toBe("google");
    click(query(".result a"));
    expect(onOpenUrl).toHaveBeenCalledWith("https://x.test");
    const select = query<HTMLSelectElement>("select");
    act(() => {
      select.value = "duckduckgo";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(JSON.parse(localStorage.getItem("topos.search.provider")!)).toBe("duckduckgo");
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

  it("opens, edits and saves code files through the native bridge", async () => {
    pick.mockResolvedValue("/tmp/a.ts");
    save.mockResolvedValue("/tmp/b.ts");
    call.mockImplementation(async (cmd: string) => (cmd === "read_file" ? "const x = 1;" : undefined));
    render(<Code />);
    click(byText("Open file"));
    await act(async () => {});
    expect(query<HTMLTextAreaElement>("textarea").value).toBe("const x = 1;");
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

  it("edits ludvig tokens from the design surface", () => {
    const onChange = vi.fn();
    render(<DesignView settings={DEFAULT_DESIGN} onChange={onChange} onReset={() => {}} focusToken="--function" />);
    expect(query(".token-list").textContent).toContain("--function");
    click(byText("Dusty rose"));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ theme: "roses" }));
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
    const onNavigate = vi.fn();
    render(<NewTabView recent={[]} onNavigate={onNavigate} onOpenPalette={() => {}} onSearch={() => {}} />);
    click(byText("Canvas", "button, .frequent button, [role=button]"));
    expect(onNavigate).toHaveBeenCalled();
    const setEthosMode = vi.fn();
    render(<SettingsView ethosMode="auto" setEthosMode={setEthosMode} />);
    click(byText("approval"));
    expect(setEthosMode).toHaveBeenCalledWith("approval");
  });
});
