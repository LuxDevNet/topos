// Deterministic Mermaid flowchart subset importer -> CanvasGraph.
//
// Dependency-free by design: this module never imports the `mermaid`
// package (lazy-load validation against the real parser is a later
// integration point). It implements a small, documented subset only:
//
//   flowchart TD | flowchart LR        (graph TB/LR also accepted; TB == TD)
//   A[Label]  A{Decision}  A(Round)  A   (plain)
//   A --> B   A --- B   A -. text .-> B   A ==> B
//   A -->|label| B                     (pipe label on any operator above)
//   A -- text --> B                    (inline arrow text, tolerated)
//   subgraph Name ... end              (membership returned, see below)
//   %% comment to end of line,  statement;
//   A --> B --> C                      (chains, tolerated)
//
// Honest limits:
// - CanvasGraph has no shape/group/thickness fields, so rect/round/diamond
//   all become kind:"note" nodes (label is preserved), `==>` becomes a
//   plain solid edge, and subgraph membership is returned separately in
//   `subgraphs` (first-mention order, node recorded only in the innermost
//   subgraph active when it is first created).
// - Labels must not contain their shape's closing bracket, `;` or `%%`
//   (statements are split on `;`, comments on `%%`, neither is quote-aware).
// - Other shapes (`[[ ]]`, `(( ))`, `{{ }}`, `[( )]`, `([ ])`, `[/ /]`,
//   `[\ \]`) produce a warning but the node is still extracted; anything
//   else unrecognised (classDef, style, click, `<-->`, ...) produces one
//   warning for the whole statement and that statement is dropped.
// - Directions other than TD/TB/LR warn and fall back to LR. A missing
//   header is tolerated and defaults to LR. Unclosed subgraphs warn.
import type { CanvasEdge, CanvasGraph, CanvasNode } from "./types";

export interface MermaidImportResult {
  graph: CanvasGraph;
  /** Subgraph name/id -> node ids first created inside it, in order. */
  subgraphs: Record<string, string[]>;
  warnings: string[];
}

export type MermaidLayoutDirection = "LR" | "TD";

/** Grid-layout constants. Spacing matches canvasLayout (190 + 90, 110 + 40). */
export const MERMAID_LAYOUT_PAD_X = 80;
export const MERMAID_LAYOUT_PAD_Y = 90;
export const MERMAID_LAYOUT_STEP_X = 280;
export const MERMAID_LAYOUT_STEP_Y = 150;

interface ParsedNodeMention {
  id: string;
  label: string;
  explicitLabel: boolean;
}

interface ParsedEdgeMention {
  from: string;
  to: string;
  label?: string;
  dashed?: boolean;
}

interface ParsedNodeSpec {
  mention: ParsedNodeMention;
  next: number;
  unsupportedShape: boolean;
}

interface ParsedOperator {
  consumed: number;
  label?: string;
  dashed?: boolean;
}

const NODE_ID_RE = /^[A-Za-z0-9_][A-Za-z0-9_-]*/;
const HEADER_RE = /^(?:flowchart|graph)\s+(\S+)(.*)$/i;

// Checked longest-first, before the supported single-char shapes.
const UNSUPPORTED_SHAPES: Array<[string, string]> = [
  ["[[", "]]"],
  ["((", "))"],
  ["{{", "}}"],
  ["[(", ")]"],
  ["([", "])"],
  ["[/", "/]"],
  ["[\\", "\\]"],
];

const SUPPORTED_SHAPES: Record<string, string> = {
  "[": "]",
  "{": "}",
  "(": ")",
};

