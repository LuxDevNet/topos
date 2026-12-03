import { describe, expect, it } from "vitest";
import { parseVariables, promptFor, renderTemplate, variablesToText } from "./template";

describe("canvas prompt templates", () => {
  const ctx = {
    input: "incoming",
    variables: { topic: "otters", audience: "children", "var.extra": "x" },
    outputs: { n1: "search result" },
    labels: { "n1": "Search", "n2": "Notes" },
  };

  it("renders input, variables and node references", () => {
    expect(renderTemplate("{{input}} about {{topic}} for {{ audience }}", ctx)).toBe("incoming about otters for children");
    expect(renderTemplate("{{var.extra}}", ctx)).toBe("x");
    expect(renderTemplate("{{node:Search}}", ctx)).toBe("search result");
    expect(renderTemplate("{{node:missing}}", ctx)).toBe("");
    expect(renderTemplate("plain", ctx)).toBe("plain");
  });

  it("parses variables and round-trips them", () => {
    const vars = parseVariables("a=1\n b = two words \nbad\n=no\nc=");
    expect(vars).toEqual({ a: "1", b: "two words", c: "" });
    expect(variablesToText({ a: "1", b: "2" })).toBe("a=1\nb=2");
  });

  it("falls back to the incoming value when the prompt is empty", () => {
    expect(promptFor(undefined, "", "incoming")).toBe("incoming");
    expect(promptFor("custom", "value", "incoming")).toBe("custom");
    expect(promptFor(undefined, "value", "incoming")).toBe("value");
  });
});
