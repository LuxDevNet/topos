import { describe, expect, it } from "vitest";
import { isSeparateRepo } from "./files.ts";

describe("repository reader", () => {
  it("keeps the separate Kumo repository out of the Topos inventory", () => {
    expect(isSeparateRepo("extensions/kumo")).toBe(true);
    expect(isSeparateRepo("extensions/kumo/src/cli.ts")).toBe(true);
    expect(isSeparateRepo("extensions/other")).toBe(false);
    expect(isSeparateRepo("src/extensions/kumo.ts")).toBe(false);
  });
});
