// Tier-3 context menu: pure item construction, ranking, manifests, macros.
// The React layer only renders items and dispatches the ids produced here.
import { kvGet, kvSet } from "./storage";
import { canUse, type Grant } from "./ethos";
import { isColor, toHex } from "./designCustom";

export type MenuKind = "command" | "surface" | "selection" | "design" | "plugin" | "macro" | "link" | "submenu";

export interface MenuItem {
  id: string;
  label: string;
  kind: MenuKind;
  source: string;
  icon?: string;
  hint?: string;
  capability?: string;
  permission?: string;
  danger?: boolean;
  disabled?: boolean;
  payload?: string;
  data?: string;
  value?: string;
  children?: MenuItem[];
}

export interface SelectionInfo { text: string; url: string | null }

export interface MenuContext {
  surface: string;
  externalUrl: string | null;
  selection: SelectionInfo;
  target: string;
  targetId?: string;
  picked: { selector: string; token: string | null } | null;
  ethosMode: string;
  recording?: boolean;
  grants: Grant[];
  macros: Macro[];
  pluginItems: MenuItem[];
  counts: Record<string, number>;
  surfaces: Array<{ id: string; label: string }>;
}

export interface Macro { id: string; label: string; steps: string[] }
export interface PluginManifest { id: string; name: string; version: string; items: MenuItem[]; raw: string }

/** Subsequence matcher, shared with the command palette. */
export function fuzzy(query: string, label: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  let i = 0;
  for (const c of label.toLowerCase()) { if (c === q[i]) i++; }
  return i === q.length;
}

/** Read text and the nearest link from a Selection-like object. */
export function readSelection(
  sel: { toString(): string; anchorNode?: Node | null; focusNode?: Node | null } | null,
  base?: string,
): SelectionInfo {
  const text = (sel?.toString() || "").trim();
  const node = (sel?.anchorNode || sel?.focusNode) as Node | null | undefined;
  let el: Element | null = node && node.nodeType === 1
    ? (node as Element)
    : (node?.parentElement as Element | null) || null;
  let url: string | null = null;
  while (el && typeof el.getAttribute === "function") {
    const href = el.getAttribute("href");
    if (href) {
      try { url = base ? new URL(href, base).toString() : href; }
      catch { url = href; }
      break;
    }
    el = el.parentElement;
  }
  return { text, url };
}

/** Stable, readable CSS selector for the element picker. */
export function cssSelector(el: Element): string {
  if (!el || typeof el.tagName !== "string") return "";
  const parts: string[] = [];
  let cur: Element | null = el;
  while (cur && typeof cur.tagName === "string" && parts.length < 6) {
    const node: Element = cur;
    const tag = node.tagName;
    if (node.id) { parts.unshift("#" + node.id.replace(/[^a-zA-Z0-9_-]/g, "\\$&")); break; }
    let seg = tag.toLowerCase();
    const cls = Array.from(node.classList || []).slice(0, 2).filter((c) => !/^[0-9]/.test(c));
    if (cls.length) seg += "." + cls.join(".");
    const parent: Element | null = node.parentElement;
    if (parent) {
      const sibs = Array.from(parent.children).filter((c: Element) => c.tagName === tag);
      if (sibs.length > 1) seg += `:nth-of-type(${sibs.indexOf(node) + 1})`;
    }
    parts.unshift(seg);
    if (node.classList?.contains("app-frame")) break;
    cur = parent;
  }
  return parts.join(" > ");
}

/** Match a computed color to the closest theme token. */
export function matchToken(values: string[], tokens: Array<{ key: string; value: string; color: boolean }>): string | null {
  const usable = values.filter(isColor).map((v) => toHex(v));
  for (const v of usable) {
    const hit = tokens.find((t) => t.color && toHex(t.value).toLowerCase() === v.toLowerCase());
    if (hit) return hit.key;
  }
  return null;
}

const MANIFESTS_KEY = "manifests.v1";
export function loadManifests(): PluginManifest[] {
  const m = kvGet<PluginManifest[]>("manifests.v1", []);
  return Array.isArray(m) ? m.filter((x) => x && Array.isArray(x.items)) : [];
}
export function saveManifests(manifests: PluginManifest[]): void { kvSet(MANIFESTS_KEY, manifests); }

