import { describe, it, expect, beforeEach } from "vitest";
import {
  fuzzy, readSelection, cssSelector, matchToken, parseManifest,
  buildMenuItems, rankItems, loadMacros, saveMacros, addMacro,
  loadManifests, saveManifests, type MenuContext, type SelectionInfo,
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

  it("exposes tab-group controls on tabs and on group headers", () => {
    const groups = [{ id: "g1", name: "Research", color: "function" }];
    const tabCtx = ctx({
      targetId: "tab:tab.a", groups, selectedTabIds: ["tab.a", "tab.b"], tabGroupId: "g1",
    });
    const tabIds = buildMenuItems(tabCtx).map((item) => item.id);
    expect(tabIds).toContain("tab.group.new");
    expect(tabIds).toContain("tab.group.remove");
    expect(tabIds).toContain("tab.group.add");
    const addGroup = buildMenuItems(tabCtx).find((item) => item.id === "tab.group.add");
    expect(addGroup?.children?.[0].id).toBe("tab.group.add.g1");

    const groupIds = buildMenuItems(ctx({ targetId: "group:g1", groups })).map((item) => item.id);
    expect(groupIds).toEqual(expect.arrayContaining(["group.rename", "group.collapse", "group.ungroup", "group.close"]));
  });

  it("persists macros", () => {
    expect(loadMacros()).toEqual([]);
    const list = addMacro(loadMacros(), "Review", ["nav.reload", "find.in.page"]);
    expect(list[0].steps).toEqual(["nav.reload", "find.in.page"]);
    saveMacros(list);
    expect(loadMacros()[0].label).toBe("Review");
  });

  it("caps macro steps, supplies a label and ignores malformed storage", () => {
    const list = addMacro([], "  ", Array.from({ length: 100 }, (_, i) => String(i)));
    expect(list[0].label).toBe("Macro 1");
    expect(list[0].steps).toHaveLength(64);
    localStorage.setItem("topos.macros.v1", "{}");
    expect(loadMacros()).toEqual([]);
  });

  it("persists plugin manifests and ignores malformed ones", () => {
    const manifest = parseManifest(JSON.stringify({ id: "demo", menus: [{ label: "Do it", action: { id: "go" } }] }))!;
    saveManifests([manifest]);
    expect(loadManifests()).toEqual([manifest]);
    localStorage.setItem("topos.manifests.v1", '{"id":"bad"}');
    expect(loadManifests()).toEqual([]);
  });

  it("closes missing plugin capabilities by default", () => {
    const item = parseManifest(JSON.stringify({ id: "plug", menus: [{ label: "Go", action: { id: "go" } }] }))!.items[0];
    expect(item.capability).toBe("plugin.plug.invoke");
    const c = ctx({ pluginItems: [item] });
    expect(rankItems(buildMenuItems(c), c, "Go", c.grants).some((i) => i.id === item.id)).toBe(false);
  });

  it("disables selection items without a selection and exposes submenus", () => {
    const items = buildMenuItems(ctx());
    const byId = new Map(items.map((i) => [i.id, i]));
    expect(byId.get("browser.copy")?.disabled).toBe(true);
    expect(byId.get("browser.link-tab")?.disabled).toBe(true);
    expect(byId.get("topos.note")?.disabled).toBe(true);
    expect(byId.get("open.surface")?.children?.[0].id).toBe("open.workspace.notes");
    expect(byId.get("design.pick")?.capability).toBe("design.write");
    const selected = buildMenuItems(ctx({ selection: { text: "hello", url: "https://x.test" } }));
    expect(selected.find((i) => i.id === "browser.copy")?.disabled).toBe(false);
    expect(selected.find((i) => i.id === "browser.copy")?.label).toContain("hello");
  });

  it("promotes picked design actions and respects approval grants", () => {
    const picked = { selector: "#a", token: "--function" };
    const grants: Grant[] = [...DEFAULT_GRANTS, { id: "x", subject: "Demo", capability: "plugin.x", scope: "x", mode: "approval" }];
    const plugin = parseManifest(JSON.stringify({ id: "x", menus: [{ label: "Approved", capability: "plugin.x", action: { id: "a" } }] }))!.items[0];
    const c = ctx({ picked, pluginItems: [plugin], grants });
    const ranked = rankItems(buildMenuItems(c), c, "", grants);
    expect(ranked.some((i) => i.id === "design.token")).toBe(true);
    expect(ranked.some((i) => i.id === "design.selector")).toBe(true);
    expect(ranked.some((i) => i.id === plugin.id)).toBe(true);
    expect(rankItems(buildMenuItems(c), c, "zzzz", grants)).toEqual([]);
  });

  it("matches colors only and builds selectors with nth-of-type", () => {
    expect(matchToken(["not-a-color"], [{ key: "--x", value: "#fff", color: true }])).toBeNull();
    const parent = document.createElement("div");
    for (let i = 0; i < 2; i++) parent.appendChild(document.createElement("span"));
    document.body.appendChild(parent);
    expect(cssSelector(parent.children[1])).toContain("span:nth-of-type(2)");
    expect(cssSelector(null as unknown as Element)).toBe("");
    parent.remove();
  });
});
