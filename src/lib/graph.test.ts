import { describe, it, expect, beforeEach } from "vitest";
import { DEFAULT_GRAPH, appendNode, appendTextNode, loadGraph, sanitizeGraph, saveGraph } from "./graph";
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

describe("sanitizeGraph (G4 P1-3: valid JSON, invalid shape)", () => {
  beforeEach(() => localStorage.clear());

  it("falls back to a DEFAULT_GRAPH clone for non-object roots", () => {
    for (const bad of [null, undefined, 42, "graph", true, [], ["x"]]) {
      expect(sanitizeGraph(bad)).toEqual(DEFAULT_GRAPH);
    }
    // Root arrays / scalars must not be mistaken for a graph, and the
    // fallback must be a clone, not the constant itself.
    expect(sanitizeGraph(null)).not.toBe(DEFAULT_GRAPH);
    expect(sanitizeGraph(null).nodes).not.toBe(DEFAULT_GRAPH.nodes);
  });

  it("falls back to defaults when nodes/edges are not both arrays", () => {
    expect(sanitizeGraph({ nodes: null, edges: [] })).toEqual(DEFAULT_GRAPH);
    expect(sanitizeGraph({ nodes: [], edges: null })).toEqual(DEFAULT_GRAPH);
    expect(sanitizeGraph({ nodes: [] })).toEqual(DEFAULT_GRAPH);
    expect(sanitizeGraph({ edges: [] })).toEqual(DEFAULT_GRAPH);
    expect(sanitizeGraph({ nodes: "nope", edges: [] })).toEqual(DEFAULT_GRAPH);
    expect(sanitizeGraph({})).toEqual(DEFAULT_GRAPH);
    // Both arrays present (even empty) is a valid shape: keep it empty.
    expect(sanitizeGraph({ nodes: [], edges: [] })).toEqual({ nodes: [], edges: [] });
  });

  it("drops nodes with missing/unknown kind, bad id, or non-object entries", () => {
    const graph = sanitizeGraph({
      nodes: [
        null,
        "a-node",
        7,
        { id: "missing-kind", label: "No kind", x: 1, y: 2, value: "" },
        { id: "hacked", kind: "hacked", label: "Evil", x: 1, y: 2, value: "" },
        { id: 42, kind: "note", label: "Numeric id", x: 1, y: 2, value: "" },
        { id: "", kind: "note", label: "Empty id", x: 1, y: 2, value: "" },
        { kind: "note", label: "No id", x: 1, y: 2, value: "" },
        { id: "ok", kind: "note", label: "OK", x: 1, y: 2, value: "kept" },
      ],
      edges: [],
    });
    expect(graph).toEqual({
      nodes: [{ id: "ok", kind: "note", label: "OK", x: 1, y: 2, value: "kept" }],
      edges: [],
    });
  });

  it("keeps a valid id+kind node with bad coords as 0,0 (forgiving rule; no string coercion)", () => {
    // JSON turns NaN/Infinity into null, so null coords are the stored form.
    const stored = JSON.parse(JSON.stringify({
      nodes: [
        { id: "null-coords", kind: "input", label: "A", x: null, y: null, value: "" },
        { id: "nan-coords", kind: "input", label: "B", x: Number.NaN, y: Number.POSITIVE_INFINITY, value: "" },
        { id: "string-coords", kind: "input", label: "C", x: "10", y: "20", value: "" },
        { id: "missing-coords", kind: "input", label: "D", value: "" },
        { id: "mixed-coords", kind: "input", label: "E", x: 33, y: null, value: "" },
      ],
      edges: [],
    }));
    const graph = sanitizeGraph(stored);
    expect(graph.nodes.map((n) => [n.id, n.x, n.y])).toEqual([
      ["null-coords", 0, 0],
      ["nan-coords", 0, 0],
      ["string-coords", 0, 0],
      ["missing-coords", 0, 0],
      ["mixed-coords", 33, 0],
    ]);
  });

  it("defaults label/value to \"\" and drops mistyped optional fields without rejecting the node", () => {
    const graph = sanitizeGraph({
      nodes: [{
        id: "llm1", kind: "llm", label: 42, x: 5, y: 6, value: null,
        prompt: 42, system: "sys", soul: ["nope"], model: "m1",
        temperature: "hot", variables: { keep: "yes", dropNum: 1, dropNull: null }, disabled: "yes",
      }],
      edges: [],
    });
    expect(graph.nodes).toEqual([{
      id: "llm1", kind: "llm", label: "", x: 5, y: 6, value: "",
      system: "sys", model: "m1", variables: { keep: "yes" },
    }]);
    // NaN temperature (null in JSON) and non-object variables are dropped too.
    const graph2 = sanitizeGraph({
      nodes: [{ id: "n", kind: "llm", label: "N", x: 0, y: 0, value: "", temperature: Number.NaN, variables: ["a"] }],
      edges: [],
    });
    expect(graph2.nodes[0]).toEqual({ id: "n", kind: "llm", label: "N", x: 0, y: 0, value: "" });
    expect("temperature" in graph2.nodes[0]!).toBe(false);
    expect("variables" in graph2.nodes[0]!).toBe(false);
  });

  it("strips unknown fields from nodes and edges", () => {
    const graph = sanitizeGraph({
      nodes: [{ id: "a", kind: "note", label: "A", x: 1, y: 1, value: "v", evil: "<script>", onClick: "x" }],
      edges: [{ id: "e", from: "a", to: "a", href: "javascript:alert(1)" }],
    });
    expect(graph.nodes[0]).toEqual({ id: "a", kind: "note", label: "A", x: 1, y: 1, value: "v" });
    expect(graph.edges[0]).toEqual({ id: "e", from: "a", to: "a" });
  });

  it("drops dangling and malformed edges; mistyped label/dashed are omitted", () => {
    const node = { id: "a", kind: "note", label: "A", x: 0, y: 0, value: "" };
    const nodeB = { id: "b", kind: "note", label: "B", x: 9, y: 0, value: "" };
    const graph = sanitizeGraph({
      nodes: [node, nodeB],
      edges: [
        null,
        { id: "dangling-to", from: "a", to: "ghost" },
        { id: "dangling-from", from: "ghost", to: "b" },
        { from: "a", to: "b" },
        { id: "no-from", to: "b" },
        { id: 9, from: "a", to: "b" },
        { id: "good-plain", from: "a", to: "b" },
        { id: "good-styled", from: "b", to: "a", label: "x", dashed: true },
        { id: "bad-style", from: "a", to: "b", label: 42, dashed: "yes" },
      ],
    });
    expect(graph.edges).toEqual([
      { id: "good-plain", from: "a", to: "b" },
      { id: "good-styled", from: "b", to: "a", label: "x", dashed: true },
      { id: "bad-style", from: "a", to: "b" },
    ]);
  });

  it("first kept occurrence wins for duplicate node and edge ids", () => {
    const graph = sanitizeGraph({
      nodes: [
        { id: "dup", kind: "note", label: "First", x: 1, y: 1, value: "first" },
        { id: "dup", kind: "code", label: "Second", x: 2, y: 2, value: "second" },
        { id: "gone", kind: "hacked", label: "Bad first", x: 3, y: 3, value: "" },
        { id: "gone", kind: "note", label: "Good second", x: 4, y: 4, value: "kept" },
      ],
      edges: [
        { id: "e", from: "dup", to: "gone", label: "first" },
        { id: "e", from: "gone", to: "dup", label: "second" },
      ],
    });
    expect(graph.nodes.map((n) => [n.id, n.label])).toEqual([
      ["dup", "First"],
      ["gone", "Good second"],
    ]);
    expect(graph.edges).toEqual([{ id: "e", from: "dup", to: "gone", label: "first" }]);
  });

  it("leaves a valid graph unchanged (deep-equal) without mutating or aliasing the input", () => {
    const valid: CanvasGraph = {
      nodes: [
        { id: "a", kind: "input", label: "A", x: 10, y: 20, value: "v", disabled: false },
        {
          id: "b", kind: "llm", label: "", x: 0, y: -5, value: "",
          prompt: "", system: "s", soul: "eos", model: "m", temperature: 0,
          variables: {}, disabled: true,
        },
      ],
      edges: [
        { id: "e1", from: "a", to: "b" },
        { id: "e2", from: "b", to: "a", label: "", dashed: false },
      ],
    };
    const snapshot = JSON.parse(JSON.stringify(valid)) as CanvasGraph;
    const result = sanitizeGraph(valid);
    expect(result).toEqual(valid);
    expect(result).toStrictEqual(valid);
    // Pure: fresh objects, input untouched.
    expect(result).not.toBe(valid);
    expect(result.nodes[0]).not.toBe(valid.nodes[0]);
    expect(result.nodes[1]!.variables).not.toBe(valid.nodes[1]!.variables);
    expect(valid).toEqual(snapshot);
  });

  it("isolates DEFAULT_GRAPH: mutating a sanitized clone never affects later results", () => {
    const before = JSON.parse(JSON.stringify(DEFAULT_GRAPH)) as CanvasGraph;
    const clone = sanitizeGraph(DEFAULT_GRAPH);
    expect(clone).toEqual(DEFAULT_GRAPH);
    clone.nodes[0]!.label = "mutated";
    clone.nodes.push({ id: "extra", kind: "note", label: "X", x: 0, y: 0, value: "" });
    clone.edges[0]!.from = "nowhere";
    expect(sanitizeGraph(DEFAULT_GRAPH)).toEqual(before);
    expect(sanitizeGraph(null)).toEqual(before);
    expect(DEFAULT_GRAPH).toEqual(before);
  });

  it("loadGraph sanitizes a corrupt stored shape instead of white-screening", () => {
    localStorage.setItem("topos.graph", JSON.stringify({
      nodes: [
        null,
        { id: "bad", kind: "hacked", label: "Evil", x: 1, y: 2, value: "" },
        { id: "b", kind: "note", label: 123, x: null, y: "5", value: 42 },
      ],
      edges: [
        { id: "e1", from: "b", to: "ghost" },
        { id: "e2", from: "b", to: "b", label: "self", dashed: true },
      ],
    }));
    expect(loadGraph()).toEqual({
      nodes: [{ id: "b", kind: "note", label: "", x: 0, y: 0, value: "" }],
      edges: [{ id: "e2", from: "b", to: "b", label: "self", dashed: true }],
    });
    // And the fallback path returns a clone, not the DEFAULT_GRAPH constant.
    localStorage.clear();
    const loaded = loadGraph();
    loaded.nodes[0]!.label = "mutated";
    expect(loadGraph().nodes[0]!.label).toBe("Question");
    expect(DEFAULT_GRAPH.nodes[0]!.label).toBe("Question");
  });

  it("never throws on hostile shapes", () => {
    expect(() => sanitizeGraph({ nodes: [Symbol("x")], edges: [undefined] })).not.toThrow();
    expect(sanitizeGraph({ nodes: [Symbol("x")], edges: [undefined] })).toEqual({ nodes: [], edges: [] });
    expect(() => loadGraph()).not.toThrow();
  });
});
