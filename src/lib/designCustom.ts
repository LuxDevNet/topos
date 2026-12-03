// User-facing design registry customization. All knobs are persisted locally and
// applied as CSS custom properties, so no source rebuild is needed to restyle Topos.
import { THEME_ORDER, applyTheme, themeBlob, walkTokens, type ThemeName } from "./design";
import authorityBlob from "../../design/theme.ludvig.json";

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
  // First paint resolves type from the `system` preset: zero webfont requests.
  font: "system",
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

export interface FontPreset {
  label: string;
  header: string;
  body: string;
  code: string;
}

export interface BackgroundPreset {
  label: string;
  image: string;
  size: string;
}

/** The namespaced `presets` block carried by every design/theme.*.ludvig.json blob. */
export interface LudvigPresets {
  typography?: Record<string, FontPreset>;
  background?: Record<string, BackgroundPreset>;
}

// Defensive fallbacks only. Preset data lives in the Ludvig blobs under a
// namespaced `presets` block (typography + background groups); these tables
// apply solely when no Ludvig source carries that block.
const FONT_FALLBACK: Record<string, FontPreset> = {
  borders: {
    label: "Borders (Schibsted + Instrument)",
    header: '"Schibsted Grotesk", "Instrument Sans", sans-serif',
    body: '"Instrument Sans", "Schibsted Grotesk", sans-serif',
    code: '"Cascadia Code", "JetBrains Mono", Consolas, monospace',
  },
  bricolage: {
    label: "Bricolage + Instrument",
    header: '"Bricolage Grotesk", "Instrument Sans", sans-serif',
    body: '"Instrument Sans", "Bricolage Grotesk", sans-serif',
    code: '"JetBrains Mono", "Cascadia Code", monospace',
  },
  inter: {
    label: "Inter",
    header: '"Inter", "Instrument Sans", sans-serif',
    body: '"Inter", system-ui, sans-serif',
    code: '"JetBrains Mono", Consolas, monospace',
  },
  system: {
    label: "System UI",
    header: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    body: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    code: 'ui-monospace, Consolas, monospace',
  },
  serif: {
    label: "Editorial serif",
    header: 'Georgia, "Times New Roman", serif',
    body: 'Georgia, "Times New Roman", serif',
    code: '"Cascadia Code", Consolas, monospace',
  },
};

const BG_FALLBACK: Record<string, BackgroundPreset> = {
  none: { label: "Solid", image: "none", size: "auto" },
  grid: {
    label: "Grid",
    image: "linear-gradient(rgba(132,196,186,.10) 1px, transparent 1px),linear-gradient(90deg, rgba(132,196,186,.10) 1px, transparent 1px)",
    size: "26px 26px",
  },
  dots: {
    label: "Dots",
    image: "radial-gradient(rgba(132,196,186,.22) 1px, transparent 1px)",
    size: "18px 18px",
  },
  aurora: {
    label: "Aurora",
    image: "radial-gradient(900px 520px at 8% -12%, rgba(132,196,186,.20), transparent 62%),radial-gradient(760px 420px at 100% 0%, rgba(198,178,196,.16), transparent 58%)",
    size: "cover",
  },
  weave: {
    label: "Weave",
    image: "repeating-linear-gradient(45deg, rgba(132,196,186,.05) 0 2px, transparent 2px 8px),repeating-linear-gradient(-45deg, rgba(132,196,186,.05) 0 2px, transparent 2px 8px)",
    size: "auto",
  },
};

const presetsOf = (blob: unknown): LudvigPresets | undefined => {
  const presets = (blob as { presets?: LudvigPresets } | null | undefined)?.presets;
  return presets && typeof presets === "object" ? presets : undefined;
};

const isFontPresets = (value: unknown): value is Record<string, FontPreset> =>
  !!value && typeof value === "object" && Object.values(value).every((preset) =>
    !!preset && typeof preset === "object"
    && typeof (preset as FontPreset).label === "string"
    && typeof (preset as FontPreset).header === "string"
    && typeof (preset as FontPreset).body === "string"
    && typeof (preset as FontPreset).code === "string");

