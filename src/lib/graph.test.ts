import { describe, it, expect, beforeEach } from "vitest";
import { DEFAULT_GRAPH, loadGraph, saveGraph } from "./graph";
import type { CanvasGraph } from "./types";

describe("canvas graph storage", () => {
  beforeEach(() => localStorage.clear());

  it("exposes a usable default workflow", () => {
    expect(DEFAULT_GRAPH.nodes.map((n) => n.kind)).toEqual(["input", "search", "code", "output"]);
    expect(DEFAULT_GRAPH.edges).toHaveLength(3);
  });

  it("falls back to defaults for missing or malformed graphs", () => {
    expect(loadGraph()).toEqual(DEFAULT_GRAPH);
    localStorage.setItem("topos.graph", JSON.stringify({ nodes: [] }));
    expect(loadGraph()).toEqual(DEFAULT_GRAPH);
    localStorage.setItem("topos.graph", "{bad");
    expect(loadGraph()).toEqual(DEFAULT_GRAPH);
  });

  it("round-trips a saved graph", () => {
    const graph: CanvasGraph = { nodes: [{ id: "a", kind: "note", label: "N", x: 1, y: 2, value: "n1" }], edges: [] };
    saveGraph(graph);
    expect(loadGraph()).toEqual(graph);
  });
});