const MACROS_KEY = "macros.v1";
export function loadMacros(): Macro[] {
  const m = kvGet<Macro[]>("macros.v1", []);
  return Array.isArray(m) ? m.filter((x) => x && Array.isArray(x.steps)) : [];
}
export function saveMacros(macros: Macro[]): void { kvSet(MACROS_KEY, macros); }
export function addMacro(macros: Macro[], label: string, steps: string[]): Macro[] {
  const macro: Macro = {
    id: "m" + Date.now().toString(36),
    label: label.trim() || `Macro ${macros.length + 1}`,
    steps: steps.slice(0, 64),
  };
  const next = [...macros, macro];
  saveMacros(next);
  return next;
}

/** Validate a plugin menu manifest. Only declared, well-formed items survive. */
export function parseManifest(raw: string): PluginManifest | null {
  try {
    const j = JSON.parse(raw) as any;
    if (!j || typeof j !== "object") return null;
    const id = String(j.id || "").trim();
    if (!id || !/^[a-zA-Z0-9._-]+$/.test(id)) return null;
    const declared = Array.isArray(j.menus) ? j.menus : [];
    const items: MenuItem[] = [];
    declared.slice(0, 20).forEach((m: any, i: number) => {
      if (!m || typeof m !== "object") return;
      const label = String(m.label || "").trim();
      if (!label) return;
      const action = m.action && typeof m.action === "object" ? m.action : {};
      items.push({
        id: `plugin.${id}.${i}`,
        label,
        kind: "plugin",
        source: "plugin",
        icon: typeof m.icon === "string" ? m.icon : undefined,
        hint: typeof m.hint === "string" ? m.hint : undefined,
        // Every contributed action needs authority: a missing capability is
        // closed by default, not implicitly allowed.
        capability: typeof m.capability === "string" && m.capability ? m.capability : `plugin.${id}.invoke`,
        permission: String(m.permission || j.name || id),
        payload: `${id}:${String(action.id || m.id || i)}`,
      });
    });
    return { id, name: String(j.name || id), version: String(j.version || "0.0.0"), items, raw };
  } catch {
    return null;
  }
}

function item(id: string, label: string, source: string, kind: MenuKind, extra: Partial<MenuItem> = {}): MenuItem {
  return { id, label, source, kind, ...extra };
}

