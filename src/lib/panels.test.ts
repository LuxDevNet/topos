import { describe, it, expect, beforeEach } from "vitest";
import {
  PANEL_LIMITS, PANEL_STEP, clampPanel, dragPanelWidth, loadPanelWidth,
  savePanelWidth, stepPanelWidth,
} from "./panels";

describe("workspace panel widths", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("clamps, rounds and falls back to the default", () => {
    expect(clampPanel("left", 10)).toBe(PANEL_LIMITS.left.min);
    expect(clampPanel("left", 9999)).toBe(PANEL_LIMITS.left.max);
    expect(clampPanel("left", 240.6)).toBe(241);
    expect(clampPanel("right", Number.NaN)).toBe(PANEL_LIMITS.right.default);
  });

  it("persists each side independently", () => {
    savePanelWidth("left", 300);
    savePanelWidth("right", 420);
    expect(loadPanelWidth("left")).toBe(300);
    expect(loadPanelWidth("right")).toBe(420);
    expect(JSON.parse(localStorage.getItem("topos.panel.left.width")!)).toBe(300);
    expect(JSON.parse(localStorage.getItem("topos.panel.right.width")!)).toBe(420);
  });

  it("loads the default when storage is empty and clamps corrupt values", () => {
    expect(loadPanelWidth("left")).toBe(PANEL_LIMITS.left.default);
    localStorage.setItem("topos.panel.left.width", "not-json");
    expect(loadPanelWidth("left")).toBe(PANEL_LIMITS.left.default);
    localStorage.setItem("topos.panel.right.width", JSON.stringify(9999));
    expect(loadPanelWidth("right")).toBe(PANEL_LIMITS.right.max);
  });

  it("steps with arrow keys in the direction the separator moves", () => {
    expect(stepPanelWidth("left", 240, "ArrowRight")).toBe(240 + PANEL_STEP);
    expect(stepPanelWidth("left", 240, "ArrowLeft")).toBe(240 - PANEL_STEP);
    expect(stepPanelWidth("right", 320, "ArrowLeft")).toBe(320 + PANEL_STEP);
    expect(stepPanelWidth("right", 320, "ArrowRight")).toBe(320 - PANEL_STEP);
    expect(stepPanelWidth("left", 300, "Home")).toBe(PANEL_LIMITS.left.default);
    expect(stepPanelWidth("left", 300, "Enter")).toBe(300);
  });

  it("computes drag widths from the pointer delta", () => {
    expect(dragPanelWidth("left", 240, 100, 140)).toBe(280);
    expect(dragPanelWidth("left", 240, 100, 60)).toBe(200);
    expect(dragPanelWidth("right", 320, 900, 860)).toBe(360);
    expect(dragPanelWidth("right", 320, 900, 960)).toBe(260);
    expect(dragPanelWidth("right", 320, 900, 2000)).toBe(PANEL_LIMITS.right.min);
  });
});
