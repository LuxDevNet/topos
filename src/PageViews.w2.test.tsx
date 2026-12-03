// Deterministic structure tests for the Extensions page fill (Polish Wave 2,
// change.polish.w2.one.work.surface.1, item 9). jsdom + file reads only: no
// network, clock, random value, or computed pixel-layout assertions.
// Item 9 is CSS-only, so src/PageViews.tsx is not edited; the "fill class" is
// the stylesheet rule scoped to the container asserted here.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ExtensionsView } from "./PageViews";
import type { Grant } from "./lib/ethos";
import type { PluginManifest, Macro } from "./lib/menu";

let host: HTMLDivElement;
let root: Root;

function render(node: ReactNode) {
  act(() => { root.render(node); });
}

function noop(): void {}

function mountExtensions() {
  render(
    <div className="page">
      <ExtensionsView
        regTab="modules"
        setRegTab={noop}
        grants={[] as Grant[]}
        onSetGrant={noop}
        onGrantCapability={noop}
        manifests={[] as PluginManifest[]}
        onAddManifest={() => ""}
        onRemoveManifest={noop}
        macros={[] as Macro[]}
        onRemoveMacro={noop}
        onRunPlugin={undefined}
      />
    </div>,
  );
}

describe("Polish Wave 2 — Extensions fill (change.polish.w2.one.work.surface.1)", () => {
  beforeEach(() => {
    localStorage.clear();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  // The fill is delivered in the stylesheet; these source assertions pin the
  // item-9 rules next to the DOM structure they target.
  const css = readFileSync(resolve(process.cwd(), "src/App.css"), "utf8");

  function rule(selector: string): string {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = css.match(new RegExp(`(?:^|\\n)\\s*${escaped}\\s*\\{([^}]*)\\}`, "m"));
    if (!match) throw new Error(`missing CSS rule: ${selector}`);
    return match[1].replace(/\s+/g, " ").trim();
  }

  it("test.polish.w2.extensionsFill.dom: the entries container is the fill pane that stops at the window edge", () => {
    // Item 9 rules: the card ends at the window edge and the entries list
    // scrolls with the page height delivered by item 3.
    expect(rule(".page > .extensions")).toContain("height:100%");
    expect(rule(".ext-groups")).toContain("flex:1 1 auto");
    expect(rule(".ext-groups")).toContain("min-height:0");
    expect(rule(".ext-groups")).toContain("overflow:auto");

    mountExtensions();
    // The work surface is a direct child of .page, and the entries container
    // (.ext-groups) is the fill pane inside it.
    const page = host.querySelector(":scope > .page");
    expect(page).toBeTruthy();
    const extensions = page!.querySelector(":scope > .extensions");
    expect(extensions).toBeTruthy();
    const groups = extensions!.querySelector(":scope > .ext-groups");
    expect(groups).toBeTruthy();
    // The entries list is really populated from the registry (modules tab).
    expect(groups!.querySelectorAll(".ext-table tbody tr").length).toBeGreaterThan(0);
  });
});
