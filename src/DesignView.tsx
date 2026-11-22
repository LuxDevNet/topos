import { useEffect, useMemo, useState } from "react";
import Icon from "./Icon";
import { THEME_ORDER, type ThemeName } from "./lib/design";
import {
  FONT_PRESETS, BG_PRESETS, themeTokens, isColor, toHex,
  DEFAULT_DESIGN, type DesignSettings,
} from "./lib/designCustom";

const THEME_LABELS: Record<string, string> = {
  deep: "Deep teal",
  wash: "Washed teal",
  roses: "Dusty rose",
};

function tokenValue(name: ThemeName, key: string): string {
  return themeTokens(name).find((t) => t.key === key)?.value || "";
}

function themeSwatches(name: ThemeName): string[] {
  return ["--frame-bg", "--card-bg", "--function"].map((key) => tokenValue(name, key));
}

export default function DesignView({ settings, onChange, onReset, focusToken }: {
  settings: DesignSettings;
  onChange: (s: DesignSettings) => void;
  onReset: () => void;
  focusToken?: string;
}) {
  const [query, setQuery] = useState("");
  const [showTokens, setShowTokens] = useState(true);

  // The element picker can jump straight to the matching registry token.
  useEffect(() => {
    if (!focusToken) return;
    setShowTokens(true);
    setQuery(focusToken.replace(/^--/, ""));
  }, [focusToken]);

  const set = (patch: Partial<DesignSettings>) => onChange({ ...settings, ...patch });
  const tokens = useMemo(
    () => themeTokens(settings.theme).filter((t) => !query || t.key.toLowerCase().includes(query.toLowerCase())),
    [settings.theme, query],
  );

  function setToken(key: string, value: string) {
    const next = { ...settings.tokens };
    if (value === "") delete next[key];
    else next[key] = value;
    set({ tokens: next });
  }

  const themeNames = THEME_ORDER;
  const changed = JSON.stringify(settings) !== JSON.stringify(DEFAULT_DESIGN);
  const functionColor = tokenValue(settings.theme, "--function");

  return (
    <div className="design">
      <div className="design-intro">
        <div>
          <h1>Design</h1>
          <p className="lead">Every knob writes CSS custom properties from the registry. Changes are instant and stored in this browser.</p>
        </div>
        <button className="btn" onClick={onReset} disabled={!changed}><Icon name="reload" /> Reset all</button>
      </div>

      <div className="design-grid">
        <section className="design-section">
          <div className="design-title"><span className="cap">01 · Theme</span><span className="mut">Ctrl+Shift+E cycles</span></div>
          <div className="theme-cards">
            {themeNames.map((name) => (
              <button key={name} className={"theme-card" + (settings.theme === name ? " on" : "")} onClick={() => set({ theme: name })}>
                <span className="swatches">
                  {themeSwatches(name).map((c, i) => <i key={i} style={{ background: c }} />)}
                </span>
                <span>{THEME_LABELS[name] || name}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="design-section">
          <div className="design-title"><span className="cap">02 · Mood</span><span className="mut">signature motion preserved</span></div>
          <label className="slider-row">
            <span>Saturation <b>{Math.round(settings.saturation * 100)}%</b></span>
            <input type="range" min="0" max="1.5" step="0.05" value={settings.saturation}
              onChange={(e) => set({ saturation: Number(e.target.value) })} />
          </label>
          <label className="slider-row">
            <span>Surface opacity <b>{Math.round(settings.opacity * 100)}%</b></span>
            <input type="range" min="0.35" max="1" step="0.05" value={settings.opacity}
              onChange={(e) => set({ opacity: Number(e.target.value) })} />
          </label>
          <label className="slider-row">
            <span>Corner radius <b>{settings.radius}px</b></span>
            <input type="range" min="0" max="24" step="1" value={settings.radius}
              onChange={(e) => set({ radius: Number(e.target.value) })} />
          </label>
          <label className="slider-row">
            <span>UI scale <b>{Math.round(settings.scale * 100)}%</b></span>
            <input type="range" min="0.8" max="1.5" step="0.05" value={settings.scale}
              onChange={(e) => set({ scale: Number(e.target.value) })} />
          </label>
          <label className="field-row">
            <span>Accent override</span>
            <span className="color-field">
              <input type="color" aria-label="Accent color" value={toHex(settings.accent || functionColor, functionColor)}
                onChange={(e) => set({ accent: e.target.value })} />
              <input type="text" aria-label="Accent color value" placeholder="theme default"
                value={settings.accent} onChange={(e) => set({ accent: e.target.value })} />
              {settings.accent && <button className="btn" onClick={() => set({ accent: "" })}>Clear</button>}
            </span>
          </label>
        </section>

        <section className="design-section">
          <div className="design-title"><span className="cap">03 · Typography</span><span className="mut">logo stays Blue Ocean</span></div>
          <label className="field-row">
            <span>Font set</span>
            <select value={settings.font} onChange={(e) => set({ font: e.target.value })}>
              {Object.entries(FONT_PRESETS).map(([key, f]) => <option key={key} value={key}>{f.label}</option>)}
            </select>
          </label>
          <div className="font-preview" style={{ fontFamily: "var(--header-font)" }}>Schibsted / Borders display</div>
          <div className="font-preview body" style={{ fontFamily: "var(--body-font)" }}>Instrument Sans — the quick brown fox jumps over the lazy dog.</div>
          <div className="font-preview code" style={{ fontFamily: "var(--code-font)" }}>const topos = "your workspace";</div>
        </section>

        <section className="design-section">
          <div className="design-title"><span className="cap">04 · Background</span><span className="mut">frame texture</span></div>
          <div className="bg-grid">
            {Object.entries(BG_PRESETS).map(([key, bg]) => (
              <button key={key} className={"bg-card" + (settings.background === key ? " on" : "")} onClick={() => set({ background: key })}>
                <span className="bg-swatch" style={{ backgroundImage: bg.image, backgroundSize: bg.size }} />
                <span>{bg.label}</span>
              </button>
            ))}
          </div>
          <label className="field-row">
            <span>Image URL</span>
            <input type="text" placeholder="https://… or file:///…" value={settings.customBackground}
              onChange={(e) => set({ background: "custom", customBackground: e.target.value })} />
          </label>
        </section>
      </div>

      <section className="design-section tokens-section">
        <button className="design-title token-toggle" onClick={() => setShowTokens((v) => !v)} aria-expanded={showTokens}>
          <span className="cap">05 · Registry tokens</span>
          <span className="mut">{Object.keys(settings.tokens).length} overridden · {showTokens ? "hide" : "edit all"}</span>
          <Icon name={showTokens ? "chevronUp" : "chevronDown"} />
        </button>
        {showTokens && (
          <>
            <div className="token-tools">
              <input type="search" placeholder="Filter tokens (--function, --card-bg…)" value={query}
                onChange={(e) => setQuery(e.target.value)} />
              <button className="btn" onClick={() => set({ tokens: {} })} disabled={!Object.keys(settings.tokens).length}>Clear overrides</button>
            </div>
            <div className="token-list">
              {tokens.map((t) => {
                const override = settings.tokens[t.key];
                const value = override ?? t.value;
                return (
                  <div className="token-row" key={t.key}>
                    <code>{t.key}</code>
                    {t.color ? (
                      <span className="color-field">
                        <input type="color" aria-label={t.key + " color"} value={toHex(value, t.value)} onChange={(e) => setToken(t.key, e.target.value)} />
                        <input type="text" aria-label={t.key + " value"} value={value} onChange={(e) => setToken(t.key, e.target.value)} />
                      </span>
                    ) : (
                      <input type="text" aria-label={t.key + " value"} value={value} onChange={(e) => setToken(t.key, e.target.value)} />
                    )}
                    {override && <button className="btn" title="Reset this token" onClick={() => setToken(t.key, "")}>↺</button>}
                    {!isColor(value) && <span className="mut">text</span>}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
