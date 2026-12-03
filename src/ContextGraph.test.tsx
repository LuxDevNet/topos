import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ContextGraph from "./ContextGraph";
import type { BrainNode } from "./lib/brain";

const nodes: BrainNode[] = [
  { id: "brain", label: "Brain", kind: "brain", x: 0, y: 0, z: 0 },
  { id: "n1", label: "Paris note", kind: "note", x: 120, y: 40, z: 10 },
];
const links = [{ source: "brain", target: "n1", kind: "context" as const }];

let host: HTMLDivElement;
let root: Root;

describe("3D context graph", () => {
  beforeEach(() => {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it("renders nodes and links and reports selection", () => {
    const onSelect = vi.fn();
    act(() => { root.render(<ContextGraph nodes={nodes} links={links} onSelect={onSelect} width={300} height={200} />); });
    expect(host.querySelectorAll(".brain-node")).toHaveLength(2);
    expect(host.querySelectorAll(".brain-link")).toHaveLength(1);
    act(() => { host.querySelector<SVGGElement>(".brain-node.k-note")!.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(onSelect).toHaveBeenCalledWith("n1");
  });

  it("test.brain.graph: offers orbit, full-screen, zoom and graph settings controls", () => {
    act(() => { root.render(<ContextGraph nodes={nodes} links={links} width={300} height={200} />); });
    const buttons = [...host.querySelectorAll(".brain-graph-controls button")];
    const orbit = buttons.find((b) => b.textContent === "Orbit")!;
    act(() => { orbit.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(orbit.getAttribute("aria-pressed")).toBe("true");
    act(() => { orbit.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(orbit.getAttribute("aria-pressed")).toBe("false");

    const full = buttons.find((b) => b.textContent === "Full")!;
    act(() => { full.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(host.querySelector(".brain-graph.full")).not.toBeNull();
    act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
    expect(host.querySelector(".brain-graph.full")).toBeNull();

    const settings = buttons.find((b) => b.textContent === "Settings")!;
    act(() => { settings.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(host.querySelector(".brain-graph-settings")).not.toBeNull();
    const reset = buttons.find((b) => b.textContent === "Reset")!;
    act(() => { reset.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(host.querySelector(".brain-graph")).not.toBeNull();
  });
});
