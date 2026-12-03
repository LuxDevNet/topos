// Persistent workspace model: stable tab ids, one back/forward stack per tab,
// tab groups and restore state. Tabs carry a *location* (a Topos surface or a
// web URL) instead of encoding the location in the id, so a tab can navigate
// without changing identity.
import { REG, urlFor } from "./design";
import { externalTabId, externalUrlFor, isExternalTab } from "./tabs";
import { kvGet, kvSet } from "./storage";

export type TabLocation =
  | { kind: "surface"; id: string }
  | { kind: "web"; url: string };

export interface WorkspaceTab {
  id: string;
  location: TabLocation;
  title?: string;
  groupId?: string | null;
  /** Search query retained with a search tab across restarts. */
  query?: string;
}

export interface TabGroup {
  id: string;
  name: string;
  color: string;
  collapsed: boolean;
}

export interface NavStack {
  entries: string[];
  index: number;
}

export interface WorkspaceState {
  tabs: WorkspaceTab[];
  activeTabId: string;
  groups: TabGroup[];
  nav: Record<string, NavStack>;
}

export const DEFAULT_SURFACES = ["browser.viewport", "workspace.notes", "workspace.canvas", "service.agent_host"];
export const WORKSPACE_KEY = "workspace.v2";
export const SCROLL_KEY = "workspace.scroll.v1";

export const GROUP_COLORS = ["function", "highlights", "danger", "sand", "sky"] as const;
export type GroupColor = typeof GROUP_COLORS[number];

export const GROUP_COLOR_VALUES: Record<GroupColor, string> = {
  function: "var(--function)",
  highlights: "var(--highlights)",
  danger: "var(--danger)",
  sand: "#c6a15b",
  sky: "#7fb2d9",
};

let tabSeq = 0;

export function newTabId(): string {
  tabSeq += 1;
  const random = typeof globalThis.crypto?.randomUUID === "function"
    ? globalThis.crypto.randomUUID().slice(0, 8)
    : Date.now().toString(36);
  return `tab.${random}.${tabSeq}`;
}

export function locationKey(location: TabLocation): string {
  return location.kind === "surface" ? location.id : externalTabId(location.url);
}

export function locationFromKey(key: string): TabLocation {
  if (isExternalTab(key)) return { kind: "web", url: externalUrlFor(key) || "about:blank" };
  return { kind: "surface", id: key };
}

export function locationLabel(location: TabLocation): string {
  if (location.kind === "surface") return REG.surfaces[location.id]?.label || location.id;
  try { return new URL(location.url).hostname.replace(/^www\./, ""); } catch { return location.url; }
}

export function locationIcon(location: TabLocation): string {
  if (location.kind === "web") return "globe";
  return REG.surfaces[location.id]?.icon || "globe";
}

export function locationUrl(location: TabLocation, query?: string): string {
  if (location.kind === "web") return location.url;
  const base = urlFor(location.id);
  if (location.id === "browser.search" && query) return `${base}?q=${encodeURIComponent(query)}`;
  return base;
}

export function tabLabel(tab: WorkspaceTab): string {
  return tab.title?.trim() || locationLabel(tab.location);
}

export function tabIcon(tab: WorkspaceTab): string {
  return locationIcon(tab.location);
}

export function tabUrl(tab: WorkspaceTab): string {
  return locationUrl(tab.location, tab.query);
}

export function makeTab(location: TabLocation, patch: Partial<WorkspaceTab> = {}): WorkspaceTab {
  return { id: patch.id || newTabId(), location, ...patch };
}

export function makeSurfaceTab(surface: string, patch: Partial<WorkspaceTab> = {}): WorkspaceTab {
  return makeTab({ kind: "surface", id: surface }, patch);
}

export function makeWebTab(url: string, patch: Partial<WorkspaceTab> = {}): WorkspaceTab {
  return makeTab({ kind: "web", url }, patch);
}

export function defaultWorkspace(): WorkspaceState {
  const tabs = DEFAULT_SURFACES.map((surface) => makeSurfaceTab(surface, { id: `tab.default.${surface}` }));
  return {
    tabs,
    activeTabId: tabs[0].id,
    groups: [],
    nav: Object.fromEntries(tabs.map((tab) => [tab.id, { entries: [locationKey(tab.location)], index: 0 }])),
  };
}

function isLocation(value: unknown): value is TabLocation {
  if (!value || typeof value !== "object") return false;
  const loc = value as Partial<TabLocation>;
  if (loc.kind === "surface") return typeof loc.id === "string" && !!loc.id;
  if (loc.kind === "web") return typeof loc.url === "string" && /^https?:/i.test(loc.url);
  return false;
}

