import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import PageTools from "./PageTools";

let host: HTMLDivElement;
let root: Root;

function render(node: React.ReactNode) {
  act(() => { root.render(node); });
}

describe("page tools portal", () => {
  beforeEach(() => {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    document.getElementById("pageToolsHost")?.remove();
  });

  it("falls back inline when the shell host is absent", () => {
    render(<PageTools><span>Inline tools</span></PageTools>);
    expect(host.textContent).toContain("Inline tools");
  });

  it("moves the toolbar into the shell sub-menu when the host exists", () => {
    const target = document.createElement("div");
    target.id = "pageToolsHost";
    document.body.appendChild(target);
    render(<PageTools><span>Shell tools</span></PageTools>);
    act(() => {});
    expect(target.textContent).toContain("Shell tools");
    expect(host.textContent).not.toContain("Shell tools");
  });
});
