import { describe, expect, it } from "vitest";
import { childWebviewsAllowed } from "./webview";

describe("child webview host", () => {
  it("test.android.childwebview.desktop: a desktop Tauri user agent may host child webviews", () => {
    const agent = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36";
    expect(childWebviewsAllowed(true, agent)).toBe(true);
  });

  it("test.android.childwebview.mobile: Android and iOS Tauri user agents do not host child webviews", () => {
    expect(childWebviewsAllowed(true, "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36")).toBe(false);
    expect(childWebviewsAllowed(true, "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15")).toBe(false);
    expect(childWebviewsAllowed(true, "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15")).toBe(false);
  });

  it("test.android.childwebview.browser: a plain browser never hosts child webviews", () => {
    expect(childWebviewsAllowed(false, "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36")).toBe(false);
    expect(childWebviewsAllowed(false, "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36")).toBe(false);
  });
});
