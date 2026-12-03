import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ProfileMenu from "./ProfileMenu";

let host: HTMLDivElement;
let root: Root;

function render(node: React.ReactNode) {
  act(() => { root.render(node); });
}

function change(el: Element, value: string) {
  act(() => {
    const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

describe("profile menu", () => {
  beforeEach(() => {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it("stays closed until opened", () => {
    render(<ProfileMenu open={false} onClose={() => {}} theme="deep" onTheme={() => {}}
      opacity={1} onOpacity={() => {}} provider="google" onProvider={() => {}}
      layout="cards" onLayout={() => {}} onOpenDesign={() => {}} />);
    expect(host.querySelector(".profile-menu")).toBeNull();
  });

  it("reports theme, opacity, provider, layout and design changes", () => {
    const onTheme = vi.fn();
    const onOpacity = vi.fn();
    const onProvider = vi.fn();
    const onLayout = vi.fn();
    const onOpenDesign = vi.fn();
    render(<ProfileMenu open onClose={() => {}} theme="deep" onTheme={onTheme}
      opacity={1} onOpacity={onOpacity} provider="google" onProvider={onProvider}
      layout="cards" onLayout={onLayout} onOpenDesign={onOpenDesign} />);

    change(host.querySelector('select[aria-label="Theme"]')!, "forest");
    expect(onTheme).toHaveBeenCalledWith("forest");
    change(host.querySelector('input[aria-label="App opacity"]')!, "0.55");
    expect(onOpacity).toHaveBeenCalledWith(0.55);
    change(host.querySelector('select[aria-label="Search provider"]')!, "bing");
    expect(onProvider).toHaveBeenCalledWith("bing");
    change(host.querySelector('select[aria-label="Search layout"]')!, "split");
    expect(onLayout).toHaveBeenCalledWith("split");

    act(() => { host.querySelector<HTMLButtonElement>(".profile-design")!.click(); });
    expect(onOpenDesign).toHaveBeenCalledTimes(1);
  });
});
