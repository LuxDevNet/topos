import { describe, it, expect, beforeEach } from "vitest";
import {
  DEFAULT_SEARCH_LAYOUT, SEARCH_LAYOUTS, isSearchLayout, loadSearchLayout, saveSearchLayout,
} from "./searchLayout";

describe("search result layouts", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("defaults to cards and keeps classic as an explicit backup", () => {
    expect(DEFAULT_SEARCH_LAYOUT).toBe("cards");
    expect(SEARCH_LAYOUTS.map((l) => l.id)).toEqual(["cards", "compact", "magazine", "split", "reader", "classic"]);
    expect(loadSearchLayout()).toBe("cards");
  });

  it("round-trips a chosen layout", () => {
    saveSearchLayout("split");
    expect(loadSearchLayout()).toBe("split");
    expect(JSON.parse(localStorage.getItem("topos.search.layout")!)).toBe("split");
  });

  it("rejects unknown stored values", () => {
    localStorage.setItem("topos.search.layout", JSON.stringify("tiles"));
    expect(isSearchLayout("tiles")).toBe(false);
    expect(loadSearchLayout()).toBe("cards");
    saveSearchLayout("tiles" as never);
    expect(loadSearchLayout()).toBe("cards");
  });
});
