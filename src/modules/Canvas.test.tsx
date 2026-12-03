// Deterministic structure tests for the canvas work surface (Polish Wave 2,
// change.polish.w2.one.work.surface.1). jsdom only: no network, clock, random
// value, or computed pixel-layout assertions.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Canvas from "./Canvas";
import Code from "./Code";

let host: HTMLDivElement;
let root: Root;

function render(node: ReactNode) {
  act(() => { root.render(node); });
}

describe("Polish Wave 2 — one work surface (change.polish.w2.one.work.surface.1)", () => {
  beforeEach(() => {
    localStorage.clear();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it("test.polish.w2.canvasFill.dom: the canvas work root and its pane carry the fill classes", () => {
    render(<Canvas />);
    // The work root is .module.canvas-module: a height:100% flex child of .page.
    const moduleRoot = host.querySelector(":scope > .module.canvas-module");
    expect(moduleRoot).toBeTruthy();
    // .canvas-body is the flex fill body of the work root.
    const body = moduleRoot!.querySelector(":scope > .canvas-body.work-fill");
    expect(body).toBeTruthy();
    // The canvas pane is the flex fill child of .canvas-body and takes the
    // leftover space.
    const pane = body!.querySelector(":scope > .canvas.work-fill");
    expect(pane).toBeTruthy();
  });

  it("test.polish.w2.noNewFeatures.dom: Code toolbar and Canvas control labels match the main @ d4b4988 set", () => {
    // Item 19: the editor and the canvas pane are the page — no new editor
    // features. Both label sets are pinned to the lists captured on main.
    const CODE_TOOLBAR_LABELS = ["Open file", "New page", "Save", "Save as", "Format"];
    const CANVAS_CONTROL_LABELS = [
      "Run", "Undo", "Redo", "Layout",
      "Add node", "Delete selected", "Reset to default",
      "fit", "−", "+", "Fit", "100%",
      "Inspector", "JSON",
    ];

    render(<Code />);
    const toolbar = host.querySelector(".bar");
    expect(toolbar).toBeTruthy();
    const codeLabels = Array.from(toolbar!.querySelectorAll("button"))
      .map((button) => button.textContent?.trim() || "")
      .filter(Boolean);
    expect(codeLabels.sort()).toEqual([...CODE_TOOLBAR_LABELS].sort());

    render(<Canvas />);
    const controls = host.querySelector(".canvas-controls");
    expect(controls).toBeTruthy();
    const canvasLabels = Array.from(controls!.querySelectorAll("button"))
      .map((button) => button.textContent?.trim() || "")
      .filter(Boolean);
    expect(canvasLabels.sort()).toEqual([...CANVAS_CONTROL_LABELS].sort());
  });
});
