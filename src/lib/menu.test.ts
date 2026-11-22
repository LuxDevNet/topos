import { describe, it, expect, beforeEach } from "vitest";
import {
  fuzzy, readSelection, cssSelector, matchToken, parseManifest,
  buildMenuItems, rankItems, loadMacros, saveMacros, addMacro,
  type MenuContext, type SelectionInfo,
} from "./menu";
import { DEFAULT_GRANTS, type Grant } from "./ethos";

function ctx(over: Partial<MenuContext> = {}): MenuContext {
  return {
    surface: "browser.viewport",
    externalUrl: null,
    selection: { text: "", url: null },
    target: "div",
    picked: null,
    ethosMode: "auto",
    grants: DEFAULT_GRANTS,
    macros: [],
    pluginItems: [],
    counts: {},
    surfaces: [{ id: "workspace.notes", label: "Notes" }],
    ...over,
  };
}

describe("context menu helpers", () => {
  beforeEach(() => { localStorage.clear(); });

  it("fuzzy matches subsequences and rejects misses", () => {
    expect(fuzzy("cos", "Copy selection")).toBe(true);
    expect(fuzzy("", "anything")).toBe(true);
    expect(fuzzy("zzz", "Copy selection")).toBe(false);
  });

  it("reads selection text and nearest link", () => {
    const a = document.createElement("a");
    a.setAttribute("href", "/docs/topos");
    const t = document.createTextNode("hello");
    a.appendChild(t);
    document.body.appendChild(a);
    const sel = { toString: () => "hello", anchorNode: t } as unknown as Selection;
    expect(readSelection(sel, "https://example.test/base")).toEqual({
      text: "hello", url: "https://example.test/docs/topos",
    });
    expect(readSelection(null)).toEqual({ text: "", url: null } as SelectionInfo);
    a.remove();
  });

  it("builds a css selector and matches theme tokens", () => {
    const root = document.createElement("div");
    root.id = "shell";
    const child = document.createElement("span");
    child.className = "title-brand alpha";
    root.appendChild(child);
    document.body.appendChild(root);
    expect(cssSelector(child)).toContain("#shell");
    expect(cssSelector(child)).toContain(".title-brand");
    expect(matchToken(["rgb(132, 196, 186)"], [{ key: "--function", value: "#84c4ba", color: true }])).toBe("--function");
    expect(matchToken(["rgb(1, 2, 3)"], [{ key: "--function", value: "#84c4ba", color: true }])).toBeNull();
    root.remove();
  });

  it("validates plugin manifests and strips invalid items", () => {
    const good = parseManifest(JSON.stringify({
      id: "demo.menu", name: "Demo", version: "1.0",
      menus: [
        { label: "Translate selection", capability: "text.translate", action: { id: "translate" } },
        { label: "", action: { id: "bad" } },
      ],
    }));
    expect(good?.items).toHaveLength(1);
    expect(good?.items[0].payload).toBe("demo.menu:translate");
    expect(parseManifest(JSON.stringify({ id: "bad id", menus: [] }))).toBeNull();
    expect(parseManifest("not json")).toBeNull();
  });

  it("gates plugin items behind grants and ranks by context", () => {
    const plugin = parseManifest(JSON.stringify({
      id: "demo.menu", menus: [{ label: "Translate", capability: "text.translate", action: { id: "t" } }],
    }))!.items[0];
    const selection: SelectionInfo = { text: "Greece", url: "https://x.test/a" };
    const plain = ctx({ selection, pluginItems: [plugin] });
    const denied = rankItems(buildMenuItems(plain), plain, "", plain.grants);
    expect(denied.some((i) => i.id === plugin.id)).toBe(false);

    const grants: Grant[] = [...DEFAULT_GRANTS, { id: "demo", subject: "Demo", capability: "text.translate", scope: "selection", mode: "granted" }];
    const allowed = ctx({ selection, pluginItems: [plugin], grants });
    const ranked = rankItems(buildMenuItems(allowed), allowed, "", grants);
    expect(ranked.some((i) => i.id === plugin.id)).toBe(true);
    expect(ranked[0].id).toBe("browser.copy-link");
    expect(rankItems(buildMenuItems(allowed), allowed, "translate", grants).map((i) => i.id)).toEqual([plugin.id]);
  });

  it("adds tab actions only for tab targets and promotes frequent items", () => {
    const base = ctx({ targetId: "tab:browser.notes", counts: { "browser.reload": 9 } });
    const items = buildMenuItems(base);
    expect(items.some((i) => i.id === "tab.close")).toBe(true);
    expect(rankItems(items, base, "", base.grants)[0].id).toBe("browser.reload");
    expect(buildMenuItems(ctx()).some((i) => i.id === "tab.close")).toBe(false);
  });

  it("persists macros", () => {
    expect(loadMacros()).toEqual([]);
    const list = addMacro(loadMacros(), "Review", ["nav.reload", "find.in.page"]);
    expect(list[0].steps).toEqual(["nav.reload", "find.in.page"]);
    saveMacros(list);
    expect(loadMacros()[0].label).toBe("Review");
  });
});
