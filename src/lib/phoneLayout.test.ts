import { describe, expect, it } from "vitest";
import { PHONE_MAX_CSS_PX, readPhoneShell } from "./phoneLayout";

const DESKTOP = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 6) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36";

describe("phone shell detection", () => {
  it("test.android.phone.detect.desktop: a wide desktop window keeps the desktop shell", () => {
    expect(readPhoneShell(DESKTOP, 1280, false)).toBe(false);
    expect(readPhoneShell(DESKTOP, 0, false)).toBe(false);
  });

  it("test.android.phone.detect.narrow: a phone-width window uses the phone shell", () => {
    expect(readPhoneShell(DESKTOP, 360, false)).toBe(true);
    expect(readPhoneShell(DESKTOP, 412, false)).toBe(true);
    expect(readPhoneShell(DESKTOP, PHONE_MAX_CSS_PX, false)).toBe(true);
    expect(readPhoneShell(DESKTOP, PHONE_MAX_CSS_PX + 1, false)).toBe(false);
    expect(readPhoneShell(DESKTOP, 1280, true)).toBe(true);
  });

  it("test.android.phone.detect.android: an Android handset uses the phone shell at any reported width", () => {
    expect(readPhoneShell(ANDROID, 1080, false)).toBe(true);
    expect(readPhoneShell(ANDROID, 412, false)).toBe(true);
  });
});