const isBackgroundPresets = (value: unknown): value is Record<string, BackgroundPreset> =>
  !!value && typeof value === "object" && Object.values(value).every((preset) =>
    !!preset && typeof preset === "object"
    && typeof (preset as BackgroundPreset).label === "string"
    && typeof (preset as BackgroundPreset).image === "string"
    && typeof (preset as BackgroundPreset).size === "string");

// Presets are Ludvig data, not code. Prefer the loaded theme blob, fall back
// to the canonical authority blob (design/theme.ludvig.json), then to the
// defensive tables above. `presets` keys never start with `--`, so walkTokens
// never emits preset entries as CSS custom properties.
const LUDVIG_PRESETS: LudvigPresets =
  presetsOf(themeBlob(THEME_ORDER[0])) ?? presetsOf(authorityBlob) ?? {};

export const FONT_PRESETS: Record<string, FontPreset> =
  isFontPresets(LUDVIG_PRESETS.typography) ? LUDVIG_PRESETS.typography : FONT_FALLBACK;

export const BG_PRESETS: Record<string, BackgroundPreset> =
  isBackgroundPresets(LUDVIG_PRESETS.background) ? LUDVIG_PRESETS.background : BG_FALLBACK;

/** The preset applied before any choice is made: system stacks fetch nothing. */
export const FIRST_PAINT_FONT = "system";

/** The only families a preset may lazily fetch; system stacks are never requested. */
const WEB_FONT_FAMILIES = new Set([
  "Bricolage Grotesque", "Cascadia Code", "Instrument Sans",
  "Inter", "JetBrains Mono", "Schibsted Grotesk",
]);

/** Pure: the webfont families a preset's own stacks name (system families excluded). */
export function presetFontFamilies(preset: FontPreset): string[] {
  const names = new Set<string>();
  [preset.header, preset.body, preset.code].forEach((stack) => {
    for (const m of stack.matchAll(/"([^"]+)"/g)) {
      if (WEB_FONT_FAMILIES.has(m[1])) names.add(m[1]);
    }
  });
  return [...names].sort();
}

export type FontFamilyLoader = (families: string[]) => void;

const fetchedFamilies = new Set<string>();