function sanitizeTab(value: unknown): WorkspaceTab | null {
  if (!value || typeof value !== "object") return null;
  const tab = value as Partial<WorkspaceTab>;
  if (typeof tab.id !== "string" || !tab.id) return null;
  if (!isLocation(tab.location)) return null;
  if (tab.location.kind === "surface" && !REG.surfaces[tab.location.id] && tab.location.id !== "browser.viewport") return null;
  return {
    id: tab.id,
    location: tab.location,
    ...(typeof tab.title === "string" && tab.title ? { title: tab.title } : {}),
    ...(typeof tab.groupId === "string" && tab.groupId ? { groupId: tab.groupId } : {}),
    ...(typeof tab.query === "string" && tab.query ? { query: tab.query } : {}),
  };
}

function sanitizeGroup(value: unknown): TabGroup | null {
  if (!value || typeof value !== "object") return null;
  const group = value as Partial<TabGroup>;
  if (typeof group.id !== "string" || !group.id) return null;
  return {
    id: group.id,
    name: typeof group.name === "string" && group.name.trim() ? group.name : "Group",
    color: typeof group.color === "string" ? group.color : "function",
    collapsed: !!group.collapsed,
  };
}

export function loadWorkspace(): WorkspaceState {
  const saved = kvGet<Partial<WorkspaceState> | null>(WORKSPACE_KEY, null);
  if (!saved || !Array.isArray(saved.tabs)) return defaultWorkspace();
  const tabs = saved.tabs.map(sanitizeTab).filter((t): t is WorkspaceTab => !!t);
  if (!tabs.length) return defaultWorkspace();
  const groups = (Array.isArray(saved.groups)
    ? saved.groups.map(sanitizeGroup).filter((g): g is TabGroup => !!g)
    : []).filter((group) => tabs.some((tab) => tab.groupId === group.id));
  const ids = new Set(tabs.map((t) => t.id));
  const activeTabId = typeof saved.activeTabId === "string" && ids.has(saved.activeTabId)
    ? saved.activeTabId
    : tabs[0].id;
  const nav: Record<string, NavStack> = {};
  for (const tab of tabs) {
    const stack = saved.nav && typeof saved.nav === "object" ? saved.nav[tab.id] : undefined;
    if (stack && Array.isArray(stack.entries) && stack.entries.length) {
      const entries = stack.entries
        .filter((key): key is string => typeof key === "string" && !!key)
        .filter((key) => isExternalTab(key) ? !!externalUrlFor(key) : (key === "browser.viewport" || !!REG.surfaces[key]))
        .slice(-50);
      const index = Math.max(0, Math.min(entries.length - 1, Number(stack.index) || 0));
      nav[tab.id] = { entries: entries.length ? entries : [locationKey(tab.location)], index };
    } else {
      nav[tab.id] = { entries: [locationKey(tab.location)], index: 0 };
    }
  }
  return { tabs, activeTabId, groups, nav };
}

export function saveWorkspace(state: WorkspaceState): void {
  kvSet(WORKSPACE_KEY, state);
}

export function loadScrollMap(): Record<string, number> {
  const saved = kvGet<Record<string, number>>(SCROLL_KEY, {});
  const out: Record<string, number> = {};
  if (saved && typeof saved === "object") {
    for (const [key, value] of Object.entries(saved)) {
      if (typeof value === "number" && Number.isFinite(value) && value >= 0) out[key] = value;
    }
  }
  return out;
}

export function saveScrollMap(map: Record<string, number>): void {
  kvSet(SCROLL_KEY, map);
}

export function activeTab(state: WorkspaceState): WorkspaceTab {
  return state.tabs.find((tab) => tab.id === state.activeTabId) || state.tabs[0];
}

export function findTab(state: WorkspaceState, id: string): WorkspaceTab | undefined {
  return state.tabs.find((tab) => tab.id === id);
}

export function findSurfaceTab(state: WorkspaceState, surface: string): WorkspaceTab | undefined {
  return state.tabs.find((tab) => tab.location.kind === "surface" && tab.location.id === surface);
}

export function patchTab(state: WorkspaceState, id: string, patch: Partial<WorkspaceTab>): WorkspaceState {
  return { ...state, tabs: state.tabs.map((tab) => tab.id === id ? { ...tab, ...patch } : tab) };
}

export function ensureNav(state: WorkspaceState, id: string): NavStack {
  const tab = findTab(state, id);
  return state.nav[id] || { entries: [tab ? locationKey(tab.location) : "browser.viewport"], index: 0 };
}

/** Move a tab to a location and push it onto that tab's own history stack. */
export function pushLocation(
  state: WorkspaceState,
  id: string,
  location: TabLocation,
  patch: Partial<WorkspaceTab> = {},
): WorkspaceState {
  const tab = findTab(state, id);
  if (!tab) return state;
  const key = locationKey(location);
  const current = ensureNav(state, id);
  if (current.entries[current.index] === key) {
    return {
      ...state,
      tabs: state.tabs.map((t) => t.id === id ? {
        ...t,
        ...patch,
        location,
        ...(patch.title !== undefined ? { title: patch.title } : {}),
      } : t),
    };
  }
  const entries = current.entries.slice(0, current.index + 1);
  if (entries[entries.length - 1] !== key) entries.push(key);
  const trimmed = entries.slice(-50);
  return {
    ...state,
    tabs: state.tabs.map((t) => t.id === id ? { ...t, ...patch, location, title: patch.title } : t),
    nav: { ...state.nav, [id]: { entries: trimmed, index: trimmed.length - 1 } },
  };
}

