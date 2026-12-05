import { describe, it, expect } from "vitest";
import { layoutBrainGraph } from "./brainLayout";
import type { BrainLink, BrainNode } from "./brain";

function node(id: string, kind: BrainNode["kind"], x = 0, y = 0, z = 0, meta?: string): BrainNode {
  return meta === undefined
    ? { id, label: `label:${id}`, kind, x, y, z }
    : { id, label: `label:${id}`, kind, x, y, z, meta };
}

function distance(a: BrainNode, b: BrainNode): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function byId(nodes: BrainNode[], id: string): BrainNode {
  const found = nodes.find((n) => n.id === id);
  if (!found) throw new Error(`missing node ${id}`);
  return found;
}

// All nodes start coincident at the origin, so placement must come from
// the seeded hash, not from the input positions.
const coincidentNodes: BrainNode[] = [
  node("a", "note"),
  node("b", "note"),
  node("c", "note"),
  node("d", "note"),
];
const coincidentLinks: BrainLink[] = [{ source: "a", target: "b", kind: "context" }];

describe("layoutBrainGraph", () => {
  it("returns an empty array for empty input", () => {
    expect(layoutBrainGraph([], [])).toEqual([]);
    expect(layoutBrainGraph([], [{ source: "a", target: "b", kind: "context" }])).toEqual([]);
  });

  it("is deterministic: identical input yields deep-equal output", () => {
    const first = layoutBrainGraph(coincidentNodes, coincidentLinks);
    const second = layoutBrainGraph(coincidentNodes, coincidentLinks);
    expect(first).toEqual(second);
    expect(first).not.toBe(second);
  });

  it("does not mutate its input and preserves identity fields", () => {
    const nodes = [
      node("brain", "brain"),
      node("a", "note", 10, 20, 30, "tag-a"),
      node("b", "memory", -40, 5, 9, "mem-b"),
    ];
    const links: BrainLink[] = [
      { source: "brain", target: "a", kind: "context" },
      { source: "a", target: "b", kind: "keyword" },
    ];
    const snapshot = JSON.parse(JSON.stringify({ nodes, links })) as {
      nodes: BrainNode[];
      links: BrainLink[];
    };
    const out = layoutBrainGraph(nodes, links);
    expect({ nodes, links }).toEqual(snapshot);
    expect(out.map((n) => n.id)).toEqual(["brain", "a", "b"]);
    for (let i = 0; i < nodes.length; i++) {
      expect(out[i]).not.toBe(nodes[i]);
      expect(out[i].label).toBe(nodes[i].label);
      expect(out[i].kind).toBe(nodes[i].kind);
      expect(out[i].meta).toBe(nodes[i].meta);
      expect(Number.isFinite(out[i].x)).toBe(true);
      expect(Number.isFinite(out[i].y)).toBe(true);
      expect(Number.isFinite(out[i].z)).toBe(true);
    }
  });

  it("places linked nodes closer than unlinked nodes", () => {
    const out = layoutBrainGraph(coincidentNodes, coincidentLinks);
    const a = byId(out, "a");
    const b = byId(out, "b");
    const c = byId(out, "c");
    const d = byId(out, "d");
    const linked = distance(a, b);
    expect(linked).toBeLessThan(distance(a, c));
    expect(linked).toBeLessThan(distance(a, d));
    expect(linked).toBeLessThan(distance(b, c));
    expect(linked).toBeLessThan(distance(c, d));
  });

  it("pulls far-apart linked nodes together", () => {
    const nodes = [
      node("a", "note", -400, 0, 0),
      node("b", "note", 400, 0, 0),
      node("c", "note", 0, 500, 0),
    ];
    const links: BrainLink[] = [{ source: "a", target: "b", kind: "context" }];
    const out = layoutBrainGraph(nodes, links);
    const a = byId(out, "a");
    const b = byId(out, "b");
    const c = byId(out, "c");
    expect(distance(a, b)).toBeLessThan(400);
    expect(distance(a, b)).toBeLessThan(distance(a, c));
  });

  it("pins the brain center node at the origin", () => {
    const nodes = [
      node("brain", "brain", 500, -300, 250),
      node("a", "note", 120, 0, 0),
      node("b", "note", -120, 40, 0),
    ];
    const links: BrainLink[] = [
      { source: "brain", target: "a", kind: "context" },
      { source: "brain", target: "b", kind: "memory" },
    ];
    const out = layoutBrainGraph(nodes, links);
    const brain = byId(out, "brain");
    expect(Math.hypot(brain.x, brain.y, brain.z)).toBeLessThan(1e-9);
    expect(brain).toMatchObject({ x: 0, y: 0, z: 0 });
  });

  it("handles a single brain node", () => {
    const out = layoutBrainGraph([node("brain", "brain", 42, 42, 42)], []);
    expect(out).toHaveLength(1);
    expect(Math.hypot(out[0].x, out[0].y, out[0].z)).toBeLessThan(1e-9);
  });

  it("handles a single non-center node with finite output", () => {
    const out = layoutBrainGraph([node("solo", "note", 0, 0, 0)], []);
    expect(out).toHaveLength(1);
    expect(Number.isFinite(out[0].x)).toBe(true);
    expect(Number.isFinite(out[0].y)).toBe(true);
    expect(Number.isFinite(out[0].z)).toBe(true);
    expect(out[0]).toMatchObject({ id: "solo", label: "label:solo", kind: "note" });
  });

  it("keeps disconnected nodes finite and separated", () => {
    const nodes = [node("a", "note"), node("b", "note"), node("c", "note")];
    const out = layoutBrainGraph(nodes, []);
    for (const n of out) {
      expect(Number.isFinite(n.x)).toBe(true);
      expect(Number.isFinite(n.y)).toBe(true);
      expect(Number.isFinite(n.z)).toBe(true);
    }
    expect(distance(byId(out, "a"), byId(out, "b"))).toBeGreaterThan(10);
    expect(distance(byId(out, "a"), byId(out, "c"))).toBeGreaterThan(10);
    expect(distance(byId(out, "b"), byId(out, "c"))).toBeGreaterThan(10);
  });

  it("ignores dangling and self links without producing NaN", () => {
    const nodes = [node("a", "note", 10, 0, 0), node("b", "note", 90, 0, 0)];
    const links: BrainLink[] = [
      { source: "a", target: "a", kind: "context" },
      { source: "a", target: "ghost", kind: "context" },
      { source: "ghost", target: "b", kind: "memory" },
    ];
    const out = layoutBrainGraph(nodes, links);
    for (const n of out) {
      expect(Number.isFinite(n.x)).toBe(true);
      expect(Number.isFinite(n.y)).toBe(true);
      expect(Number.isFinite(n.z)).toBe(true);
    }
  });

  it("honours the seed and iteration options deterministically", () => {
    const seeded1 = layoutBrainGraph(coincidentNodes, coincidentLinks, { seed: "one" });
    const seeded2 = layoutBrainGraph(coincidentNodes, coincidentLinks, { seed: "one" });
    const seeded3 = layoutBrainGraph(coincidentNodes, coincidentLinks, { seed: "two" });
    expect(seeded1).toEqual(seeded2);
    expect(seeded3).not.toEqual(seeded1);

    const few = layoutBrainGraph(coincidentNodes, coincidentLinks, { iterations: 5 });
    const fewAgain = layoutBrainGraph(coincidentNodes, coincidentLinks, { iterations: 5 });
    expect(few).toEqual(fewAgain);
    for (const n of few) {
      expect(Number.isFinite(n.x)).toBe(true);
      expect(Number.isFinite(n.y)).toBe(true);
      expect(Number.isFinite(n.z)).toBe(true);
    }
  });
});
