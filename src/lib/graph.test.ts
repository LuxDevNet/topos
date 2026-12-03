import { describe, it, expect, beforeEach } from "vitest";
import { DEFAULT_GRAPH, appendNode, appendTextNode, loadGraph, saveGraph } from "./graph";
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

  it("appends new nodes to the persisted graph before a surface renders", () => {
    const node = appendNode("search", { value: "paris" });
    const persisted = loadGraph();
    expect(persisted.nodes.some((item) => item.id === node.id)).toBe(true);
    const text = appendTextNode("selected words", "note");
    expect(loadGraph().nodes.find((item) => item.id === text.id)?.value).toBe("selected words");
    const llm = appendTextNode("write a poem", "llm");
    expect(loadGraph().nodes.find((item) => item.id === llm.id)).toMatchObject({ value: "", prompt: "write a poem" });
  });
});
