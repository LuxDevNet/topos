// Find-in-page for DOM surfaces. Matches are wrapped in <mark> so the count and
// the scroll target refer to the same nodes; clearing restores the original
// text nodes exactly. Native child webviews use their own script in the Rust
// host for the same contract.
export const FIND_MARK_ATTR = "data-topos-find";
const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT", "OPTION"]);

export function clearFindHighlights(root: ParentNode | null | undefined): void {
  if (!root) return;
  const marks = Array.from(root.querySelectorAll<HTMLElement>(`mark[${FIND_MARK_ATTR}]`));
  for (const mark of marks) {
    const parent = mark.parentNode;
    if (!parent) continue;
    parent.replaceChild(document.createTextNode(mark.textContent || ""), mark);
    parent.normalize();
  }
}

/** Wrap every case-insensitive match. Returns the number of matches found. */
export function highlightFindMatches(root: ParentNode | null | undefined, query: string, limit = 500): number {
  if (!root) return 0;
  clearFindHighlights(root);
  const needle = query.trim().toLowerCase();
  if (!needle) return 0;
  const doc = root.ownerDocument || (root as Document);
  const walker = doc.createTreeWalker(root as Node, 4 /* NodeFilter.SHOW_TEXT */);
  const nodes: Text[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const parentTag = node.parentElement?.tagName || "";
    if (SKIP.has(parentTag)) continue;
    if (node.parentElement?.closest("mark[data-topos-find]")) continue;
    if ((node.nodeValue || "").toLowerCase().includes(needle)) nodes.push(node);
  }

  let count = 0;
  for (const node of nodes) {
    const text = node.nodeValue || "";
    const lower = text.toLowerCase();
    let from = 0;
    let at = lower.indexOf(needle, from);
    if (at < 0) continue;
    const fragment = doc.createDocumentFragment();
    while (at >= 0 && count < limit) {
      if (at > from) fragment.appendChild(doc.createTextNode(text.slice(from, at)));
      const mark = doc.createElement("mark");
      mark.setAttribute(FIND_MARK_ATTR, "1");
      mark.className = "find-hit";
      mark.textContent = text.slice(at, at + needle.length);
      fragment.appendChild(mark);
      count += 1;
      from = at + needle.length;
      at = lower.indexOf(needle, from);
    }
    if (from < text.length) fragment.appendChild(doc.createTextNode(text.slice(from)));
    node.parentNode?.replaceChild(fragment, node);
    if (count >= limit) break;
  }
  return count;
}

export function findHits(root: ParentNode | null | undefined): HTMLElement[] {
  if (!root) return [];
  return Array.from(root.querySelectorAll<HTMLElement>(`mark[${FIND_MARK_ATTR}]`));
}

/** Scroll the first (or nth) match into view. Returns false when there is none. */
export function scrollToFindHit(root: ParentNode | null | undefined, index = 0): boolean {
  const hits = findHits(root);
  const hit = hits[index];
  if (!hit || typeof hit.scrollIntoView !== "function") return false;
  hit.scrollIntoView({ block: "center", inline: "nearest" });
  return true;
}
