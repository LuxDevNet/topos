// Registry + theme spine helpers. Greek names are filesystem aliases only;
// stable English ids are used everywhere in visible chrome.
import registryJson from "../assets/design/registry.json";
import washJson from "../assets/design/theme.wash.json";
import deepJson from "../assets/design/theme.deep.json";
import rosesJson from "../assets/design/theme.roses.json";
import chromeJson from "../assets/design/theme.chrome.json";
import hcJson from "../assets/design/theme.hc.json";
import forestJson from "../assets/design/theme.forest.json";
import inkJson from "../assets/design/theme.ink.json";
import plumJson from "../assets/design/theme.plum.json";
import sandJson from "../assets/design/theme.sand.json";
import skyJson from "../assets/design/theme.sky.json";
import emberJson from "../assets/design/theme.ember.json";

export interface Surface {
  label: string;
  glyph: string;
  group: string;
  placement: "tab" | "sidepanel";
  key?: string;
  entry: string;
  capabilities: string[];
  permissions: string[];
  panels: string[];
  icon: string;
}

export interface Registry {
  chrome: {
    homepage: string;
    newTabTitle: string;
    omniboxPlaceholder: string;
    searchPlaceholder: string;
    bookmarks: Array<{ label: string; url: string; icon?: string }>;
    frequent: Array<{ label: string; surface: string }>;
  };
  surfaces: Record<string, Surface>;
  nodes: Record<string, { label: string; family: string; ports: { in: string[]; out: string[] } }>;
  tools: Record<string, { label: string; default: boolean; capabilities: string[]; permissions: string[] }>;
  commands: Record<string, { label: string; key: string; surface: string }>;
  policy: any;
  delight: any;
}

export const REG = registryJson as unknown as Registry;

export type ThemeName =
  | "wash" | "deep" | "roses"
  | "forest" | "ink" | "plum" | "sand" | "sky" | "ember";
// Deep teal is the default so the app reads as teal on first launch. Dark
// moods lead, then the light themes, so Ctrl+Shift+E sweeps coherently.
export const THEME_ORDER: ThemeName[] = [
  "deep", "forest", "ink", "plum", "ember", "wash", "sand", "sky", "roses",
];

export const THEME_LABELS: Record<ThemeName, string> = {
  deep: "Deep teal",
  forest: "Forest canopy",
  ink: "Ink navy",
  plum: "Plum dusk",
  ember: "Ember hearth",
  wash: "Washed teal",
  sand: "Sand paper",
  sky: "Sky daylight",
  roses: "Dusty rose",
};

const blobs: Record<ThemeName, any> = {
  wash: washJson,
  deep: deepJson,
  roses: rosesJson,
  forest: forestJson,
  ink: inkJson,
  plum: plumJson,
  sand: sandJson,
  sky: skyJson,
  ember: emberJson,
};

const SLUGS: Record<string, string> = {
  "browser.viewport": "newtab",
  "browser.search": "search",
  "browser.history": "history",
  "browser.bookmarks": "bookmarks",
  "browser.downloads": "downloads",
  "workspace.notes": "notes",
  "workspace.canvas": "canvas",
  "workspace.code": "code",
  "service.agent_host": "agent",
  "service.memory": "memory",
  "service.policy": "settings",
  "service.design": "design",
  "registry.tools": "extensions",
};

export function urlFor(id: string): string {
  return "topos://" + (SLUGS[id] || "page");
}

export function labelFor(id: string): string {
  return REG.surfaces[id]?.label || id;
}

/** Walk a Ludvig theme blob and emit every `--` token as a CSS custom property. */
export function walkTokens(obj: unknown, fn: (key: string, value: string) => void): void {
  if (!obj || typeof obj !== "object") return;
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      walkTokens(value, fn);
    } else if (key.startsWith("--") && typeof value === "string" && value) {
      fn(key, value);
    }
  }
}

export function themeBlob(name: ThemeName): any {
  return blobs[name];
}

export function chromeBlob(): any {
  return chromeJson;
}

export function applyTheme(name: ThemeName): void {
  const root = document.documentElement;
  walkTokens(blobs[name].theme, (k, v) => root.style.setProperty(k, v));
  root.style.setProperty("--bg-image", "none");
}

/** Metrics, elevation, and pattern formulas. Applied after color saturation so scrims stay as authored. */
export function applyChrome(): void {
  walkTokens(chromeJson.theme, (k, v) => document.documentElement.style.setProperty(k, v));
}

/** High-contrast palette from theme.hc.json. Does not carry type or metrics. */
export function applyContrast(): void {
  walkTokens(hcJson.theme, (k, v) => document.documentElement.style.setProperty(k, v));
}

export function surfaceOverride(id: string): void {
  const s = REG.surfaces[id];
  if (s && (s as any).theme) {
    walkTokens((s as any).theme, (k, v) => document.documentElement.style.setProperty(k, v));
  }
}
