import Icon from "./Icon";
import { THEME_LABELS, THEME_ORDER, type ThemeName } from "./lib/design";
import { SEARCH_LAYOUTS, type SearchLayout } from "./lib/searchLayout";
import type { SearchProvider } from "./lib/tools";

const PROVIDERS: Array<{ id: SearchProvider; label: string }> = [
  { id: "google", label: "Google" },
  { id: "duckduckgo", label: "DuckDuckGo" },
  { id: "bing", label: "Bing" },
  { id: "searxng", label: "SearXNG" },
  { id: "auto", label: "Auto — try all" },
];

export default function ProfileMenu({ open, onClose, theme, onTheme, opacity, onOpacity,
  provider, onProvider, layout, onLayout, onOpenDesign }: {
  open: boolean;
  onClose: () => void;
  theme: ThemeName;
  onTheme: (theme: ThemeName) => void;
  opacity: number;
  onOpacity: (opacity: number) => void;
  provider: SearchProvider;
  onProvider: (provider: SearchProvider) => void;
  layout: SearchLayout;
  onLayout: (layout: SearchLayout) => void;
  onOpenDesign: () => void;
}) {
  if (!open) return null;
  return (
    <>
      <div className="profile-scrim" onClick={onClose} />
      <div className="profile-menu" role="dialog" aria-modal="false" aria-label="Profile and appearance">
        <div className="profile-head">
          <span className="profile-avatar"><Icon name="user" /></span>
          <div><b>Local profile</b><span>Stored in this browser</span></div>
        </div>
        <label className="profile-field">
          <span>Theme</span>
          <select aria-label="Theme" value={theme} onChange={(e) => onTheme(e.target.value as ThemeName)}>
            {THEME_ORDER.map((name) => <option key={name} value={name}>{THEME_LABELS[name]}</option>)}
          </select>
        </label>
        <label className="profile-field">
          <span>App opacity <b>{Math.round(opacity * 100)}%</b></span>
          <input type="range" aria-label="App opacity" min="0.35" max="1" step="0.05" value={opacity}
            onChange={(e) => onOpacity(Number(e.target.value))} />
        </label>
        <label className="profile-field">
          <span>Search provider</span>
          <select aria-label="Search provider" value={provider} onChange={(e) => onProvider(e.target.value as SearchProvider)}>
            {PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </label>
        <label className="profile-field">
          <span>Search layout</span>
          <select aria-label="Search layout" value={layout} onChange={(e) => onLayout(e.target.value as SearchLayout)}>
            {SEARCH_LAYOUTS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
        </label>
        <button className="profile-design" onClick={() => { onClose(); onOpenDesign(); }}>
          <Icon name="palette" /> Design tokens
        </button>
      </div>
    </>
  );
}
