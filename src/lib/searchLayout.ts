// Search result presentation. The classic list stays available as a backup;
// every other layout is a first-class option in the search page and Design.
import { kvGet, kvSet } from "./storage";

export type SearchLayout = "cards" | "compact" | "magazine" | "split" | "reader" | "classic";

export interface SearchLayoutOption {
  id: SearchLayout;
  label: string;
  hint: string;
}

export const SEARCH_LAYOUTS: SearchLayoutOption[] = [
  { id: "cards", label: "Cards", hint: "Scannable result cards in a responsive grid" },
  { id: "compact", label: "Compact", hint: "Dense rows for long result sets" },
  { id: "magazine", label: "Magazine", hint: "One lead result, the rest in columns" },
  { id: "split", label: "Split view", hint: "Pick a title, read it in the preview pane" },
  { id: "reader", label: "Reader", hint: "Numbered vertical reading trail" },
  { id: "classic", label: "Classic (backup)", hint: "The original stacked result list" },
];

export const DEFAULT_SEARCH_LAYOUT: SearchLayout = "cards";

const STORAGE_KEY = "search.layout";

export function isSearchLayout(value: unknown): value is SearchLayout {
  return SEARCH_LAYOUTS.some((layout) => layout.id === value);
}

export function loadSearchLayout(): SearchLayout {
  const stored = kvGet<string>(STORAGE_KEY, DEFAULT_SEARCH_LAYOUT);
  return isSearchLayout(stored) ? stored : DEFAULT_SEARCH_LAYOUT;
}

export function saveSearchLayout(layout: SearchLayout): void {
  kvSet(STORAGE_KEY, isSearchLayout(layout) ? layout : DEFAULT_SEARCH_LAYOUT);
}
