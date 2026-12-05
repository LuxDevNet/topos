import { describe, it, expect } from "vitest";
import { flowToGraph, graphToFlow } from "./canvasAdapter";
import { DEFAULT_GRAPH } from "./graph";
import type { CanvasGraph } from "./types";

const FIXTURE: CanvasGraph = {
  nodes: [
    {
      id: "in-1",
      kind: "input",
      label: "Question",
      x: 60,
      y: 80,
      value: "What is the capital of France?",
    },
    {
      id: "search-1",
      kind: "search",
      label: "Search",
      x: 320,
      y: 80,
      value: "capital of France",
    },
    {
      id: "code-1",
      kind: "code",
      label: "Format",
      x: 580,
      y: 80,
      value: "return input.slice(0, 500);",
      disabled: false,
    },
    { id: "note-1", kind: "note", label: "Note", x: 580, y: 260, value: "note-42" },
    {
      id: "llm-1",
      kind: "llm",
      label: "Answer",
      x: 840,
      y: 80,
      value: "",
      prompt: "Answer {{question}} using {{input}}",
      system: "Be concise.",
      soul: "A helpful tutor.",
      model: "test-model",
      temperature: 0,
      variables: { question: "capital of France?" },
      disabled: true,
    },
    { id: "out-1", kind: "output", label: "Result", x: 840, y: 260, value: "" },
  ],
  edges: [
    { id: "e-in-search", from: "in-1", to: "search-1" },
    { id: "e-search-llm", from: "search-1", to: "llm-1", label: "context", dashed: true },
    { id: "e-llm-out", from: "llm-1", to: "out-1", label: "", dashed: false },
  ],
};

describe("graphToFlow", () => {
  it("maps id/kind to id/type and x/y to position, carrying the payload in data", () => {
    const flow = graphToFlow(FIXTURE);

    expect(flow.nodes.map((node) => node.type)).toEqual([
      "input",
      "search",
      "code",
      "note",
      "llm",
      "output",
    ]);
    const llm = flow.nodes.find((node) => node.id === "llm-1");
    expect(llm?.position).toEqual({ x: 840, y: 80 });
    expect(llm?.data).toEqual({
      kind: "llm",
      label: "Answer",
      value: "",
      prompt: "Answer {{question}} using {{input}}",
      system: "Be concise.",
      soul: "A helpful tutor.",
      model: "test-model",
      temperature: 0,
      variables: { question: "capital of France?" },
      disabled: true,
    });

    // Optional fields stay absent (not undefined-valued) on plain nodes.
    const input = flow.nodes.find((node) => node.id === "in-1");
    expect(input?.data).toEqual({
      kind: "input",
      label: "Question",
      value: "What is the capital of France?",
    });
  });

  it("preserves edge label and dashed (top-level label, data, and dash style)", () => {
    const flow = graphToFlow(FIXTURE);

    const plain = flow.edges.find((edge) => edge.id === "e-in-search");
    expect(plain).toEqual({ id: "e-in-search", source: "in-1", target: "search-1" });

    const dashed = flow.edges.find((edge) => edge.id === "e-search-llm");
    expect(dashed?.source).toBe("search-1");
    expect(dashed?.target).toBe("llm-1");
    expect(dashed?.label).toBe("context");
    expect(dashed?.data).toEqual({ label: "context", dashed: true });
    expect(dashed?.style?.strokeDasharray).toBe("6 6");

    // Falsy label/dashed are preserved, not dropped.
    const falsy = flow.edges.find((edge) => edge.id === "e-llm-out");
    expect(falsy?.label).toBe("");
    expect(falsy?.data).toEqual({ label: "", dashed: false });
    expect(falsy?.style).toBeUndefined();
  });
});

describe("flowToGraph", () => {
  it("reads hand-built flow nodes/edges, with data/style fallbacks for edge label/dashed", () => {
    const graph = flowToGraph(
      [
        {
          id: "a",
          // React Flow's fallback type: kind must come from data.kind.
          type: "default",
          position: { x: 10, y: 20 },
          data: {
            kind: "search",
            label: "Search",
            value: "paris",
            variables: { lang: "en" },
          },
        },
        { id: "b", position: { x: 30, y: 40 }, data: {} },
      ],
      [
        { id: "e1", source: "a", target: "b", label: "top", data: { dashed: true } },
        { id: "e2", source: "b", target: "a", data: { label: "from-data" } },
        {
          id: "e3",
          source: "a",
          target: "b",
          style: { strokeDasharray: "6 6" },
        },
      ],
    );

    expect(graph).toEqual({
      nodes: [
        {
          id: "a",
          kind: "search",
          label: "Search",
          x: 10,
          y: 20,
          value: "paris",
          variables: { lang: "en" },
        },
        // Unknown/missing kind, label and value fall back deterministically.
        { id: "b", kind: "note", label: "", x: 30, y: 40, value: "" },
      ],
      edges: [
        { id: "e1", from: "a", to: "b", label: "top", dashed: true },
        { id: "e2", from: "b", to: "a", label: "from-data" },
        { id: "e3", from: "a", to: "b", dashed: true },
      ],
    });
  });
});

describe("round-trip", () => {
  it("is lossless for a fixture graph covering all six kinds and every optional field", () => {
    const flow = graphToFlow(FIXTURE);
    expect(flowToGraph(flow.nodes, flow.edges)).toEqual(FIXTURE);
    // Idempotent in the flow direction too.
    const back = flowToGraph(flow.nodes, flow.edges);
    expect(graphToFlow(back)).toEqual(flow);
  });

  it("is lossless for the default graph from graph.ts", () => {
    const flow = graphToFlow(DEFAULT_GRAPH);
    expect(flowToGraph(flow.nodes, flow.edges)).toEqual(DEFAULT_GRAPH);
  });

  it("round-trips the empty graph", () => {
    expect(graphToFlow({ nodes: [], edges: [] })).toEqual({ nodes: [], edges: [] });
    expect(flowToGraph([], [])).toEqual({ nodes: [], edges: [] });
  });

  it("does not alias variables or positions between graph and flow shapes", () => {
    const flow = graphToFlow(FIXTURE);
    const llm = flow.nodes.find((node) => node.id === "llm-1");
    if (llm?.data.variables) llm.data.variables.question = "mutated";
    if (llm) llm.position.x = -1;
    expect(FIXTURE.nodes.find((node) => node.id === "llm-1")).toMatchObject({
      x: 840,
      variables: { question: "capital of France?" },
    });

    const back = flowToGraph(flow.nodes, flow.edges);
    const backLlm = back.nodes.find((node) => node.id === "llm-1");
    if (backLlm?.variables) backLlm.variables.question = "mutated again";
    expect(llm?.data.variables?.question).toBe("mutated");
  });
});
