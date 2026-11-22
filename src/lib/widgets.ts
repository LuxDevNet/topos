import { kvGet, kvSet } from "./storage";

export interface Widget {
  id: string;
  title: string;
  query: string;
  body: string;
  x: number;
  y: number;
  w: number;
  h: number;
  source: string;
}

const KEY = "widgets.v1";

export function loadWidgets(): Widget[] {
  const list = kvGet<Widget[]>(KEY, []);
  return Array.isArray(list) ? list : [];
}

export function saveWidgets(widgets: Widget[]): void {
  kvSet(KEY, widgets);
}

export function tabIdFor(widget: Widget): string {
  return "widget." + widget.id;
}

export function widgetIdFromTab(tabId: string): string | null {
  return tabId.startsWith("widget.") ? tabId.slice("widget.".length) : null;
}

/** A sentence that asks the browser to build a pane. Returns the topic, or null. */
export function parseWidgetAsk(text: string): { topic: string } | null {
  const raw = text.trim();
  if (!raw || !/widget/i.test(raw)) return null;
  const updates = raw.match(/updates?\s+on\s+(.+?)(?:\s+from\s+the\s+market\b)?(?:\s*,|\s+and\b|\s+display\b|\s+show\b|\s+put\b|$)/i);
  if (updates) {
    const topic = cleanTopic(updates[1]);
    if (topic) return { topic };
  }
  const display = raw.match(/(?:display|show|put)\s+(.+?)\s+in\s+a\s+widget/i);
  if (display && !/^(?:them|it)$/i.test(display[1].trim())) {
    const topic = cleanTopic(display[1]);
    if (topic) return { topic };
  }
  const about = raw.match(/widget\s+(?:for|of|about|showing)\s+(.+)/i);
  if (about) {
    const topic = cleanTopic(about[1]);
    if (topic) return { topic };
  }
  return null;
}

function cleanTopic(value: string): string {
  return value.replace(/^the\s+/i, "").replace(/[.?]+$/g, "").trim().slice(0, 80);
}

export function makeWidget(input: { title: string; query: string; body: string }, index: number): Widget {
  const col = index % 3;
  const row = Math.floor(index / 3);
  return {
    id: "w" + Date.now().toString(36) + index.toString(36),
    title: input.title.slice(0, 80) || "Widget",
    query: input.query,
    body: input.body,
    x: 24 + col * 36,
    y: 24 + row * 36,
    w: 420,
    h: 300,
    source: "harness",
  };
}

export function manifestFor(widget: Widget): string {
  return JSON.stringify({
    id: "widget." + widget.id,
    name: widget.title,
    version: "0.1.0",
    menus: [{ label: "Show " + widget.title, id: "show", capability: "widget.focus" }],
  });
}

export function snap(n: number): number {
  return Math.max(8, Math.round(n / 16) * 16);
}
