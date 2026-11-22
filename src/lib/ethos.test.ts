import { describe, it, expect, beforeEach } from "vitest";
import { canUse, DEFAULT_GRANTS, findGrant, loadGrants, saveGrants, type Grant } from "./ethos";

describe("ethos grants", () => {
  beforeEach(() => localStorage.clear());

  it("ships a deterministic built-in grant set", () => {
    expect(DEFAULT_GRANTS.map((g) => g.id)).toEqual([
      "builtin.agent", "builtin.canvas", "builtin.extensions", "builtin.design.read", "builtin.design.write",
    ]);
    expect(loadGrants()).toEqual(DEFAULT_GRANTS);
  });

  it("persists grants and ignores malformed storage", () => {
    const grants: Grant[] = [{ id: "x", subject: "Demo", capability: "demo.run", scope: "workspace", mode: "granted" }];
    saveGrants(grants);
    expect(loadGrants()).toEqual(grants);
    localStorage.setItem("topos.grants.v1", "{}");
    expect(loadGrants()).toEqual(DEFAULT_GRANTS);
  });

  it("prefers the most specific subject match", () => {
    const grants: Grant[] = [
      { id: "generic", subject: "Other", capability: "demo.run", scope: "workspace", mode: "denied" },
      { id: "specific", subject: "Demo", capability: "demo.run", scope: "selection", mode: "granted" },
    ];
    expect(findGrant(grants, "demo.run", "Demo")?.id).toBe("specific");
    expect(findGrant(grants, "demo.run", "Nobody")?.id).toBe("generic");
    expect(findGrant(grants, "other.cap", "Demo")).toBeUndefined();
  });

  it("denies missing grants and off/scheduled modes", () => {
    expect(canUse(undefined, "auto", DEFAULT_GRANTS)).toBe("allow");
    expect(canUse("missing.cap", "auto", DEFAULT_GRANTS)).toBe("deny");
    expect(canUse("tool.call", "off", DEFAULT_GRANTS)).toBe("deny");
    expect(canUse("tool.call", "scheduled", DEFAULT_GRANTS)).toBe("deny");
    expect(canUse("tool.call", "auto", DEFAULT_GRANTS)).toBe("allow");
  });

  it("maps grant modes to runtime permissions", () => {
    expect(canUse("graph.run", "approval", DEFAULT_GRANTS)).toBe("approval");
    expect(canUse("graph.run", "auto", DEFAULT_GRANTS)).toBe("approval");
    expect(canUse("ui.adapt", "auto", DEFAULT_GRANTS)).toBe("deny");
    expect(canUse("design.write", "approval", DEFAULT_GRANTS, "Design")).toBe("approval");
    expect(canUse("design.read", "approval", DEFAULT_GRANTS)).toBe("allow");
  });
});