// Default fetch surface: one stylesheet link per batch, browser only. Tests
// inject a recorder through setFontFamilyLoader, so no network is ever touched.
const defaultFontFamilyLoader: FontFamilyLoader = (families) => {
  if (typeof document === "undefined" || families.length === 0) return;
  const query = families
    .map((f) => `family=${f.replace(/ /g, "+")}:wght@400;500;700`)
    .join("&");
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?${query}&display=swap`;
  document.head.appendChild(link);
};

let fontFamilyLoader: FontFamilyLoader = defaultFontFamilyLoader;

/** Swap the webfont fetch surface; call with no argument to restore the default. */
export function setFontFamilyLoader(loader?: FontFamilyLoader): void {
  fontFamilyLoader = loader ?? defaultFontFamilyLoader;
}

/**
 * Lazily fetch exactly the chosen preset's own families. The `system` preset
 * (first paint) never fetches; any other preset fetches only its own families,
 * and a family already fetched is never requested again.
 */
export function ensureFontFamilies(fontKey: string): void {
  if (fontKey === FIRST_PAINT_FONT) return;
  const preset = FONT_PRESETS[fontKey];
  if (!preset) return;
  const fresh = presetFontFamilies(preset).filter((f) => !fetchedFamilies.has(f));
  if (fresh.length === 0) return;
  fontFamilyLoader(fresh);
  fresh.forEach((f) => fetchedFamilies.add(f));
}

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

export function toHex(v: string): string {
  const p = parseColor(v);
  if (!p) return "#84c4ba";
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

export function themeTokens(name: ThemeName): Array<{ key: string; value: string; color: boolean }> {
  const out: Array<{ key: string; value: string; color: boolean }> = [];
  walkTokens(themeBlob(name).theme, (key, value) => {
    if (!value || SKIP_TOKENS.has(key) || key.startsWith("--opacity-")) return;
    out.push({ key, value, color: isColor(value) });
  });
  return out;
}

/** Apply every customization knob to the document. Idempotent: always starts from the theme. */
export function applyDesign(s: DesignSettings): void {
  const root = document.documentElement;
  applyTheme(s.theme);

  // The Ludvig blob carries a codexTheme block (variant + semantic colors) that
  // walkTokens skips because its keys are not `--` tokens. Apply it explicitly so
  // the blob is fully leveraged instead of only its flat color tokens.
  const codex = themeBlob(s.theme)?.codexTheme;
  if (codex) {
    if (codex.variant) root.dataset.variant = String(codex.variant);
    const semantic = codex.semanticColors || {};
    if (semantic.diffAdded) root.style.setProperty("--diff-added", semantic.diffAdded);
    if (semantic.diffRemoved) root.style.setProperty("--diff-removed", semantic.diffRemoved);
    if (semantic.skill) root.style.setProperty("--skill", semantic.skill);
    if (codex.ink) root.style.setProperty("--ink", codex.ink);
    if (codex.accent) root.style.setProperty("--codex-accent", codex.accent);
    if (codex.surface) root.style.setProperty("--codex-surface", codex.surface);
  }

  // The frame paints its own solid backdrop; the document stays transparent so
  // --app-opacity can reveal the desktop instead of a second solid layer.
  root.style.backgroundColor = "transparent";

  if (s.saturation !== 1) {
    themeTokens(s.theme).forEach(({ key, value }) => {
      if (isColor(value)) root.style.setProperty(key, saturate(value, s.saturation));
    });
  }

  // Opacity is a property of the whole app (#root), not of singled-out surface
  // tokens, so panels, chrome, overlays and text fade together.
  root.style.setProperty("--app-opacity", String(s.opacity));

  // Explicit per-token edits win over the derived values above.
  Object.entries(s.tokens).forEach(([key, value]) => {
    if (key.startsWith("--") && value) root.style.setProperty(key, value);
  });

  if (s.accent) {
    root.style.setProperty("--function", s.accent);
    root.style.setProperty("--accent-sage", s.accent);
    root.style.setProperty("--accent-soft", `color-mix(in srgb, ${s.accent} 20%, transparent)`);
    root.style.setProperty("--border-color", `color-mix(in srgb, ${s.accent} 24%, transparent)`);
    root.style.setProperty("--border-subtle", `color-mix(in srgb, ${s.accent} 12%, transparent)`);
  }

  root.style.setProperty("--card-radius", `${s.radius}px`);
  root.style.setProperty("--tile-radius", `${Math.max(2, Math.round(s.radius * 0.75))}px`);
  root.style.setProperty("--control-radius", `${Math.max(2, Math.round(s.radius * 0.5))}px`);

  const font = FONT_PRESETS[s.font] || FONT_PRESETS[FIRST_PAINT_FONT] || FONT_PRESETS.borders;
  root.style.setProperty("--header-font", font.header);
  root.style.setProperty("--body-font", font.body);
  root.style.setProperty("--code-font", font.code);
  ensureFontFamilies(s.font);

  const bg = s.background === "custom"
    ? { image: s.customBackground.trim() ? `url("${s.customBackground.trim().replace(/"/g, "")}")` : "none", size: "cover" }
    : (BG_PRESETS[s.background] || BG_PRESETS.none);
  root.style.setProperty("--bg-image", bg.image);
  root.style.setProperty("--bg-size", bg.size);

  // Scale the whole frame, not just #root: inverse-size in CSS so the frame
  // still fills the window exactly at any scale (no gaps, no overflow).
  root.style.setProperty("--ui-scale", String(s.scale));
}
