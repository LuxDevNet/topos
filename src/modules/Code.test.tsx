// CodeMirror integration tests for the IDE editor. These drive the editor
// through its public DOM surface and the deterministic EditorView API (a
// dispatch is the scripted equivalent of a keystroke in jsdom). The host
// element exposes the live view as __cmView for exactly this purpose.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { invoke } from "@tauri-apps/api/core";
import { language as cmLanguage } from "@codemirror/language";
import type { EditorView } from "@codemirror/view";
import Code from "./Code";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

const call = vi.mocked(invoke);

interface EditorHost extends HTMLElement { __cmView?: EditorView | null }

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

function openPath(path: string) {
  act(() => { window.dispatchEvent(new CustomEvent("topos:open-file", { detail: { path } })); });
}

// Language support loads through a dynamic import, so deterministic tests
// drain one macrotask turn inside act before asserting on the resolved state.
async function flush() {
  await act(async () => { await new Promise((resolve) => { setTimeout(resolve, 0); }); });
}

function cmView(): EditorView {
  const el = query<EditorHost>(".ide-cm-host");
  if (!el.__cmView) throw new Error("missing CodeMirror view");
  return el.__cmView;
}

describe("Code IDE CodeMirror editor", () => {
  beforeEach(() => {
    localStorage.clear();
    call.mockReset();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it("test.code.codemirror: mounts CodeMirror with line numbers for an opened file", async () => {
    call.mockImplementation(async (cmd: string) => (cmd === "read_file" ? "const x = 1;\n" : undefined));
    render(<Code />);
    expect(host.querySelector(".cm-editor")).toBeNull();
    openPath("/tmp/a.ts");
    await flush();
    expect(query(".cm-editor")).toBeTruthy();
    expect(query(".cm-lineNumbers")).toBeTruthy();
    expect(query(".cm-content").textContent).toContain("const x = 1;");
    expect(query<HTMLTextAreaElement>(".ide-mirror").value).toBe("const x = 1;\n");
    expect(cmView().state.doc.toString()).toBe("const x = 1;\n");
    // Language support resolves through a dynamic import; wait for it instead
    // of a fixed turn count so the assertion holds under any load.
    await vi.waitFor(() => {
      expect(cmView().state.facet(cmLanguage)?.name).toBe("typescript");
      expect(query(".ide-breadcrumb-lang").textContent).toBe("TypeScript");
    }, 5000);
    // A fresh open is not dirty: the initial doc sync must not count as an edit.
    expect(query(".ide-status").textContent).toContain("Saved");
  });

  it("test.code.codemirror-dirty: editing the view marks the tab dirty and moves the readout", async () => {
    call.mockImplementation(async (cmd: string) => (cmd === "read_file" ? "const x = 1;" : undefined));
    render(<Code />);
    openPath("/tmp/b.ts");
    await flush();
    const view = cmView();
    const insert = "\nconst y = 2;";
    act(() => {
      view.dispatch({
        changes: { from: view.state.doc.length, insert },
        selection: { anchor: view.state.doc.length + insert.length },
      });
    });
    expect(query(".ide-status").textContent).toContain("Modified");
    expect(query(".ide-status").textContent).toContain("Ln 2, Col 13");
    expect(query<HTMLTextAreaElement>(".ide-mirror").value).toBe("const x = 1;\nconst y = 2;");
    expect(query(".ide-tab").textContent).toContain("●");
  });

  it("test.code.codemirror-language: the language extension follows the file extension", async () => {
    call.mockImplementation(async (cmd: string) => (cmd === "read_file" ? "{}" : undefined));
    render(<Code />);
    openPath("/tmp/c.py");
    await flush();
    await vi.waitFor(() => {
      expect(cmView().state.facet(cmLanguage)?.name).toBe("python");
      expect(query<EditorHost>(".ide-cm-host").dataset.ideLang).toBe("python");
      expect(query(".ide-breadcrumb-lang").textContent).toBe("Python");
    }, 5000);
    openPath("/tmp/d.json");
    await flush();
    // The json chunk resolves asynchronously; wait for the switch instead of
    // draining a fixed number of turns, which flakes under full-suite load.
    await vi.waitFor(() => {
      expect(cmView().state.facet(cmLanguage)?.name).toBe("json");
      expect(query<EditorHost>(".ide-cm-host").dataset.ideLang).toBe("json");
      expect(query(".ide-breadcrumb-lang").textContent).toBe("JSON");
    }, 5000);
    // The document follows the newly opened file too.
    expect(cmView().state.doc.toString()).toBe("{}");
  });
});

describe("Polish Wave 2 — one work surface (change.polish.w2.one.work.surface.1)", () => {
  beforeEach(() => {
    localStorage.clear();
    call.mockReset();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  // Item 3 delivers the fill through the stylesheet; these assertions read the
  // authored source (pure file text, no DOM, no layout).
  const css = readFileSync(resolve(process.cwd(), "src/App.css"), "utf8");

  function rule(selector: string): string {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = css.match(new RegExp(`(?:^|\\n)\\s*${escaped}\\s*\\{([^}]*)\\}`, "m"));
    if (!match) throw new Error(`missing CSS rule: ${selector}`);
    return match[1].replace(/\s+/g, " ").trim();
  }

  function pageWebRules(): string[] {
    return css
      .split("\n")
      .filter((line) => line.includes(".page-web") && line.includes("{"))
      .map((line) => line.trim());
  }

  it("test.polish.w2.pageSizing.css: .page is min-height:100% in the scroller; .page-web is untouched; fill rules exist", () => {
    // .page keeps behaving as a scroller child via min-height:100%.
    expect(rule(".page")).toContain("min-height:100%");
    // The web (browser iframe) page keeps main's layout exactly.
    expect(rule(".page.page-web")).toContain("padding:0");
    expect(rule(".page.page-web")).toContain("min-height:100%");
    expect(rule(".page.page-web")).toContain("display:flex");
    expect(rule(".page.page-web")).toContain("flex-direction:column");
    // No rule sets a fixed pixel height on .page-web.
    for (const line of pageWebRules()) {
      expect(line).not.toMatch(/height:\s*\d+px/);
    }
    // The work-fill pane class and the fill rules for the code editor area
    // and the canvas body exist.
    expect(rule(".work-fill")).toContain("flex:1 1 auto");
    expect(rule(".work-fill")).toContain("min-height:0");
    expect(rule(".ide-editor-area")).toContain("flex:1");
    expect(rule(".ide-editor-area")).toContain("min-height:0");
    expect(rule(".canvas-body")).toContain("flex:1");
    expect(rule(".canvas-body")).toContain("min-height:0");
    // Canvas and notes work roots stay height:100% flex children of .page.
    expect(rule(".page > .module.canvas-module,.page > .module.notes")).toContain("min-height:0");
  });

  it("test.polish.w2.codeFill.dom: the editor area is the flex fill child of .ide-main and holds textarea.ide-mirror", async () => {
    call.mockImplementation(async (cmd: string) => (cmd === "read_file" ? "const x = 1;\n" : undefined));
    render(<Code />);
    openPath("/tmp/w2-fill.ts");
    await flush();
    // The editor area is the item-3 fill pane: same element carries the
    // .work-fill class and sits directly under .ide-main.
    const area = query(".ide-editor-area.work-fill");
    expect(area.parentElement?.classList.contains("ide-main")).toBe(true);
    // The accessibility mirror lives inside the fill pane.
    expect(area.querySelector("textarea.ide-mirror")).toBeTruthy();
    expect(area.querySelector(".ide-gutter")).toBeTruthy();
    expect(area.querySelector(".ide-minimap")).toBeTruthy();
  });
});
