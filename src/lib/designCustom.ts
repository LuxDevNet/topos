// User-facing design registry customization. All knobs are persisted locally and
// applied as CSS custom properties, so no source rebuild is needed to restyle Topos.
import typeLudvig from "../assets/design/type.ludvig.json";
import { THEME_ORDER, applyTheme, applyChrome, applyContrast, themeBlob, chromeBlob, walkTokens, type ThemeName } from "./design";

export interface DesignSettings {
  theme: ThemeName;
  saturation: number; // 0 .. 2
  opacity: number;    // 0.35 .. 1
  radius: number;     // px, 0 .. 24
  scale: number;      // 0.8 .. 1.5
  font: string;       // key of FONT_PRESETS
  background: string; // key of BG_PRESETS or "custom"
  customBackground: string;
  accent: string;     // hex override for --function, empty = theme value
  tokens: Record<string, string>; // explicit per-token overrides
  schema?: number;    // settings-format version, used for migrations
}

export const DEFAULT_DESIGN: DesignSettings = {
  theme: THEME_ORDER[0],
  saturation: 0.85,
  opacity: 1,
  radius: 12,
  scale: 1,
  font: "borders",
  background: "none",
  customBackground: "",
  accent: "",
  tokens: {},
  schema: 2,
};

const STORAGE_KEY = "topos.design";

export function loadDesign(): DesignSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_DESIGN, tokens: {} };
    const parsed = JSON.parse(raw) as Partial<DesignSettings>;
    const migrated = parsed.schema !== 2;
    // v1 allowed saturation up to 2.0 (neon). Scale old values into the new
    // calmer 0..1.5 range so a saved 1.0 becomes 0.75, and a cranked 2.0
    // becomes the new max 1.5 instead of staying blinding.
    const oldSat = Number(parsed.saturation ?? DEFAULT_DESIGN.saturation);
    const saturation = migrated ? oldSat * 0.75 : oldSat;
    const next: DesignSettings = {
      ...DEFAULT_DESIGN,
      ...parsed,
      theme: THEME_ORDER.includes(parsed.theme as ThemeName) ? parsed.theme as ThemeName : DEFAULT_DESIGN.theme,
      // Clamp persisted knobs so experimental values can't stay neon or break
      // the frame after a default change.
      saturation: Math.min(1.5, Math.max(0, saturation)),
      opacity: Math.min(1, Math.max(0.35, Number(parsed.opacity ?? DEFAULT_DESIGN.opacity))),
      scale: Math.min(1.5, Math.max(0.8, Number(parsed.scale ?? DEFAULT_DESIGN.scale))),
      tokens: { ...(parsed.tokens || {}) },
      schema: 2,
    };
    if (migrated) saveDesign(next);
    return next;
  } catch {
    return { ...DEFAULT_DESIGN, tokens: {} };
  }
}

export function saveDesign(s: DesignSettings): void {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
}

type FontEntry = { label: string; theme: { typography: Record<string, string> } };

export const FONT_PRESETS: Record<string, { label: string; header: string; body: string; code: string }> =
  Object.fromEntries(Object.entries(typeLudvig as Record<string, FontEntry>).map(([key, entry]) => [
    key,
    {
      label: entry.label,
      header: entry.theme.typography["--header-font"],
      body: entry.theme.typography["--body-font"],
      code: entry.theme.typography["--code-font"],
    },
  ]));

export const BG_PRESETS: Record<string, { label: string; image: string; size: string }> = chromeBlob().backgrounds;

interface RGB { r: number; g: number; b: number; a: number }

function parseColor(input: string): RGB | null {
  const c = (input || "").trim();
  if (c.startsWith("#")) {
    let h = c.slice(1);
    if (h.length === 3) h = h.split("").map((x) => x + x).join("");
    if (/^[0-9a-f]{6}$/i.test(h)) {
      const n = parseInt(h, 16);
      return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
    }
    return null;
  }
  const m = c.match(/^rgba?\(([^)]+)\)$/i);
  if (m) {
    const parts = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    if (parts.length >= 3 && parts.every((n) => !Number.isNaN(n))) {
      return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
    }
  }
  return null;
}

export function isColor(v: string): boolean {
  return !!parseColor(v);
}

export function toHex(v: string, fallback = ""): string {
  const p = parseColor(v) || parseColor(fallback);
  if (!p) return "";
  return "#" + [p.r, p.g, p.b].map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0")).join("");
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0, s = 0;
  if (d) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
}

