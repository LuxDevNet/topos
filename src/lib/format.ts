// Prettier formatting for the IDE. The standalone build ships every parser as
// a lazy plugin so the editor formats code without a Node process.
import type { Plugin } from "prettier";

export type FormatParser = "babel" | "typescript" | "json" | "css" | "html" | "markdown" | "yaml";

const PARSERS: Record<string, FormatParser> = {
  js: "babel", jsx: "babel", mjs: "babel", cjs: "babel",
  ts: "typescript", tsx: "typescript", mts: "typescript", cts: "typescript",
  json: "json", jsonc: "json",
  css: "css", scss: "css", less: "css",
  html: "html", htm: "html", vue: "html",
  md: "markdown", markdown: "markdown",
  yml: "yaml", yaml: "yaml",
};

export function formatParserFor(path: string): FormatParser | null {
  const ext = path.split(".").pop()?.toLowerCase() || "";
  return PARSERS[ext] || null;
}

export function supportsFormatting(path: string): boolean {
  return formatParserFor(path) !== null;
}

async function loadPlugins(parser: FormatParser): Promise<Plugin[]> {
  switch (parser) {
    case "babel": {
      const [babel, estree] = await Promise.all([
        import("prettier/plugins/babel"),
        import("prettier/plugins/estree"),
      ]);
      return [babel as unknown as Plugin, estree as unknown as Plugin];
    }
    case "typescript": {
      const [typescript, estree] = await Promise.all([
        import("prettier/plugins/typescript"),
        import("prettier/plugins/estree"),
      ]);
      return [typescript as unknown as Plugin, estree as unknown as Plugin];
    }
    case "json": {
      const [babel, estree] = await Promise.all([
        import("prettier/plugins/babel"),
        import("prettier/plugins/estree"),
      ]);
      return [babel as unknown as Plugin, estree as unknown as Plugin];
    }
    case "css": return [(await import("prettier/plugins/postcss")) as unknown as Plugin];
    case "html": return [(await import("prettier/plugins/html")) as unknown as Plugin];
    case "markdown": return [(await import("prettier/plugins/markdown")) as unknown as Plugin];
    case "yaml": return [(await import("prettier/plugins/yaml")) as unknown as Plugin];
  }
}

/** Format a document; unsupported extensions return the input unchanged. */
export async function formatDocument(path: string, content: string): Promise<string> {
  const parser = formatParserFor(path);
  if (!parser || !content.trim()) return content;
  const prettier = await import("prettier/standalone");
  const plugins = await loadPlugins(parser);
  return prettier.format(content, {
    parser,
    plugins,
    printWidth: 100,
    tabWidth: 2,
    useTabs: false,
    semi: true,
    singleQuote: false,
    trailingComma: "all",
    endOfLine: "lf",
  });
}
