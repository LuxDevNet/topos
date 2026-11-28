// Persisted, clamped widths for the two workspace side panels. Pure helpers so
// the drag and keyboard paths share one source of truth and can be tested
// without a DOM.
import { kvGet, kvSet } from "./storage";

export type PanelSide = "left" | "right";

export interface PanelLimit {
  min: number;
  max: number;
  default: number;
}

export const PANEL_LIMITS: Record<PanelSide, PanelLimit> = {
  left: { min: 160, max: 480, default: 240 },
  right: { min: 220, max: 560, default: 320 },
};

export const PANEL_STEP = 16;

function storageKey(side: PanelSide): string {
  return `panel.${side}.width`;
}

export function clampPanel(side: PanelSide, width: number): number {
  const limit = PANEL_LIMITS[side];
  const value = Number(width);
  if (!Number.isFinite(value)) return limit.default;
  return Math.round(Math.min(limit.max, Math.max(limit.min, value)));
}

export function loadPanelWidth(side: PanelSide): number {
  return clampPanel(side, kvGet<number>(storageKey(side), PANEL_LIMITS[side].default));
}

export function savePanelWidth(side: PanelSide, width: number): void {
  kvSet(storageKey(side), clampPanel(side, width));
}

/** Move a separator with the arrow keys; Home restores the default width. */
export function stepPanelWidth(side: PanelSide, width: number, key: string): number {
  if (key === "Home") return PANEL_LIMITS[side].default;
  const direction = side === "right" ? -1 : 1;
  if (key === "ArrowLeft") return clampPanel(side, width - direction * PANEL_STEP);
  if (key === "ArrowRight") return clampPanel(side, width + direction * PANEL_STEP);
  return clampPanel(side, width);
}

/** Width delta for a horizontal drag; the right panel grows as the pointer moves left. */
export function dragPanelWidth(side: PanelSide, startWidth: number, startX: number, clientX: number): number {
  const delta = side === "left" ? clientX - startX : startX - clientX;
  return clampPanel(side, startWidth + delta);
}
