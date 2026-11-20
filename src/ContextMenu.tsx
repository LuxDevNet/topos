// Tier-3 context menu: a DOM overlay so Borders theming stays intact.
// Native menus cannot use design-registry tokens, so this is the primary menu.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import Icon from "./Icon";
import { fuzzy, type MenuItem } from "./lib/menu";

export interface ContextMenuProps {
  x: number;
  y: number;
  items: MenuItem[];
  title?: string;
  onSelect: (item: MenuItem) => void;
  onClose: () => void;
}

interface Placed {
  item: MenuItem;
  index: number;
}

export default function ContextMenu({ x, y, items, title, onSelect, onClose }: ContextMenuProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [query, setQuery] = useState("");
  const [sel, setSel] = useState(0);
  const [level, setLevel] = useState<MenuItem[]>([]);
  const [pos, setPos] = useState({ left: x, top: y, ready: false });

  // Return focus to whatever was focused before the menu opened.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    requestAnimationFrame(() => rootRef.current?.focus());
    return () => { if (previous && document.contains(previous)) previous.focus(); };
  }, []);

  // Clamp inside the viewport once the real size is known.
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const left = Math.max(8, Math.min(x, window.innerWidth - r.width - 8));
    const top = Math.max(8, Math.min(y, window.innerHeight - r.height - 8));
    setPos({ left, top, ready: true });
  }, [x, y, level.length, query]);

  useEffect(() => { setSel(0); }, [query, level.length]);

  const current = level.length ? level[level.length - 1].children || [] : items;

  const groups = useMemo(() => {
    const map = new Map<string, Placed[]>();
    let index = 0;
    for (const item of current) {
      if (!fuzzy(query, item.label)) continue;
      const list = map.get(item.source) || [];
      list.push({ item, index: index++ });
      map.set(item.source, list);
    }
    return Array.from(map.entries());
  }, [current, query]);

  const visible = useMemo(() => groups.flatMap(([, list]) => list), [groups]);
  const safeSel = Math.min(sel, Math.max(0, visible.length - 1));

  useEffect(() => {
    const node = itemRefs.current[safeSel];
    if (node) node.scrollIntoView({ block: "nearest" });
  }, [safeSel]);

  function choose(item: MenuItem) {
    if (item.children && item.children.length) {
      setLevel((stack) => [...stack, item]);
      setQuery("");
      setSel(0);
      return;
    }
    onSelect(item);
  }

  function move(delta: number) {
    if (!visible.length) return;
    setSel((s) => (s + delta + visible.length) % visible.length);
  }

  function handleKeys(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      if (level.length) { setLevel((s) => s.slice(0, -1)); setQuery(""); }
      else onClose();
      return;
    }
    if (e.key === "ArrowDown") { e.preventDefault(); move(1); return; }
    if (e.key === "ArrowUp") { e.preventDefault(); move(-1); return; }
    if (e.key === "Home") { e.preventDefault(); setSel(0); return; }
    if (e.key === "End") { e.preventDefault(); setSel(Math.max(0, visible.length - 1)); return; }
    if (e.key === "ArrowRight") {
      const active = visible[safeSel]?.item;
      if (active?.children?.length) { e.preventDefault(); choose(active); }
      return;
    }
    if (e.key === "ArrowLeft" && level.length) {
      e.preventDefault();
      setLevel((s) => s.slice(0, -1));
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      const active = visible[safeSel]?.item;
      if (active && !active.disabled) { e.preventDefault(); choose(active); }
      return;
    }
    const typing = e.target === searchRef.current;
    if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1) {
      e.preventDefault();
      setQuery((q) => q + e.key);
      searchRef.current?.focus();
    }
  }

  const crumb = level.length ? level[level.length - 1].label : title || "Actions";

  return (
    <>
      <div className="ctx-scrim" onPointerDown={onClose}
        onContextMenu={(e) => { e.preventDefault(); onClose(); }} />
      <div className={"ctx-menu" + (pos.ready ? " ready" : "")} ref={rootRef}
        role="menu" aria-label={crumb} tabIndex={0} aria-activedescendant={visible.length ? `ctx-item-${safeSel}` : undefined}
        style={{ left: pos.left, top: pos.top }}
        onKeyDown={handleKeys}
        onContextMenu={(e) => e.preventDefault()}>
        <div className="ctx-head">
          {level.length > 0 && (
            <button className="ctx-back" aria-label="Back to parent menu" title="Back"
              onClick={() => { setLevel((s) => s.slice(0, -1)); setQuery(""); }}>
              <Icon name="back" />
            </button>
          )}
          <Icon name="search" />
          <input ref={searchRef} value={query} tabIndex={-1} aria-label="Filter menu actions"
            placeholder={crumb} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div className="ctx-groups">
          {groups.map(([source, list]) => (
            <div className="ctx-group" key={source}>
              <div className="cap ctx-cap">{source}</div>
              {list.map(({ item, index }) => {
                const hasKids = !!item.children?.length;
                return (
                  <button key={item.id} id={`ctx-item-${index}`} role="menuitem"
                    className={"pitem ctx-item" + (index === safeSel ? " sel" : "") + (item.danger ? " danger" : "")}
                    tabIndex={-1} disabled={item.disabled} aria-disabled={item.disabled || undefined}
                    aria-haspopup={hasKids ? "menu" : undefined}
                    ref={(el) => { itemRefs.current[index] = el; }}
                    onPointerEnter={() => setSel(index)}
                    onClick={() => choose(item)}>
                    <span className="ctx-ico"><Icon name={item.icon || "grid"} /></span>
                    <span className="ctx-label">{item.label}</span>
                    {item.hint && <span className="ctx-hint">{item.hint}</span>}
                    {hasKids && <Icon name="forward" className="ctx-arrow" />}
                    {item.permission && <span className="src">{item.permission}</span>}
                  </button>
                );
              })}
            </div>
          ))}
          {!visible.length && <div className="ctx-empty">No matching actions</div>}
        </div>
        <div className="pfoot ctx-foot">↑↓ move · Enter run · type to filter · Esc close</div>
      </div>
    </>
  );
}