function saturate(v: string, factor: number): string {
  const p = parseColor(v);
  if (!p || factor === 1) return v;
  const [h, s, l] = rgbToHsl(p.r, p.g, p.b);
  const [r, g, b] = hslToRgb(h, Math.max(0, Math.min(1, s * factor)), l);
  return p.a === 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${p.a})`;
}

const SKIP_TOKENS = new Set([
  "--background-mode", "--density", "--contrast", "--intensity", "--edges",
  "--pattern-style", "--pattern-one", "--pattern-two",
]);

function collectTokens(obj: unknown, out: Array<{ key: string; value: string; color: boolean }>): void {
  walkTokens(obj, (key, value) => {
    if (!value || SKIP_TOKENS.has(key) || key.startsWith("--opacity-")) return;
    out.push({ key, value, color: isColor(value) });
  });
}

export function themeTokens(name: ThemeName): Array<{ key: string; value: string; color: boolean }> {
  const out: Array<{ key: string; value: string; color: boolean }> = [];
  collectTokens(themeBlob(name).theme, out);
  collectTokens(chromeBlob().theme, out);
  return out;
}

const SURFACE_TOKENS = [
  "--frame-bg", "--frame-bg-subtle", "--card-bg", "--card-bg-elevated",
  "--card-bg-hover", "--active-tab-bg", "--sidebar-active-bg", "--sidebar-hover-bg",
  "--menu", "--surface",
];

function paintSolid(root: HTMLElement, theme: ThemeName): void {
  const fromTheme = themeBlob(theme).theme?.base?.["--frame-bg"];
  const solidFrame = root.style.getPropertyValue("--frame-bg").trim() || (typeof fromTheme === "string" ? fromTheme : "");
  if (solidFrame) root.style.backgroundColor = solidFrame;
}

/** Apply every customization knob to the document. Idempotent: always starts from the theme. */
export function applyDesign(s: DesignSettings, hc = false): void {
  const root = document.documentElement;
  applyTheme(s.theme);

  // Keep a solid backdrop behind translucent surfaces.
  paintSolid(root, s.theme);

  if (s.saturation !== 1) {
    walkTokens(themeBlob(s.theme).theme, (key, value) => {
      if (SKIP_TOKENS.has(key) || key.startsWith("--opacity-") || !isColor(value)) return;
      root.style.setProperty(key, saturate(value, s.saturation));
    });
  }

  if (s.opacity < 1) {
    SURFACE_TOKENS.forEach((key) => {
      const v = root.style.getPropertyValue(key).trim();
      if (v) root.style.setProperty(key, `color-mix(in srgb, ${v} ${Math.round(s.opacity * 100)}%, transparent)`);
    });
  }

  if (s.accent) {
    root.style.setProperty("--function", s.accent);
    root.style.setProperty("--accent-sage", s.accent);
    root.style.setProperty("--accent-soft", `color-mix(in srgb, ${s.accent} 20%, transparent)`);
    root.style.setProperty("--border-color", `color-mix(in srgb, ${s.accent} 24%, transparent)`);
    root.style.setProperty("--border-subtle", `color-mix(in srgb, ${s.accent} 12%, transparent)`);
  }

  // Chrome carries the authored shadows, spacing, and pattern formulas.
  // It is applied after saturation so those values are not recolored.
  applyChrome();

  root.style.setProperty("--card-radius", `${s.radius}px`);
  root.style.setProperty("--tile-radius", `${Math.max(2, Math.round(s.radius * 0.75))}px`);
  root.style.setProperty("--control-radius", `${Math.max(2, Math.round(s.radius * 0.5))}px`);

  const font = FONT_PRESETS[s.font] || FONT_PRESETS.borders;
  root.style.setProperty("--header-font", font.header);
  root.style.setProperty("--body-font", font.body);
  root.style.setProperty("--code-font", font.code);

  const bg = s.background === "custom"
    ? { image: s.customBackground.trim() ? `url("${s.customBackground.trim().replace(/"/g, "")}")` : "none", size: "cover" }
    : (BG_PRESETS[s.background] || BG_PRESETS.none);
  root.style.setProperty("--bg-image", bg.image);
  root.style.setProperty("--bg-size", bg.size);

  // Scale the whole frame, not just #root: inverse-size in CSS so the frame
  // still fills the window exactly at any scale (no gaps, no overflow).
  root.style.setProperty("--ui-scale", String(s.scale));

  if (hc) {
    applyContrast();
    paintSolid(root, s.theme);
  }

  // An explicit token edit wins over theme, accent, font preset, background, and contrast.
  Object.entries(s.tokens).forEach(([key, value]) => {
    if (key.startsWith("--") && value) root.style.setProperty(key, value);
  });
}