/** Assemble every context-aware action. Pure: no DOM, no registry import. */
export function buildMenuItems(ctx: MenuContext): MenuItem[] {
  const hasText = !!ctx.selection.text;
  const hasLink = !!ctx.selection.url;
  const items: MenuItem[] = [
    // browser
    item("browser.back", "Back", "browser", "command", { icon: "back", payload: "nav.back" }),
    item("browser.forward", "Forward", "browser", "command", { icon: "forward", payload: "nav.forward" }),
    item("browser.reload", "Reload", "browser", "command", { icon: "reload", payload: "nav.reload" }),
    item("browser.copy", hasText ? `Copy “${ctx.selection.text.slice(0, 32)}”` : "Copy selection", "browser", "selection", { icon: "filetext", payload: "copy", disabled: !hasText }),
    item("browser.copy-link", "Copy link address", "browser", "selection", { icon: "globe", payload: "copy-link", disabled: !hasLink }),
    item("browser.search", hasText ? `Search for “${ctx.selection.text.slice(0, 32)}”` : "Search selection", "browser", "selection", { icon: "search", payload: "search", disabled: !hasText }),
    item("browser.link-tab", "Open link in a tab", "browser", "link", { icon: "grid", payload: "tab", disabled: !hasLink }),
    item("browser.link-popout", "Open link in pop-out WebView", "browser", "link", { icon: "box", payload: "popout", disabled: !hasLink }),
    item("browser.link-system", "Open link in system browser", "browser", "link", { icon: "globe", payload: "system", disabled: !hasLink }),
    item("browser.bookmark", "Bookmark this page", "browser", "command", { icon: "star", payload: "bookmark.toggle" }),
    item("browser.find", "Find in page", "browser", "command", { icon: "search", payload: "find.in.page", hint: "Ctrl+F" }),

    // Topos-native
    item("topos.note", "New note from selection", "topos", "selection", { icon: "filetext", payload: "note", disabled: !hasText }),
    item("topos.canvas", "Add selection to canvas", "topos", "selection", { icon: "workflow", payload: "canvas", disabled: !hasText }),
    item("topos.agent", "Ask agent about selection", "topos", "selection", { icon: "bot", payload: "agent", disabled: !hasText }),
    item("topos.design", "Open design settings", "topos", "command", { icon: "palette", payload: "design.open", hint: "Ctrl+Shift+D" }),
    item("topos.theme", "Cycle theme", "topos", "command", { icon: "sun-moon", payload: "theme.toggle", hint: "Ctrl+Shift+E" }),
    item("topos.bottombar", "Toggle bottom bar", "topos", "command", { icon: "panel-bottom", payload: "shell.bottombar.toggle", hint: "Ctrl+B" }),
    item("topos.sidebar", "Toggle sidebar", "topos", "command", { icon: "sidebar", payload: "shell.sidebar.toggle", hint: "Ctrl+Shift+B" }),
    item("topos.extensions", "Open extensions & grants", "topos", "command", { icon: "wrench", payload: "extensions.open" }),

    // in-place design editing
    item("design.pick", "Pick element to edit…", "design", "design", { icon: "wrench", payload: "pick", capability: "design.write" }),
    item("design.selector", "Copy CSS selector", "design", "design", { icon: "code", payload: "selector", disabled: !ctx.picked, data: ctx.picked?.selector, capability: "design.read" }),
    item("design.token", ctx.picked?.token ? `Edit token ${ctx.picked.token}` : "Edit matching design token", "design", "design", { icon: "palette", payload: "token", disabled: !ctx.picked?.token, data: ctx.picked?.token || undefined, capability: "design.write" }),
    item("design.accent", "Set accent from this element", "design", "design", { icon: "palette", payload: "accent", capability: "design.write" }),
    item("design.revert", "Revert last design edit", "design", "design", { icon: "reload", payload: "revert", danger: true, capability: "design.write" }),

    // macros
    item("macro.record", "Start macro recording", "macro", "macro", { icon: "command", payload: "record" }),
    item("macro.stop", "Stop & save macro", "macro", "macro", { icon: "close", payload: "stop", disabled: !ctx.recording }),
    ...ctx.macros.map((m, i) => item(`macro.run.${m.id}`, `Run ${m.label}`, "macro", "macro", { icon: "forward", payload: m.id, hint: i < 9 ? `Ctrl+Alt+${i + 1}` : undefined })),

    // plugin-contributed items (authority checked by rankItems)
    ...ctx.pluginItems,
  ];

  if (ctx.targetId?.startsWith("tab:")) {
    const id = ctx.targetId.slice(4);
    items.push(
      item("tab.close", "Close tab", "tab", "surface", { icon: "close", payload: id, danger: true, data: "close" }),
      item("tab.others", "Close other tabs", "tab", "surface", { icon: "close", payload: id, data: "others" }),
    );
  }

  items.push(item("open.surface", "Open surface…", "navigate", "submenu", {
    icon: "grid",
    children: ctx.surfaces.map((s) => item(`open.${s.id}`, s.label, "navigate", "surface", { icon: "grid", payload: s.id })),
  }));

  return items;
}

/** Filter by authority + fuzzy query, then rank by context and frequency. */
export function rankItems(items: MenuItem[], ctx: MenuContext, query: string, grants: Grant[]): MenuItem[] {
  const scored: Array<{ item: MenuItem; score: number; index: number }> = [];
  items.forEach((it, index) => {
    const permission = canUse(it.capability, ctx.ethosMode, grants, it.permission);
    if (permission === "deny" || it.disabled || !fuzzy(query, it.label)) return;
    let score = 0;
    if (it.source === "selection") score += ctx.selection.text ? 4 : 0;
    if (it.id.includes("link")) score += ctx.selection.url ? 5 : 0;
    if (it.id.startsWith("design.")) score += ctx.picked ? 3 : 0;
    if (ctx.counts[it.id]) score += Math.min(4, ctx.counts[it.id]);
    if (it.source === "plugin") score += 1;
    scored.push({ item: it, score, index });
  });
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored.map((x) => x.item);
}
