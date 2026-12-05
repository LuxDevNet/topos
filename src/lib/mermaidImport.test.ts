import { describe, expect, it } from "vitest";
import {
  MERMAID_LAYOUT_PAD_X,
  MERMAID_LAYOUT_PAD_Y,
  MERMAID_LAYOUT_STEP_X,
  importMermaidFlowchart,
  layoutGraphPositions,
} from "./mermaidImport";

describe("mermaidImport", () => {
  it("imports a simple LR chain in layout order", () => {
    const { graph, warnings } = importMermaidFlowchart(
      ["flowchart LR", "A[Start] --> B", "B --> C[End]"].join("\n"),
    );
    expect(warnings).toEqual([]);
    expect(graph.nodes.map((n) => n.id)).toEqual(["A", "B", "C"]);
    expect(graph.nodes.map((n) => n.label)).toEqual(["Start", "B", "End"]);
    expect(graph.nodes.map((n) => n.x)).toEqual([
      MERMAID_LAYOUT_PAD_X,
      MERMAID_LAYOUT_PAD_X + MERMAID_LAYOUT_STEP_X,
      MERMAID_LAYOUT_PAD_X + 2 * MERMAID_LAYOUT_STEP_X,
    ]);
    expect(graph.nodes.every((n) => n.y === MERMAID_LAYOUT_PAD_Y)).toBe(true);
    expect(graph.edges).toEqual([
      { id: "e1", from: "A", to: "B" },
      { id: "e2", from: "B", to: "C" },
    ]);
  });

  it("lays a TD chain top-to-bottom", () => {
    const { graph } = importMermaidFlowchart("flowchart TD\nA --> B\nB --> C");
    expect(graph.nodes.map((n) => n.x)).toEqual([
      MERMAID_LAYOUT_PAD_X,
      MERMAID_LAYOUT_PAD_X,
      MERMAID_LAYOUT_PAD_X,
    ]);
    const ys = graph.nodes.map((n) => n.y);
    expect(ys[0]).toBeLessThan(ys[1]);
    expect(ys[1]).toBeLessThan(ys[2]);
  });

  it("uses longest-path layering for branches", () => {
    const { graph } = importMermaidFlowchart(
      "flowchart LR\nA --> B\nA --> C\nB --> D\nC --> D",
    );
    const byId = Object.fromEntries(graph.nodes.map((n) => [n.id, n]));
    expect(byId.A.x).toBe(MERMAID_LAYOUT_PAD_X);
    expect(byId.B.x).toBe(byId.C.x);
    expect(byId.B.x).toBeGreaterThan(byId.A.x);
    expect(byId.D.x).toBe(byId.B.x + MERMAID_LAYOUT_STEP_X);
  });

  it("preserves a labelled edge", () => {
    const { graph } = importMermaidFlowchart("flowchart TD\nA -->|yes| B");
    expect(graph.edges).toHaveLength(1);
    expect(graph.edges[0]).toMatchObject({ from: "A", to: "B", label: "yes" });
  });

  it("preserves decision and round node labels", () => {
    const { graph } = importMermaidFlowchart(
      "flowchart TD\nA{Is it valid?} --> B(Rounded)",
    );
    expect(graph.nodes.find((n) => n.id === "A")?.label).toBe("Is it valid?");
    expect(graph.nodes.find((n) => n.id === "B")?.label).toBe("Rounded");
  });

  it("records subgraph membership", () => {
    const { graph, subgraphs } = importMermaidFlowchart(
      ["flowchart TD", "subgraph Group", "  A[One]", "  B[Two]", "end", "A --> B"].join("\n"),
    );
    expect(subgraphs).toEqual({ Group: ["A", "B"] });
    expect(graph.nodes.map((n) => n.id)).toEqual(["A", "B"]);
    expect(graph.edges).toEqual([{ id: "e1", from: "A", to: "B" }]);
  });

  it("ignores comment lines and trailing comments", () => {
    const { graph, warnings } = importMermaidFlowchart(
      ["flowchart LR", "%% a full-line comment", "A --> B %% trailing note", "%%B --> C"].join("\n"),
    );
    expect(warnings).toEqual([]);
    expect(graph.nodes.map((n) => n.id)).toEqual(["A", "B"]);
    expect(graph.edges).toEqual([{ id: "e1", from: "A", to: "B" }]);
  });

  it("throws on empty input", () => {
    expect(() => importMermaidFlowchart("")).toThrow(/empty/i);
    expect(() => importMermaidFlowchart("  \n\t ")).toThrow(/empty/i);
  });

  it("warns on an unsupported line but still produces the graph", () => {
    const { graph, warnings } = importMermaidFlowchart(
      ["flowchart TD", "classDef highlighted fill:#f00;", "A --> B"].join("\n"),
    );
    expect(graph.nodes.map((n) => n.id)).toEqual(["A", "B"]);
    expect(graph.edges).toEqual([{ id: "e1", from: "A", to: "B" }]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("classDef highlighted fill:#f00");
  });

  it("supports dotted labelled, thick and open edges, plus semicolons", () => {
    const { graph, warnings } = importMermaidFlowchart(
      "flowchart LR\nA -. dotted text .-> B; B ==> C; C --- D;",
    );
    expect(warnings).toEqual([]);
    expect(graph.edges).toEqual([
      { id: "e1", from: "A", to: "B", label: "dotted text", dashed: true },
      { id: "e2", from: "B", to: "C" },
      { id: "e3", from: "C", to: "D" },
    ]);
  });

  it("layoutGraphPositions repositions without mutating its input", () => {
    const laid = layoutGraphPositions(
      {
        nodes: [
          { id: "a", kind: "note", label: "A", x: 999, y: 999, value: "" },
          { id: "b", kind: "note", label: "B", x: 999, y: 999, value: "" },
        ],
        edges: [{ id: "e1", from: "a", to: "b" }],
      },
      "LR",
    );
    expect(laid.nodes.map((n) => n.x)).toEqual([
      MERMAID_LAYOUT_PAD_X,
      MERMAID_LAYOUT_PAD_X + MERMAID_LAYOUT_STEP_X,
    ]);
  });
});
