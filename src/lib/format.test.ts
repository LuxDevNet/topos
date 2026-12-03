import { describe, expect, it } from "vitest";
import { formatDocument, formatParserFor, supportsFormatting } from "./format";

describe("prettier formatting", () => {
  it("maps extensions to parsers", () => {
    expect(formatParserFor("a.ts")).toBe("typescript");
    expect(formatParserFor("a.tsx")).toBe("typescript");
    expect(formatParserFor("a.js")).toBe("babel");
    expect(formatParserFor("a.json")).toBe("json");
    expect(formatParserFor("a.css")).toBe("css");
    expect(formatParserFor("a.md")).toBe("markdown");
    expect(formatParserFor("a.py")).toBeNull();
    expect(supportsFormatting("a.rs")).toBe(false);
  });

  it("formats TypeScript, JSON and Markdown by default", async () => {
    expect(await formatDocument("a.ts", "const x={a:1,b:2}")).toBe("const x = { a: 1, b: 2 };\n");
    expect(await formatDocument("a.json", '{"a":1,"b":[2,3]}')).toBe('{ "a": 1, "b": [2, 3] }\n');
    expect(await formatDocument("a.md", "# Title\n\n- one\n- two")).toContain("# Title");
  });

  it("leaves unsupported and empty documents untouched", async () => {
    expect(await formatDocument("a.py", "x=1")).toBe("x=1");
    expect(await formatDocument("a.ts", "   ")).toBe("   ");
  });
});
