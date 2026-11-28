import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearFindHighlights, findHits, highlightFindMatches, scrollToFindHit } from "./findInPage";

describe("find in page", () => {
  let root: HTMLDivElement;
  beforeEach(() => {
    document.body.innerHTML = "";
    root = document.createElement("div");
    document.body.appendChild(root);
  });

  it("counts case-insensitive matches and keeps the original text", () => {
    root.innerHTML = "<p>The cat sat on the Cat mat. Another cat.</p><script>cat</script>";
    expect(highlightFindMatches(root, "cat")).toBe(3);
    expect(findHits(root)).toHaveLength(3);
    expect(findHits(root)[0].textContent).toBe("cat");
    expect(findHits(root)[1].textContent).toBe("Cat");
    clearFindHighlights(root);
    expect(findHits(root)).toHaveLength(0);
    expect(root.textContent).toContain("The cat sat on the Cat mat. Another cat.");
  });

  it("scrolls the first match into view while the count stays available", () => {
    root.innerHTML = "<p>first match</p><p>second match</p>";
    const spy = vi.spyOn(HTMLElement.prototype, "scrollIntoView").mockImplementation(() => {});
    expect(highlightFindMatches(root, "match")).toBe(2);
    expect(scrollToFindHit(root)).toBe(true);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(findHits(root)).toHaveLength(2);
    spy.mockRestore();
  });

  it("replaces previous highlights and handles empty or missing roots", () => {
    root.innerHTML = "<p>alpha beta alpha</p>";
    expect(highlightFindMatches(root, "alpha")).toBe(2);
    expect(highlightFindMatches(root, "beta")).toBe(1);
    expect(findHits(root)).toHaveLength(1);
    expect(highlightFindMatches(root, "")).toBe(0);
    expect(highlightFindMatches(null, "x")).toBe(0);
    expect(scrollToFindHit(null)).toBe(false);
  });
});