function cleanLabel(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function skipWhitespace(s: string, pos: number): number {
  let p = pos;
  while (p < s.length && /\s/.test(s[p])) p += 1;
  return p;
}

function parseNodeSpec(s: string, pos: number): ParsedNodeSpec | null {
  const start = skipWhitespace(s, pos);
  const idMatch = NODE_ID_RE.exec(s.slice(start));
  if (!idMatch) return null;
  const id = idMatch[0];
  const afterId = start + id.length;

  // A shape may follow optional whitespace, but only commit to skipping
  // that whitespace if a shape opener is actually present.
  const shapePos = skipWhitespace(s, afterId);
  const opener = s[shapePos];

  for (const [open, close] of UNSUPPORTED_SHAPES) {
    if (s.startsWith(open, shapePos)) {
      const end = s.indexOf(close, shapePos + open.length);
      if (end === -1) return null;
      return {
        mention: { id, label: cleanLabel(s.slice(shapePos + open.length, end)), explicitLabel: true },
        next: end + close.length,
        unsupportedShape: true,
      };
    }
  }

  const close = SUPPORTED_SHAPES[opener];
  if (close !== undefined) {
    const end = s.indexOf(close, shapePos + 1);
    if (end === -1) return null;
    return {
      mention: { id, label: cleanLabel(s.slice(shapePos + 1, end)), explicitLabel: true },
      next: end + 1,
      unsupportedShape: false,
    };
  }

  return { mention: { id, label: id, explicitLabel: false }, next: afterId, unsupportedShape: false };
}

function parseEdgeOperator(slice: string): ParsedOperator | null {
  // Dotted with inline text: -. text .->
  if (slice.startsWith("-.")) {
    const rest = slice.slice(2);
    if (rest.startsWith("->")) return { consumed: 4, dashed: true };
    const idx = rest.indexOf(".->");
    if (idx === -1) return null;
    const label = rest.slice(0, idx).trim();
    return { consumed: 2 + idx + 3, dashed: true, ...(label ? { label } : {}) };
  }

  // Inline arrow text: -- text -->  /  == text ==>
  const inlineArrow = /^(--)\s+(.+?)\s+-->/.exec(slice) ?? /^==\s+(.+?)\s+==>[>]*\s*/.exec(slice);
  if (inlineArrow && !slice.startsWith("-->") && !slice.startsWith("---") && !slice.startsWith("==>")) {
    const label = inlineArrow[2].trim();
    if (label) return { consumed: inlineArrow[0].length, label };
  }

  const thickArrow = /^==+>/.exec(slice);
  if (thickArrow) return { consumed: thickArrow[0].length };
  const thickOpen = /^===+/.exec(slice);
  if (thickOpen) return { consumed: thickOpen[0].length };
  const arrow = /^--+>/.exec(slice);
  if (arrow) return { consumed: arrow[0].length };
  const open = /^---+/.exec(slice);
  if (open) return { consumed: open[0].length };
  if (slice.startsWith("--")) return { consumed: 2 };
  return null;
}

/**
 * Longest-path layering: a node's layer is 0 with no incoming edges, else
 * 1 + max(layer of predecessors). Relaxation is bounded to N passes so
 * cycles terminate deterministically (mirrors canvasLayout.graphDepths).
 */
export function computeLayoutPositions(
  graph: CanvasGraph,
  direction: MermaidLayoutDirection = "LR",
): Record<string, { x: number; y: number }> {
  const ids = graph.nodes.map((node) => node.id);
  const depth: Record<string, number> = Object.fromEntries(ids.map((id) => [id, 0]));
  const incoming = new Map<string, string[]>();
  for (const id of ids) incoming.set(id, []);
  for (const edge of graph.edges) {
    if (incoming.has(edge.to) && depth[edge.from] !== undefined) {
      incoming.get(edge.to)!.push(edge.from);
    }
  }
  for (let pass = 0; pass < ids.length; pass++) {
    let changed = false;
    for (const id of ids) {
      const parents = incoming.get(id) || [];
      if (!parents.length) continue;
      const next = Math.max(...parents.map((parent) => depth[parent] + 1));
      if (next > depth[id] && next < ids.length) {
        depth[id] = next;
        changed = true;
      }
    }
    if (!changed) break;
  }

  const layers = new Map<number, string[]>();
  for (const node of graph.nodes) {
    const layer = depth[node.id] || 0;
    const list = layers.get(layer) || [];
    list.push(node.id);
    layers.set(layer, list);
  }

  const positions: Record<string, { x: number; y: number }> = {};
  for (const [layer, layerIds] of [...layers.entries()].sort((a, b) => a[0] - b[0])) {
    layerIds.forEach((id, row) => {
      positions[id] =
        direction === "TD"
          ? { x: MERMAID_LAYOUT_PAD_X + row * MERMAID_LAYOUT_STEP_X, y: MERMAID_LAYOUT_PAD_Y + layer * MERMAID_LAYOUT_STEP_Y }
          : { x: MERMAID_LAYOUT_PAD_X + layer * MERMAID_LAYOUT_STEP_X, y: MERMAID_LAYOUT_PAD_Y + row * MERMAID_LAYOUT_STEP_Y };
    });
  }
  return positions;
}

/** Return a new graph with deterministic layered positions applied. */
export function layoutGraphPositions(
  graph: CanvasGraph,
  direction: MermaidLayoutDirection = "LR",
): CanvasGraph {
  const positions = computeLayoutPositions(graph, direction);
  return {
    ...graph,
    nodes: graph.nodes.map((node) => ({ ...node, ...(positions[node.id] || {}) })),
  };
}

/**
 * Parse the supported Mermaid flowchart subset into a CanvasGraph.
 * Throws only on empty input; bad lines become entries in `warnings`.
 */
export function importMermaidFlowchart(source: string): MermaidImportResult {
  if (!source || !source.trim()) {
    throw new Error("Mermaid import: empty input");
  }

  const warnings: string[] = [];
  const subgraphs: Record<string, string[]> = {};
  const subgraphStack: string[] = [];
  const nodeOrder: string[] = [];
  const nodesById = new Map<string, CanvasNode>();
  const explicitLabelIds = new Set<string>();
  const edges: CanvasEdge[] = [];
  let edgeSeq = 0;
  let direction: MermaidLayoutDirection = "LR";

  const registerNode = (mention: ParsedNodeMention): void => {
    const existing = nodesById.get(mention.id);
    if (!existing) {
      const node: CanvasNode = {
        id: mention.id,
        kind: "note",
        label: mention.explicitLabel ? mention.label : mention.id,
        x: 0,
        y: 0,
        value: "",
      };
      nodesById.set(mention.id, node);
      nodeOrder.push(mention.id);
      if (mention.explicitLabel) explicitLabelIds.add(mention.id);
      const current = subgraphStack[subgraphStack.length - 1];
      if (current !== undefined && subgraphs[current] && !subgraphs[current].includes(mention.id)) {
        subgraphs[current].push(mention.id);
      }
      return;
    }
    // First explicit label wins; a later explicit label upgrades an
    // earlier implicit (plain-id) mention.
    if (mention.explicitLabel && !explicitLabelIds.has(mention.id)) {
      existing.label = mention.label;
      explicitLabelIds.add(mention.id);
    }
  };

  const lines = source.split(/\r?\n/);
  lines.forEach((rawLine, index) => {
    const lineNo = index + 1;
    const commentAt = rawLine.indexOf("%%");
    const code = commentAt === -1 ? rawLine : rawLine.slice(0, commentAt);
    for (const rawStatement of code.split(";")) {
      const stmt = rawStatement.trim();
      if (!stmt) continue;

      const header = HEADER_RE.exec(stmt);
      if (header) {
        const dir = header[1].toUpperCase();
        if (dir === "LR") direction = "LR";
        else if (dir === "TD" || dir === "TB") direction = "TD";
        else {
          warnings.push(`Line ${lineNo}: unsupported flowchart direction "${header[1]}"; defaulting to LR`);
          direction = "LR";
        }
        if (header[2].trim()) {
          warnings.push(`Line ${lineNo}: unsupported header suffix "${header[2].trim()}"`);
        }
        continue;
      }
      if (/^(?:flowchart|graph)\b/i.test(stmt)) {
        warnings.push(`Line ${lineNo}: unsupported statement "${stmt}"`);
        continue;
      }

      const subgraph = /^subgraph\b\s*(.*)$/i.exec(stmt);
      if (subgraph) {
        const rest = subgraph[1].trim();
        if (!rest) {
          warnings.push(`Line ${lineNo}: subgraph without a name`);
          subgraphStack.push("");
          continue;
        }
        const bracketed = /^([A-Za-z0-9_][A-Za-z0-9_-]*)\s*\[/.exec(rest);
        const name = bracketed ? bracketed[1] : cleanLabel(rest);
        if (!subgraphs[name]) subgraphs[name] = [];
        subgraphStack.push(name);
        continue;
      }

      if (/^end$/i.test(stmt)) {
        if (subgraphStack.length) subgraphStack.pop();
        else warnings.push(`Line ${lineNo}: unmatched "end"`);
        continue;
      }

      // Node / edge statement. Parsed transactionally: a failed statement
      // contributes no nodes or edges, only a single warning.
      const mentions: ParsedNodeMention[] = [];
      const localEdges: ParsedEdgeMention[] = [];
      const localWarnings: string[] = [];
      let failed = false;

      const first = parseNodeSpec(stmt, 0);
      if (!first) {
        failed = true;
      } else {
        if (first.unsupportedShape) {
          localWarnings.push(`Line ${lineNo}: unsupported node shape in "${stmt}"; node extracted by id/label`);
        }
        mentions.push(first.mention);
        let pos = first.next;
        let currentId = first.mention.id;
        while (!failed) {
          const opStart = skipWhitespace(stmt, pos);
          if (opStart >= stmt.length) break;
          const op = parseEdgeOperator(stmt.slice(opStart));
          if (!op) {
            failed = true;
            break;
          }
          pos = opStart + op.consumed;
          let label = op.label;
          const pipeStart = skipWhitespace(stmt, pos);
          if (stmt[pipeStart] === "|") {
            const pipeEnd = stmt.indexOf("|", pipeStart + 1);
            if (pipeEnd === -1) {
              failed = true;
              break;
            }
            const pipeLabel = cleanLabel(stmt.slice(pipeStart + 1, pipeEnd));
            if (pipeLabel) label = pipeLabel;
            pos = pipeEnd + 1;
          }
          const target = parseNodeSpec(stmt, pos);
          if (!target) {
            failed = true;
            break;
          }
          if (target.unsupportedShape) {
            localWarnings.push(`Line ${lineNo}: unsupported node shape in "${stmt}"; node extracted by id/label`);
          }
          mentions.push(target.mention);
          localEdges.push({ from: currentId, to: target.mention.id, ...(label ? { label } : {}), ...(op.dashed ? { dashed: true } : {}) });
          currentId = target.mention.id;
          pos = target.next;
        }
      }

      if (failed) {
        warnings.push(`Line ${lineNo}: unsupported statement "${stmt}"`);
        continue;
      }
      mentions.forEach(registerNode);
      for (const edge of localEdges) {
        edgeSeq += 1;
        edges.push({ id: `e${edgeSeq}`, from: edge.from, to: edge.to, ...(edge.label ? { label: edge.label } : {}), ...(edge.dashed ? { dashed: true } : {}) });
      }
      warnings.push(...localWarnings);
    }
  });

  while (subgraphStack.length) {
    const unclosed = subgraphStack.pop()!;
    if (unclosed) warnings.push(`Unclosed subgraph "${unclosed}"`);
  }

  const graph: CanvasGraph = {
    nodes: nodeOrder.map((id) => nodesById.get(id)!),
    edges,
  };
  return { graph: layoutGraphPositions(graph, direction), subgraphs, warnings };
}

/** Aliases for integration callers; identical to importMermaidFlowchart. */
export const parseMermaidFlowchart = importMermaidFlowchart;
export const mermaidToCanvasGraph = importMermaidFlowchart;
export const importMermaid = importMermaidFlowchart;
