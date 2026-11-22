import { describe, it, expect } from "vitest";
import { runGraph } from "./engine";
import type { CanvasGraph, RunEvent } from "./types";

describe("canvas engine", () => {
  it("runs a chained workflow and returns the final output", async () => {
    const graph: CanvasGraph = {
      nodes: [
        { id: "a", kind: "input", label: "in", x: 0, y: 0, value: "hello" },
        { id: "b", kind: "code", label: "upper", x: 0, y: 0, value: "return input.toUpperCase();" },
        { id: "c", kind: "output", label: "out", x: 0, y: 0, value: "" },
      ],
      edges: [{ id: "e1", from: "a", to: "b" }, { id: "e2", from: "b", to: "c" }],
    };
    const out = await runGraph(graph);
    expect(out).toBe("HELLO");
  });

  it("emits events per node and supports log()", async () => {
    const graph: CanvasGraph = {
      nodes: [
        { id: "a", kind: "input", label: "in", x: 0, y: 0, value: "x" },
        { id: "b", kind: "code", label: "log", x: 0, y: 0, value: "log('got', input); return 1;" },
      ],
      edges: [{ id: "e1", from: "a", to: "b" }],
    };
    const events: RunEvent[] = [];
    await runGraph(graph, {}, (e) => events.push(e));
    expect(events.some((e) => e.status === "running")).toBe(true);
    expect(events.some((e) => e.status === "ok")).toBe(true);
    expect(events[events.length - 1]?.output).toContain("got x");
  });

  it("captures node errors without throwing", async () => {
    const graph: CanvasGraph = {
      nodes: [{ id: "a", kind: "code", label: "bad", x: 0, y: 0, value: "throw new Error('boom')" }],
      edges: [],
    };
    const out = await runGraph(graph);
    expect(out).toContain("boom");
  });

  it("uses injected search and llm deps", async () => {
    const graph: CanvasGraph = {
      nodes: [
        { id: "a", kind: "search", label: "s", x: 0, y: 0, value: "q" },
        { id: "b", kind: "llm", label: "l", x: 0, y: 0, value: "prompt" },
      ],
      edges: [{ id: "e1", from: "a", to: "b" }],
    };
    const out = await runGraph(graph, {
      search: async (q) => `[${q}]`,
      llm: async (prompt, input) => `${prompt}:${input}`,
    });
    expect(out).toBe("prompt:[q]");
  });

  it("joins multiple incoming edges in stable edge order", async () => {
    const graph: CanvasGraph = {
      nodes: [
        { id: "a", kind: "input", label: "a", x: 0, y: 0, value: "first" },
        { id: "b", kind: "input", label: "b", x: 0, y: 0, value: "second" },
        { id: "c", kind: "output", label: "c", x: 0, y: 0, value: "" },
      ],
      edges: [
        { id: "e1", from: "a", to: "c" },
        { id: "e2", from: "b", to: "c" },
      ],
    };
    expect(await runGraph(graph)).toBe("first\nsecond");
  });

  it("resolves note nodes through the injected note source", async () => {
    const graph: CanvasGraph = {
      nodes: [{ id: "n", kind: "note", label: "note", x: 0, y: 0, value: "n1" }],
      edges: [],
    };
    expect(await runGraph(graph, { note: (id) => (id === "n1" ? "saved body" : undefined) })).toBe("saved body");
    expect(await runGraph(graph, { note: () => undefined })).toContain("note not found");
  });

  it("runs cyclic nodes once and still emits events for them", async () => {
    const graph: CanvasGraph = {
      nodes: [
        { id: "a", kind: "input", label: "a", x: 0, y: 0, value: "A" },
        { id: "b", kind: "code", label: "b", x: 0, y: 0, value: "return input + 'B';" },
      ],
      edges: [{ id: "e1", from: "a", to: "b" }, { id: "e2", from: "b", to: "a" }],
    };
    const events: RunEvent[] = [];
    const out = await runGraph(graph, {}, (e) => events.push(e));
    expect(events.filter((e) => e.status !== "running")).toHaveLength(2);
    expect(out).toContain("B");
  });

  it("continues downstream after a node error", async () => {
    const graph: CanvasGraph = {
      nodes: [
        { id: "a", kind: "code", label: "bad", x: 0, y: 0, value: "throw new Error('boom')" },
        { id: "b", kind: "output", label: "out", x: 0, y: 0, value: "" },
      ],
      edges: [{ id: "e1", from: "a", to: "b" }],
    };
    const out = await runGraph(graph);
    expect(out).toContain("boom");
  });
});
