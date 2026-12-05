// Deterministic jsdom tests for the standalone canvas run-output panel
// (CanvasRunPanel). No network, clock, random value, or pixel-layout
// assertions; follows the render/click patterns in Canvas.test.tsx.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RunEvent } from "../lib/types";
import CanvasRunPanel from "./CanvasRunPanel";

let host: HTMLDivElement;
let root: Root;

function render(node: ReactNode) {
  act(() => { root.render(node); });
}

function click(el: Element) {
  act(() => { el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); });
}

function ev(partial: Partial<RunEvent> & Pick<RunEvent, "nodeId" | "label" | "status">): RunEvent {
  return partial;
}

const texts = (selector: string) =>
  Array.from(host.querySelectorAll(selector)).map((el) => el.textContent?.trim() || "");

describe("CanvasRunPanel", () => {
  beforeEach(() => {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it("empty state: shows 'No runs yet' when there are no events", () => {
    render(<CanvasRunPanel events={[]} />);
    expect(host.querySelector(".runlog")).toBeTruthy();
    expect(host.textContent).toContain("No runs yet");
    expect(host.querySelectorAll(".log").length).toBe(0);
  });

  it("clear button: rendered only with onClear, labelled 'Clear run output', and calls it", () => {
    const events = [ev({ nodeId: "n1", label: "Echo", status: "ok", output: "done" })];

    render(<CanvasRunPanel events={events} />);
    expect(host.querySelector('button[aria-label="Clear run output"]')).toBeNull();

    const onClear = vi.fn(() => {});
    render(<CanvasRunPanel events={events} onClear={onClear} />);
    const clear = host.querySelector<HTMLButtonElement>('button[aria-label="Clear run output"]');
    expect(clear).toBeTruthy();
    click(clear!);
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it("expand: collapsed shows first 200 chars, expanded shows the full output in <pre>", () => {
    const output = "a".repeat(650) + "ENDMARKER";
    render(<CanvasRunPanel events={[ev({ nodeId: "n1", label: "Echo", status: "ok", output })]} />);

    const toggle = host.querySelector<HTMLButtonElement>(".run-toggle")!;
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    // Collapsed: preview is truncated and the tail is not in the DOM at all.
    expect(host.querySelector(".run-preview")!.textContent).toBe("a".repeat(200) + "…");
    expect(host.textContent).not.toContain("ENDMARKER");
    expect(host.querySelector(".run-output")).toBeNull();

    click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(host.querySelector(".run-output")!.textContent).toBe(output);
    expect(host.querySelector(".run-preview")).toBeNull();

    click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(host.textContent).not.toContain("ENDMARKER");
  });

  it("cap: renders only the newest maxShown events with a 'showing X of Y' note", () => {
    const events = Array.from({ length: 5 }, (_, i) =>
      ev({ nodeId: `n${i}`, label: "Echo", status: "ok", output: `out-${i}` }));
    render(<CanvasRunPanel events={events} maxShown={2} />);

    expect(host.querySelectorAll(".log").length).toBe(2);
    expect(host.textContent).toContain("showing 2 of 5");
    expect(host.textContent).toContain("out-4");
    expect(host.textContent).toContain("out-3");
    expect(host.textContent).not.toContain("out-0");
  });

  it("cap: default limit is 100 events", () => {
    const events = Array.from({ length: 101 }, (_, i) =>
      ev({ nodeId: `n${i}`, label: "Echo", status: "ok", output: `out-${i}` }));
    render(<CanvasRunPanel events={events} />);

    expect(host.querySelectorAll(".log").length).toBe(100);
    expect(host.textContent).toContain("showing 100 of 101");
  });

  it("status text: each status carries a text label (not colour-only) and ms when present", () => {
    render(
      <CanvasRunPanel
        events={[
          ev({ nodeId: "n1", label: "A", status: "running" }),
          ev({ nodeId: "n2", label: "B", status: "ok", ms: 42 }),
          ev({ nodeId: "n3", label: "C", status: "error" }),
        ]}
      />,
    );

    // Newest first: C (error), then B (ok), then A (running).
    expect(texts(".run-status")).toEqual(["error", "ok", "running"]);
    expect(host.querySelector(".log.error")).toBeTruthy();
    expect(host.querySelector(".log.ok")).toBeTruthy();
    expect(host.querySelector(".log.running")).toBeTruthy();
    expect(host.textContent).toContain("42ms");
  });

  it("grouping: events are grouped by node label, newest group and run first", () => {
    render(
      <CanvasRunPanel
        events={[
          ev({ nodeId: "n1", label: "Echo", status: "ok", output: "first" }),
          ev({ nodeId: "n2", label: "Seed", status: "ok", output: "seed-out" }),
          ev({ nodeId: "n1", label: "Echo", status: "ok", output: "second" }),
        ]}
      />,
    );

    const groups = Array.from(host.querySelectorAll(".run-group"));
    expect(groups.length).toBe(2);
    expect(texts(".run-group-label")).toEqual(["Echo", "Seed"]);
    const echoText = groups[0]!.textContent || "";
    expect(echoText.indexOf("second")).toBeGreaterThan(-1);
    expect(echoText.indexOf("second")).toBeLessThan(echoText.indexOf("first"));
    expect(groups[1]!.textContent).toContain("seed-out");
  });
});