/** Change where a tab points without touching its history (restore, replace). */
export function replaceLocation(state: WorkspaceState, id: string, location: TabLocation, patch: Partial<WorkspaceTab> = {}): WorkspaceState {
  return {
    ...state,
    tabs: state.tabs.map((t) => t.id === id ? { ...t, ...patch, location, title: patch.title } : t),
    nav: state.nav[id]
      ? { ...state.nav, [id]: { ...state.nav[id], entries: state.nav[id].entries.map((entry, i) => i === state.nav[id].index ? locationKey(location) : entry) } }
      : state.nav,
  };
}

export function canGoBack(state: WorkspaceState, id: string): boolean {
  const nav = state.nav[id];
  return !!nav && nav.index > 0;
}

export function canGoForward(state: WorkspaceState, id: string): boolean {
  const nav = state.nav[id];
  return !!nav && nav.index < nav.entries.length - 1;
}

function step(state: WorkspaceState, id: string, delta: number): WorkspaceState | null {
  const nav = state.nav[id];
  if (!nav) return null;
  const index = nav.index + delta;
  if (index < 0 || index >= nav.entries.length) return null;
  const location = locationFromKey(nav.entries[index]);
  return {
    ...state,
    tabs: state.tabs.map((tab) => tab.id === id ? { ...tab, location, title: undefined } : tab),
    nav: { ...state.nav, [id]: { ...nav, index } },
  };
}

export function goBack(state: WorkspaceState, id: string): WorkspaceState | null {
  return step(state, id, -1);
}

export function goForward(state: WorkspaceState, id: string): WorkspaceState | null {
  return step(state, id, 1);
}

export function activateTab(state: WorkspaceState, id: string): WorkspaceState {
  return findTab(state, id) ? { ...state, activeTabId: id } : state;
}

export function addTab(state: WorkspaceState, tab: WorkspaceTab, options: { index?: number } = {}): WorkspaceState {
  const tabs = [...state.tabs];
  const at = typeof options.index === "number" ? Math.max(0, Math.min(tabs.length, options.index)) : tabs.length;
  tabs.splice(at, 0, tab);
  return {
    ...state,
    tabs,
    nav: { ...state.nav, [tab.id]: { entries: [locationKey(tab.location)], index: 0 } },
  };
}

export function closeTabState(state: WorkspaceState, id: string): WorkspaceState {
  if (state.tabs.length <= 1) return state;
  const index = state.tabs.findIndex((tab) => tab.id === id);
  if (index < 0) return state;
  const tabs = state.tabs.filter((tab) => tab.id !== id);
  const nav = { ...state.nav };
  delete nav[id];
  const activeTabId = state.activeTabId === id
    ? tabs[Math.min(index, tabs.length - 1)].id
    : state.activeTabId;
  return { ...state, tabs, nav, activeTabId };
}

export function createGroup(state: WorkspaceState, name: string, tabIds: string[], color: string = "function"): WorkspaceState {
  const id = `g.${Date.now().toString(36)}.${state.groups.length + 1}`;
  const group: TabGroup = { id, name: name.trim() || `Group ${state.groups.length + 1}`, color, collapsed: false };
  const wanted = new Set(tabIds);
  return {
    ...state,
    groups: [...state.groups, group],
    tabs: state.tabs.map((tab) => wanted.has(tab.id) ? { ...tab, groupId: id } : tab),
  };
}

export function assignGroup(state: WorkspaceState, tabIds: string[], groupId: string | null): WorkspaceState {
  const wanted = new Set(tabIds);
  return {
    ...state,
    tabs: state.tabs.map((tab) => wanted.has(tab.id) ? { ...tab, groupId } : tab),
  };
}

export function updateGroup(state: WorkspaceState, id: string, patch: Partial<TabGroup>): WorkspaceState {
  return { ...state, groups: state.groups.map((group) => group.id === id ? { ...group, ...patch } : group) };
}

export function removeGroup(state: WorkspaceState, id: string): WorkspaceState {
  return {
    ...state,
    groups: state.groups.filter((group) => group.id !== id),
    tabs: state.tabs.map((tab) => tab.groupId === id ? { ...tab, groupId: null } : tab),
  };
}

export function toggleGroupCollapsed(state: WorkspaceState, id: string): WorkspaceState {
  return {
    ...state,
    groups: state.groups.map((group) => group.id === id ? { ...group, collapsed: !group.collapsed } : group),
  };
}

export function groupOf(state: WorkspaceState, tabId: string): TabGroup | undefined {
  const tab = findTab(state, tabId);
  if (!tab?.groupId) return undefined;
  return state.groups.find((group) => group.id === tab.groupId);
}

export function tabsInGroup(state: WorkspaceState, groupId: string): WorkspaceTab[] {
  return state.tabs.filter((tab) => tab.groupId === groupId);
}
