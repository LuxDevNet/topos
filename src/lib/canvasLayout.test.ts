import { describe, expect, it } from "vitest";
import { autoLayout, graphDepths } from "./canvasLayout";
import type { CanvasGraph } from "./types";

const graph: CanvasGraph = {
  nodes: [
    { id: "a", kind: "input", label: "A", x: 999, y: 999, value: "" },
    { id: "b", kind: "code", label: "B", x: 0, y: 0, value: "" },
    { id: "c", kind: "output", label: "C", x: 0, y: 0, value: "" },
  ],
  edges: [{ id: "e1", from: "a", to: "b" }, { id: "e2", from: "b", to: "c" }],
};

describe("canvas auto layout", () => {
  it("places nodes in dependency columns", () => {
    expect(graphDepths(graph)).toEqual({ a: 0, b: 1, c: 2 });
    const laid = autoLayout(graph);
    expect(laid.nodes.map((node) => node.x)).toEqual([80, 360, 640]);
    expect(laid.nodes.every((node) => node.y === 90)).toBe(true);
  });

  it("keeps source order for independent nodes and terminates on cycles", () => {
    const cyclic: CanvasGraph = {
      nodes: [
        { id: "a", kind: "input", label: "A", x: 5, y: 5, value: "" },
        { id: "b", kind: "output", label: "B", x: 5, y: 5, value: "" },
      ],
      edges: [{ id: "e1", from: "a", to: "b" }, { id: "e2", from: "b", to: "a" }],
    };
    const laid = autoLayout(cyclic);
    expect(laid.nodes).toHaveLength(2);
    expect(laid.nodes[0].y).toBe(90);
    expect(laid.nodes[1].x).toBeGreaterThanOrEqual(80);
  });

  it("returns an empty graph unchanged", () => {
    expect(autoLayout({ nodes: [], edges: [] })).toEqual({ nodes: [], edges: [] });
  });
});
